import { celebrate } from './celebrate.js';
import { activeCards, loadDeck, placeName } from './deck.js';
import { el, toast } from './dom.js';
import { Feed } from './feed.js';
import { newStat, pickNext, recordAnswer, recordView, reservedSlots, returnSlot } from './scheduler.js';
import { custom, progress, saveProgress, settings } from './store.js';
import { goalMetToday, localDay, reachGoal, settle } from './streak.js';
import { renderSettings } from './views/settings.js';
import { renderStats } from './views/stats.js';
import { renderTopics } from './views/topics.js';

const view = (name) => document.getElementById(`view-${name}`);
const statOf = (card) => (progress.cards[card.id] ??= newStat());

// ---------- streak and daily goal ----------
function drawHeader() {
  const today = localDay();
  const count = progress.days[today] ?? 0;
  const { current } = progress.streak;
  const streak = document.getElementById('streak');
  streak.querySelector('b').textContent = current;
  streak.classList.toggle('lit', goalMetToday(progress.streak, today));
  streak.setAttribute('aria-label', `${current} day streak`);
  const ring = document.getElementById('today');
  ring.querySelector('.today-text').textContent = `${count}/${settings.goal}`;
  ring.querySelector('.ring-fill').style.strokeDasharray = `${Math.min(100, (count / settings.goal) * 100)} 100`;
  ring.classList.toggle('zero', count === 0);
  ring.classList.toggle('met', count >= settings.goal);
  ring.setAttribute('aria-label', `${count} of ${settings.goal} cards answered today`);
}

// The date can change while the app is open or asleep, so this runs often.
function syncDay() {
  const { frozen, lost } = settle(progress.streak, localDay());
  if (frozen) toast(`❄️ ${frozen === 1 ? 'A streak freeze' : `${frozen} streak freezes`} saved your ${progress.streak.current}-day streak.`, 5000);
  if (lost) toast(`Your ${lost}-day streak ended. A new one starts today.`, 5000);
  if (frozen || lost) saveProgress();
  drawHeader();
}

function checkGoal() {
  const today = localDay();
  if ((progress.days[today] ?? 0) < settings.goal) return;
  const reached = reachGoal(progress.streak, today);
  if (!reached) return;
  progress.met = [...progress.met, today].slice(-60);
  setTimeout(() => celebrate(reached), 450); // let the answer feedback land first
}

// ---------- feed ----------
let pool = [];
let poolKey = null;
let recent = []; // cards placed in the feed, newest last

const feed = new Feed(view('feed'), {
  next: (pos) => {
    const pick = pickNext({ pool, stats: progress.cards, pos, recent });
    if (pick) recent = [...recent, pick.card].slice(-20);
    return pick;
  },
  onView: ({ card, pos }) => {
    syncDay();
    recordView(statOf(card), { isFact: card.type === 'fact', now: Date.now() });
    progress.pos = Math.max(progress.pos, pos);
    progress.recent = [...progress.recent, { id: card.id, type: card.type, subtopic: card.subtopic }].slice(-12);
    saveProgress();
  },
  onAnswer: ({ card, pos }, correct) => {
    syncDay();
    const today = localDay();
    const slot = correct ? null : returnSlot({ pos, tail: feed.tailPos, type: card.type, reserved: reservedSlots(pool, progress.cards) });
    recordAnswer(statOf(card), { correct, now: Date.now(), slot });
    progress.totals.answered++;
    if (correct) progress.totals.correct++;
    progress.days[today] = (progress.days[today] ?? 0) + 1;
    if (settings.vibrate) navigator.vibrate?.(correct ? 14 : [30, 50, 30]);
    checkGoal();
    saveProgress();
    drawHeader();
  },
  placeName,
  acronymMode: () => settings.acronyms,
});

// Rebuild the feed only if what it draws from has changed.
function showFeed() {
  const key = JSON.stringify([settings.off, settings.acronyms, custom.cards]);
  if (key === poolKey) return feed.show();
  poolKey = key;
  pool = activeCards();
  recent = [...progress.recent];
  feed.start(progress.pos + 1);
}

// ---------- tabs ----------
const pages = {
  topics: renderTopics,
  stats: renderStats,
  settings: (root) => renderSettings(root, {
    onGoalChange: () => { checkGoal(); saveProgress(); drawHeader(); },
    onThemeChange: applyTheme,
    onReset: () => { poolKey = null; drawHeader(); },
  }),
};

function applyTheme() {
  document.documentElement.dataset.theme = settings.theme;
  document.querySelector('meta[name="theme-color"]').content = settings.theme === 'light' ? '#f4f5f8' : '#0d1016';
}

function route() {
  // Settings lives at #options because claude.ai, which hosts a copy, reserves #settings.
  const tab = { '#topics': 'topics', '#stats': 'stats', '#options': 'settings' }[location.hash] ?? 'feed';
  for (const name of ['feed', 'topics', 'stats', 'settings']) view(name).hidden = name !== tab;
  for (const a of document.querySelectorAll('.tabs a')) {
    if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  syncDay();
  if (tab === 'feed') return showFeed();
  pages[tab](view(tab));
  view(tab).scrollTop = 0;
}

document.addEventListener('keydown', (e) => {
  if (view('feed').hidden || e.target.matches('input, textarea')) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); feed.go(e.key === 'ArrowDown' ? 1 : -1); }
  else if (e.key !== ' ' || !e.target.matches('button, a')) feed.key(e.key);
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) syncDay(); });

// Some hosts block service workers, and there even reading navigator.serviceWorker can throw.
try {
  navigator.serviceWorker?.register('sw.js').catch((err) => console.warn('Offline mode is unavailable:', err));
} catch (err) {
  console.warn('Offline mode is unavailable:', err);
}
// Once installed, ask the browser not to clear our data when space runs low.
if (matchMedia('(display-mode: standalone)').matches) navigator.storage?.persist?.();

applyTheme();
try {
  await loadDeck();
  addEventListener('hashchange', route);
  route();
} catch (err) {
  console.error(err);
  view('feed').replaceChildren(el('div', { class: 'empty' },
    el('h2', {}, 'Cards did not load'),
    el('p', { class: 'prompt' }, 'Check that data/cards.json is there and is valid JSON, then reload.')));
}
