import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { buildMock, buildTest, clockText, gradeTest, learnedCards, quotas, scaledScore, TEST_SIZE } from '../js/exam.js';
import { FOCUS_DAYS, newStat, pickNext, recordAnswer, recordTestAnswer, recordView } from '../js/scheduler.js';
import { addDays, daysToTest, localDay, reachGoal } from '../js/streak.js';

const { cards, topics } = JSON.parse(readFileSync(new URL('../data/cards.json', import.meta.url)));
const seeded = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const HOUR = 3_600_000;
const noon = (day) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d, 12).getTime(); };
const START = '2026-12-16';
const byId = new Map(cards.map((c) => [c.id, c]));
const learn = (list, at) => Object.fromEntries(list.map((c) => [c.id, { ...newStat(), seen: 1, right: 1, box: 3, last: at }]));

test('a test unlocks on day 10, 20 and 30 of a streak and not in between', () => {
  const streak = { current: 0, longest: 0, last: null, freezes: 0, frozen: [] };
  const unlocked = [];
  assert.equal(daysToTest(streak), 10);
  for (let d = 1; d <= 30; d++) {
    if (reachGoal(streak, addDays(START, d)).earnedTest) unlocked.push(d);
    if (d === 4) assert.equal(daysToTest(streak), 6);
  }
  assert.deepEqual(unlocked, [10, 20, 30]);
});

test('only asks about cards you have answered, that the app can mark itself', () => {
  const some = cards.filter((_, i) => i % 3 === 0);
  const stats = learn(some, noon(START));
  stats[cards.find((c) => c.id !== some[0].id && c.type === 'mcq' && !stats[c.id]).id] = { ...newStat(), seen: 2 }; // seen, never answered
  const t = buildTest({ cards, stats, now: noon(addDays(START, 5)), rng: seeded(5) });
  assert.equal(t.questions.length, TEST_SIZE);
  assert.equal(new Set(t.questions.map((q) => q.id)).size, TEST_SIZE);
  for (const q of t.questions) {
    const c = byId.get(q.id);
    assert.ok(some.includes(c) && !['flashcard', 'fact'].includes(c.type));
    assert.deepEqual([...q.order].sort(), [...c.answers].sort());
    assert.equal(q.pick, null);
  }
});

test('spreads questions across every topic you have studied', () => {
  const stats = learn(cards, noon(START));
  const t = buildTest({ cards, stats, now: noon(addDays(START, 5)), rng: seeded(9) });
  const topics = new Set(learnedCards(cards, stats).map((c) => c.subtopic));
  const asked = new Set(t.questions.map((q) => byId.get(q.id).subtopic));
  assert.equal(asked.size, Math.min(topics.size, TEST_SIZE));
});

test('prefers cards you have not seen for a day, so it measures retention', () => {
  const one = cards.filter((c) => c.subtopic === 'sp1' && c.type === 'mcq').concat(cards.filter((c) => c.subtopic === cards[0].subtopic && c.type === 'scenario'));
  const list = [...new Set(one.length >= 20 ? one : cards.filter((c) => c.type === 'mcq'))].map((c) => ({ ...c, subtopic: 'x' }));
  const now = noon(START);
  const stats = learn(list, now - 2 * HOUR);
  list.slice(0, list.length / 2).forEach((c) => { stats[c.id].last = now - 72 * HOUR; });
  const old = new Set(list.slice(0, list.length / 2).map((c) => c.id));
  let hits = 0, total = 0;
  for (let s = 1; s < 60; s++) for (const q of buildTest({ cards: list, stats, now, size: 8, rng: seeded(s) }).questions) { total++; if (old.has(q.id)) hits++; }
  assert.ok(hits / total > 0.8, `${hits}/${total}`);
});

test('marking: "I don’t know" and wrong answers are both misses', () => {
  const list = cards.filter((c) => c.type === 'mcq').slice(0, 3);
  const questions = [
    { id: list[0].id, pick: list[0].correct },
    { id: list[1].id, pick: list[1].answers.find((a) => a !== list[1].correct) },
    { id: list[2].id, pick: '' },
  ];
  const r = gradeTest({ questions }, byId);
  assert.equal(r.right, 1);
  assert.equal(r.total, 3);
  assert.deepEqual(r.missed.map((m) => m.id), [list[1].id, list[2].id]);
  assert.equal(Object.values(r.topics).reduce((n, t) => n + t.total, 0), 3);
});

const places = topics.flatMap((t) => t.subtopics);

test('mock exam: 90 different questions, split by the exam weights', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const { questions } = buildMock({ cards, topics: places, rng: seeded(seed) });
    assert.equal(new Set(questions.map((q) => q.id)).size, 90);
    const count = {};
    for (const q of questions) {
      const c = byId.get(q.id);
      count[c.subtopic] = (count[c.subtopic] ?? 0) + 1;
      assert.ok(['mcq', 'scenario', 'port'].includes(c.type));
      assert.deepEqual([...q.order].sort(), [...c.answers].sort());
    }
    assert.deepEqual(count, { sp1: 14, sp2: 22, sp3: 17, sp4: 24, sp5: 13 });
  }
  assert.deepEqual(quotas([{ id: 'a', weight: 1 }, { id: 'b', weight: 1 }, { id: 'c', weight: 1 }], 10), { a: 4, b: 3, c: 3 });
});

test('mock exam: the next one starts with questions the last one left out', () => {
  const first = buildMock({ cards, topics: places, rng: seeded(3) }).questions.map((q) => q.id);
  const second = buildMock({ cards, topics: places, asked: Object.fromEntries(first.map((id) => [id, 1])), rng: seeded(4) }).questions.map((q) => q.id);
  const used = new Set([...first, ...second]);
  for (const { id } of places.filter((p) => p.weight)) {
    const all = cards.filter((c) => c.subtopic === id && ['mcq', 'scenario', 'port'].includes(c.type));
    const quota = first.filter((x) => byId.get(x).subtopic === id).length;
    assert.equal(all.filter((c) => used.has(c.id)).length, Math.min(all.length, quota * 2), id);
  }
});

test('mock exam: score scale and clock', () => {
  assert.deepEqual([0, 73, 74, 90].map((right) => scaledScore({ right, total: 90 })), [100, 749, 758, 900]);
  assert.deepEqual([5_400_000, 5_399_001, 61_000, 1, 0, -5].map(clockText), ['90:00', '90:00', '1:01', '0:01', '0:00', '0:00']);
});

// Simulates the days after a test: 20 answered cards a day through the real picker.
function simulate({ missedCount, accuracy, days, seed }) {
  const rng = seeded(seed);
  const stats = learn(cards.filter((_, i) => i % 2 === 0), noon(START));
  const missed = cards.filter((c) => c.type === 'mcq').slice(0, missedCount);
  for (const c of missed) recordTestAnswer((stats[c.id] ??= newStat()), { correct: false, now: noon(START), today: START });
  const log = []; // [{day, id, focus}]
  const locked = new Map();
  let pos = 1000, recent = [];
  for (let d = 0; d <= days; d++) {
    const today = addDays(START, d);
    let answered = 0;
    while (answered < 20) {
      const now = noon(today) + answered * 20_000 + HOUR;
      const pick = pickNext({ pool: cards, stats, pos, recent, today, now, rng });
      const { card } = pick;
      recent = [...recent, card].slice(-20);
      const stat = (stats[card.id] ??= newStat());
      recordView(stat, { isFact: card.type === 'fact', now });
      if (card.type !== 'fact') {
        answered++;
        const correct = rng() < accuracy;
        if (recordAnswer(stat, { correct, now, slot: correct ? null : pos + 6, today }).locked) locked.set(card.id, d);
        log.push({ d, id: card.id, focus: !!pick.focus });
      }
      pos++;
    }
  }
  return { log, locked, missed: new Set(missed.map((c) => c.id)), stats };
}

test('missed questions stay away today, then come back over the next days until locked in', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const { log, locked, missed, stats } = simulate({ missedCount: 8, accuracy: 1, days: 12, seed });
    assert.ok(!log.some((e) => e.d === 0 && e.focus), 'not on the day of the test');
    for (const id of missed) {
      const days = [...new Set(log.filter((e) => e.id === id && e.focus).map((e) => e.d))];
      assert.equal(days.length, FOCUS_DAYS, `${id} came back on days ${days}`);
      assert.ok(days[0] <= 3, `${id} first came back on day ${days[0]}`);
      assert.ok(locked.has(id));
      assert.equal(stats[id].focus, undefined);
    }
    const perDay = log.filter((e) => e.d === 1 && e.focus).length;
    assert.ok(perDay >= 3 && perDay <= 14, `day 1 had ${perDay} of 20`);
  }
});

test('even a bad test never takes over the feed, and every miss still gets its turns', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const { log, locked, missed } = simulate({ missedCount: 25, accuracy: 0.85, days: 30, seed });
    for (let d = 1; d <= 8; d++) {
      const n = log.filter((e) => e.d === d && e.focus).length;
      assert.ok(n <= 17, `day ${d}: ${n} of 20`);
    }
    assert.ok([...missed].filter((id) => locked.has(id)).length >= 23, `${locked.size} locked`);
  }
});

test('getting it wrong, then right a minute later, does not count as a day', () => {
  const stat = newStat();
  recordTestAnswer(stat, { correct: false, now: noon(START), today: START });
  assert.deepEqual(stat.focus, { left: FOCUS_DAYS, next: addDays(START, 1) });
  assert.equal(localDay(new Date(stat.due)), addDays(START, 1));
  const next = addDays(START, 1);
  recordAnswer(stat, { correct: false, now: noon(next), slot: 9, today: next });
  recordAnswer(stat, { correct: true, now: noon(next) + 60_000, slot: null, today: next });
  assert.deepEqual(stat.focus, { left: FOCUS_DAYS, next: addDays(START, 2) });
});

test('answering again on the day of the test changes nothing about its comeback', () => {
  const stat = newStat();
  recordTestAnswer(stat, { correct: false, now: noon(START), today: START });
  recordAnswer(stat, { correct: true, now: noon(START) + HOUR, slot: null, today: START });
  assert.deepEqual(stat.focus, { left: FOCUS_DAYS, next: addDays(START, 1) });
});
