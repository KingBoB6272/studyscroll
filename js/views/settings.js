import { confirmButton, el, toast } from '../dom.js';
import { allCards, examCode } from '../deck.js';
import { resetProgress, saveSettings, settings } from '../store.js';

const MIN_GOAL = 5;
const MAX_GOAL = 200;

// hooks: onGoalChange(), onThemeChange(), onReset()
export function renderSettings(root, hooks) {
  const draw = () => renderSettings(root, hooks);
  const set = (key, value, after) => {
    settings[key] = value;
    saveSettings();
    after?.();
    const focusKey = document.activeElement?.dataset.key;
    draw();
    if (focusKey) root.querySelector(`[data-key="${focusKey}"]`)?.focus({ preventScroll: true });
  };
  const step = (by) => set('goal', Math.min(MAX_GOAL, Math.max(MIN_GOAL, settings.goal + by)), hooks.onGoalChange);

  root.replaceChildren(
    el('h1', {}, 'Settings'),
    el('section', { class: 'panel' },
      el('div', { class: 'row static' },
        el('span', { class: 'row-text' }, 'Daily goal', el('small', {}, 'Cards to answer for the day to count')),
        el('div', { class: 'stepper' },
          el('button', { type: 'button', 'data-key': 'less', 'aria-label': 'Lower goal by 5', disabled: settings.goal <= MIN_GOAL, onclick: () => step(-5) }, '−'),
          el('output', { 'aria-live': 'polite' }, String(settings.goal)),
          el('button', { type: 'button', 'data-key': 'more', 'aria-label': 'Raise goal by 5', disabled: settings.goal >= MAX_GOAL, onclick: () => step(5) }, '+')))),

    el('section', { class: 'panel' },
      choice('Acronym cards', 'How you answer them', 'acronyms', [['pick', 'Pick'], ['type', 'Type'], ['mix', 'Mix']], set),
      choice('Appearance', null, 'theme', [['dark', 'Dark'], ['light', 'Light']], (k, v) => set(k, v, hooks.onThemeChange)),
      toggle('Sound effects', 'sound', set),
      'vibrate' in navigator && toggle('Vibrate on answers', 'vibrate', set)),

    el('section', { class: 'panel' },
      el('div', { class: 'pad top' },
        el('p', { class: 'note' }, 'Resetting clears your streak, stats, level, collection, test results and review schedule. Your topics and imported cards stay.'),
        confirmButton('Reset progress', 'Tap again to erase', 'btn danger', () => {
          resetProgress();
          hooks.onReset();
          toast('Progress reset');
          draw();
        }))),

    el('p', { class: 'lead' }, `${allCards().length} cards, written for Security+ ${examCode()}. Everything is stored on this device only.`),
  );
}

const toggle = (label, key, set) => el('button', {
  type: 'button', class: 'row switch-row divided', role: 'switch', 'data-key': key,
  'aria-checked': String(settings[key]), onclick: () => set(key, !settings[key]),
}, el('span', { class: 'row-text' }, label), el('span', { class: 'switch', 'aria-hidden': 'true' }));

function choice(label, help, key, options, set) {
  return el('div', { class: 'row static divided' },
    el('span', { class: 'row-text' }, label, help && el('small', {}, help)),
    el('div', { class: 'segmented', role: 'group', 'aria-label': label }, options.map(([value, text]) => el('button', {
      type: 'button', 'data-key': `${key}-${value}`, 'aria-pressed': String(settings[key] === value), onclick: () => set(key, value),
    }, text))));
}
