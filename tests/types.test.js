'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Check = require('../app/js/check.js');
const CodeHighlight = require('../app/js/highlight.js');

const ROOT = path.join(__dirname, '..');

function loadTypes() {
  const sandbox = { Check: Check, CodeHighlight: CodeHighlight, console: console };
  sandbox.self = sandbox;
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'app/js/types.js'), 'utf8'), sandbox, { filename: 'types.js' });
  return sandbox.CardTypes;
}

const T = loadTypes();

const FIXTURES = {
  choice4: {
    id: 'choice4', type: 'choice4', prompt: 'Выберите',
    options: ['A', 'B', 'C', 'D'], answer: 0, explain: 'A верно'
  },
  choice8: {
    id: 'choice8', type: 'choice8', prompt: 'Выберите',
    options: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], answer: 3
  },
  multi: {
    id: 'multi', type: 'multi', prompt: 'Выберите все',
    options: ['A', 'B', 'C', 'D', 'E'], answer: [0, 2]
  },
  cloze: {
    id: 'cloze', type: 'cloze', prompt: 'Вставьте',
    text: 'Один {0} и два {1}.',
    blanks: ['one', 'two'], bank: ['one', 'two', 'x', 'y', 'z']
  },
  input: {
    id: 'input', type: 'input', prompt: 'Термин',
    accept: ['DAO', 'Data Access Object']
  },
  match: {
    id: 'match', type: 'match', prompt: 'Сопоставьте',
    pairs: [['L1', 'R1'], ['L2', 'R2']], extra: ['X']
  },
  sort: {
    id: 'sort', type: 'sort', prompt: 'Разложите',
    groups: ['G1', 'G2'], items: [['I1', 0], ['I2', 1]]
  },
  order: {
    id: 'order', type: 'order', prompt: 'Расставьте',
    items: ['First', 'Second', 'Third']
  },
  truefalse: {
    id: 'truefalse', type: 'truefalse', prompt: 'Утверждение', answer: true
  },
  code_build: {
    id: 'code_build', type: 'code_build', prompt: 'Соберите код', language: 'java',
    answer: ['public class A {\n', '    int x = 1;\n', '}'],
    extra: ['public class B {\n', '    int y = 2;\n'],
    explain: 'Порядок строк'
  },
  code_cloze: {
    id: 'code_cloze', type: 'code_cloze', prompt: 'Заполните код', language: 'java',
    code: 'public class A {\n    @{0}\n    void f() {\n        return {1};\n    }\n}',
    blanks: ['Override', '42'],
    bank: ['Override', '42', 'x', 'y', 'z'],
    explain: 'Аннотация и число'
  },
  code_input: {
    id: 'code_input', type: 'code_input', prompt: 'Введите аннотацию',
    language: 'java', accept: ['@RestController', '@Controller']
  }
};

function bankItemByText(ui, text) {
  return ui.bank.find((item) => item.text === text);
}

function plainText(html) {
  return html
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

function answerBankWord(card, ui, blankIndex, text) {
  assert.equal(T.handle(card, ui, card.type === 'code_cloze' ? 'code-blank' : 'blank', blankIndex), true);
  const item = bankItemByText(ui, text);
  assert.ok(item, 'bank item ' + text);
  assert.equal(T.handle(card, ui, card.type === 'code_cloze' ? 'code-word' : 'word', item.key), true);
}

test('format renders fenced blocks, inline code, newlines and escapes HTML', () => {
  const value = 'Текст <b>опасно</b>\n```java\nint x = 1;\n```\nДалее `x < 2` и `@Override`';
  const html = T.format(value);
  assert.ok(html.includes('<div class="code-block" data-lang="java">'));
  assert.ok(html.includes('<span class="code-lang">java</span>'));
  assert.ok(html.includes('data-action="copy-code"'));
  assert.ok(html.includes('aria-label="Копировать код"'));
  assert.ok(html.includes('type="button"'));
  assert.ok(html.includes('<pre><code>'));
  assert.ok(html.includes('tok-key'));
  assert.ok(html.includes('<code class="inline-code">x &lt; 2</code>'));
  assert.ok(html.includes('<code class="inline-code">@Override</code>'));
  assert.ok(html.includes('&lt;b&gt;опасно&lt;/b&gt;'));
  assert.equal(html.includes('<b>опасно'), false);
  assert.ok(html.includes('<br>'));
});

test('format with copy:false omits copy buttons for clickable contexts', () => {
  const value = '```java\nint x = 1;\n```';
  const withCopy = T.format(value);
  assert.ok(withCopy.includes('data-action="copy-code"'));
  const withoutCopy = T.format(value, { copy: false });
  assert.equal(withoutCopy.includes('data-action="copy-code"'), false);
  assert.ok(withoutCopy.includes('code-block'));
  assert.ok(withoutCopy.includes('code-lang'));
});

test('format escapes XSS in fenced and inline code and keeps code line breaks', () => {
  const value = '```html\n<script>alert("x")</script>\n<!-- <img onerror=1> -->\n```';
  const html = T.format(value);
  assert.equal(html.includes('<script>'), false);
  assert.equal(html.includes('<img'), false);
  assert.ok(html.includes('&lt;script'));
  assert.ok(html.includes('&lt;img'));
  const codeHtml = html.slice(html.indexOf('<pre>'));
  assert.equal(codeHtml.includes('<br>'), false);
  assert.ok(codeHtml.includes('\n'));
  assert.equal(plainText(codeHtml).trim(), '<script>alert("x")</script>\n<!-- <img onerror=1> -->');

  const inline = T.format('<img src=x> и `<script>`');
  assert.equal(inline.includes('<img'), false);
  assert.equal(inline.includes('<script>'), false);
  assert.ok(inline.includes('&lt;img src=x&gt;'));
});

test('choice4/choice8 and multi options format code without nested copy buttons', () => {
  const card = {
    id: 'c', type: 'choice4', options: [
      '```java\nclass A {}\n```',
      '```java\nclass B {}\n```',
      'C', 'D'
    ], answer: 2
  };
  const ui = T.prepare(card, () => 0.5);
  const html = T.render(card, ui, {});
  assert.ok(html.includes('code-block'));
  assert.equal(html.includes('data-action="copy-code"'), false);
  assert.equal((html.match(/<button/g) || []).length, 4);
  assert.equal(T.handle(card, ui, 'select', 2), true);
  assert.equal(T.isReady(card, ui), true);
  assert.equal(T.evaluate(card, ui), true);
  assert.ok(T.reference(card).includes('C'));
});

test('choice4/choice8, multi and truefalse prepare/evaluate/handle/reference', () => {
  const choice = FIXTURES.choice4;
  const choiceUi = T.prepare(choice, () => 0.5);
  assert.equal(T.isReady(choice, choiceUi), false);
  T.handle(choice, choiceUi, 'select', 0);
  assert.equal(T.isReady(choice, choiceUi), true);
  assert.equal(T.evaluate(choice, choiceUi), true);
  assert.ok(T.reference(choice).includes('A'));

  const choice8 = FIXTURES.choice8;
  const choice8Ui = T.prepare(choice8, () => 0.5);
  T.handle(choice8, choice8Ui, 'select', 3);
  assert.equal(T.evaluate(choice8, choice8Ui), true);

  const multi = FIXTURES.multi;
  const multiUi = T.prepare(multi, () => 0.5);
  assert.equal(T.isReady(multi, multiUi), false);
  T.handle(multi, multiUi, 'toggle', 2);
  T.handle(multi, multiUi, 'toggle', 0);
  assert.equal(T.isReady(multi, multiUi), true);
  assert.equal(T.evaluate(multi, multiUi), true);
  T.handle(multi, multiUi, 'toggle', 4);
  assert.equal(T.evaluate(multi, multiUi), false);
  assert.ok(T.reference(multi).includes('A'));

  const tf = FIXTURES.truefalse;
  const tfUi = T.prepare(tf, () => 0.5);
  assert.equal(T.isReady(tf, tfUi), false);
  T.handle(tf, tfUi, 'truefalse', 'true');
  assert.equal(T.isReady(tf, tfUi), true);
  assert.equal(T.evaluate(tf, tfUi), true);
  assert.ok(T.reference(tf).includes('Верно'));
});

test('cloze prepares bank and blanks, handles selection/clearing, evaluates and references', () => {
  const card = FIXTURES.cloze;
  const ui = T.prepare(card, () => 0.5);
  assert.equal(ui.values.length, 2);
  assert.deepEqual(ui.values, [null, null]);
  assert.equal(ui.bank.length, 5);
  assert.equal(T.isReady(card, ui), false);

  answerBankWord(card, ui, 0, 'one');
  assert.equal(ui.active, null);
  assert.equal(ui.values[0].text, 'one');
  assert.equal(T.isReady(card, ui), false);
  answerBankWord(card, ui, 1, 'two');
  assert.equal(T.isReady(card, ui), true);
  assert.equal(T.evaluate(card, ui), true);

  assert.equal(T.handle(card, ui, 'blank', 0), true);
  assert.equal(ui.values[0], null);
  assert.equal(ui.active, 0);
  assert.equal(T.evaluate(card, ui), false);

  const html = T.render(card, ui, {});
  assert.ok(html.includes('data-action="blank"'));
  assert.ok(html.includes('data-action="word"'));
  const ref = T.reference(card);
  assert.ok(ref.includes('one') && ref.includes('two'));
});

test('input prepares value and checks accepted answers', () => {
  const card = FIXTURES.input;
  const ui = T.prepare(card, () => 0.5);
  assert.equal(ui.value, '');
  assert.equal(T.isReady(card, ui), false);
  ui.value = ' dao ';
  assert.equal(T.isReady(card, ui), true);
  assert.equal(T.evaluate(card, ui), true);
  ui.value = 'service';
  assert.equal(T.evaluate(card, ui), false);
  assert.equal(T.handle(card, ui, 'anything', 1), false);
  const ref = T.reference(card);
  assert.ok(ref.includes('DAO'));
  assert.ok(ref.includes('Data Access Object'));
});

test('match and sort prepare, handle pairing/placement, evaluate and reference', () => {
  const match = FIXTURES.match;
  const matchUi = T.prepare(match, () => 0.5);
  assert.equal(T.isReady(match, matchUi), false);
  const left0 = matchUi.lefts.find((item) => item.key === 0);
  const right0 = matchUi.rights.find((item) => item.key === 0);
  T.handle(match, matchUi, 'match-left', left0.key);
  T.handle(match, matchUi, 'match-right', right0.key);
  const left1 = matchUi.lefts.find((item) => item.key === 1);
  const right1 = matchUi.rights.find((item) => item.key === 1);
  T.handle(match, matchUi, 'match-left', left1.key);
  T.handle(match, matchUi, 'match-right', right1.key);
  assert.equal(T.isReady(match, matchUi), true);
  assert.equal(T.evaluate(match, matchUi), true);
  assert.ok(T.reference(match).includes('L1'));
  assert.ok(T.reference(match).includes('X'));
  const extraRight = matchUi.rights.find((item) => item.key === 'x0');
  assert.ok(extraRight);

  const sort = FIXTURES.sort;
  const sortUi = T.prepare(sort, () => 0.5);
  assert.equal(T.isReady(sort, sortUi), false);
  T.handle(sort, sortUi, 'sort-item', 0);
  T.handle(sort, sortUi, 'sort-group', 0);
  T.handle(sort, sortUi, 'sort-item', 1);
  T.handle(sort, sortUi, 'sort-group', 1);
  assert.equal(T.isReady(sort, sortUi), true);
  assert.equal(T.evaluate(sort, sortUi), true);
  T.handle(sort, sortUi, 'sort-remove', 0);
  assert.equal(T.evaluate(sort, sortUi), false);
  assert.ok(T.reference(sort).includes('G1'));
});

test('order moves items up/down, evaluates exact sequence and references', () => {
  const card = FIXTURES.order;
  const ui = T.prepare(card, () => 0.5);
  ui.order = [2, 1, 0];
  assert.equal(T.handle(card, ui, 'move-up', 2), true);
  assert.deepEqual(ui.order, [2, 0, 1]);
  assert.equal(T.handle(card, ui, 'move-down', 0), true);
  assert.deepEqual(ui.order, [0, 2, 1]);
  ui.order = [0, 1, 2];
  assert.equal(T.evaluate(card, ui), true);
  ui.order = [0, 2, 1];
  assert.equal(T.evaluate(card, ui), false);
  const ref = T.reference(card);
  assert.ok(ref.indexOf('First') < ref.indexOf('Second'));
  const html = T.render(card, ui, {});
  assert.ok(html.includes('data-action="move-up"'));
  assert.ok(html.includes('data-action="move-down"'));
});

test('code_build adds/removes tiles, checks exact sequence and alt, and renders chunks', () => {
  const card = FIXTURES.code_build;
  const ui = T.prepare(card, () => 0.5);
  assert.equal(ui.assembled.length, 0);
  assert.equal(ui.bank.length, 5);
  assert.equal(new Set(ui.bank.map((tile) => tile.key)).size, 5);
  assert.equal(T.isReady(card, ui), false);

  const first = bankItemByText(ui, card.answer[0]);
  assert.equal(T.handle(card, ui, 'code-add', first.key), true);
  assert.equal(ui.assembled.length, 1);
  assert.equal(ui.bank.length, 4);
  assert.equal(T.isReady(card, ui), true);
  assert.equal(T.evaluate(card, ui), false);

  // Adding an extra tile does not solve the card.
  const extra = bankItemByText(ui, card.extra[0]);
  T.handle(card, ui, 'code-add', extra.key);
  for (let i = 0; i < 3; i++) {
    const next = bankItemByText(ui, card.answer[i]);
    if (next) T.handle(card, ui, 'code-add', next.key);
  }
  assert.equal(T.evaluate(card, ui), false);

  // Remove assembled tiles and rebuild correctly.
  while (ui.assembled.length) T.handle(card, ui, 'code-remove', 0);
  card.answer.forEach((text) => {
    const tile = bankItemByText(ui, text);
    assert.ok(tile, text);
    assert.equal(T.handle(card, ui, 'code-add', tile.key), true);
  });
  assert.equal(ui.assembled.map((tile) => tile.text).join(''), card.answer.join(''));
  assert.equal(T.evaluate(card, ui), true);

  assert.equal(T.handle(card, ui, 'code-remove', 1), true);
  assert.equal(ui.assembled.length, 2);
  assert.equal(ui.bank.some((tile) => tile.text === card.answer[1]), true);
  // Removing by tile key is accepted as well as by position.
  const firstKey = ui.assembled[0].key;
  assert.equal(T.handle(card, ui, 'code-remove', firstKey), true);
  assert.equal(ui.assembled.length, 1);
  assert.equal(T.handle(card, ui, 'code-remove', 99), false);
  assert.equal(T.handle(card, ui, 'code-add', 'missing'), false);

  const altCard = {
    id: 'cb-alt', type: 'code_build', prompt: 'Alt', language: 'java',
    answer: ['A\n', 'B\n', 'C\n'], extra: ['X\n', 'Y\n'],
    alt: [['A\n', 'C\n', 'B\n']]
  };
  const altUi = T.prepare(altCard, () => 0.5);
  ['A\n', 'C\n', 'B\n'].forEach((text) => {
    T.handle(altCard, altUi, 'code-add', bankItemByText(altUi, text).key);
  });
  assert.equal(T.evaluate(altCard, altUi), true);

  const before = T.render(card, T.prepare(card, () => 0.5), {});
  assert.ok(before.includes('code-build-answer'));
  assert.ok(before.includes('data-action="code-add"'));
  assert.ok(before.includes('<pre class="code-chunk">'));
  assert.ok(before.includes('Язык:'));
  assert.ok(before.includes('java'));

  const wrongUi = T.prepare(card, () => 0.5);
  const extraTile = bankItemByText(wrongUi, card.extra[0]);
  T.handle(card, wrongUi, 'code-add', extraTile.key);
  const wrongHtml = T.render(card, wrongUi, { checked: true, correct: false });
  assert.ok(wrongHtml.includes('is-wrong'));
  assert.ok(wrongHtml.includes('data-action="code-remove"'));

  const ref = T.reference(card);
  assert.ok(ref.includes('data-lang="java"'));
  assert.ok(ref.includes('data-action="copy-code"'));
  assert.ok(ref.includes('tok-key'));
  assert.ok(plainText(ref).includes('public class A'));
});

test('code_cloze prepares blanks/bank, handles selection/clearing, renders highlighted code and references', () => {
  const card = FIXTURES.code_cloze;
  const ui = T.prepare(card, () => 0.5);
  assert.deepEqual(ui.values, [null, null]);
  assert.equal(ui.bank.length, 5);
  assert.equal(ui.active, null);
  assert.equal(T.isReady(card, ui), false);
  assert.equal(T.handle(card, ui, 'code-word', ui.bank[0].key), false);

  answerBankWord(card, ui, 0, 'Override');
  assert.equal(T.isReady(card, ui), false);
  answerBankWord(card, ui, 1, '42');
  assert.equal(T.isReady(card, ui), true);
  assert.equal(T.evaluate(card, ui), true);

  const html = T.render(card, ui, {});
  assert.ok(html.includes('code-cloze-block'));
  assert.ok(html.includes('data-action="code-blank"'));
  assert.ok(html.includes('data-key="code-blank-0"'));
  assert.ok(html.includes('data-action="code-word"'));
  assert.ok(html.includes('data-key="code-word-'));
  assert.ok(html.includes('code-blank'));
  assert.ok(html.includes('Override'));
  assert.ok(html.includes('tok-key'));
  assert.equal(html.includes('data-action="copy-code"'), false);

  assert.equal(T.handle(card, ui, 'code-blank', 0), true);
  assert.equal(ui.values[0], null);
  assert.equal(ui.active, 0);
  assert.equal(T.evaluate(card, ui), false);

  const ref = T.reference(card);
  assert.ok(ref.includes('data-action="copy-code"'));
  assert.ok(plainText(ref).includes('@Override'));
  assert.ok(plainText(ref).includes('return 42;'));
  assert.ok(ref.includes('tok-ann'));
});

test('code_input normalizes accepted code, renders monospace input and references variants', () => {
  const card = FIXTURES.code_input;
  const ui = T.prepare(card, () => 0.5);
  assert.equal(ui.value, '');
  assert.equal(T.isReady(card, ui), false);
  ui.value = '  `@RestController`  ';
  assert.equal(T.isReady(card, ui), true);
  assert.equal(T.evaluate(card, ui), true);
  ui.value = '@restcontroller';
  assert.equal(T.evaluate(card, ui), false);
  ui.value = '@RestControler';
  assert.equal(T.evaluate(card, ui), false);
  assert.equal(T.handle(card, ui, 'code-add', 'x'), false);

  const html = T.render(card, ui, {});
  assert.ok(html.includes('id="answer-input"'));
  assert.ok(html.includes('class="answer-input code-input"'));
  assert.ok(html.includes('data-role="answer-input"'));
  assert.ok(html.includes('placeholder="Введите код/команду"'));
  assert.ok(html.includes('code-input'));

  const ref = T.reference(card);
  assert.ok(ref.includes('inline-code'));
  assert.ok(ref.includes('@RestController'));
  assert.ok(ref.includes('@Controller'));
  assert.ok(ref.includes('/'));
});

test('solved rendering never shows is-wrong for all twelve types', () => {
  const cases = [];

  const choice = FIXTURES.choice4;
  const choiceUi = T.prepare(choice, () => 0.5);
  choiceUi.selected = choiceUi.options.find((o) => o.key !== 0).key;
  cases.push([choice, choiceUi]);

  const choice8 = FIXTURES.choice8;
  const choice8Ui = T.prepare(choice8, () => 0.5);
  choice8Ui.selected = 0;
  cases.push([choice8, choice8Ui]);

  const multi = FIXTURES.multi;
  const multiUi = T.prepare(multi, () => 0.5);
  multiUi.selected = [1, 4];
  cases.push([multi, multiUi]);

  const cloze = FIXTURES.cloze;
  const clozeUi = T.prepare(cloze, () => 0.5);
  clozeUi.values = [null, { key: 'w2', text: 'x' }];
  cases.push([cloze, clozeUi]);

  const input = FIXTURES.input;
  const inputUi = T.prepare(input, () => 0.5);
  inputUi.value = 'неверно';
  cases.push([input, inputUi]);

  const match = FIXTURES.match;
  const matchUi = T.prepare(match, () => 0.5);
  matchUi.assignments = { 0: 1, 1: 0 };
  cases.push([match, matchUi]);

  const sort = FIXTURES.sort;
  const sortUi = T.prepare(sort, () => 0.5);
  sortUi.placements = { 0: 1, 1: 0 };
  cases.push([sort, sortUi]);

  const order = FIXTURES.order;
  const orderUi = T.prepare(order, () => 0.5);
  orderUi.order = [2, 0, 1];
  cases.push([order, orderUi]);

  const tf = FIXTURES.truefalse;
  const tfUi = T.prepare(tf, () => 0.5);
  tfUi.selected = false;
  cases.push([tf, tfUi]);

  const build = FIXTURES.code_build;
  const buildUi = T.prepare(build, () => 0.5);
  const buildExtra = bankItemByText(buildUi, build.extra[0]);
  T.handle(build, buildUi, 'code-add', buildExtra.key);
  cases.push([build, buildUi]);

  const codeCloze = FIXTURES.code_cloze;
  const codeClozeUi = T.prepare(codeCloze, () => 0.5);
  codeClozeUi.values = [{ key: 'w2', text: 'x' }, null];
  cases.push([codeCloze, codeClozeUi]);

  const codeInput = FIXTURES.code_input;
  const codeInputUi = T.prepare(codeInput, () => 0.5);
  codeInputUi.value = 'wrong';
  cases.push([codeInput, codeInputUi]);

  assert.equal(cases.length, 12);
  cases.forEach(([card, ui]) => {
    const html = T.render(card, ui, { checked: true, correct: true });
    assert.equal(html.includes('is-wrong'), false, card.type + ' must not show is-wrong when solved');
    assert.ok(html.includes('is-correct') || html.includes('disabled'), card.type + ' solved state');
  });

  // Specific solved values are restored instead of the wrong attempt.
  const buildSolved = T.render(build, buildUi, { checked: true, correct: true });
  assert.ok(buildSolved.includes('public class A'));
  assert.ok(buildSolved.indexOf('public class A') < buildSolved.indexOf('int x = 1'));
  assert.equal(buildSolved.includes('public class B'), false);

  const codeClozeSolved = T.render(codeCloze, codeClozeUi, { checked: true, correct: true });
  assert.ok(codeClozeSolved.includes('>Override</button>'));
  assert.ok(codeClozeSolved.includes('>42</button>'));

  const codeInputSolved = T.render(codeInput, codeInputUi, { checked: true, correct: true });
  assert.ok(codeInputSolved.includes('class="answer-input code-input is-correct"'));
  assert.ok(codeInputSolved.includes('value="@RestController"'));
});

test('formula and calc card types are removed', () => {
  const formula = { id: 'f', type: 'formula', prompt: 'x', answer: ['A', '=', 'B'], extra: ['X'] };
  const calc = { id: 'c', type: 'calc', prompt: 'y', answer: 5, tolerance: 1 };
  [formula, calc].forEach((card) => {
    const ui = T.prepare(card, () => 0.5);
    assert.equal(T.isReady(card, ui), false);
    assert.equal(T.evaluate(card, ui), false);
    assert.equal(T.reference(card), '');
    assert.ok(T.render(card, ui, {}).includes('Неизвестный тип карточки'));
  });
  assert.equal(typeof T.formatLatex, 'undefined');
  assert.equal(cardReferencesKatex(), false);

  function cardReferencesKatex() {
    const source = fs.readFileSync(path.join(ROOT, 'app/js/types.js'), 'utf8');
    return /katex/i.test(source);
  }
});

test('all reference answers are non-empty and escaped/rich-formatted', () => {
  Object.keys(FIXTURES).forEach((type) => {
    const ref = T.reference(FIXTURES[type]);
    assert.ok(ref && ref.trim().length > 0, type + ' reference');
  });
  const xss = {
    id: 'xss', type: 'truefalse', answer: true, prompt: '<script>'
  };
  assert.equal(T.reference(xss).includes('<script>'), false);
  const rich = {
    id: 'rich', type: 'choice4', options: ['A', 'B', 'C', 'D'], answer: 0
  };
  assert.ok(T.reference(rich).includes('A'));
});

test('cloze rich formatting keeps inline code and fenced blocks around blanks intact', () => {
  const card = {
    id: 'cloze-inline', type: 'cloze', prompt: 'Вставьте',
    text: 'Локальные исключения задаются в `{0}`; глобальные — через `{1}` (`~/.config/git/ignore`).',
    blanks: ['.git/info/exclude', '.gitignore'],
    bank: ['.git/info/exclude', '.gitignore', 'x', 'y']
  };
  const ui = T.prepare(card, () => 0.5);
  const html = T.render(card, ui, {});
  assert.ok(html.includes('<code class="inline-code"><button'));
  assert.equal(html.includes('`'), false);
  assert.equal((html.match(/data-action="blank"/g) || []).length, 2);
  assert.ok(html.includes('~/.config/git/ignore'));
  const ref = T.reference(card);
  assert.equal(ref.includes('`'), false);
  assert.ok(ref.includes('<code class="inline-code"><strong>.git/info/exclude</strong></code>'));
  assert.ok(plainText(ref).includes('.gitignore'));

  const multi = {
    id: 'cloze-spans', type: 'cloze', prompt: 'Вставьте',
    text: 'Команда `git {0} --{1}` и ещё `{2}` в конце.',
    blanks: ['status', 'short', 'git'],
    bank: ['status', 'short', 'git', 'x', 'y']
  };
  const multiUi = T.prepare(multi, () => 0.5);
  const multiHtml = T.render(multi, multiUi, {});
  assert.equal(multiHtml.includes('`'), false);
  assert.equal((multiHtml.match(/<code class="inline-code">[^<]*<button/g) || []).length, 2);
  assert.ok(multiHtml.includes(' --<button'));
  assert.equal((multiHtml.match(/data-action="blank"/g) || []).length, 3);

  const fenced = {
    id: 'cloze-fenced', type: 'cloze', prompt: 'Вставьте',
    text: 'Код:\n```java\n    @{0}\n    int x = {1};\n```',
    blanks: ['Override', '42'],
    bank: ['Override', '42', 'x', 'y']
  };
  const fencedUi = T.prepare(fenced, () => 0.5);
  const fencedHtml = T.render(fenced, fencedUi, {});
  assert.ok(fencedHtml.includes('code-block'));
  assert.ok(fencedHtml.includes('tok-ann'));
  assert.ok(fencedHtml.includes('tok-key'));
  assert.ok(/<pre><code>[\s\S]*data-action="blank"[\s\S]*<\/code><\/pre>/.test(fencedHtml));
  assert.equal(fencedHtml.includes('{0}'), false);
  assert.equal(fencedHtml.includes('{1}'), false);
  const fencedRef = T.reference(fenced);
  assert.ok(fencedRef.includes('data-action="copy-code"'));
  assert.ok(plainText(fencedRef).includes('@Override'));
  assert.ok(plainText(fencedRef).includes('int x = 42;'));
  assert.equal(fencedRef.includes('{0}'), false);
});

test('code_cloze highlighting keeps lexer state across blanks and inside tokens', () => {
  const card = {
    id: 'cc-lexer', type: 'code_cloze', prompt: 'Заполните', language: 'java',
    code: 'public class A {\n    @{0}\n    // note {1}\n    String s = "hi {2}";\n    int n = {3};\n}',
    blanks: ['Override', 'end', 'there', '42'],
    bank: ['Override', 'end', 'there', '42', 'x', 'y']
  };
  const ui = T.prepare(card, () => 0.5);
  const html = T.render(card, ui, {});
  assert.ok(/<span class="tok-ann">@<button[^>]*data-action="code-blank"[^>]*data-value="0"/.test(html));
  assert.ok(/<span class="tok-com">\/\/ note <button[^>]*data-value="1"/.test(html));
  assert.ok(/<span class="tok-str">&quot;hi <button[^>]*data-value="2"/.test(html));
  assert.ok(html.includes('tok-key'));
  assert.equal((html.match(/data-action="code-blank"/g) || []).length, 4);
  assert.equal(html.includes('STSRCLOZE'), false);

  const jsp = {
    id: 'cc-jsp', type: 'code_cloze', prompt: 'Заполните', language: 'jsp',
    code: '<%@ page {0} %>\n<div title="{1}">x</div>',
    blanks: ['session="true"', 'ok'],
    bank: ['session="true"', 'ok', 'x', 'y']
  };
  const jspHtml = T.render(jsp, T.prepare(jsp, () => 0.5), {});
  assert.ok(/<span class="tok-ann">&lt;%@ page <button[^>]*data-value="0"/.test(jspHtml));
  assert.ok(/<span class="tok-str">&quot;<button[^>]*data-value="1"/.test(jspHtml));
  assert.equal(jspHtml.includes('STSRCLOZE'), false);

  assert.equal(T.handle(card, ui, 'code-blank', 0), true);
  assert.equal(T.handle(card, ui, 'code-word', 'w0'), true);
  assert.equal(ui.values[0].text, 'Override');
});

test('checked controls show non-color verdict marks and accessible verdict labels', () => {
  function assertMarks(html, type) {
    assert.ok(html.includes('answer-mark-correct'), type + ' correct marker');
    assert.ok(html.includes('answer-mark-wrong'), type + ' wrong marker');
    assert.ok(html.includes('✓') && html.includes('✗'), type + ' symbols');
    assert.ok(html.includes('title="Верно"') && html.includes('title="Неверно"'), type + ' titles');
    assert.ok(/Верно|верно/.test(html) && /Неверно|неверно/.test(html), type + ' accessible verdict');
  }

  const choice = FIXTURES.choice4;
  const choiceUi = T.prepare(choice, () => 0.5);
  choiceUi.selected = 1;
  assertMarks(T.render(choice, choiceUi, { checked: true, correct: false }), 'choice4');

  const multi = FIXTURES.multi;
  const multiUi = T.prepare(multi, () => 0.5);
  multiUi.selected = [0, 1];
  assertMarks(T.render(multi, multiUi, { checked: true, correct: false }), 'multi');

  const cloze = FIXTURES.cloze;
  const clozeUi = T.prepare(cloze, () => 0.5);
  clozeUi.values = [{ key: 'w1', text: 'one' }, { key: 'w2', text: 'x' }];
  assertMarks(T.render(cloze, clozeUi, { checked: true, correct: false }), 'cloze');

  const match = FIXTURES.match;
  const matchUi = T.prepare(match, () => 0.5);
  matchUi.assignments = { 0: 1, 1: 1 };
  assertMarks(T.render(match, matchUi, { checked: true, correct: false }), 'match');

  const sort = FIXTURES.sort;
  const sortUi = T.prepare(sort, () => 0.5);
  sortUi.placements = { 0: 0, 1: 0 };
  assertMarks(T.render(sort, sortUi, { checked: true, correct: false }), 'sort');

  const build = FIXTURES.code_build;
  const buildUi = T.prepare(build, () => 0.5);
  T.handle(build, buildUi, 'code-add', bankItemByText(buildUi, build.answer[0]).key);
  T.handle(build, buildUi, 'code-add', bankItemByText(buildUi, build.extra[0]).key);
  assertMarks(T.render(build, buildUi, { checked: true, correct: false }), 'code_build');

  const codeCloze = FIXTURES.code_cloze;
  const codeClozeUi = T.prepare(codeCloze, () => 0.5);
  codeClozeUi.values = [{ key: 'w2', text: 'x' }, { key: 'w1', text: '42' }];
  const codeClozeHtml = T.render(codeCloze, codeClozeUi, { checked: true, correct: false });
  assertMarks(codeClozeHtml, 'code_cloze');
  assert.ok(codeClozeHtml.includes('aria-label="Override — верно"') || codeClozeHtml.includes('aria-label="42 — верно"'));

  const tf = FIXTURES.truefalse;
  const tfUi = T.prepare(tf, () => 0.5);
  tfUi.selected = false;
  assertMarks(T.render(tf, tfUi, { checked: true, correct: false }), 'truefalse');
});

test('solved banks stay consistent for code_build and code_cloze', () => {
  const build = FIXTURES.code_build;
  const buildUi = T.prepare(build, () => 0.5);
  T.handle(build, buildUi, 'code-add', bankItemByText(buildUi, build.extra[0]).key);
  const buildSolved = T.render(build, buildUi, { checked: true, correct: true });
  assert.equal((buildSolved.match(/public class A/g) || []).length, 1);
  assert.equal(buildSolved.includes('data-action="code-add"'), false);
  assert.equal(buildSolved.includes('public class B'), false);
  assert.ok(buildSolved.includes('data-action="code-remove"'));

  const codeCloze = FIXTURES.code_cloze;
  const codeClozeUi = T.prepare(codeCloze, () => 0.5);
  codeClozeUi.values = [{ key: 'w2', text: 'x' }, null];
  const solved = T.render(codeCloze, codeClozeUi, { checked: true, correct: true });
  function bankButton(key) {
    const match = solved.match(new RegExp('<button[^>]*data-key="' + key + '"[^>]*>'));
    assert.ok(match, 'bank button ' + key);
    return match[0];
  }
  assert.ok(bankButton('code-word-w0').includes('is-used'));
  assert.ok(bankButton('code-word-w1').includes('is-used'));
  assert.equal(bankButton('code-word-w2').includes('is-used'), false);
  assert.ok(bankButton('code-word-w0').includes('disabled'));
});

test('sort groups use valid non-nested group markup and drop placement action when checked', () => {
  const card = FIXTURES.sort;
  const ui = T.prepare(card, () => 0.5);
  T.handle(card, ui, 'sort-item', 0);
  T.handle(card, ui, 'sort-group', 0);
  const html = T.render(card, ui, {});
  assert.ok(html.includes('<div class="sort-group" role="group"'));
  assert.equal(html.includes('role="button"'), false);
  assert.ok(html.includes('class="sort-group-target"'));
  assert.ok(html.includes('data-action="sort-group"'));
  assert.ok(html.includes('data-action="sort-remove"'));
  let depth = 0;
  const tags = html.match(/<\/?button\b[^>]*>/g) || [];
  tags.forEach((tag) => {
    if (tag.startsWith('</')) depth--;
    else depth++;
    assert.ok(depth <= 1, 'buttons must not be nested');
  });
  assert.equal(depth, 0);

  const checked = T.render(card, ui, { checked: true, correct: false });
  assert.equal(checked.includes('data-action="sort-group"'), false);
  assert.equal(/sort-group[^>]*tabindex="0"/.test(checked), false);
  assert.ok(checked.includes('data-action="sort-remove"'));
  assert.ok(checked.includes('is-correct') || checked.includes('is-wrong'));
});

test('checked order rows have per-item verdict classes/markers and input types expose accessible verdicts', () => {
  const order = FIXTURES.order;
  const ui = T.prepare(order, () => 0.5);
  ui.order = [1, 0, 2];
  const wrong = T.render(order, ui, { checked: true, correct: false });
  assert.ok(wrong.includes('order-row is-correct'));
  assert.ok(wrong.includes('order-row is-wrong'));
  assert.ok(wrong.includes('order-verdict'));
  assert.ok(wrong.includes('✓') && wrong.includes('✗'));
  assert.ok(wrong.includes('title="Верно"') && wrong.includes('title="Неверно"'));
  assert.ok(wrong.includes('sr-only'));

  const input = FIXTURES.input;
  const inputUi = T.prepare(input, () => 0.5);
  inputUi.value = 'service';
  const inputWrong = T.render(input, inputUi, { checked: true, correct: false });
  assert.ok(inputWrong.includes('answer-input is-wrong'));
  assert.ok(inputWrong.includes('aria-invalid="true"'));
  assert.ok(inputWrong.includes('aria-describedby="answer-verdict"'));
  assert.ok(inputWrong.includes('input-verdict'));
  assert.ok(inputWrong.includes('✗') && inputWrong.includes('Неверно'));
  const inputRight = T.render(input, inputUi, { checked: true, correct: true });
  assert.ok(inputRight.includes('answer-input is-correct'));
  assert.ok(inputRight.includes('aria-invalid="false"'));
  assert.ok(inputRight.includes('✓') && inputRight.includes('Верно'));

  const codeInput = FIXTURES.code_input;
  const codeUi = T.prepare(codeInput, () => 0.5);
  codeUi.value = 'wrong';
  const codeWrong = T.render(codeInput, codeUi, { checked: true, correct: false });
  assert.ok(codeWrong.includes('answer-input code-input is-wrong'));
  assert.ok(codeWrong.includes('aria-invalid="true"'));
  assert.ok(codeWrong.includes('✗') && codeWrong.includes('Неверно'));
  const codeRight = T.render(codeInput, codeUi, { checked: true, correct: true });
  assert.ok(codeRight.includes('answer-input code-input is-correct'));
  assert.ok(codeRight.includes('✓') && codeRight.includes('Верно'));
});
