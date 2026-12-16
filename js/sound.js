// Sound effects, made on the spot with Web Audio so there are no files to load.
import { settings } from './store.js';

let ctx;
function audio() {
  if (!settings.sound) return null;
  if (!ctx) {
    const Ctx = window.AudioContext ?? window.webkitAudioContext;
    if (!Ctx) return null;
    // On iPhone: follow the silent switch, and play alongside your music instead of stopping it.
    try { navigator.audioSession.type = 'ambient'; } catch { /* not supported here */ }
    ctx = new Ctx();
  }
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  return ctx;
}

function tone(freq, { at = 0, dur = 0.14, type = 'sine', gain = 0.1, to = freq } = {}) {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + at;
  const osc = ac.createOscillator();
  const vol = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (to !== freq) osc.frequency.exponentialRampToValueAtTime(to, t + dur);
  vol.gain.setValueAtTime(0.0001, t);
  vol.gain.exponentialRampToValueAtTime(gain, t + 0.012);
  vol.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(vol).connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24]; // pentatonic, so any step sounds good
const note = (step) => 523.25 * 2 ** (SCALE[Math.min(step, SCALE.length - 1)] / 12);
const run = (steps, gap, options) => steps.forEach((s, i) => tone(note(s), { at: i * gap, ...options }));

export const sound = {
  // Climbs one step for every right answer in a row.
  right: (combo = 1) => { tone(note(combo - 1), { dur: 0.12 }); tone(note(combo + 1), { at: 0.08, dur: 0.24 }); },
  wrong: () => tone(220, { to: 165, dur: 0.22, type: 'triangle', gain: 0.09 }),
  bonus: () => run([4, 6, 8, 10], 0.06, { dur: 0.18, gain: 0.08 }),
  flip: () => tone(420, { to: 640, dur: 0.07, gain: 0.04 }),
  tick: (p = 0) => tone(300 + 500 * p, { dur: 0.04, type: 'square', gain: 0.02 }),
  shake: () => { for (let i = 0; i < 8; i++) tone(150 + i * 22, { at: i * 0.11, dur: 0.07, type: 'triangle', gain: 0.07 }); },
  open: (rarity) => run({ common: [2, 4, 7], rare: [2, 4, 6, 9], legendary: [0, 2, 4, 5, 7, 9, 10] }[rarity], 0.08, { dur: 0.32 }),
  level: () => run([0, 2, 5, 7, 10], 0.09, { dur: 0.3, type: 'triangle' }),
};
