import { burst, celebrate, centerOf, pop } from './celebrate.js';
import { chestBox, lootPanel } from './chest.js';
import { activeCards, loadDeck, placeName } from './deck.js';
import { el, toast } from './dom.js';
import { gradeTest } from './exam.js';
import { Feed } from './feed.js';
import { levelFor, openChest, QUEST_XP, questEvent, questText, rankFor, rollQuests, scoreAnswer, SKINS } from './game.js';
import { newStat, pickNext, recordAnswer, recordTestAnswer, recordView, reservedSlots, returnSlot } from './scheduler.js';
import { sound } from './sound.js';
import { custom, progress, saveProgress, settings } from './store.js';
import { goalMetToday, localDay, reachGoal, settle } from './streak.js';
import { pauseMock, renderMock } from './views/mock.js';
import { renderRewards } from './views/rewards.js';
import { renderSettings } from './views/settings.js';
import { renderStats } from './views/stats.js';
import { renderTest } from './views/test.js';
import { renderTopics } from './views/topics.js';

const view = (name) => document.getElementById(`view-${name}`);
const statOf = (card) => (progress.cards[card.id] ??= newStat());
const oneOf = (list) => list[Math.floor(Math.random() * list.length)];

// ---------- top bar ----------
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

  const { level, into, need } = levelFor(progress.xp);
  const bar = document.getElementById('level');
  bar.querySelector('b').textContent = level;
  bar.querySelector('.level-fill').style.transform = `scaleX(${into / need})`;
  bar.setAttribute('aria-label', `Level ${level}, ${into} of ${need} XP. Open rewards`);

  const combo = document.getElementById('combo');
  combo.hidden = progress.combo < 2;
  combo.textContent = `⚡${progress.combo}`;
  document.getElementById('app').dataset.heat = Math.min(3, Math.floor(progress.combo / 3));

  const waiting = progress.chests + (progress.tests.ready ? 1 : 0);
  document.querySelector('[data-tab=rewards]').classList.toggle('has-dot', waiting > 0);
}

// The date can change while the app is open or asleep, so this runs often.
function syncDay() {
  const today = localDay();
  const { frozen, lost } = settle(progress.streak, today);
  if (frozen) toast(`❄️ ${frozen === 1 ? 'A streak freeze' : `${frozen} streak freezes`} saved your ${progress.streak.current}-day streak.`, 5000);
  if (lost) toast(`Fresh start! Your best is ${progress.streak.longest} days, and your level and collection are safe.`, 5000);
  const newDay = progress.quests.day !== today;
  if (newDay) progress.quests = rollQuests({ day: today, pool: activeCards(), stats: progress.cards });
  if (frozen || lost || newDay) saveProgress();
  drawHeader();
}

// ---------- rewards ----------
function addChest() {
  progress.chests++;
  feed.insertNext('chest');
}

// Adds XP at once; a new level is celebrated after `delay`, so it never spoils a reveal.
function award(xp, delay = 0) {
  const before = levelFor(progress.xp).level;
  progress.xp += xp;
  const { level } = levelFor(progress.xp);
  if (level === before) return;
  addChest();
  const skin = SKINS.find((s) => s.level > before && s.level <= level);
  const rank = rankFor(level);
  setTimeout(() => celebrate({
    icon: '🚀', title: `Level ${level}`, play: sound.level,
    lines: [rank !== rankFor(before) ? `New rank: ${rank}` : rank, 'You earned a chest 🎁', skin && `🎨 New card colors: ${skin.name}`],
  }), delay);
}

// By default the celebration lets the answer feedback land first. `quiet` keeps it to one line.
function checkGoal(delay = 450, quiet = false) {
  const today = localDay();
  if ((progress.days[today] ?? 0) < settings.goal) return;
  const reached = reachGoal(progress.streak, today);
  if (!reached) return;
  progress.met = [...progress.met, today].slice(-60);
  addChest();
  if (reached.earnedTest && !progress.tests.ready) {
    progress.tests.ready = true;
    feed.insertNext('test');
  }
  if (quiet) return toast(`🔥 ${reached.current}-day streak. Today’s goal is done, and you earned a chest 🎁`, 4000);
  setTimeout(() => celebrate({
    icon: '🔥', title: `${reached.current}-day streak`, play: sound.level,
    lines: ['Today’s goal is done. Anything more is a bonus.', 'You earned a chest 🎁',
      reached.earnedFreeze && '❄️ You earned a streak freeze', reached.earnedTest && '🧠 Your practice test is ready'],
  }), delay);
}

function takeChest() {
  if (progress.chests < 1) return null;
  progress.chests--;
  const loot = openChest({ pals: progress.pals });
  progress.pals[loot.pal.id] = loot.stars;
  award(loot.xp, 3600); // time to open it and see what it was
  saveProgress();
  return loot;
}

const PRAISE = ['Correct', 'Nailed it', 'Yes', 'Clean', 'Sharp', 'Easy', 'Exactly', 'You know this'];
const HOT = ['On fire', 'Unstoppable', 'Big brain', 'Locked in', 'Too good'];
const praiseFor = (correct, combo, comeback, type) => (!correct ? (type === 'flashcard' ? 'Coming back soon' : 'Not quite') : comeback ? 'You got it back' : oneOf(combo >= 5 ? HOT : PRAISE));

// ---------- feed ----------
let pool = [];
let poolKey = null;
let recent = []; // cards placed in the feed, newest last

const feed = new Feed(view('feed'), {
  next: (pos) => {
    const pick = pickNext({ pool, stats: progress.cards, pos, recent, today: localDay() });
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
  onAnswer: ({ card, pos, golden }, correct) => {
    syncDay();
    const today = localDay();
    const stat = statOf(card);
    const comeback = correct && stat.box === 1; // missed last time, right this time
    const fresh = stat.right + stat.wrong === 0;
    progress.combo = correct ? progress.combo + 1 : 0;
    progress.bestCombo = Math.max(progress.bestCombo, progress.combo);

    const slot = correct ? null : returnSlot({ pos, tail: feed.tailPos, type: card.type, reserved: reservedSlots(pool, progress.cards) });
    const { locked } = recordAnswer(stat, { correct, now: Date.now(), slot, today });
    progress.totals.answered++;
    if (correct) progress.totals.correct++;
    progress.days[today] = (progress.days[today] ?? 0) + 1;

    const reward = scoreAnswer({ correct, combo: progress.combo, comeback, golden });
    const quests = questEvent(progress.quests, { type: card.type, subtopic: card.subtopic, correct, combo: progress.combo, comeback, fresh });
    if (quests.done.length) toast(`✅ Quest done: ${quests.done.map(questText).join(', ')}. +${quests.done.length * QUEST_XP} XP${quests.all ? ' and a chest 🎁' : ''}`);
    if (quests.all) addChest();
    checkGoal();
    award(reward.xp + quests.done.length * QUEST_XP);
    saveProgress();
    return { ...reward, locked, combo: progress.combo, praise: praiseFor(correct, progress.combo, comeback, card.type) };
  },
  onFeedback: ({ correct, reward }, node) => {
    drawHeader();
    if (settings.vibrate) navigator.vibrate?.(correct ? (reward.mult > 1 ? [14, 40, 14, 40, 30] : 14) : [30, 50, 30]);
    if (!correct) return sound.wrong();
    const at = centerOf(node);
    sound.right(reward.combo);
    burst(at, { count: 12 + Math.min(16, reward.combo * 2), spread: 110 + Math.min(90, reward.combo * 10) });
    const big = reward.mult > 1 ? [`✨ ×${reward.mult}`, 'gold']
      : reward.lucky ? [`🍀 Lucky +${reward.lucky}`, 'gold']
      : reward.locked ? ['🔒 Locked in', 'good']
      : reward.combo >= 3 ? [`⚡ ${reward.combo} in a row`, ''] : null;
    if (big) pop(big[0], { x: at.x, y: at.y - 46 }, big[1]);
    if (reward.mult > 1 || reward.lucky) setTimeout(sound.bonus, 160);
    document.getElementById('level').animate?.([{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 320 });
  },
  onFlip: () => sound.flip(),
  placeName,
  acronymMode: () => settings.acronyms,
  special: (item) => (item.kind === 'test' ? testCard() : chestCard(item)),
});

function chestCard(item) {
  if (item.loot) return [lootPanel(item.loot), el('p', { class: 'hint' }, 'Swipe up to keep going')];
  if (progress.chests < 1) return [el('div', { class: 'ask' }, el('h2', { class: 'question' }, 'You already opened this chest')), el('p', { class: 'hint' }, 'Swipe up to keep going')];
  const title = el('h2', { class: 'special-title' }, 'You earned a chest');
  const hint = el('p', { class: 'hint' }, 'Or swipe up and open it later in Rewards');
  const onReveal = () => { title.remove(); hint.textContent = 'Swipe up to keep going'; drawHeader(); };
  return [title, chestBox({ take: () => (item.loot ??= takeChest()), onReveal }), hint];
}

const testCard = () => [
  el('div', { class: 'ask center' },
    el('span', { class: 'special-icon', 'aria-hidden': 'true' }, '🧠'),
    el('h2', { class: 'question' }, progress.tests.ready ? 'Your practice test is ready' : 'Practice test done'),
    el('p', {}, progress.tests.ready ? 'Find out how much of what you’ve studied has stuck.' : 'Anything you missed comes back over the next few days.')),
  el('a', { class: 'btn', href: '#test' }, progress.tests.ready ? 'Take the test' : 'See your result'),
  el('p', { class: 'hint' }, progress.tests.ready ? 'Or swipe up. It waits for you in Rewards.' : 'Swipe up to keep going')];

// Rebuild the feed only if what it draws from has changed.
function showFeed() {
  const key = JSON.stringify([settings.off, settings.acronyms, custom.cards]);
  if (key === poolKey) return feed.show();
  poolKey = key;
  pool = activeCards();
  recent = [...progress.recent];
  feed.start(progress.pos + 1);
}

// ---------- practice test ----------
// Marks the finished test, schedules the misses for the coming days and returns the result.
function finishTest(cardById) {
  const { tests } = progress;
  const today = localDay();
  syncDay();
  const result = { day: today, ...gradeTest(tests.current, cardById) };
  const missed = new Set(result.missed.map((m) => m.id));
  for (const { id } of tests.current.questions) recordTestAnswer(statOf(cardById.get(id)), { correct: !missed.has(id), now: Date.now(), today });
  progress.totals.answered += result.total;
  progress.totals.correct += result.right;
  progress.days[today] = (progress.days[today] ?? 0) + result.total;
  result.xp = result.right * 10 + 100;
  tests.history = [result, ...tests.history].slice(0, 20);
  tests.current = null;
  tests.ready = false;
  checkGoal(5500); // the score counts up first, then you get a moment to read it
  award(result.xp, 5500);
  saveProgress();
  setTimeout(drawHeader, 2400);
  return result;
}

// ---------- mock exam ----------
// Each question counts toward the day you answered it, since one exam can span several days.
function countMockAnswer() {
  syncDay();
  const today = localDay();
  progress.days[today] = (progress.days[today] ?? 0) + 1;
  checkGoal(0, true); // no big celebration while the clock is running
  drawHeader();
}

function finishMock(cardById) {
  const { mock } = progress;
  const { questions, used } = mock.current;
  const today = localDay();
  syncDay();
  const answered = questions.filter((q) => q.pick !== null);
  const result = { day: today, used, answered: answered.length, ...gradeTest(mock.current, cardById) };
  // Blanks say nothing about what you know, so they don't change a card's schedule.
  for (const { id, pick } of answered) recordTestAnswer(statOf(cardById.get(id)), { correct: pick === cardById.get(id).correct, now: Date.now(), today });
  progress.totals.answered += answered.length;
  progress.totals.correct += result.right;
  result.xp = result.right * 10 + (answered.length === questions.length ? 100 : 0);
  // Only the newest result keeps its list of misses, so saves stay small.
  mock.history = [result, ...mock.history.map((h) => ({ ...h, missed: [] }))].slice(0, 30);
  mock.current = null;
  award(result.xp, 5500);
  saveProgress();
  setTimeout(drawHeader, 2400);
  return result;
}

// ---------- tabs ----------
const pages = {
  rewards: (root) => renderRewards(root, { take: takeChest, onReveal: drawHeader, onSkin: applyTheme }),
  test: (root) => renderTest(root, { finish: finishTest }),
  mock: (root) => renderMock(root, { answered: countMockAnswer, finish: finishMock }),
  topics: renderTopics,
  stats: renderStats,
  settings: (root) => renderSettings(root, {
    onGoalChange: () => { checkGoal(); saveProgress(); drawHeader(); },
    onThemeChange: applyTheme,
    onReset: () => { progress.xp = 0; poolKey = null; applyTheme(); syncDay(); },
  }),
};

function applyTheme() {
  const { dataset } = document.documentElement;
  dataset.theme = settings.theme;
  const { level } = levelFor(progress.xp);
  const skin = SKINS.find((s) => s.id === settings.skin && s.level <= level) ?? SKINS[0];
  dataset.skin = skin.id;
  document.querySelector('meta[name="theme-color"]').content = settings.theme === 'light' ? '#f4f2fb' : '#0b0a14';
}

function route() {
  pauseMock(); // the exam clock never runs anywhere else
  // Settings lives at #options because claude.ai, which hosts a copy, reserves #settings.
  const page = { '#rewards': 'rewards', '#test': 'test', '#mock': 'mock', '#topics': 'topics', '#stats': 'stats', '#options': 'settings' }[location.hash] ?? 'feed';
  for (const name of ['feed', ...Object.keys(pages)]) view(name).hidden = name !== page;
  const tab = page === 'test' || page === 'mock' ? 'rewards' : page;
  for (const a of document.querySelectorAll('.tabs a')) {
    if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  syncDay();
  if (page === 'feed') return showFeed();
  pages[page](view(page));
  view(page).scrollTop = 0;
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

// First run of a version with XP: count what you had already got right.
if (progress.xp === null) {
  progress.xp = progress.totals.correct * 10;
  if (progress.xp) toast(`You start at level ${levelFor(progress.xp).level} for the ${progress.totals.correct} cards you already got right.`, 5000);
  saveProgress();
}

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
