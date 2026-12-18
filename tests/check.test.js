'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../app/js/check.js');

test('normalizeText ignores case, ё, spaces and punctuation', () => {
  assert.equal(C.normalizeText('  Полное   ТОВАРИЩЕСТВО! '), 'полное товарищество');
  assert.equal(C.normalizeText('Казённое предприятие'), 'казенное предприятие');
  assert.equal(C.normalizeText('ООО, ОДО; АО.'), 'ооо одо ао');
  assert.equal(C.compact('1 200 руб.'), '1200руб');
});

test('input accepts exact answers regardless of case, ё and punctuation', () => {
  assert.equal(C.checkInput('Полное   товарищество!', ['полное товарищество']), true);
  assert.equal(C.checkInput('КАЗЁННОЕ ПРЕДПРИЯТИЕ', ['казенное предприятие']), true);
  assert.equal(C.checkInput('ООО.', ['ооо']), true);
  assert.equal(C.checkInput('1 200', ['1200']), true);
});

test('input allows one typo for 5–9 letters and two for 10+', () => {
  assert.equal(C.checkInput('холдин', ['холдинг']), true);
  assert.equal(C.checkInput('холдн', ['холдинг']), false);
  assert.equal(C.checkInput('реорганизац', ['реорганизация']), true);
  assert.equal(C.checkInput('реоргнизаця', ['реорганизация']), true);
  assert.equal(C.checkInput('реоргнзц', ['реорганизация']), false);
});

test('input does not allow typos in numbers', () => {
  assert.equal(C.checkInput('401 базовых величин', ['400 базовых величин']), false);
  assert.equal(C.checkInput('1300', ['1200']), false);
  assert.equal(C.checkInput('400 базовых величин', ['400 базовых величин']), true);
});

test('input checks every accepted spelling', () => {
  const accept = ['закрытое акционерное общество', 'зао'];
  assert.equal(C.checkInput('ЗАО', accept), true);
  assert.equal(C.checkInput('закрытое акционерное общество', accept), true);
  assert.equal(C.checkInput('публичное акционерное общество', accept), false);
});

test('normalizeCodeInput trims, collapses whitespace and strips matching outer backticks', () => {
  assert.equal(C.normalizeCodeInput('  @RestController  '), '@RestController');
  assert.equal(C.normalizeCodeInput('git   fetch\t--prune'), 'git fetch --prune');
  assert.equal(C.normalizeCodeInput('`@Override`'), '@Override');
  assert.equal(C.normalizeCodeInput('  ```SELECT 1```  '), 'SELECT 1');
  assert.equal(C.normalizeCodeInput('`@Override'), '`@Override');
  assert.equal(C.normalizeCodeInput(null), '');
});

test('checkCodeInput is exact, case-sensitive and rejects typos and wrong whitespace tokens', () => {
  assert.equal(C.checkCodeInput('  @RestController ', ['@RestController']), true);
  assert.equal(C.checkCodeInput('`@RestController`', ['@RestController']), true);
  assert.equal(C.checkCodeInput('git   fetch --prune', ['git fetch --prune']), true);
  assert.equal(C.checkCodeInput('@restcontroller', ['@RestController']), false);
  assert.equal(C.checkCodeInput('@RestControler', ['@RestController']), false);
  assert.equal(C.checkCodeInput('git fetch --prun', ['git fetch --prune']), false);
  assert.equal(C.checkCodeInput('git fetch', ['git fetch --prune']), false);
  assert.equal(C.checkCodeInput('', ['@RestController']), false);
  assert.equal(C.checkCodeInput('   ', ['@RestController']), false);
  assert.equal(C.checkCodeInput('LAZY', ['LAZY', 'EAGER']), true);
  assert.equal(C.checkCodeInput('EAGER', ['LAZY', 'EAGER']), true);
  assert.equal(C.checkCodeInput('lazy', ['LAZY', 'EAGER']), false);
});

test('every card type checker is present and removed formula/calc/recall checkers are absent', () => {
  ['checkChoice', 'checkMulti', 'checkCloze', 'checkInput', 'checkCodeInput',
    'checkMatch', 'checkSort', 'checkOrder', 'checkTrueFalse'
  ].forEach((name) => {
    assert.equal(typeof C[name], 'function', name);
  });
  assert.equal(typeof C.normalizeCodeInput, 'function');
  assert.equal(typeof C.checkFormula, 'undefined');
  assert.equal(typeof C.checkCalc, 'undefined');
  assert.equal(typeof C.checkRecall, 'undefined');
});

test('choice, multi, cloze, match, sort, order and truefalse comparisons', () => {
  assert.equal(C.checkChoice(2, 2), true);
  assert.equal(C.checkChoice(2, 1), false);

  assert.equal(C.checkMulti([0, 2], [2, 0]), true);
  assert.equal(C.checkMulti([0, 2], [0]), false);
  assert.equal(C.checkMulti([0, 2], [0, 1]), false);

  assert.equal(C.checkCloze(['доли', 'стоимости'], ['доли', 'стоимости']), true);
  assert.equal(C.checkCloze(['доли', 'стоимости'], ['стоимости', 'доли']), false);

  assert.equal(C.checkMatch([['A', '1'], ['B', '2']], ['1', '2']), true);
  assert.equal(C.checkMatch([['A', '1'], ['B', '2']], ['2', '1']), false);

  assert.equal(C.checkSort([['x', 0], ['y', 1]], [0, 1]), true);
  assert.equal(C.checkSort([['x', 0], ['y', 1]], [1, 0]), false);

  assert.equal(C.checkOrder(['a', 'b', 'c'], ['a', 'b', 'c']), true);
  assert.equal(C.checkOrder(['a', 'b', 'c'], ['a', 'c', 'b']), false);

  assert.equal(C.checkTrueFalse(true, true), true);
  assert.equal(C.checkTrueFalse(true, false), false);
  assert.equal(C.checkTrueFalse(false, false), true);
});
