// Turns pasted JSON, CSV or tab-separated text into cards.
// Bad rows are reported and skipped; good rows still import.

const TYPES = {
  mcq: 'mcq', 'multiple choice': 'mcq', mc: 'mcq',
  flashcard: 'flashcard', flash: 'flashcard', 'flash card': 'flashcard',
  fact: 'fact', 'quick fact': 'fact', tip: 'fact',
  scenario: 'scenario', 'scenario question': 'scenario',
  acronym: 'acronym', 'acronym drill': 'acronym',
  port: 'port', protocol: 'port', 'port protocol': 'port',
};

const FIELDS = {
  question: ['question', 'front', 'term', 'prompt'],
  answers: ['answers', 'options', 'choices'],
  correct: ['correct', 'correct answer', 'answer', 'back', 'definition'],
  explanation: ['explanation', 'explain', 'why', 'notes', 'note'],
  topic: ['topic', 'deck', 'category', 'domain', 'subtopic'],
  type: ['type'],
  accept: ['accept'],
};

export function parseImport(text) {
  const src = text.trim().replace(/^﻿/, '');
  if (!src) return { cards: [], errors: ['Paste some cards first.'] };
  let rows;
  if (/^[[{]/.test(src)) {
    try {
      const data = JSON.parse(src);
      rows = Array.isArray(data) ? data : Array.isArray(data.cards) ? data.cards : [data];
    } catch (e) {
      return { cards: [], errors: [`That JSON has a mistake in it: ${e.message}`] };
    }
  } else {
    rows = fromTable(parseDelimited(src));
    if (typeof rows === 'string') return { cards: [], errors: [rows] };
  }

  const cards = new Map();
  const errors = [];
  rows.forEach((row, i) => {
    try {
      const card = toCard(row);
      cards.set(card.id, card);
    } catch (e) {
      errors.push(`Card ${i + 1}: ${e.message}`);
    }
  });
  return { cards: [...cards.values()], errors };
}

// RFC 4180 style: quoted cells may hold delimiters, newlines and doubled quotes.
export function parseDelimited(src) {
  const firstLine = src.split(/\r?\n/, 1)[0];
  const delim = firstLine.includes('\t') ? '\t' : ',';
  const rows = [];
  let row = [], cell = '', quoted = false;
  const endCell = () => { row.push(cell.trim()); cell = ''; };
  const endRow = () => { endCell(); if (row.some(Boolean)) rows.push(row); row = []; };
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && !cell.trim()) { cell = ''; quoted = true; }
    else if (ch === delim) endCell();
    else if (ch === '\n') endRow();
    else if (ch !== '\r') cell += ch;
  }
  endRow();
  return rows;
}

function fromTable(rows) {
  const head = rows[0].map((h) => h.toLowerCase());
  if (head.some((h) => FIELDS.question.includes(h))) {
    return rows.slice(1).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
  }
  if (Math.max(...rows.map((r) => r.length)) > 3) {
    return 'Add a header row first, like: topic,type,question,answers,correct,explanation';
  }
  return rows.map(([question, correct, explanation]) => ({ question, correct, explanation }));
}

const text = (v) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');
const list = (v) => [...new Set((Array.isArray(v) ? v : text(v).split('|')).map(text).filter(Boolean))];

function toCard(row) {
  if (!row || typeof row !== 'object') throw new Error('not a card');
  const byName = Object.fromEntries(Object.entries(row).map(([k, v]) => [k.toLowerCase().trim(), v]));
  const field = (name) => FIELDS[name].map((alias) => byName[alias]).find((v) => v != null && v !== '');

  const question = text(field('question'));
  if (!question) throw new Error('no question');
  let answers = list(field('answers'));
  let correct = text(field('correct'));
  let explanation = text(field('explanation'));
  const named = text(field('type')).toLowerCase().replace(/[^a-z]+/g, ' ').trim();
  if (named && !TYPES[named]) throw new Error(`unknown type “${named}”`);
  const type = TYPES[named] ?? (answers.length > 1 ? 'mcq' : correct || answers.length ? 'flashcard' : 'fact');

  if (type === 'fact') {
    explanation ||= correct || answers[0] || '';
    if (!explanation) throw new Error('a fact needs its text in “explanation”');
    answers = [];
    correct = null;
  } else {
    if (!correct && answers.length === 1) [correct] = answers;
    if (!correct) throw new Error('no correct answer');
    if (type === 'flashcard' || (type === 'acronym' && answers.length < 2)) answers = [correct];
    else if (answers.length < 2) throw new Error('needs at least 2 answers, separated by |');
    else if (answers.length > 6) throw new Error('has more than 6 answers');
    const match = answers.find((a) => a === correct)
      ?? answers.find((a) => a.toLowerCase() === correct.toLowerCase())
      ?? (/^[a-f]$/i.test(correct) ? answers[correct.toLowerCase().charCodeAt(0) - 97] : undefined);
    if (!match) throw new Error(`correct answer “${correct}” is not one of the answers`);
    correct = match;
  }

  const topic = text(field('topic')) || 'Imported';
  const accept = list(field('accept'));
  return {
    id: `my-${hash([topic, type, question].join('\n'))}`,
    topic: 'custom', subtopic: `my:${topic}`, type, question, answers, correct, explanation,
    ...(accept.length ? { accept } : {}),
  };
}

// Same card text gives the same id, so pasting a deck again updates it.
function hash(str) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (const ch of str) {
    const c = ch.codePointAt(0);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}
