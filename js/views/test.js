import { burst, centerOf } from '../celebrate.js';
import { activeCards, allCards, placeName } from '../deck.js';
import { el } from '../dom.js';
import { buildTest, learnedCards, TEST_MIN, TEST_SIZE } from '../exam.js';
import { FOCUS_DAYS } from '../scheduler.js';
import { sound } from '../sound.js';
import { progress, saveProgress } from '../store.js';
import { daysToTest, TEST_EVERY } from '../streak.js';

// hooks: finish(cardById) marks the test and returns the result
export function renderTest(root, hooks) {
  const { tests } = progress;
  const cardById = new Map(allCards().map((c) => [c.id, c]));
  const show = (...nodes) => { root.replaceChildren(...nodes); root.scrollTop = 0; };

  if (tests.current) {
    // A card can disappear mid-test if you delete an imported deck.
    tests.current.questions = tests.current.questions.filter((q) => cardById.has(q.id));
    tests.current.at = Math.min(tests.current.at, tests.current.questions.length);
    if (!tests.current.questions.length) tests.current = null;
  }
  if (tests.current) return question();
  if (tests.ready) return intro();
  if (tests.history.length) return result(tests.history[0], false);
  return locked();

  function locked() {
    const left = daysToTest(progress.streak);
    show(el('div', { class: 'test-page' },
      el('span', { class: 'special-icon', 'aria-hidden': 'true' }, '🔒'),
      el('h1', {}, 'Practice test'),
      el('p', {}, `Unlocks every ${TEST_EVERY} days of streak. ${left} ${left === 1 ? 'day' : 'days'} to go.`),
      el('a', { class: 'btn', href: '#feed' }, 'Back to the feed')));
  }

  function intro() {
    const learned = learnedCards(activeCards(), progress.cards).length;
    const size = Math.min(TEST_SIZE, learned);
    if (learned < TEST_MIN) {
      return show(el('div', { class: 'test-page' },
        el('span', { class: 'special-icon', 'aria-hidden': 'true' }, '🧠'),
        el('h1', {}, 'Nearly ready'),
        el('p', {}, 'The test uses questions you’ve already answered in topics that are on, and there aren’t enough yet. Answer a few more and come back. Your test stays unlocked.'),
        el('a', { class: 'btn', href: '#feed' }, 'Back to the feed')));
    }
    show(el('div', { class: 'test-page' },
      el('span', { class: 'special-icon', 'aria-hidden': 'true' }, '🧠'),
      el('h1', {}, 'Practice test'),
      el('p', {}, `${size} questions from what you’ve studied.`),
      el('ul', { class: 'test-rules' },
        el('li', {}, 'You see your score and the answers at the end.'),
        el('li', {}, 'No timer. Leave whenever you like and your place is saved.'),
        el('li', {}, 'If you don’t know, say so. A lucky guess hides what you need to review.'),
        el('li', {}, 'Anything you miss comes back over the next few days.')),
      el('button', {
        type: 'button', class: 'btn big', onclick: () => {
          tests.current = buildTest({ cards: activeCards(), stats: progress.cards, now: Date.now() });
          saveProgress();
          question();
        },
      }, 'Start')));
  }

  function question() {
    const test = tests.current;
    const total = test.questions.length;
    if (test.at >= total) return ready();
    const q = test.questions[test.at];
    const card = cardById.get(q.id);
    let moving = false;
    const go = (at) => { test.at = at; saveProgress(); question(); };
    const pick = (answer, button) => {
      if (moving) return;
      moving = true;
      q.pick = answer;
      root.querySelectorAll('.option').forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
      sound.tick(0.5);
      test.at++;
      saveProgress(); // saved before the pause, so leaving now loses nothing
      setTimeout(() => { if (!root.hidden && tests.current === test) question(); }, 260);
    };
    const option = (answer, label, className = '') => el('button', {
      type: 'button', class: `option ${className}`, 'aria-pressed': String(q.pick === answer), onclick: (e) => pick(answer, e.currentTarget),
    }, label);
    show(el('div', { class: 'test-page question-page', 'data-type': card.type },
      el('div', { class: 'test-top' },
        el('span', {}, `${test.at + 1} of ${total}`),
        el('div', { class: 'bar', 'aria-hidden': 'true' }, el('span', { style: `transform:scaleX(${test.at / total})` }))),
      el('div', { class: 'ask' },
        card.type === 'acronym'
          ? [el('p', { class: `big-acronym${card.question.length > 5 ? ' long' : ''}` }, card.question), el('p', { class: 'prompt' }, 'What does it stand for?')]
          : el('h2', { class: 'question' }, card.question)),
      el('div', { class: 'options', role: 'group', 'aria-label': 'Answers' },
        q.order.map((a) => option(a, a)), option('', 'I don’t know', 'unsure')),
      el('div', { class: 'test-nav' },
        el('button', { type: 'button', class: 'text-btn', disabled: test.at === 0, onclick: () => go(test.at - 1) }, '‹ Back'),
        q.pick !== null && el('button', { type: 'button', class: 'text-btn', onclick: () => go(test.at + 1) }, 'Next ›'))));
  }

  function ready() {
    const test = tests.current;
    show(el('div', { class: 'test-page' },
      el('span', { class: 'special-icon', 'aria-hidden': 'true' }, '🥁'),
      el('h1', {}, 'All done'),
      el('p', {}, `You answered all ${test.questions.length}. Ready to see how you did?`),
      el('button', { type: 'button', class: 'btn big', onclick: () => { if (tests.current) result(hooks.finish(cardById), true); } }, 'Reveal my score'),
      el('button', { type: 'button', class: 'text-btn', onclick: () => { test.at--; saveProgress(); question(); } }, '‹ Back to the questions')));
  }

  function result(r, reveal) {
    const pct = Math.round((r.right / r.total) * 100);
    const before = tests.history[tests.history.indexOf(r) + 1];
    const change = before && pct - Math.round((before.right / before.total) * 100);
    const missed = r.missed.filter((m) => cardById.has(m.id));
    const number = el('b', { class: 'score' }, reveal ? '0%' : `${pct}%`);
    const details = el('div', { class: 'score-details' },
      el('h1', {}, pct === 100 ? 'Perfect score' : pct >= 85 ? 'It’s sticking' : pct >= 70 ? 'Solid' : 'Now you know what to work on'),
      el('p', {}, `${r.right} of ${r.total} right. +${r.xp} XP`,
        change != null && `. ${change > 0 ? `Up ${change} points on last time` : change < 0 ? `Last time was ${pct - change}%` : 'Same as last time'}`),
      missed.length > 0 && el('p', { class: 'note' }, `The ${missed.length === 1 ? 'one' : missed.length} you missed ${missed.length === 1 ? 'starts' : 'start'} coming back the day after the test. Get each right on ${FOCUS_DAYS} different days and it’s locked in.`),
      topicPanel(r.topics), missedPanel(missed, cardById),
      el('a', { class: 'btn big', href: '#feed' }, 'Back to the feed'));
    show(el('div', { class: 'test-page' }, number, details));
    if (reveal) countUp({ root, number, details, to: pct, unit: '%', good: pct >= 70 });
  }
}

// ---------- result parts, shared with the mock exam ----------
export const topicPanel = (topics) => el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, 'By topic')),
  el('div', { class: 'pad' }, Object.entries(topics)
    .sort(([, a], [, b]) => a.right / a.total - b.right / b.total)
    .map(([id, t]) => el('div', { class: 'meter-row' },
      el('div', { class: 'meter-text' }, el('span', {}, placeName({ topic: id.startsWith('my:') ? 'custom' : '', subtopic: id })), el('b', {}, `${t.right}/${t.total}`)),
      el('div', { class: 'bar', 'aria-hidden': 'true' }, el('span', { style: `transform:scaleX(${t.right / t.total})` }))))));

export function missedPanel(missed, cardById) {
  const list = missed.filter((m) => cardById.has(m.id));
  return list.length > 0 && el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, 'What you missed')),
    list.map(({ id, pick }) => {
      const card = cardById.get(id);
      return el('div', { class: 'missed' },
        el('b', {}, card.question),
        el('p', { class: 'was-right' }, `✓ ${card.correct}`),
        el('p', { class: 'was-wrong' }, pick ? `✕ You said: ${pick}` : pick === null ? 'You left it blank' : 'You said you didn’t know'),
        card.explanation && el('p', { class: 'note' }, card.explanation));
    }));
}

export function countUp({ root, number, details, from = 0, to, unit = '', good }) {
  details.hidden = true;
  const start = performance.now();
  const length = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 2200;
  let last = null, ticked = -1;
  const step = (now) => {
    if (!number.isConnected) return;
    const p = length ? Math.min(1, Math.max(0, now - start) / length) : 1;
    const eased = 1 - (1 - p) ** 3;
    const value = Math.round(from + (to - from) * eased);
    if (value !== last) { number.textContent = `${value}${unit}`; last = value; }
    const beat = Math.floor(eased * 20);
    if (beat !== ticked) { sound.tick(eased); ticked = beat; }
    if (p < 1) return requestAnimationFrame(step);
    details.hidden = false;
    number.classList.add('landed');
    if (!root.hidden && good) { burst(centerOf(number), { count: 30, spread: 210 }); sound.level(); }
  };
  requestAnimationFrame(step);
}
