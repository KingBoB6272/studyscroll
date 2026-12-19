// Everything the app remembers lives in three localStorage entries.
import { toast } from './dom.js';

const PREFIX = 'studyscroll.';

export const defaultSettings = () => ({
  goal: 20,          // cards to answer per day
  acronyms: 'pick',  // pick | type | mix
  vibrate: true,
  sound: true,
  theme: 'dark',     // dark | light
  skin: 'prism',     // card colours, see SKINS in game.js
  off: [],           // subtopic ids switched off (new topics therefore start on)
});

export const defaultProgress = () => ({
  pos: 0,            // how many cards you have scrolled to, ever
  recent: [],        // last few cards shown: [{id, type}]
  cards: {},         // card id -> {seen, right, wrong, last, box, due, back}
  days: {},          // 'YYYY-MM-DD' (local) -> cards answered
  met: [],           // recent days the goal was reached
  totals: { answered: 0, correct: 0 },
  streak: { current: 0, longest: 0, last: null, freezes: 0, frozen: [] },
  xp: null,          // null until the first run of a version that has XP
  combo: 0,          // right answers in a row
  bestCombo: 0,
  chests: 0,         // earned but not opened
  pals: {},          // collection: pal id -> stars
  quests: { day: null, list: [] },
  tests: { ready: false, current: null, history: [] }, // history newest first
  // day: when the last mock exam was started. asked: card id -> number of the last mock it was in.
  mock: { day: null, count: 0, asked: {}, current: null, history: [] },
});

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(PREFIX + key)) ?? {};
  } catch {
    return {};
  }
}

export const settings = { ...defaultSettings(), ...read('settings') };
export const custom = { cards: [], ...read('custom') };
export const progress = merge(read('progress'));

function merge(saved) {
  const base = defaultProgress();
  return {
    ...base, ...saved,
    totals: { ...base.totals, ...saved.totals },
    streak: { ...base.streak, ...saved.streak },
    tests: { ...base.tests, ...saved.tests },
    mock: { ...base.mock, ...saved.mock },
  };
}

function write(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
    return true;
  } catch {
    toast('Could not save: this browser’s storage is full or turned off.', 6000);
    return false;
  }
}
export const saveSettings = () => write('settings', settings);
export const saveProgress = () => write('progress', progress);
export const saveCustom = () => write('custom', custom);

export function resetProgress() {
  Object.assign(progress, defaultProgress());
  saveProgress();
}
