import { el } from './dom.js';
import { GOLDEN_RATE } from './game.js';
import { isMatch } from './match.js';
import { shuffle } from './scheduler.js';

export const TYPE_LABEL = {
  mcq: 'Multiple choice',
  flashcard: 'Flashcard',
  fact: 'Quick fact',
  scenario: 'Scenario',
  acronym: 'Acronym drill',
  port: 'Ports & protocols',
};

const AHEAD = 2; // cards chosen before you reach them
const NEAR = 2;  // cards either side of you that stay rendered

// Infinite feed. Every card is a full-height <section>; sections far from the
// current one are emptied, so memory stays flat however long you scroll.
export class Feed {
  // hooks: next(pos) -> {card, repeat, focus} | null, onView(item), placeName(card), acronymMode(),
  //        onAnswer(item, correct) -> {xp, praise, ...} shown on the card, onFeedback(item, node),
  //        onFlip(), special(item) -> content for a reward card
  constructor(root, hooks) {
    this.root = root;
    this.hooks = hooks;
    this.items = [];
    this.index = 0;
    this.observer = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) this.arrive(Number(e.target.dataset.i));
    }, { root, threshold: 0.6 });
  }

  get current() { return this.items[this.index]; }
  get tailPos() { return this.items.length ? this.items.at(-1).pos : this.startPos - 1; }

  start(pos) {
    this.observer.disconnect();
    this.root.replaceChildren();
    this.items = [];
    this.index = 0;
    this.startPos = pos;
    this.fill();
    this.root.scrollTop = 0;
    if (!this.items.length) this.root.append(this.emptyState());
  }

  fill() {
    while (this.items.length <= this.index + AHEAD) {
      const pos = this.tailPos + 1;
      const pick = this.hooks.next(pos);
      if (!pick) return;
      const { card } = pick;
      const item = {
        pos, card, repeat: pick.repeat, focus: pick.focus,
        golden: card.type !== 'fact' && !pick.repeat && !pick.focus && Math.random() < GOLDEN_RATE,
        order: shuffle(card.answers),
        done: false, choice: null, correct: null, flipped: false, viewed: false,
        typing: card.type === 'acronym' && (card.answers.length < 2 || this.hooks.acronymMode() === 'type'
          || (this.hooks.acronymMode() === 'mix' && Math.random() < 0.5)),
      };
      item.el = el('section', { class: 'card', 'data-type': card.type, 'data-i': this.items.length });
      this.items.push(item);
      this.root.append(item.el);
      this.observer.observe(item.el);
      this.render(item);
    }
  }

  // Slip a reward card in right after the current one. It shares that card's
  // position number, so missed cards still come back exactly when planned.
  insertNext(kind) {
    if (!this.items.length) return;
    let at = this.index + 1;
    while (this.items[at]?.kind) at++;
    const before = this.items[at - 1];
    const item = { kind, pos: before.pos, viewed: false, el: el('section', { class: 'card', 'data-type': kind }) };
    this.items.splice(at, 0, item);
    before.el.after(item.el);
    this.items.forEach((it, n) => { it.el.dataset.i = n; });
    this.observer.observe(item.el);
    this.render(item);
  }

  arrive(i) {
    if (!this.items[i]) return;
    this.index = i;
    const item = this.items[i];
    if (!item.viewed) {
      item.viewed = true;
      if (item.card) this.hooks.onView(item);
    }
    this.fill();
    this.items.forEach((it, n) => {
      const near = Math.abs(n - i) <= NEAR;
      if (near && !it.el.firstChild) this.render(it);
      else if (!near && it.el.firstChild) it.el.replaceChildren();
    });
  }

  go(step) {
    const target = this.items[this.index + step];
    if (!target) return;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    target.el.scrollIntoView({ behavior: calm ? 'auto' : 'smooth' });
  }

  // Called when the Feed tab is shown again: layout may have changed while hidden.
  show() {
    this.current?.el.scrollIntoView();
    for (const it of this.items) {
      if (!it.el.firstChild) continue;
      if (it.kind) this.render(it); // a chest may have been opened on the Rewards tab
      else this.fit(it);
    }
  }

  // ---------- answering ----------
  choose(item, answer) {
    this.finish(item, answer, answer === item.card.correct);
  }

  finish(item, choice, correct) {
    if (item.done) return;
    Object.assign(item, { done: true, choice, correct });
    item.reward = this.hooks.onAnswer(item, correct);
    this.render(item);
    item.el.classList.add(correct ? 'flash-right' : 'flash-wrong');
    setTimeout(() => item.el.classList.remove('flash-right', 'flash-wrong'), 600);
    item.el.querySelector('.result, .graded')?.focus({ preventScroll: true });
    this.hooks.onFeedback(item, item.el.querySelector('.option.right, .graded, .result'));
  }

  flip(item) {
    item.flipped = !item.flipped;
    this.hooks.onFlip();
    const flip = item.el.querySelector('.flip');
    flip.classList.toggle('is-flipped', item.flipped);
    flip.querySelector('.front').setAttribute('aria-hidden', item.flipped);
    flip.querySelector('.back').setAttribute('aria-hidden', !item.flipped);
    item.el.querySelector('.grade')?.classList.remove('waiting');
  }

  // Keyboard: 1-6 picks an option, space flips.
  key(k) {
    const item = this.current;
    if (!item?.card) return;
    if (item.card.type === 'flashcard' && k === ' ') this.flip(item);
    else if (/^[1-6]$/.test(k)) item.el.querySelectorAll('.option')[k - 1]?.click();
  }

  // ---------- rendering (always from item state) ----------
  render(item) {
    const { card } = item;
    if (item.kind) {
      item.el.replaceChildren(el('div', { class: 'card-inner special' }, this.hooks.special(item)));
      return this.fit(item);
    }
    item.el.classList.toggle('golden', item.golden);
    const body = card.type === 'flashcard' ? this.flashcard(item)
      : card.type === 'fact' ? this.fact(item)
      : card.type === 'acronym' && item.typing ? this.typedAcronym(item)
      : this.choice(item);
    item.el.replaceChildren(el('div', { class: `card-inner${item.typing ? ' typed' : ''}` },
      el('div', { class: 'card-meta' },
        el('span', { class: 'chip' }, TYPE_LABEL[card.type]),
        el('span', { class: 'where' }, this.hooks.placeName(card)),
        item.golden ? el('span', { class: 'tag gold' }, '✨ Up to 5× XP')
          : item.focus ? el('span', { class: 'tag' }, '🎯 From your test')
          : item.repeat && el('span', { class: 'tag' }, '↻ Again')),
      body));
    this.fit(item);
  }

  ask(card) {
    if (card.type === 'acronym') {
      return el('div', { class: 'ask' },
        el('p', { class: `big-acronym${card.question.length > 5 ? ' long' : ''}` }, card.question),
        el('p', { class: 'prompt' }, 'What does it stand for?'));
    }
    return el('div', { class: 'ask' }, el('h2', { class: 'question' }, card.question));
  }

  choice(item) {
    const { card } = item;
    const short = item.order.every((a) => a.length <= 9);
    return [
      this.ask(card),
      el('div', { class: `options${short ? ' short' : ''}`, role: 'group', 'aria-label': 'Answers' },
        item.order.map((answer) => {
          const state = !item.done ? '' : answer === card.correct ? 'right' : answer === item.choice ? 'wrong' : 'dim';
          const mark = state === 'right' ? '✓' : state === 'wrong' ? '✕' : null;
          return el('button', { type: 'button', class: `option ${state}`, disabled: item.done, onclick: () => this.choose(item, answer) },
            answer, mark && el('span', { class: 'mark' }, mark));
        })),
      this.result(item, card.type === 'acronym' && el('button', {
        type: 'button', class: 'link-btn',
        onclick: () => { item.typing = true; this.render(item); item.el.querySelector('input').focus(); },
      }, 'Type it instead')),
    ];
  }

  typedAcronym(item) {
    const { card } = item;
    if (item.done) return [this.ask(card), this.result(item)];
    const input = el('input', {
      type: 'text', 'aria-label': `What does ${card.question} stand for?`, placeholder: 'Type the full name',
      autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'done',
    });
    const submit = (e) => {
      e.preventDefault();
      const typed = input.value.trim();
      if (!typed) return input.focus();
      input.blur();
      this.finish(item, typed, isMatch(typed, card));
    };
    return [
      this.ask(card),
      el('form', { class: 'type-form', onsubmit: submit }, input, el('button', { class: 'btn', type: 'submit' }, 'Check')),
      card.answers.length > 1 && el('button', { type: 'button', class: 'link-btn', onclick: () => { item.typing = false; this.render(item); } }, 'Show choices'),
    ];
  }

  result(item, before) {
    const { card } = item;
    if (!item.done) return el('div', { class: 'result' }, before, !before && el('p', { class: 'hint' }, 'Swipe up to skip'));
    return el('div', { class: 'result', role: 'status', tabindex: '-1' },
      this.verdict(item),
      item.typing && !item.correct && el('p', { class: 'explain' }, `You typed “${item.choice}”.`),
      item.typing && el('p', { class: 'explain' }, el('b', {}, card.correct)),
      card.explanation && el('p', { class: 'explain' }, card.explanation),
      el('p', { class: 'hint' }, 'Swipe up for the next one'));
  }

  verdict({ correct, reward }) {
    return el('p', { class: `verdict ${correct ? 'right' : 'wrong'}` },
      el('span', {}, reward.praise),
      el('span', { class: 'xp' }, `+${reward.xp} XP`, reward.mult > 1 && ` ✨×${reward.mult}`, reward.lucky > 0 && ' 🍀'));
  }

  flashcard(item) {
    const { card } = item;
    return [
      el('button', { type: 'button', class: `flip${item.flipped ? ' is-flipped' : ''}`, onclick: () => this.flip(item) },
        el('span', { class: 'flip-body' },
          el('span', { class: 'face front', 'aria-hidden': String(item.flipped) },
            el('span', { class: 'question' }, card.question),
            el('span', { class: 'flip-hint' }, 'Tap to flip')),
          el('span', { class: 'face back', 'aria-hidden': String(!item.flipped) },
            el('span', { class: 'answer' }, card.correct),
            card.explanation && el('span', { class: 'explain' }, card.explanation)))),
      item.done
        ? el('div', { class: 'graded', role: 'status', tabindex: '-1' },
            this.verdict(item),
            el('p', { class: 'hint' }, 'Swipe up for the next one'))
        : el('div', { class: `grade${item.flipped ? '' : ' waiting'}` },
            el('button', { type: 'button', class: 'btn again', onclick: () => this.finish(item, 'again', false) }, 'Again'),
            el('button', { type: 'button', class: 'btn gotit', onclick: () => this.finish(item, 'got it', true) }, 'Got it')),
    ];
  }

  fact({ card }) {
    return [
      el('div', { class: 'ask' },
        el('h2', { class: 'question' }, card.question),
        el('p', { class: 'fact-body' }, card.explanation)),
      el('p', { class: 'hint' }, 'Swipe up for the next one'),
    ];
  }

  // Step the type size down only if this card would not fit this screen.
  fit(item) {
    const { classList } = item.el;
    classList.remove('tight', 'tighter');
    const over = () => [...item.el.querySelectorAll('.card-inner, .face')].some((n) => n.scrollHeight > n.clientHeight + 1);
    for (const step of ['tight', 'tighter']) {
      if (!over()) return;
      classList.add(step);
    }
  }

  emptyState() {
    return el('div', { class: 'empty' },
      el('h2', {}, 'No topics are on'),
      el('p', { class: 'prompt' }, 'Turn on at least one topic to fill your feed.'),
      el('a', { class: 'btn', href: '#topics' }, 'Choose topics'));
  }
}
