import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { addDays, daysBetween, goalMetToday, localDay, reachGoal, settle } from '../js/streak.js';

const fresh = () => ({ current: 0, longest: 0, last: null, freezes: 0, frozen: [] });
const run = (streak, from, days) => { for (let i = 0; i < days; i++) reachGoal(streak, addDays(from, i)); return streak; };

test('consecutive days build the streak and each day counts once', () => {
  const s = run(fresh(), '2026-12-29', 5); // crosses New Year
  assert.equal(s.current, 5);
  assert.equal(s.last, '2027-01-02');
  assert.equal(reachGoal(s, '2027-01-02'), null);
  assert.equal(s.current, 5);
});

test('a missed day with no freeze ends the streak but keeps the record', () => {
  const s = run(fresh(), '2026-03-01', 4);
  assert.deepEqual(settle(s, '2026-03-05'), {}); // day after the last goal: still alive
  assert.equal(s.current, 4);
  assert.deepEqual(settle(s, '2026-03-06'), { lost: 4 });
  assert.deepEqual([s.current, s.longest], [0, 4]);
  reachGoal(s, '2026-03-06');
  assert.deepEqual([s.current, s.longest], [1, 4]);
});

test('day 7 earns a freeze, which covers exactly one missed day', () => {
  const s = run(fresh(), '2026-05-01', 6);
  assert.equal(s.freezes, 0);
  assert.deepEqual(reachGoal(s, '2026-05-07'), { current: 7, earnedFreeze: true, earnedTest: false });
  assert.deepEqual(settle(s, '2026-05-09'), { frozen: 1 }); // missed the 8th
  assert.deepEqual([s.current, s.freezes, s.frozen], [7, 0, ['2026-05-08']]);
  assert.deepEqual(reachGoal(s, '2026-05-09'), { current: 8, earnedFreeze: false, earnedTest: false });
  assert.deepEqual(settle(s, '2026-05-11'), { lost: 8 }); // no freeze left
});

test('one freeze cannot cover two missed days, and is not wasted', () => {
  const s = run(fresh(), '2026-05-01', 7);
  assert.deepEqual(settle(s, '2026-05-10'), { lost: 7 });
  assert.equal(s.freezes, 1);
});

test('14 days earn two freezes', () => {
  assert.equal(run(fresh(), '2026-01-01', 14).freezes, 2);
});

test('settling twice on the same day changes nothing more', () => {
  const s = run(fresh(), '2026-05-01', 7);
  settle(s, '2026-05-09');
  assert.deepEqual(settle(s, '2026-05-09'), {});
  assert.deepEqual([s.current, s.freezes], [7, 0]);
});

test('flying west (the date goes back a day) neither breaks nor double-counts', () => {
  const s = run(fresh(), '2026-06-01', 3);
  assert.deepEqual(settle(s, '2026-06-02'), {});
  assert.equal(reachGoal(s, '2026-06-02'), null);
  assert.equal(s.current, 3);
  assert.equal(goalMetToday(s, '2026-06-02'), true);
});

test('goalMetToday', () => {
  const s = run(fresh(), '2026-06-01', 1);
  assert.equal(goalMetToday(s, '2026-06-01'), true);
  assert.equal(goalMetToday(s, '2026-06-02'), false);
  assert.equal(goalMetToday(fresh(), '2026-06-02'), false);
});

test('day arithmetic survives daylight-saving changes and leap years', () => {
  assert.equal(daysBetween('2026-03-07', '2026-03-09'), 2);
  assert.equal(daysBetween('2026-10-31', '2026-11-02'), 2);
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
});

test('localDay uses the local date, not UTC', () => {
  const code = `import('${new URL('../js/streak.js', import.meta.url)}').then(m => console.log(m.localDay(new Date('2026-12-17T03:30:00Z'))))`;
  const inZone = (TZ) => execFileSync(process.execPath, ['-e', code], { env: { ...process.env, TZ } }).toString().trim();
  assert.equal(inZone('America/Los_Angeles'), '2026-12-16');
  assert.equal(inZone('Asia/Tokyo'), '2026-12-17');
  assert.equal(localDay(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
});
