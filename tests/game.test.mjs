import assert from 'node:assert/strict';
import { test } from 'node:test';
import { levelFor, MAX_STARS, openChest, questEvent, rankFor, rollQuests, scoreAnswer, SKINS } from '../js/game.js';
import { PALS } from '../js/pals.js';

const seeded = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const always = (value) => () => value;

test('levels: XP is never lost between levels and each level needs more than the last', () => {
  assert.deepEqual(levelFor(0), { level: 1, into: 0, need: 100 });
  assert.deepEqual(levelFor(99), { level: 1, into: 99, need: 100 });
  assert.deepEqual(levelFor(100), { level: 2, into: 0, need: 150 });
  assert.deepEqual(levelFor(250), { level: 3, into: 0, need: 200 });
  for (let xp = 0, last = 1; xp < 50_000; xp += 37) { const { level, into, need } = levelFor(xp); assert.ok(level >= last && into >= 0 && into < need); last = level; }
  assert.equal(rankFor(1), 'Rookie');
  assert.equal(rankFor(4), 'Packet Scout');
  assert.equal(rankFor(99), 'Cyber Legend');
});

test('a miss still earns a little, and nothing ever costs XP', () => {
  assert.equal(scoreAnswer({ correct: false, combo: 0, golden: true }).xp, 2);
  const rng = seeded(7);
  for (let i = 0; i < 2000; i++) assert.ok(scoreAnswer({ correct: rng() < 0.5, combo: i % 30, comeback: rng() < 0.3, golden: rng() < 0.2, rng }).xp > 0);
});

test('combo, comeback and golden bonuses add up', () => {
  const rng = always(0.5); // no lucky drop, golden rolls x2
  assert.equal(scoreAnswer({ correct: true, combo: 1, rng }).xp, 10);
  assert.equal(scoreAnswer({ correct: true, combo: 5, rng }).xp, 14);
  assert.equal(scoreAnswer({ correct: true, combo: 500, rng }).xp, 20);
  assert.equal(scoreAnswer({ correct: true, combo: 1, comeback: true, rng }).xp, 20);
  assert.equal(scoreAnswer({ correct: true, combo: 1, golden: true, rng }).xp, 20);
});

test('golden cards pay 2, 3 or 5 times, and the big one is rare', () => {
  const rng = seeded(11);
  const seen = { 2: 0, 3: 0, 5: 0 };
  for (let i = 0; i < 5000; i++) seen[scoreAnswer({ correct: true, combo: 1, golden: true, rng }).mult]++;
  assert.ok(seen[2] > seen[3] && seen[3] > seen[5] && seen[5] > 350, JSON.stringify(seen));
});

test('chests: new finds, then stars, then extra XP; legendary is rare but real', () => {
  const rng = seeded(3);
  const pals = {};
  const rarity = { common: 0, rare: 0, legendary: 0 };
  for (let i = 0; i < 3000; i++) {
    const had = pals[PALS[0].id];
    const loot = openChest({ pals, rng });
    assert.equal(loot.isNew, pals[loot.pal.id] === undefined);
    assert.ok(loot.stars >= 1 && loot.stars <= MAX_STARS && loot.xp >= 20 && loot.xp <= 251);
    pals[loot.pal.id] = loot.stars;
    rarity[loot.pal.rarity]++;
    assert.equal(had === undefined ? true : pals[PALS[0].id] >= had, true);
  }
  assert.equal(Object.keys(pals).length, PALS.length);
  assert.ok(rarity.common > rarity.rare && rarity.rare > rarity.legendary && rarity.legendary > 200, JSON.stringify(rarity));
});

test('collection entries are complete and unique, and skins unlock in order', () => {
  assert.equal(new Set(PALS.map((p) => p.id)).size, PALS.length);
  assert.equal(new Set(PALS.map((p) => p.emoji)).size, PALS.length);
  for (const p of PALS) assert.ok(p.name && p.fact.length > 10 && p.fact.length < 90, p.id);
  assert.deepEqual(SKINS.map((s) => s.level), SKINS.map((s) => s.level).sort((a, b) => a - b));
  assert.equal(SKINS[0].level, 1);
});

const pool = Array.from({ length: 60 }, (_, i) => ({ id: `c${i}`, type: ['mcq', 'scenario', 'acronym', 'fact'][i % 4], subtopic: `s${i % 7}` }));

test('quests: three different ones, and only ones your topics can satisfy', () => {
  for (let s = 1; s < 200; s++) {
    const ids = rollQuests({ day: '2026-12-16', pool, stats: {}, rng: seeded(s) }).list.map((q) => q.id);
    assert.equal(new Set(ids).size, 3);
    assert.ok(!ids.includes('port') && !ids.includes('comeback'), ids.join());
  }
  assert.deepEqual(rollQuests({ day: 'd', pool: [], stats: {} }).list.map((q) => q.id).sort(), ['answer', 'combo']);
});

test('quest progress: each finishes once, and the set pays out once', () => {
  const quests = { day: 'd', list: [{ id: 'answer', have: 0, goal: 10 }, { id: 'combo', have: 0, goal: 5 }, { id: 'topics', have: 0, goal: 4, seen: [] }] };
  const done = [];
  let sets = 0;
  for (let i = 1; i <= 30; i++) {
    const r = questEvent(quests, { type: 'mcq', subtopic: `s${i % 5}`, correct: true, combo: i, comeback: false, fresh: false });
    done.push(...r.done);
    if (r.all) sets++;
  }
  assert.deepEqual(done, ['topics', 'combo', 'answer']);
  assert.equal(sets, 1);
  assert.ok(quests.list.every((q) => q.have === q.goal));
});

test('a wrong answer does not count towards "get it right" quests', () => {
  const quests = { day: 'd', list: [{ id: 'scenario', have: 0, goal: 2 }, { id: 'comeback', have: 0, goal: 2 }, { id: 'topics', have: 0, goal: 4, seen: [] }] };
  questEvent(quests, { type: 'scenario', subtopic: 'a', correct: false, combo: 0, comeback: false, fresh: true });
  assert.deepEqual(quests.list.map((q) => q.have), [0, 0, 0]);
  questEvent(quests, { type: 'scenario', subtopic: 'a', correct: true, combo: 1, comeback: true, fresh: false });
  assert.deepEqual(quests.list.map((q) => q.have), [1, 1, 1]);
});
