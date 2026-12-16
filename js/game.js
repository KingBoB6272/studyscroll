// The rules of the game layer: XP, levels, surprise bonuses, chests and daily quests.
// Pure functions: no DOM, no storage, and the dice are passed in.
import { PALS } from './pals.js';

const between = (lo, hi, rng) => lo + Math.floor(rng() * (hi - lo + 1));
function weightedPick(pairs, rng) { // [[value, weight], ...]
  let roll = rng() * pairs.reduce((sum, [, w]) => sum + w, 0);
  for (const [value, w] of pairs) if ((roll -= w) <= 0) return value;
  return pairs.at(-1)[0];
}

// ---------- levels ----------
// Level 2 takes 100 XP and each level after that takes 50 more than the last,
// so the first one lands in your first few minutes.
const need = (level) => 100 + 50 * (level - 1);

export function levelFor(xp) {
  let level = 1;
  let into = xp;
  while (into >= need(level)) into -= need(level++);
  return { level, into, need: need(level) };
}

const RANKS = [
  [1, 'Rookie'], [3, 'Packet Scout'], [5, 'Port Knocker'], [8, 'Log Hunter'], [12, 'Threat Tracker'],
  [16, 'Firewall Keeper'], [20, 'Incident Commander'], [25, 'Zero-Day Slayer'], [30, 'Cyber Legend'],
];
export const rankFor = (level) => RANKS.findLast(([from]) => level >= from)[1];

// Colour themes for the cards. Colours themselves are in style.css under [data-skin].
export const SKINS = [
  { id: 'prism', name: 'Prism', level: 1 },
  { id: 'ocean', name: 'Ocean', level: 3 },
  { id: 'sunset', name: 'Sunset', level: 5 },
  { id: 'candy', name: 'Candy', level: 8 },
  { id: 'galaxy', name: 'Galaxy', level: 12 },
  { id: 'matrix', name: 'Matrix', level: 16 },
  { id: 'gold', name: 'Gold', level: 20 },
];

// ---------- answers ----------
export const GOLDEN_RATE = 0.1; // share of question cards that turn up golden
const LUCKY_RATE = 0.06;

// What one answer earns. A miss still earns a little and never takes anything away.
export function scoreAnswer({ correct, combo = 0, comeback = false, golden = false, rng = Math.random }) {
  if (!correct) return { xp: 2, mult: 1, lucky: 0, comeback: false };
  const mult = golden ? weightedPick([[2, 60], [3, 30], [5, 10]], rng) : 1;
  const lucky = rng() < LUCKY_RATE ? between(25, 50, rng) : 0;
  const base = 10 + Math.min(10, Math.max(0, combo - 1)) + (comeback ? 10 : 0);
  return { xp: base * mult + lucky, mult, lucky, comeback };
}

// ---------- chests ----------
const RARITY = [['common', 60], ['rare', 30], ['legendary', 10]];
export const MAX_STARS = 3;

// `pals` maps pal id -> stars owned. Duplicates add a star; after three they turn into XP.
export function openChest({ pals, rng = Math.random }) {
  const rarity = weightedPick(RARITY, rng);
  const list = PALS.filter((p) => p.rarity === rarity);
  const pal = list[Math.floor(rng() * list.length)];
  const had = pals[pal.id] ?? 0;
  const xp = 20 + Math.floor(rng() ** 3 * 181) + (had >= MAX_STARS ? 50 : 0); // usually small, now and then big
  return { pal, xp, isNew: had === 0, stars: Math.min(MAX_STARS, had + 1) };
}

// ---------- daily quests ----------
export const QUEST_XP = 30;
const QUESTS = {
  answer: { text: 'Answer 10 cards', goal: 10 },
  combo: { text: 'Get 5 right in a row', goal: 5 },
  topics: { text: 'Get one right in 4 topics', goal: 4 },
  scenario: { text: 'Solve 2 scenarios', goal: 2, type: 'scenario' },
  acronym: { text: 'Crack 2 acronyms', goal: 2, type: 'acronym' },
  port: { text: 'Match 2 ports', goal: 2, type: 'port' },
  comeback: { text: 'Beat 2 cards you missed before', goal: 2 },
  fresh: { text: 'Try 5 brand new cards', goal: 5 },
};
export const questText = (id) => QUESTS[id].text;

// Three quests that today's topics can actually satisfy.
export function rollQuests({ day, pool, stats, rng = Math.random }) {
  const count = (test) => pool.filter(test).length;
  const possible = Object.keys(QUESTS).filter((id) => {
    const { type } = QUESTS[id];
    if (type) return count((c) => c.type === type) >= 4;
    if (id === 'topics') return new Set(pool.filter((c) => c.type !== 'fact').map((c) => c.subtopic)).size >= 5;
    if (id === 'comeback') return count((c) => stats[c.id]?.box === 1) >= 2;
    if (id === 'fresh') return count((c) => c.type !== 'fact' && !stats[c.id]?.box) >= 20;
    return true;
  });
  const list = [];
  while (list.length < 3 && possible.length) {
    const [id] = possible.splice(Math.floor(rng() * possible.length), 1);
    list.push({ id, have: 0, goal: QUESTS[id].goal, ...(id === 'topics' && { seen: [] }) });
  }
  return { day, list };
}

// Updates quest progress after an answer. Returns {done: [ids finished just now], all: finished the set just now}.
export function questEvent(quests, { type, subtopic, correct, combo, comeback, fresh }) {
  const done = [];
  for (const q of quests.list) {
    if (q.have >= q.goal) continue;
    if (q.id === 'answer' || (q.id === 'fresh' && fresh)) q.have++;
    else if (q.id === 'combo') q.have = Math.max(q.have, Math.min(q.goal, combo));
    else if (q.id === 'topics' && correct && !q.seen.includes(subtopic)) q.have = q.seen.push(subtopic);
    else if (correct && (QUESTS[q.id].type === type || (q.id === 'comeback' && comeback))) q.have++;
    if (q.have >= q.goal) done.push(q.id);
  }
  return { done, all: done.length > 0 && quests.list.every((q) => q.have >= q.goal) };
}
