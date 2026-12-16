import { el } from '../dom.js';
import { allCards, allTopics } from '../deck.js';
import { levelFor } from '../game.js';
import { addDays, localDay } from '../streak.js';
import { progress } from '../store.js';

const ENOUGH = 5;   // answers needed before a topic can be called weak
const STRONG = 90;  // at or above this accuracy a topic is not listed as weak

// [{id, name, topicId, answered, accuracy}] for every subtopic
export function topicAccuracy() {
  const tally = new Map();
  for (const card of allCards()) {
    const s = progress.cards[card.id];
    if (!s) continue;
    const t = tally.get(card.subtopic) ?? { right: 0, wrong: 0 };
    t.right += s.right;
    t.wrong += s.wrong;
    tally.set(card.subtopic, t);
  }
  return allTopics().flatMap((topic) => topic.subtopics.map((s) => {
    const { right = 0, wrong = 0 } = tally.get(s.id) ?? {};
    const answered = right + wrong;
    return { id: s.id, name: s.name, topicId: topic.id, topicName: topic.name, answered, accuracy: answered ? Math.round((right / answered) * 100) : null };
  }));
}

const days = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;

export function renderStats(root) {
  const { streak, totals } = progress;
  const rows = topicAccuracy();
  const weak = rows.filter((r) => r.answered >= ENOUGH && r.accuracy < STRONG).sort((a, b) => a.accuracy - b.accuracy).slice(0, 3);
  const started = rows.some((r) => r.answered >= ENOUGH);

  root.replaceChildren(
    el('h1', {}, 'Stats'),
    el('div', { class: 'tiles' },
      tile('Current streak', days(streak.current)),
      tile('Longest streak', days(streak.longest)),
      tile('Level', String(levelFor(progress.xp).level)),
      tile('Best run', `${progress.bestCombo} right`),
      tile('Cards answered', totals.answered.toLocaleString()),
      tile('Accuracy', totals.answered ? `${Math.round((totals.correct / totals.answered) * 100)}%` : '–')),

    el('section', { class: 'panel' },
      el('div', { class: 'panel-head' }, el('h2', {}, 'This week')),
      el('div', { class: 'pad' }, week(),
        el('p', { class: 'note' }, streak.freezes
          ? `❄️ ${streak.freezes} streak ${streak.freezes === 1 ? 'freeze' : 'freezes'} ready. Each one covers a missed day.`
          : 'Every 7 days of streak earns a freeze that covers one missed day.'))),

    el('section', { class: 'panel' },
      el('div', { class: 'panel-head' }, el('h2', {}, 'Focus on these')),
      el('div', { class: 'pad' }, weak.length ? weak.map((r) => meter(r, true))
        : el('p', { class: 'note' }, started
          ? `Every topic you have practised is at ${STRONG}% or better.`
          : `Answer ${ENOUGH} cards in a topic and your weakest ones show up here.`))),

    el('section', { class: 'panel' },
      el('div', { class: 'panel-head' }, el('h2', {}, 'Accuracy by topic')),
      allTopics().map((t) => el('div', { class: 'pad' },
        el('h3', {}, t.name),
        rows.filter((r) => r.topicId === t.id).map((r) => meter(r))))),
  );
}

const tile = (label, value) => el('div', { class: 'tile' }, el('span', { class: 'tile-label' }, label), el('span', { class: 'tile-value' }, value));

function meter(r, showTopic) {
  return el('div', { class: `meter-row${r.answered ? '' : ' unstarted'}` },
    el('div', { class: 'meter-text' },
      el('span', { class: 'meter-name' }, showTopic && r.topicId !== 'custom' ? `${r.name} · ${r.topicName.replace('CompTIA ', '')}` : r.name),
      el('b', {}, r.answered ? `${r.accuracy}%` : 'Not started')),
    el('div', { class: 'bar', 'aria-hidden': 'true' }, r.answered > 0 && el('span', { style: `transform:scaleX(${Math.max(2, r.accuracy) / 100})` })),
    r.answered > 0 && el('small', {}, `${r.answered} answered`));
}

function week() {
  const today = localDay();
  return el('ol', { class: 'week' }, Array.from({ length: 7 }, (_, i) => {
    const day = addDays(today, i - 6);
    const count = progress.days[day] ?? 0;
    const state = progress.met.includes(day) ? 'met' : progress.streak.frozen.includes(day) ? 'frozen' : '';
    const [y, m, d] = day.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    const status = state === 'met' ? 'goal met' : state === 'frozen' ? 'covered by a freeze' : 'goal not met';
    return el('li', { class: `day ${state}`, 'aria-label': `${date.toLocaleDateString(undefined, { weekday: 'long' })}: ${count} cards, ${status}` },
      el('span', { class: 'day-dot', 'aria-hidden': 'true' }, state === 'met' ? '✓' : state === 'frozen' ? '❄' : count || ''),
      el('span', { class: 'day-name', 'aria-hidden': 'true' }, i === 6 ? 'Today' : date.toLocaleDateString(undefined, { weekday: 'short' })));
  }));
}
