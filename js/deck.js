// The card bank: built-in cards from data/cards.json plus anything you imported.
import { custom, settings } from './store.js';

const deck = { exam: '', topics: [], cards: [] };

export async function loadDeck() {
  const res = await fetch('data/cards.json');
  if (!res.ok) throw new Error(`cards.json: HTTP ${res.status}`);
  Object.assign(deck, await res.json());
}

export const examCode = () => deck.exam;
export const allCards = () => [...deck.cards, ...custom.cards];

export function activeCards() {
  const off = new Set(settings.off);
  return allCards().filter((c) => !off.has(c.subtopic));
}

// [{id, name, subtopics: [{id, name, count}]}]
export function allTopics() {
  const counts = new Map();
  for (const c of allCards()) counts.set(c.subtopic, (counts.get(c.subtopic) ?? 0) + 1);
  const mine = [...new Set(custom.cards.map((c) => c.subtopic))].sort();
  const topics = [...deck.topics];
  if (mine.length) topics.push({ id: 'custom', name: 'My cards', subtopics: mine.map((id) => ({ id, name: id.slice(3) })) });
  return topics.map((t) => ({ ...t, subtopics: t.subtopics.map((s) => ({ ...s, count: counts.get(s.id) ?? 0 })) }));
}

export function placeName(card) {
  if (card.topic === 'custom') return card.subtopic.slice(3);
  for (const t of deck.topics) for (const s of t.subtopics) if (s.id === card.subtopic) return s.name;
  return card.subtopic;
}
