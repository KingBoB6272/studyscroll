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
