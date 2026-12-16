import test from 'node:test';
import assert from 'node:assert/strict';
import { parseImport } from '../js/import.js';
import { isMatch } from '../js/match.js';

test('CSV with a header, quotes, commas and newlines inside cells', () => {
  const { cards, errors } = parseImport('topic,type,question,answers,correct,explanation\nLinux,mcq,"Which, exactly?",a1|b1|c1,b1,"He said ""hi""\nthen left"\n');
  assert.deepEqual(errors, []);
  assert.equal(cards[0].question, 'Which, exactly?');
  assert.deepEqual(cards[0].answers, ['a1', 'b1', 'c1']);
  assert.equal(cards[0].explanation, 'He said "hi"\nthen left');
  assert.equal(cards[0].subtopic, 'my:Linux');
});

test('two plain columns become flashcards, from commas or tabs', () => {
  for (const src of ['Hub,Repeats frames\nSwitch,Forwards by MAC', 'Hub\tRepeats frames\r\nSwitch\tForwards by MAC']) {
    const { cards, errors } = parseImport(src);
    assert.deepEqual(errors, []);
    assert.deepEqual(cards.map((c) => [c.type, c.question, c.correct]), [['flashcard', 'Hub', 'Repeats frames'], ['flashcard', 'Switch', 'Forwards by MAC']]);
  }
});

test('JSON array, {cards: []} wrapper and a single object all work', () => {
  const card = { question: 'Port for SSH?', type: 'port', answers: ['22', '23'], correct: '22' };
  for (const src of [[card], { cards: [card] }, card]) {
    const { cards, errors } = parseImport(JSON.stringify(src));
    assert.deepEqual(errors, []);
    assert.equal(cards[0].type, 'port');
  }
});

test('numeric JSON answers and letter answers are understood', () => {
  const { cards } = parseImport(JSON.stringify([{ question: 'q1', answers: [22, 23], correct: 23 }, { question: 'q2', answers: ['x', 'y', 'z'], correct: 'B' }]));
  assert.deepEqual(cards.map((c) => c.correct), ['23', 'y']);
});

test('good rows import even when others are bad, with a reason for each', () => {
  const { cards, errors } = parseImport(JSON.stringify([
    { question: 'ok', correct: 'yes' },
    { question: 'bad', answers: ['a1', 'b1'], correct: 'c1' },
    { correct: 'no question' },
    { question: 'odd', type: 'banana', correct: 'x' },
    null,
    { question: 'lonely', type: 'mcq', correct: 'x' },
  ]));
  assert.equal(cards.length, 1);
  assert.equal(errors.length, 5);
  assert.match(errors[0], /Card 2: correct answer “c1” is not one of the answers/);
});

test('broken JSON, empty input and headerless wide CSV explain themselves', () => {
  assert.match(parseImport('[{"question":}]').errors[0], /JSON/);
  assert.match(parseImport('   ').errors[0], /Paste/);
  assert.match(parseImport('a,b,c,d,e').errors[0], /header row/);
});

test('re-importing the same card keeps its id', () => {
  const once = parseImport('Hub,Repeats frames').cards[0];
  const twice = parseImport('Hub,Repeats every frame').cards[0];
  assert.equal(once.id, twice.id);
});

test('typed acronyms forgive case, hyphens and small typos but not wrong words', () => {
  const hips = { correct: 'Host-based Intrusion Prevention System' };
  assert.ok(isMatch('host based intrusion prevention system', hips));
  assert.ok(isMatch('Host-based Intrusion Prevension System', hips));
  assert.ok(!isMatch('Host-based Intrusion Detection System', hips));
  assert.ok(!isMatch('Network-based Intrusion Prevention System', hips));
  assert.ok(!isMatch('', hips));
  assert.ok(!isMatch('Recovery Point Objective', { correct: 'Recovery Time Objective' }));
  assert.ok(isMatch('mean time to recover', { correct: 'Mean Time to Repair', accept: ['Mean Time to Recover'] }));
  assert.ok(isMatch('confidentiality integrity availability', { correct: 'Confidentiality, Integrity, and Availability' }));
});
