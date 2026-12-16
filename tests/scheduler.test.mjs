import test from 'node:test';
import assert from 'node:assert/strict';
import { newStat, pickNext, recordAnswer, recordView, reservedSlots, returnSlot, WAIT } from '../js/scheduler.js';

const DAY = 86_400_000;
const TYPES = ['mcq', 'flashcard', 'fact', 'scenario', 'acronym', 'port'];

function dice(seed) { // small repeatable random generator
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const deck = (n, types = TYPES) => Array.from({ length: n }, (_, i) => ({ id: `c${i}`, type: types[i % types.length], subtopic: `s${i % 7}` }));

// Plays the feed the way the app does, choosing two cards ahead of the reader.
function play({ pool, steps, answer, seed = 1, stats = {}, now = 0, startPos = 1, perCard = 8000 }) {
  const rng = dice(seed);
  const shown = [];
  const missed = []; // {id, at}
  const recent = [];
  let tail = startPos - 1;
  const stat = (c) => (stats[c.id] ??= newStat());
  for (let pos = startPos; pos < startPos + steps; pos++) {
    while (tail < pos + 2) {
      const pick = pickNext({ pool, stats, pos: ++tail, recent, now, rng });
      recent.push(pick.card);
      shown.push(pick.card);
    }
    const card = shown[pos - startPos];
    recordView(stat(card), { isFact: card.type === 'fact', now });
    if (card.type !== 'fact') {
      const correct = answer(card, rng);
      const slot = correct ? null : returnSlot({ pos, tail, type: card.type, reserved: reservedSlots(pool, stats), rng });
      recordAnswer(stat(card), { correct, now, slot });
      if (!correct) missed.push({ id: card.id, at: pos - startPos });
    }
    now += perCard;
  }
  return { shown: shown.slice(0, steps), missed, stats };
}

function gaps({ shown, missed }) {
  return missed.map(({ id, at }) => shown.findIndex((c, i) => i > at && c.id === id) - at).filter((g) => g > 0);
}
const longestRun = (shown) => {
  let run = 1, max = 1;
  for (let i = 1; i < shown.length; i++) { run = shown[i].type === shown[i - 1].type ? run + 1 : 1; max = Math.max(max, run); }
  return max;
};

test('never more than two of a type in a row, never the same card twice running', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const { shown } = play({ pool: deck(200), steps: 1500, seed, answer: (_, rng) => rng() > 0.3 });
    assert.ok(longestRun(shown) <= 2, `run of ${longestRun(shown)} with seed ${seed}`);
    assert.ok(shown.every((c, i) => !i || c.id !== shown[i - 1].id));
  }
});

test('a missed card returns within the next 5-10 cards', () => {
  for (const missRate of [0.1, 0.3, 0.6, 1]) {
    for (let seed = 1; seed <= 10; seed++) {
      const run = play({ pool: deck(200), steps: 1500, seed, answer: (_, rng) => rng() >= missRate });
      const all = gaps(run);
      assert.ok(all.length > 50);
      assert.ok(Math.min(...all) >= 5, `came back after ${Math.min(...all)}`);
      assert.ok(Math.max(...all) <= 10, `took ${Math.max(...all)} at miss rate ${missRate}, seed ${seed}`);
      assert.equal(longestRun(run.shown) <= 2, true);
    }
  }
});

test('a missed card still returns on time after closing and reopening the app', () => {
  const pool = deck(200);
  const stats = { c0: { ...newStat(), box: 1, wrong: 1, back: 107 } };
  const { shown } = play({ pool, stats, steps: 12, startPos: 103, answer: () => true });
  assert.equal(shown.findIndex((c) => c.id === 'c0') + 103, 107);
});

test('cards you know show up far less than cards you miss', () => {
  const pool = deck(60, TYPES.filter((t) => t !== 'fact'));
  const hard = new Set(pool.filter((_, i) => i % 3 === 0).map((c) => c.id));
  const stats = {};
  const count = { hard: 0, easy: 0 };
  for (let day = 0; day < 30; day++) {
    const { shown } = play({ pool, stats, steps: 30, seed: day + 1, startPos: day * 30 + 1, now: day * DAY, answer: (c, rng) => !hard.has(c.id) || rng() > 0.6 });
    for (const c of shown) count[hard.has(c.id) ? 'hard' : 'easy']++;
  }
  assert.ok(count.hard / 20 > 2 * (count.easy / 40), JSON.stringify(count));
});

test('boxes climb only when a card is actually due, and a miss drops to box 1', () => {
  const s = newStat();
  recordAnswer(s, { correct: true, now: 0 });
  assert.deepEqual([s.box, s.due], [3, DAY]);
  recordAnswer(s, { correct: true, now: 1000 }); // too early to count
  assert.deepEqual([s.box, s.due], [3, DAY]);
  recordAnswer(s, { correct: true, now: DAY });
  assert.deepEqual([s.box, s.due], [4, DAY + WAIT[4]]);
  recordAnswer(s, { correct: false, now: 2 * DAY, slot: 9 });
  assert.deepEqual([s.box, s.back, s.right, s.wrong], [1, 9, 3, 1]);
  recordAnswer(s, { correct: true, now: 2 * DAY });
  assert.equal(s.box, 2);
});

test('tiny or single-type pools keep going', () => {
  assert.equal(pickNext({ pool: [], stats: {}, pos: 1, recent: [] }), null);
  for (const pool of [deck(1), deck(2), deck(3, ['port']), deck(13, ['port']), deck(4, ['fact']), deck(5, ['mcq', 'fact'])]) {
    for (const ok of [true, false]) {
      const { shown } = play({ pool, steps: 300, answer: () => ok });
      assert.equal(shown.length, 300);
      if (pool.length > 1) assert.ok(shown.every((c, i) => !i || c.id !== shown[i - 1].id), `repeat in pool of ${pool.length}`);
      // Missing literally everything keeps the same few cards returning, so only check coverage when answers are right.
      if (ok) assert.equal(new Set(shown.map((c) => c.id)).size, pool.length, 'every card gets shown');
    }
  }
});

test('every card in a big deck is reached', () => {
  const pool = deck(340);
  const { shown } = play({ pool, steps: 900, answer: (_, rng) => rng() > 0.2 });
  assert.equal(new Set(shown.map((c) => c.id)).size, 340);
});
