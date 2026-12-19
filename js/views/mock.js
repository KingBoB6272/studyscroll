// The full mock exam. Its clock runs only while a question is on screen: leaving the
// page, locking the phone or switching apps stops it.
import { allCards, allTopics } from '../deck.js';
import { confirmButton, el } from '../dom.js';
import { buildMock, clockText, MOCK_MINUTES, MOCK_MS, MOCK_PASS, MOCK_SIZE, scaledScore } from '../exam.js';
import { sound } from '../sound.js';
import { progress, saveProgress } from '../store.js';
import { localDay } from '../streak.js';
import { countUp, missedPanel, topicPanel } from './test.js';

const SAVE_EVERY = 5000;
const MAX_STEP = 2000; // a longer gap between ticks means the device was asleep
const LOW = 5 * 60_000;

let stopClock = null;
export function pauseMock() {
  stopClock?.();
  stopClock = null;
}

// hooks: answered() after each first answer, finish(cardById) marks the exam and returns the result
export function renderMock(root, hooks) {
  pauseMock();
  const { mock } = progress;
  const cardById = new Map(allCards().map((c) => [c.id, c]));
  const show = (...nodes) => { root.replaceChildren(...nodes); root.scrollTop = 0; };
  const left = () => MOCK_MS - mock.current.used;
  let reviewing = false; // came from the review screen, so offer the way back

  if (mock.current) {
    // An app update can remove or reword a question while an exam is paused.
    mock.current.questions = mock.current.questions.filter((q) => q.order.includes(cardById.get(q.id)?.correct));
    mock.current.at = Math.min(mock.current.at, mock.current.questions.length);
    if (!mock.current.questions.length) mock.current = null;
  }
  lobby();

  function lobby() {
    if (mock.current) return paused();
    if (mock.day === localDay() && mock.history.length) return result(mock.history[0], false);
    return intro();
  }

  function startClock() {
    pauseMock();
    const exam = mock.current;
    let last = performance.now(), saved = last;
    const count = () => {
      const now = performance.now();
      exam.used = Math.min(MOCK_MS, exam.used + Math.min(MAX_STEP, now - last));
      last = now;
    };
    const timer = setInterval(() => {
      count();
      drawClock();
      if (exam.used >= MOCK_MS) return finish();
      if (last - saved >= SAVE_EVERY) { saved = last; saveProgress(); }
    }, 250);
    const onHide = () => { if (document.hidden) { pauseMock(); paused(); } };
    document.addEventListener('visibilitychange', onHide);
    addEventListener('pagehide', pauseMock);
    stopClock = () => {
      count();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onHide);
      removeEventListener('pagehide', pauseMock);
      saveProgress();
    };
  }

  function drawClock() {
    const clock = root.querySelector('.clock');
    if (!clock) return;
    const text = clockText(left());
    if (clock.textContent !== text) clock.textContent = text;
    clock.classList.toggle('low', left() < LOW);
  }

  function intro() {
    const before = mock.history[0];
    show(el('div', { class: 'test-page' },
      el('span', { class: 'special-icon', 'aria-hidden': 'true' }, '🎓'),
      el('h1', {}, 'Mock exam'),
      el('p', {}, `${MOCK_SIZE} questions, ${MOCK_MINUTES} minutes, mixed like the real Security+ exam.`),
      el('ul', { class: 'test-rules' },
        el('li', {}, 'Leave whenever you like. The clock stops, and your place is saved, even for days.'),
        el('li', {}, 'You can start one a day.'),
        el('li', {}, 'Flag a question to check it again before you finish.'),
        el('li', {}, 'You see your score and the answers at the end.')),
      el('button', {
        type: 'button', class: 'btn big', onclick: () => {
          mock.count++;
          mock.current = buildMock({ cards: allCards(), topics: allTopics().flatMap((t) => t.subtopics), asked: mock.asked });
          for (const q of mock.current.questions) mock.asked[q.id] = mock.count;
          mock.day = localDay();
          saveProgress();
          startClock();
          question();
        },
      }, 'Start the clock'),
      before && el('button', { type: 'button', class: 'text-btn', onclick: () => result(before, false) }, 'See your last result')));
  }

  function paused() {
    const { questions } = mock.current;
    const done = questions.filter((q) => q.pick !== null).length;
    show(el('div', { class: 'test-page' },
      el('span', { class: 'special-icon', 'aria-hidden': 'true' }, '⏸️'),
      el('h1', {}, 'Exam paused'),
      el('p', { class: 'clock-big' }, clockText(left())),
      el('p', {}, `left on the clock. You’ve answered ${done} of ${questions.length}.`),
      el('button', { type: 'button', class: 'btn big', onclick: () => { startClock(); question(); } }, 'Carry on'),
      el('a', { class: 'btn quiet', href: '#feed' }, 'Back to the feed'),
      el('p', { class: 'note' }, 'It will wait here and in Rewards.')));
  }

  const top = (label) => el('div', { class: 'mock-top' },
    el('span', {}, label),
    el('span', { class: 'clock', role: 'timer', 'aria-live': 'off' }),
    el('button', { type: 'button', class: 'text-btn', onclick: () => { pauseMock(); paused(); } }, 'Pause'));

  function question() {
    const exam = mock.current;
    const total = exam.questions.length;
    if (exam.at >= total) return review();
    const q = exam.questions[exam.at];
    const card = cardById.get(q.id);
    const go = (at) => { exam.at = at; saveProgress(); question(); };
    const flagText = () => (q.flag ? '🚩 Flagged' : '🏳️ Flag');
    show(el('div', { class: 'test-page question-page', 'data-type': card.type },
      top(`${exam.at + 1} of ${total}`),
      el('div', { class: 'ask' }, el('h2', { class: 'question' }, card.question)),
      el('div', { class: 'options', role: 'group', 'aria-label': 'Answers' },
        q.order.map((a) => el('button', {
          type: 'button', class: 'option', 'aria-pressed': String(q.pick === a),
          onclick: (e) => {
            const first = q.pick === null;
            q.pick = a;
            root.querySelectorAll('.option').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
            sound.tick(0.5);
            if (first) hooks.answered();
            saveProgress();
          },
        }, a))),
      el('div', { class: 'mock-nav' },
        el('button', { type: 'button', class: 'text-btn', disabled: exam.at === 0, onclick: () => go(exam.at - 1) }, '‹ Back'),
        el('button', {
          type: 'button', class: 'text-btn', 'aria-pressed': String(!!q.flag),
          onclick: (e) => { q.flag = !q.flag; e.currentTarget.textContent = flagText(); e.currentTarget.setAttribute('aria-pressed', String(q.flag)); saveProgress(); },
        }, flagText()),
        reviewing && exam.at < total - 1 && el('button', { type: 'button', class: 'text-btn', onclick: () => go(total) }, 'Review'),
        el('button', { type: 'button', class: 'btn', onclick: () => go(exam.at + 1) }, exam.at === total - 1 ? 'Review' : 'Next'))));
    drawClock();
  }

  function review() {
    const exam = mock.current;
    const blank = exam.questions.filter((q) => q.pick === null).length;
    const flagged = exam.questions.filter((q) => q.flag).length;
    reviewing = true;
    show(el('div', { class: 'test-page question-page' },
      top('Review'),
      el('p', {}, blank ? `${blank} still blank. A blank counts as wrong, so it’s worth a guess.` : 'Every question has an answer.',
        flagged > 0 && ` ${flagged} flagged.`),
      el('div', { class: 'mock-grid' }, exam.questions.map((q, i) => el('button', {
        type: 'button', class: `mock-cell${q.pick === null ? '' : ' done'}${q.flag ? ' flag' : ''}`,
        'aria-label': `Question ${i + 1}, ${q.pick === null ? 'blank' : 'answered'}${q.flag ? ', flagged' : ''}`,
        onclick: () => { exam.at = i; saveProgress(); question(); },
      }, String(i + 1)))),
      confirmButton('Finish the exam', 'Tap again to finish', 'btn big', () => { if (mock.current === exam) finish(); })));
    drawClock();
  }

  function finish() {
    pauseMock();
    result(hooks.finish(cardById), true);
  }

  function result(r, reveal) {
    const score = scaledScore(r);
    const passed = score >= MOCK_PASS;
    const number = el('b', { class: 'score' }, reveal ? '100' : String(score));
    const details = el('div', { class: 'score-details' },
      el('h1', {}, passed ? 'Above the pass mark' : score >= MOCK_PASS - 80 ? 'So close' : 'Now you know what to work on'),
      el('p', {}, `${r.right} of ${r.total} right (${Math.round((r.right / r.total) * 100)}%). +${r.xp} XP`),
      el('p', {}, r.used >= MOCK_MS ? `Time ran out with ${r.total - r.answered} left blank.` : `You used ${Math.max(1, Math.round(r.used / 60_000))} of ${MOCK_MINUTES} minutes.`),
      el('p', { class: 'note' }, `The real exam runs from 100 to 900 and you pass with ${MOCK_PASS}. CompTIA doesn’t publish how it works out scores, so this one is an estimate.`),
      topicPanel(r.topics), missedPanel(r.missed, cardById),
      mock.day === localDay()
        ? el('p', { class: 'note' }, 'You can start your next mock exam tomorrow.')
        : el('button', { type: 'button', class: 'btn big', onclick: intro }, 'Take another'),
      el('a', { class: 'btn big', href: '#feed' }, 'Back to the feed'));
    show(el('div', { class: 'test-page' }, number, details));
    if (reveal) countUp({ root, number, details, from: 100, to: score, good: passed });
  }
}
