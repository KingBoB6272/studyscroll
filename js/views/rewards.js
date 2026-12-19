import { chestBox, stars } from '../chest.js';
import { allCards } from '../deck.js';
import { el } from '../dom.js';
import { clockText, MOCK_MINUTES, MOCK_MS, MOCK_PASS, MOCK_SIZE, scaledScore } from '../exam.js';
import { FOCUS_DAYS } from '../scheduler.js';
import { levelFor, questText, QUEST_XP, rankFor, SKINS } from '../game.js';
import { PALS } from '../pals.js';
import { progress, saveSettings, settings } from '../store.js';
import { daysToTest, localDay, TEST_EVERY } from '../streak.js';

let picked = null; // the collection entry being looked at

// hooks: take() and onReveal(loot) for chests, onSkin()
export function renderRewards(root, hooks) {
  const draw = () => {
    const scroll = root.scrollTop;
    const { level, into, need } = levelFor(progress.xp);
    root.replaceChildren(
      el('h1', {}, 'Rewards'),
      el('section', { class: 'panel hero' },
        el('div', { class: 'hero-level' }, el('small', {}, 'Level'), el('b', {}, String(level))),
        el('div', { class: 'hero-text' },
          el('h2', {}, rankFor(level)),
          bar(into / need),
          el('p', {}, `${need - into} XP to level ${level + 1}`))),
      chests(hooks, draw),
      mockPanel(),
      testPanel(),
      quests(),
      collection(draw),
      skins(level, hooks, draw),
    );
    root.scrollTop = scroll;
  };
  picked = null;
  draw();
}

const bar = (share) => el('div', { class: 'bar', 'aria-hidden': 'true' }, el('span', { style: `transform:scaleX(${Math.min(1, share)})` }));
const head = (title, note) => el('div', { class: 'panel-head' }, el('h2', {}, title), note && el('span', { class: 'note' }, note));

function chests(hooks, draw) {
  const toOpen = () => (progress.chests ? `${progress.chests} to open` : '');
  const title = head('Chests', toOpen());
  if (!progress.chests) return el('section', { class: 'panel' }, title,
    el('div', { class: 'pad' }, el('p', { class: 'note' }, 'You earn one for reaching your daily goal, finishing all three quests, or gaining a level.')));
  const body = el('div', { class: 'pad' });
  body.append(chestBox({
    take: hooks.take,
    onReveal: (loot) => {
      hooks.onReveal(loot);
      title.querySelector('.note').textContent = toOpen();
      body.append(el('button', { type: 'button', class: 'btn', onclick: draw }, progress.chests ? 'Open the next one' : 'Nice'));
    },
  }));
  return el('section', { class: 'panel' }, title, body);
}

function mockPanel() {
  const { current, day, history } = progress.mock;
  const doneToday = !current && day === localDay();
  return el('section', { class: `panel${current ? ' ready' : ''}` },
    head('Mock exam', history.length > 0 && `Pass: ${MOCK_PASS}`),
    el('div', { class: 'pad' },
      current
        ? [el('p', {}, `Paused with ${clockText(MOCK_MS - current.used)} left. You’ve answered ${current.questions.filter((q) => q.pick !== null).length} of ${current.questions.length}.`),
          el('a', { class: 'btn', href: '#mock' }, 'Carry on')]
        : doneToday
          ? [el('p', { class: 'note' }, 'Done for today. You can start a new one tomorrow.'),
            history.length > 0 && el('a', { class: 'btn quiet', href: '#mock' }, 'See your result')]
          : [el('p', {}, `${MOCK_SIZE} questions in ${MOCK_MINUTES} minutes, like the real thing. Pause any time and the clock stops. One a day.`),
            el('a', { class: 'btn', href: '#mock' }, 'Take a mock exam')],
      history.length > 0 && el('div', { class: 'scores' }, history.slice(0, 6).map((h) => {
        const score = scaledScore(h);
        return el('div', { class: 'meter-row' },
          el('div', { class: 'meter-text' }, el('span', {}, shortDate(h.day)), el('b', {}, `${score >= MOCK_PASS ? '✓ ' : ''}${score}`)),
          bar((score - 100) / 800));
      }))));
}

function testPanel() {
  const { ready, current, history } = progress.tests;
  const left = daysToTest(progress.streak);
  const done = TEST_EVERY - left;
  // Cards from tests you are still working on.
  const known = new Set(allCards().map((c) => c.id));
  const working = Object.entries(progress.cards).filter(([id, s]) => s.focus && known.has(id)).length;
  return el('section', { class: `panel${ready ? ' ready' : ''}` },
    head('Practice test'),
    el('div', { class: 'pad' },
      ready
        ? [el('p', {}, current ? `You’re on question ${current.at + 1} of ${current.questions.length}.` : 'You earned it! See how much of what you’ve studied has stuck.'),
          el('a', { class: 'btn', href: '#test' }, current ? 'Carry on' : 'Take the test')]
        : [el('p', { class: 'note' }, `Unlocks every ${TEST_EVERY} days of streak. ${left} ${left === 1 ? 'day' : 'days'} to go.`),
          el('div', { class: 'steps', 'aria-hidden': 'true' }, Array.from({ length: TEST_EVERY }, (_, i) => el('i', { class: i < done ? 'on' : '' })))],
      working > 0 && el('p', { class: 'note' }, `🎯 ${working} missed ${working === 1 ? 'question is' : 'questions are'} in your feed. Get each one right on ${FOCUS_DAYS} different days to lock it in.`),
      history.length > 0 && el('div', { class: 'scores' },
        history.slice(0, 6).map((h) => {
          const pct = Math.round((h.right / h.total) * 100);
          return el('div', { class: 'meter-row' },
            el('div', { class: 'meter-text' }, el('span', {}, shortDate(h.day)), el('b', {}, `${pct}%`)),
            bar(pct / 100));
        }),
        !ready && el('a', { class: 'text-link', href: '#test' }, 'See your last result'))));
}

export const shortDate = (day) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

function quests() {
  const { list } = progress.quests;
  if (!list.length) return el('section', { class: 'panel' }, head('Today’s quests'), el('div', { class: 'pad' }, el('p', { class: 'note' }, 'Turn on some topics and new quests arrive tomorrow.')));
  return el('section', { class: 'panel' },
    head('Today’s quests', `+${QUEST_XP} XP each`),
    el('div', { class: 'pad' },
      list.map((q) => el('div', { class: `quest${q.have >= q.goal ? ' done' : ''}` },
        el('div', { class: 'meter-text' }, el('span', {}, questText(q.id)), el('b', {}, q.have >= q.goal ? '✓ Done' : `${q.have}/${q.goal}`)),
        bar(q.have / q.goal))),
      el('p', { class: 'note' }, 'Finish all three for a chest.')));
}

function collection(draw) {
  const owned = PALS.filter((p) => progress.pals[p.id]).length;
  const pal = PALS.find((p) => p.id === picked);
  return el('section', { class: 'panel' },
    head('Cyberdex', `${owned} of ${PALS.length}`),
    el('div', { class: 'pad' },
      pal ? el('div', { class: `pal-detail ${pal.rarity}`, role: 'status' },
        el('span', { class: 'pal-big', 'aria-hidden': 'true' }, pal.emoji),
        el('p', {}, el('b', {}, pal.name), ` ${stars(progress.pals[pal.id])}`, el('br'), pal.fact))
        : el('p', { class: 'note' }, owned ? 'Tap one to see what it is.' : `Chests hold critters, gadgets and villains. Collect all ${PALS.length}.`),
      el('div', { class: 'dex' }, PALS.map((p) => (progress.pals[p.id]
        ? el('button', {
          type: 'button', class: `dex-cell ${p.rarity}`, 'aria-label': p.name, 'aria-pressed': String(p.id === picked),
          onclick: () => { picked = p.id; draw(); },
        }, p.emoji)
        : el('span', { class: 'dex-cell empty-cell', role: 'img', 'aria-label': 'Not found yet' }, '?'))))));
}

function skins(level, hooks, draw) {
  return el('section', { class: 'panel' },
    head('Card colors'),
    el('div', { class: 'skins' }, SKINS.map((s) => {
      const locked = s.level > level;
      return el('button', {
        type: 'button', class: 'skin', 'data-skin': s.id, disabled: locked, 'aria-pressed': String(settings.skin === s.id),
        onclick: () => { settings.skin = s.id; saveSettings(); hooks.onSkin(); draw(); },
      }, el('span', { class: 'swatch', 'aria-hidden': 'true' }, locked ? '🔒' : ''), s.name, locked && el('small', {}, `Level ${s.level}`));
    })));
}
