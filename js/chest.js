// The chest you tap open, used both in the feed and on the Rewards tab.
import { burst, centerOf } from './celebrate.js';
import { el } from './dom.js';
import { MAX_STARS } from './game.js';
import { sound } from './sound.js';

const RARITY_NAME = { common: 'Common', rare: 'Rare', legendary: 'Legendary' };
export const stars = (n) => '★'.repeat(n) + '☆'.repeat(MAX_STARS - n);

// take() -> loot from openChest(), or null if there is no chest left.
// onReveal(loot) runs when the lid comes off.
export function chestBox({ take, onReveal }) {
  let busy = false;
  const button = el('button', {
    type: 'button', class: 'chest', 'aria-label': 'Open the chest',
    onclick: () => {
      if (busy) return;
      const loot = take();
      if (!loot) return;
      busy = true;
      button.classList.add('shaking');
      sound.shake();
      setTimeout(() => {
        const panel = lootPanel(loot);
        box.replaceChildren(panel);
        sound.open(loot.pal.rarity);
        if (box.isConnected) burst(centerOf(panel.querySelector('.loot-pal')), { count: loot.pal.rarity === 'common' ? 18 : 34, spread: loot.pal.rarity === 'legendary' ? 230 : 160 });
        onReveal(loot);
      }, 950);
    },
  }, el('span', { class: 'chest-art', 'aria-hidden': 'true' }, '🎁'), el('span', { class: 'chest-tap' }, 'Tap to open'));
  const box = el('div', { class: 'chest-box' }, button);
  return box;
}

export function lootPanel({ pal, xp, isNew, stars: count }) {
  return el('div', { class: `loot ${pal.rarity}`, role: 'status' },
    el('span', { class: 'loot-rarity' }, RARITY_NAME[pal.rarity]),
    el('span', { class: 'loot-pal', 'aria-hidden': 'true' }, pal.emoji),
    el('b', { class: 'loot-name' }, pal.name),
    el('span', { class: 'loot-stars', 'aria-label': `${count} of ${MAX_STARS} stars` }, stars(count)),
    el('p', { class: 'loot-fact' }, pal.fact),
    el('p', { class: 'loot-xp' }, `+${xp} XP`, el('small', {}, isNew ? ' · New to your collection' : ' · You had this one, so it leveled up')));
}
