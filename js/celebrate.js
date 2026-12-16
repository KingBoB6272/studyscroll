import { el } from './dom.js';

const COLORS = ['#ff9d3c', '#8ab4ff', '#4ade80', '#f9a8d4', '#fde047'];

// One-shot: every piece is a single CSS transform animation, and the whole
// layer is removed when it ends, so nothing keeps running afterwards. Taps and
// swipes pass straight through it, so it never holds you up.
export function celebrate({ current, earnedFreeze }) {
  document.querySelector('.party')?.remove();
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const bits = calm ? [] : Array.from({ length: 44 }, (_, i) => el('i', {
    style: [
      `left:${Math.random() * 100}%`, `background:${COLORS[i % COLORS.length]}`,
      `--dx:${Math.round(Math.random() * 120 - 60)}px`, `--spin:${Math.round(Math.random() * 900 - 450)}deg`,
      `animation-delay:${Math.round(Math.random() * 350)}ms`, `animation-duration:${Math.round(1500 + Math.random() * 900)}ms`,
    ].join(';'),
  }));
  const party = el('div', { class: 'party', role: 'status' },
    bits,
    el('div', { class: 'party-card' },
      el('span', { class: 'party-flame', 'aria-hidden': 'true' }, '🔥'),
      el('b', { class: 'party-count' }, `${current}-day streak`),
      el('span', {}, 'Daily goal done'),
      earnedFreeze && el('span', { class: 'party-freeze' }, '❄️ You earned a streak freeze')));
  document.getElementById('app').append(party);
  setTimeout(() => party.remove(), 3800);
}
