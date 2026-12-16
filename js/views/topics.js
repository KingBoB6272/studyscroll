import { el, toast, confirmButton } from '../dom.js';
import { activeCards, allTopics, examCode } from '../deck.js';
import { parseImport } from '../import.js';
import { custom, progress, saveCustom, saveProgress, saveSettings, settings } from '../store.js';

const EXAMPLE = `topic,type,question,answers,correct,explanation
Linux,mcq,Which command changes file permissions?,chmod|chown|ls|pwd,chmod,chmod sets read/write/execute bits.
Linux,flashcard,What does sudo do?,,Runs a command as another user (root by default),
Linux,fact,Quick tip,,,Ctrl+R searches your shell history.`;

let draft = '';
let report = null;

export function renderTopics(root) {
  const off = new Set(settings.off);
  const setOff = (ids, isOff) => {
    ids.forEach((id) => (isOff ? off.add(id) : off.delete(id)));
    settings.off = [...off];
    saveSettings();
    draw();
  };
  const draw = () => {
    const scroll = root.scrollTop;
    const active = document.activeElement?.dataset.key;
    const total = activeCards().length;
    root.replaceChildren(
      el('h1', {}, 'Topics'),
      el('p', { class: 'lead' }, total
        ? `${total} cards in your feed. Only topics that are on show up.`
        : 'Everything is off, so your feed is empty.'),
      ...allTopics().map((t) => group(t, off, setOff, draw)),
      importBox(draw),
    );
    root.scrollTop = scroll;
    if (active) root.querySelector(`[data-key="${CSS.escape(active)}"]`)?.focus({ preventScroll: true });
  };
  draw();
}

function group(topic, off, setOff, draw) {
  const ids = topic.subtopics.map((s) => s.id);
  const allOn = ids.every((id) => !off.has(id));
  return el('section', { class: 'panel' },
    el('div', { class: 'panel-head' },
      el('h2', {}, topic.id === 'secplus' ? `${topic.name} ${examCode()}` : topic.name),
      el('button', { type: 'button', class: 'text-btn', 'data-key': `all-${topic.id}`, onclick: () => setOff(ids, allOn) }, allOn ? 'All off' : 'All on')),
    topic.subtopics.map((s) => el('div', { class: 'row-wrap' },
      el('button', {
        type: 'button', class: 'row switch-row', role: 'switch', 'data-key': s.id,
        'aria-checked': String(!off.has(s.id)), onclick: () => setOff([s.id], !off.has(s.id)),
      },
      el('span', { class: 'row-text' }, s.name, el('small', {}, [`${s.count} cards`, s.weight && `${s.weight}% of exam`].filter(Boolean).join(' · '))),
      el('span', { class: 'switch', 'aria-hidden': 'true' })),
      topic.id === 'custom' && confirmButton('Delete', 'Sure?', 'text-btn danger', () => removeDeck(s.id, draw)))));
}

function removeDeck(subtopic, draw) {
  for (const c of custom.cards) if (c.subtopic === subtopic) delete progress.cards[c.id];
  custom.cards = custom.cards.filter((c) => c.subtopic !== subtopic);
  settings.off = settings.off.filter((id) => id !== subtopic);
  saveCustom(); saveProgress(); saveSettings();
  toast(`Deleted “${subtopic.slice(3)}”`);
  draw();
}

function importBox(draw) {
  const area = el('textarea', {
    id: 'import', rows: '7', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off',
    placeholder: 'question,answer\nWhat does a hub do?,Repeats every frame out of every port',
    oninput: () => { draft = area.value; },
  });
  area.value = draft;
  const run = () => {
    const { cards, errors } = parseImport(area.value);
    const before = new Set(custom.cards.map((c) => c.id));
    const merged = new Map(custom.cards.map((c) => [c.id, c]));
    cards.forEach((c) => merged.set(c.id, c));
    const previous = custom.cards;
    custom.cards = [...merged.values()];
    if (cards.length && !saveCustom()) { custom.cards = previous; return; }
    const added = cards.filter((c) => !before.has(c.id)).length;
    const updated = cards.length - added;
    report = { errors, text: cards.length ? [added && `Added ${added}`, updated && `Updated ${updated}`].filter(Boolean).join(', ') : 'Nothing imported' };
    if (cards.length && !errors.length) draft = '';
    draw();
    document.querySelector('.report').scrollIntoView({ block: 'center' });
  };
  return el('section', { class: 'panel' },
    el('div', { class: 'panel-head' }, el('h2', {}, 'Add your own cards')),
    el('div', { class: 'pad' },
      el('label', { for: 'import' }, 'Paste JSON, CSV, or two columns from a spreadsheet'),
      area,
      el('div', { class: 'btn-row' },
        el('button', { type: 'button', class: 'btn', onclick: run }, 'Import cards'),
        el('button', { type: 'button', class: 'btn quiet', onclick: () => { area.value = draft = EXAMPLE; area.focus(); } }, 'Show example')),
      el('div', { role: 'status' }, report && [
        el('p', { class: 'report' }, report.text),
        report.errors.length > 0 && el('ul', { class: 'errors' }, report.errors.slice(0, 8).map((e) => el('li', {}, e)),
          report.errors.length > 8 && el('li', {}, `…and ${report.errors.length - 8} more`)),
      ])));
}
