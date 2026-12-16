// Everything the app remembers lives in three localStorage entries.
import { toast } from './dom.js';

const PREFIX = 'studyscroll.';

export const defaultSettings = () => ({
  goal: 20,          // cards to answer per day
  acronyms: 'pick',  // pick | type | mix
  vibrate: true,
  theme: 'dark',     // dark | light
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
