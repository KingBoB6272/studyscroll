// Everything that flies, bursts or pops. Each piece is a one-shot transform/opacity
// animation and is removed when it ends, so nothing keeps running and using battery.
// Taps and swipes pass straight through, so it never holds you up.
import { el } from './dom.js';

const COLORS = ['#ffb03a', '#7cc4ff', '#5ef08f', '#ff8fd0', '#ffe14d', '#b18cff'];
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const app = () => document.getElementById('app');

function layer() {
  let fx = document.querySelector('.fx');
  if (!fx) app().append(fx = el('div', { class: 'fx', 'aria-hidden': 'true' }));
  return fx;
}

// Centre of an element, in #app coordinates.
export function centerOf(node) {
  const box = app().getBoundingClientRect();
  const r = node.getBoundingClientRect();
  return { x: r.left + r.width / 2 - box.left, y: r.top + r.height / 2 - box.top };
}

export function burst({ x, y }, { count = 16, spread = 130, colors = COLORS } = {}) {
  if (calm()) return;
  const fx = layer();
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
    const reach = spread * (0.45 + Math.random() * 0.75);
    const dx = Math.cos(angle) * reach;
    const dy = Math.sin(angle) * reach;
    const bit = el('i', { class: `bit${i % 3 ? '' : ' long'}`, style: `left:${x}px;top:${y}px;background:${colors[i % colors.length]}` });
    fx.append(bit);
    bit.animate([
      { transform: 'translate(-50%,-50%) scale(.4)', opacity: 1 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1) rotate(${dx * 3}deg)`, opacity: 1, offset: 0.55 },
      { transform: `translate(calc(-50% + ${dx * 1.1}px), calc(-50% + ${dy + 70}px)) scale(.3) rotate(${dx * 5}deg)`, opacity: 0 },
    ], { duration: 650 + Math.random() * 350, easing: 'cubic-bezier(.15,.7,.4,1)' }).onfinish = () => bit.remove();
  }
}

// A word that pops up and drifts away, such as "+25" or "5 in a row".
export function pop(text, { x, y }, className = '') {
  const word = el('b', { class: `pop ${className}`, style: `top:${y}px` }, text);
  layer().append(word);
  // Keep the whole word on screen however close to the edge it starts.
  const half = word.offsetWidth / 2 + 8;
  word.style.left = `${Math.max(half, Math.min(app().clientWidth - half, x))}px`;
  const frames = calm() ? [{ opacity: 1 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }].map((f) => ({ ...f, transform: 'translate(-50%,-50%)' })) : [
    { transform: 'translate(-50%,-50%) scale(.3)', opacity: 0 },
    { transform: 'translate(-50%,-80%) scale(1.2)', opacity: 1, offset: 0.18 },
    { transform: 'translate(-50%,-90%) scale(1)', opacity: 1, offset: 0.65 },
    { transform: 'translate(-50%,-190%) scale(.95)', opacity: 0 },
  ];
  word.animate(frames, { duration: 1150, easing: 'ease-out' }).onfinish = () => word.remove();
}

// Big moments wait their turn, so a goal and a level-up never land on top of each other.
const queue = [];
let showing = false;

export function celebrate(moment) { // {icon, title, lines: [text], play}
  queue.push(moment);
  if (!showing) next();
}

function next() {
  const moment = queue.shift();
  showing = !!moment;
  if (!moment) return;
  const bits = calm() ? [] : Array.from({ length: 44 }, (_, i) => el('i', {
    style: [
      `left:${Math.random() * 100}%`, `background:${COLORS[i % COLORS.length]}`,
      `--dx:${Math.round(Math.random() * 120 - 60)}px`, `--spin:${Math.round(Math.random() * 900 - 450)}deg`,
      `animation-delay:${Math.round(Math.random() * 350)}ms`, `animation-duration:${Math.round(1500 + Math.random() * 900)}ms`,
    ].join(';'),
  }));
  const party = el('div', { class: 'party', role: 'status' }, bits,
    el('div', { class: 'party-card' },
      el('span', { class: 'party-icon', 'aria-hidden': 'true' }, moment.icon),
      el('b', { class: 'party-title' }, moment.title),
      moment.lines.filter(Boolean).map((line) => el('span', {}, line))));
  app().append(party);
  moment.play?.();
  setTimeout(() => { party.remove(); next(); }, 3000);
}
