// Run this after editing data/cards.json. It catches the mistakes that are easy to make by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isMatch } from '../js/match.js';

const { topics, cards, exam } = JSON.parse(readFileSync(new URL('../data/cards.json', import.meta.url), 'utf8'));
const TYPES = ['mcq', 'flashcard', 'fact', 'scenario', 'acronym', 'port'];
const place = new Map(topics.flatMap((t) => t.subtopics.map((s) => [s.id, t.id])));
const each = (check) => cards.forEach((c) => check(c, `card "${c.id}"`));

test('ids are unique and topics exist', () => {
  assert.equal(new Set(cards.map((c) => c.id)).size, cards.length, 'two cards share an id');
  each((c, name) => {
    assert.match(c.id, /^[a-z0-9-]+$/, name);
    assert.ok(!c.id.startsWith('my-'), `${name}: "my-" is reserved for imported cards`);
    assert.equal(place.get(c.subtopic), c.topic, `${name}: unknown topic or subtopic`);
    assert.ok(TYPES.includes(c.type), `${name}: unknown type`);
  });
});

test('every card has the fields its type needs', () => each((c, name) => {
  assert.ok(c.question?.trim(), `${name}: no question`);
  assert.ok(c.explanation?.trim(), `${name}: no explanation`);
  assert.ok(Array.isArray(c.answers), `${name}: answers must be a list`);
  if (c.type === 'fact') return assert.deepEqual([c.answers, c.correct], [[], null], name);
  assert.ok(c.answers.includes(c.correct), `${name}: correct answer is not one of the answers`);
  assert.equal(new Set(c.answers.map((a) => a.toLowerCase())).size, c.answers.length, `${name}: duplicate answers`);
  if (c.type === 'flashcard') assert.equal(c.answers.length, 1, name);
  else assert.equal(c.answers.length, 4, `${name}: needs 4 answers`);
}));

test('cards are short enough for a phone screen', () => each((c, name) => {
  assert.ok(c.question.length <= 165, `${name}: question is ${c.question.length} characters`);
  assert.ok(c.explanation.length <= 150, `${name}: explanation is ${c.explanation.length} characters`);
  c.answers.forEach((a) => assert.ok(a.length <= (c.type === 'flashcard' ? 110 : 75), `${name}: answer too long`));
}));

test('no question appears twice in the same type', () => {
  const seen = new Map();
  each((c, name) => {
    const key = `${c.type}:${c.question.toLowerCase()}`;
    assert.ok(!seen.has(key), `${name} repeats ${seen.get(key)}`);
    seen.set(key, c.id);
  });
});

test('typing the right acronym passes and typing a wrong option fails', () => {
  for (const c of cards.filter((x) => x.type === 'acronym')) {
    for (const a of c.answers) assert.equal(isMatch(a, c), a === c.correct, `card "${c.id}": "${a}"`);
  }
});

test('the bank is big and varied enough', () => {
  assert.ok(cards.length >= 300);
  for (const type of TYPES) assert.ok(cards.filter((c) => c.type === type).length >= 20, `too few ${type} cards`);
  for (const sub of place.keys()) {
    const types = new Set(cards.filter((c) => c.subtopic === sub).map((c) => c.type));
    assert.ok(types.size >= 4, `${sub} has only ${[...types]}`);
  }
});

test('every SY0-801 exam objective has at least three cards', () => {
  assert.equal(exam, 'SY0-801');
  const perDomain = { sp1: 3, sp2: 6, sp3: 4, sp4: 8, sp5: 6 };
  for (const [sub, count] of Object.entries(perDomain)) {
    for (let i = 1; i <= count; i++) {
      const objective = `${sub[2]}.${i}`;
      const n = cards.filter((c) => c.subtopic === sub && c.objective === objective).length;
      assert.ok(n >= 3, `objective ${objective} has ${n}`);
    }
  }
});
