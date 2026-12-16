// Spaced repetition (Leitner boxes) plus the rules that keep the feed varied.
// Pure functions: no DOM, no storage, and the clock and dice are passed in.
import { addDays } from './streak.js';

const MIN = 60_000;
const DAY = 86_400_000;

// Box 0 = never answered. Box 1 = just missed, returns in 5-10 cards.
// Boxes 2-6 wait this long before the card is due again.
export const WAIT = [0, 0, 10 * MIN, DAY, 3 * DAY, 7 * DAY, 21 * DAY];
const TOP_BOX = WAIT.length - 1;

export const newStat = () => ({ seen: 0, right: 0, wrong: 0, last: 0, box: 0, due: 0, back: null });

export function shuffle(list, rng = Math.random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// Move a card up a box. Seeing it again before it is due proves little, so
// cramming one topic for ten minutes does not push everything to three weeks.
function promote(stat, now) {
  if (stat.box > 1 && now < stat.due) return;
  stat.box = stat.box === 0 ? 3 : Math.min(TOP_BOX, stat.box + 1);
  stat.due = now + WAIT[stat.box];
}

export function recordView(stat, { isFact, now }) {
  stat.seen++;
  stat.last = now;
  stat.back = null;
  if (isFact) promote(stat, now); // facts have no right or wrong: seeing one is enough
}

// Returns {locked: true} when this answer finishes off a card you once missed on a test.
export function recordAnswer(stat, { correct, now, slot, today }) {
  const locked = stepFocus(stat, correct, today);
  if (correct) {
    stat.right++;
    promote(stat, now);
  } else {
    stat.wrong++;
    stat.box = 1;
    stat.due = now;
    stat.back = slot;
  }
  return { locked };
}

// ---------- cards missed on a practice test ----------
// stat.focus = {left, next}: the card comes up daily from `next` until you have got
// it right on `left` more days. Only the first answer each day counts, so a lucky
// second try a minute later does not.
export const FOCUS_DAYS = 3;
const FOCUS_SHARE = 0.5; // at most about half the feed, so the rest stays fresh

const focusDue = (stat, today) => !!stat.focus && stat.focus.next <= today;

function stepFocus(stat, correct, today) {
  if (!focusDue(stat, today)) return false;
  stat.focus.next = addDays(today, 1);
  if (correct && --stat.focus.left <= 0) {
    delete stat.focus;
    return true;
  }
  return false;
}

export function recordTestAnswer(stat, { correct, now, today }) {
  stat.seen++;
  stat.last = now;
  stat.back = null;
  if (correct) {
    stat.right++;
    stepFocus(stat, true, today);
    delete stat.missedTest;
    promote(stat, now);
    return;
  }
  stat.wrong++;
  stat.box = 1;
  stat.due = new Date(now).setHours(24, 0, 0, 0); // local midnight tonight
  stat.missedTest = today;
  stat.focus = { left: FOCUS_DAYS, next: addDays(today, 1) };
}

// Reserve the feed position, 5-10 cards ahead, where a missed card returns.
// `reserved` maps taken positions to card type; `tail` is the last position already filled.
export function returnSlot({ pos, tail, type, reserved, rng = Math.random }) {
  const start = Math.max(pos + 5, tail + 1);
  const same = (s) => reserved.get(s) === type;
  const open = (s) => !reserved.has(s)
    && !(same(s - 1) && same(s - 2)) && !(same(s - 1) && same(s + 1)) && !(same(s + 1) && same(s + 2));
  const choices = [0, 1, 2, 3, 4].map((n) => start + n).filter(open);
  if (choices.length) return choices[Math.floor(rng() * choices.length)];
  let slot = start;
  while (reserved.has(slot)) slot++;
  return slot;
}

export function reservedSlots(pool, stats) {
  const map = new Map();
  for (const c of pool) if (stats[c.id]?.back != null) map.set(stats[c.id].back, c.type);
  return map;
}

// Choose the card for feed position `pos`. `recent` lists cards already placed, newest last.
export function pickNext({ pool, stats, pos, recent, today = '', now = Date.now(), rng = Math.random }) {
  if (!pool.length) return null;
  const blank = newStat();
  const stat = (c) => stats[c.id] ?? blank;
  const last = recent.at(-1);
  const [older, newer] = recent.length > 1 ? recent.slice(-2).map((r) => r.type) : [];
  const oneType = pool.every((c) => c.type === pool[0].type);
  const third = (type) => !oneType && older === type && newer === type;

  // 1. Missed cards whose reserved position has come up.
  const placed = new Set(recent.slice(-3).map((r) => r.id));
  const back = pool
    .filter((c) => stat(c).back != null && stat(c).back <= pos && !placed.has(c.id) && !third(c.type))
    .sort((a, b) => stat(a).back - stat(b).back)[0];
  if (back) return { card: back, repeat: true };

  // 2. Otherwise something new or due. Rules are dropped from the left only when
  //    the pool is too small to satisfy them; the type rule is the last to go.
  const reserved = reservedSlots(pool, stats);
  const [r1, r2] = [reserved.get(pos + 1), reserved.get(pos + 2)];
  const boxedIn = (type) => !oneType && r1 === type && (last?.type === type || r2 === type);
  const near = new Set(recent.slice(-Math.min(12, pool.length >> 1)).map((r) => r.id));
  const free = (c) => stat(c).back == null && !placed.has(c.id);
  const rules = [
    (c) => !third(c.type) && free(c) && !near.has(c.id) && !boxedIn(c.type),
    (c) => !third(c.type) && free(c) && !near.has(c.id),
    (c) => !third(c.type) && free(c),
    (c) => !third(c.type) && c.id !== last?.id,
    (c) => free(c) && !near.has(c.id),
    (c) => c.id !== last?.id,
    () => true,
  ];
  const options = rules.map((rule) => pool.filter(rule)).find((list) => list.length);

  const lastFew = recent.slice(-5);
  const variety = (c) => 0.5 ** lastFew.filter((r) => r.type === c.type).length * (last?.subtopic === c.subtopic ? 0.5 : 1);

  const focus = options.filter((c) => focusDue(stat(c), today));
  const others = options.filter((c) => !focus.includes(c));
  if (focus.length && (!others.length || rng() < FOCUS_SHARE)) return { card: weighted(focus, variety, rng), repeat: false, focus: true };

  const groups = { fresh: [], due: [], early: [] };
  for (const c of others) {
    const s = stat(c);
    groups[s.box === 0 ? 'fresh' : now >= s.due ? 'due' : 'early'].push(c);
  }
  // The more reviews are waiting, the more of the feed they get (30-70%).
  const reviewShare = Math.min(0.7, 0.3 + groups.due.length / 40);
  const group = groups.due.length && (!groups.fresh.length || rng() < reviewShare) ? groups.due
    : groups.fresh.length ? groups.fresh : groups.early;

  const weight = (c) => {
    const s = stat(c);
    let w = 1;
    if (group === groups.fresh && s.seen) w = 0.4;                             // skipped before
    if (group === groups.due) w = 1 + Math.min(3, (now - s.due) / (WAIT[s.box] || DAY)); // most overdue first
    if (group === groups.early) w = Math.max(0.02, 1 - (s.due - now) / WAIT[s.box]) / s.box; // well-known cards least
    return w * variety(c);
  };
  return { card: weighted(group, weight, rng), repeat: false };
}

function weighted(list, weight, rng) {
  const weights = list.map(weight);
  let roll = rng() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < list.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return list[i];
  }
  return list.at(-1);
}
