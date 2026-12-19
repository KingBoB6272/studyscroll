// The practice test: which questions go in it and how it is marked. Pure functions.
import { shuffle } from './scheduler.js';

export const TEST_SIZE = 25;
export const TEST_MIN = 5; // fewer learned cards than this is not worth a test
const DAY = 86_400_000;

// Only cards the app can mark itself. Flashcards are self-graded and facts have no answer.
const TESTABLE = new Set(['mcq', 'scenario', 'acronym', 'port']);

export const learnedCards = (cards, stats) => cards.filter((c) => {
  const s = stats[c.id];
  return s && s.right + s.wrong > 0 && TESTABLE.has(c.type) && c.answers.length > 1;
});

// Takes turns between topics so one big topic cannot fill the test. Within a topic it
// prefers cards you have not seen for a day (otherwise it measures short-term memory)
// and ones you missed on an earlier test.
export function buildTest({ cards, stats, now, size = TEST_SIZE, rng = Math.random }) {
  const piles = new Map();
  for (const c of learnedCards(cards, stats)) {
    const s = stats[c.id];
    const score = rng() + (now - s.last > DAY ? 0.7 : 0) + (s.missedTest ? 0.4 : 0);
    piles.set(c.subtopic, [...(piles.get(c.subtopic) ?? []), { c, score }]);
  }
  const queues = shuffle([...piles.values()], rng).map((pile) => pile.sort((a, b) => b.score - a.score).map((p) => p.c));
  const picked = [];
  while (picked.length < size && queues.some((q) => q.length)) {
    for (const q of queues) if (q.length && picked.length < size) picked.push(q.shift());
  }
  return { at: 0, questions: shuffle(picked, rng).map((c) => ({ id: c.id, order: shuffle(c.answers, rng), pick: null })) };
}

// ---------- full mock exam ----------
export const MOCK_SIZE = 90;
export const MOCK_MINUTES = 90;
export const MOCK_MS = MOCK_MINUTES * 60_000;
export const MOCK_PASS = 750;
const MOCK_TYPES = new Set(['mcq', 'scenario', 'port']); // the real exam doesn't ask what acronyms stand for

// Splits `size` questions by the exam's own weights, so the parts always add up to `size`.
export function quotas(topics, size) {
  const sum = topics.reduce((n, t) => n + t.weight, 0);
  const parts = topics.map((t) => ({ id: t.id, exact: (t.weight / sum) * size }));
  const out = Object.fromEntries(parts.map((p) => [p.id, Math.floor(p.exact)]));
  let spare = size - Object.values(out).reduce((a, b) => a + b, 0);
  for (const p of parts.sort((a, b) => (b.exact % 1) - (a.exact % 1))) if (spare-- > 0) out[p.id]++;
  return out;
}

// `topics` are the subtopics; only those with an exam weight are used. `asked` maps a card id
// to the number of the last mock it was in, so the ones you have waited longest for come first.
export function buildMock({ cards, topics, asked = {}, size = MOCK_SIZE, rng = Math.random }) {
  const want = quotas(topics.filter((t) => t.weight), size);
  const picked = Object.entries(want).flatMap(([id, n]) => cards
    .filter((c) => c.subtopic === id && MOCK_TYPES.has(c.type) && c.answers.length > 1)
    .map((c) => ({ c, order: (asked[c.id] ?? 0) + rng() }))
    .sort((a, b) => a.order - b.order).slice(0, n).map((p) => p.c));
  return { at: 0, used: 0, questions: shuffle(picked, rng).map((c) => ({ id: c.id, order: shuffle(c.answers, rng), pick: null, flag: false })) };
}

export const scaledScore = ({ right, total }) => Math.round(100 + 800 * (right / total));

export function clockText(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// ---------- marking ----------
// `pick` is the chosen answer, '' for "I don't know", or null if not answered yet.
export function gradeTest(test, cardById) {
  const topics = {};
  const missed = [];
  let right = 0;
  for (const { id, pick } of test.questions) {
    const card = cardById.get(id);
    const t = (topics[card.subtopic] ??= { right: 0, total: 0 });
    t.total++;
    if (pick === card.correct) { right++; t.right++; } else missed.push({ id, pick });
  }
  return { right, total: test.questions.length, topics, missed };
}
