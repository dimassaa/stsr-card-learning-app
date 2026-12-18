'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Check = require('../app/js/check.js');
const Storage = require('../app/js/storage.js');
const CodeHighlight = require('../app/js/highlight.js');

const ROOT = path.join(__dirname, '..');

const APP_DATA = {
  meta: { version: 1 },
  chapters: [{ id: 'ch01', title: 'Раздел 1', questions: [1, 2] }],
  questions: { '1': 'Первый вопрос', '2': 'Второй вопрос' },
  cards: [
    {
      id: 'c01', type: 'truefalse', facts: ['f1'], q: 1, chapter: 'ch01',
      level: 1, prompt: 'Утверждение 1', answer: true, explain: 'Пояснение'
    },
    {
      id: 'c02', type: 'truefalse', facts: ['f2'], q: 1, chapter: 'ch01',
      level: 1,
      prompt: 'Утверждение 2 с кодом:\n```java\nint x = 1;\n```',
      answer: true
    },
    {
      id: 'c03', type: 'truefalse', facts: ['f3'], q: 2, chapter: 'ch01',
      level: 1, prompt: 'Утверждение 3', answer: true
    }
  ]
};

function loadApp(customData, initialStorage) {
  const data = customData || APP_DATA;
  const map = Object.assign({}, initialStorage || {});
  const backend = {
    getItem: (key) => (Object.prototype.hasOwnProperty.call(map, key) ? map[key] : null),
    setItem: (key, value) => { map[key] = String(value); },
    removeItem: (key) => { delete map[key]; }
  };
  const store = Storage.make(backend);

  const rootEl = {
    innerHTML: '',
    listeners: {},
    addEventListener: function (type, handler) { this.listeners[type] = handler; },
    insertAdjacentHTML: function (position, html) { this.innerHTML += html; },
    querySelector: function () { return null; }
  };
  const docAttrs = {};
  const document = {
    documentElement: {
      scrollTop: 0,
      attributes: docAttrs,
      setAttribute: function (name, value) { docAttrs[name] = String(value); this[name] = String(value); },
      removeAttribute: function (name) { delete docAttrs[name]; delete this[name]; },
      getAttribute: function (name) {
        return Object.prototype.hasOwnProperty.call(docAttrs, name) ? docAttrs[name] : null;
      }
    },
    listeners: {},
    activeElement: null,
    getElementById: function (id) { return id === 'app' ? rootEl : null; },
    addEventListener: function (type, handler) { this.listeners[type] = handler; }
  };
  const sandbox = {
    console: console,
    Check: Check,
    CodeHighlight: CodeHighlight,
    DATA: data,
    AppStorage: store,
    document: document,
    navigator: {},
    pageYOffset: 0,
    scrollTo: function () {}
  };
  sandbox.self = sandbox;
  sandbox.window = sandbox;
  vm.createContext(sandbox);

  const run = (file) => {
    vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), sandbox, { filename: file });
  };
  run('app/js/scheduler.js');
  run('app/js/highlight.js');
  run('app/js/types.js');
  run('app/js/screens.js');
  run('app/js/app.js');

  function click(action, value, attrs) {
    const element = {
      disabled: false,
      getAttribute: function (name) {
        if (name === 'data-action') return action;
        if (name === 'data-value') return value == null ? null : String(value);
        if (name === 'data-key') return null;
        if (attrs && Object.prototype.hasOwnProperty.call(attrs, name)) return attrs[name];
        return null;
      },
      closest: function () { return element; }
    };
    rootEl.listeners.click({
      target: { closest: function () { return element; } },
      preventDefault: function () {},
      stopPropagation: function () {}
    });
  }

  function input(role, value, selectionStart, selectionEnd) {
    rootEl.listeners.input({
      target: {
        value: value,
        selectionStart: selectionStart == null ? value.length : selectionStart,
        selectionEnd: selectionEnd == null ? value.length : selectionEnd,
        getAttribute: function (name) { return name === 'data-role' ? role : null; }
      }
    });
  }

  return {
    sandbox: sandbox,
    document: document,
    data: data,
    rootEl: rootEl,
    click: click,
    input: input,
    saved: function () { return store.load(); }
  };
}

test('app init, random mode and settings dialogs persist toggles and prune dead sessions', () => {
  const app = loadApp();
  assert.ok(app.rootEl.innerHTML.includes('Случайные 20 карточек'));
  assert.ok(app.rootEl.innerHTML.includes('data-action="open-question-settings"'));
  assert.ok(app.rootEl.innerHTML.includes('data-role="search-input"'));
  assert.ok(app.rootEl.innerHTML.includes('Карточки для подготовки к экзамену'));

  app.click('open-question-settings', 'ch01');
  assert.ok(app.rootEl.innerHTML.includes('Вопросы раздела'));
  assert.ok(app.rootEl.innerHTML.includes('data-action="toggle-question"'));
  app.click('toggle-question', '1');
  assert.deepEqual(app.saved().disabledQuestions, [1]);
  assert.ok(app.rootEl.innerHTML.includes('Вопросы раздела'));
  app.click('toggle-question', '1');
  assert.deepEqual(app.saved().disabledQuestions, []);
  app.click('dialog-cancel');
  assert.equal(app.rootEl.innerHTML.includes('role="dialog"'), false);

  app.click('open-card-settings', '1');
  assert.ok(app.rootEl.innerHTML.includes('Карточки вопроса 1'));
  app.click('toggle-card', 'c01');
  assert.deepEqual(app.saved().disabledCards, ['c01']);
  assert.ok(app.rootEl.innerHTML.includes('Карточки вопроса 1'));
  app.click('toggle-card', 'c01');
  assert.deepEqual(app.saved().disabledCards, []);
  app.click('dialog-cancel');

  app.click('start-random');
  let saved = app.saved();
  assert.ok(saved.session);
  assert.equal(saved.session.mode, 'random');
  assert.equal(saved.session.total, 3);
  assert.ok(app.rootEl.innerHTML.includes('data-action="mark-card-solved"'));

  for (let i = 0; i < 3; i++) {
    app.click('mark-card-solved');
    assert.ok(app.rootEl.innerHTML.includes('Верно'));
    app.click('next');
  }
  assert.equal(app.saved() && app.saved().session, null);
  assert.ok(app.rootEl.innerHTML.includes('Решено 3 из 3'));
  app.click('again');
  assert.equal(app.saved().session.mode, 'random');
});

test('app excludes questions from a session/forever and marks card/question solved', () => {
  const app = loadApp();
  app.click('open-chapter', 'ch01');
  app.click('start-chapter', 'ch01');
  assert.equal(app.saved().session.total, 3);

  app.click('ask-exclude-question');
  assert.ok(app.rootEl.innerHTML.includes('Вопрос 1. Первый вопрос'));
  assert.ok(app.rootEl.innerHTML.includes('data-action="exclude-question-session"'));
  assert.ok(app.rootEl.innerHTML.includes('data-action="disable-question-forever"'));
  app.click('exclude-question-session');
  let saved = app.saved();
  assert.deepEqual(saved.disabledQuestions, []);
  assert.deepEqual(saved.session.scope, ['c03']);
  assert.equal(saved.session.total, 1);
  assert.equal(app.sandbox.Scheduler.isQuestionDisabled(saved, 1), false);

  app.click('ask-exclude-question');
  app.click('disable-question-forever');
  saved = app.saved();
  assert.deepEqual(saved.disabledQuestions, [2]);
  assert.equal(saved.session, null);
  assert.ok(app.rootEl.innerHTML.includes('Решено 0 из 0'));

  // Re-enable question 2 for the next lesson (question 1 was never disabled).
  app.click('home');
  app.click('open-question-settings', 'ch01');
  app.click('toggle-question', '2');
  app.click('dialog-cancel');
  assert.deepEqual(app.saved().disabledQuestions, []);

  app.click('open-chapter', 'ch01');
  app.click('start-question', '1');
  // Wrong checked answer stores a snapshot; marking the question solved restores it and resolves both cards.
  app.click('truefalse', 'false');
  app.click('check');
  assert.ok(app.rootEl.innerHTML.includes('data-action="override-correct"'));
  assert.ok(app.rootEl.innerHTML.includes('data-action="mark-question-solved"'));
  app.click('mark-question-solved');
  saved = app.saved();
  assert.equal(saved.session, null);
  assert.equal(saved.cards.c01.correct, true);
  assert.equal(saved.cards.c02.correct, true);
  assert.equal(saved.cards.c01.lapses, 0);
  assert.ok(saved.cards.c01.due > 0);
  assert.ok(app.rootEl.innerHTML.includes('Решено 2 из 2'));

  // dontKnow also stores a snapshot: override is offered, and the question can still be marked solved.
  app.click('home');
  app.click('open-chapter', 'ch01');
  app.click('start-question', '1');
  app.click('dont-know');
  assert.ok(app.rootEl.innerHTML.includes('data-action="override-correct"'));
  assert.ok(app.rootEl.innerHTML.includes('data-action="mark-question-solved"'));
  app.click('mark-question-solved');
  assert.equal(app.saved() && app.saved().session, null);
  assert.ok(app.rootEl.innerHTML.includes('Решено 2 из 2'));
});

test('dontKnow offers override and restores pre-answer state before marking the card correct', () => {
  const app = loadApp();
  app.click('open-chapter', 'ch01');
  app.click('start-question', '1');
  assert.equal(app.saved().session.current, 'c01');

  app.click('dont-know');
  let saved = app.saved();
  assert.ok(app.rootEl.innerHTML.includes('Неверно'));
  assert.ok(app.rootEl.innerHTML.includes('data-action="override-correct"'));
  assert.ok(saved.session.mistakes.includes('c01'));
  assert.ok(saved.session.retry.some((entry) => entry.id === 'c01'));
  assert.equal(saved.cards.c01.relearn, true);
  assert.equal(saved.cards.c01.lapses, 1);

  app.click('override-correct');
  saved = app.saved();
  assert.ok(app.rootEl.innerHTML.includes('Верно'));
  assert.equal(app.rootEl.innerHTML.includes('data-action="override-correct"'), false);
  assert.equal(saved.cards.c01.correct, true);
  assert.equal(saved.cards.c01.relearn, false);
  assert.equal(saved.cards.c01.lapses, 0);
  assert.equal(saved.session.resolvedCount, 1);
  assert.equal(saved.session.mistakes.includes('c01'), false);
  assert.equal(saved.session.retry.some((entry) => entry.id === 'c01'), false);
});

test('reset progress keeps permanently disabled questions and cards', () => {
  const app = loadApp();
  app.click('open-question-settings', 'ch01');
  app.click('toggle-question', '2');
  app.click('dialog-cancel');
  app.click('open-card-settings', '1');
  app.click('toggle-card', 'c01');
  app.click('dialog-cancel');
  app.click('start-random');
  app.click('mark-card-solved');
  app.click('next');
  assert.ok(Object.keys(app.saved().cards).length > 0);

  app.click('exit-session');
  app.click('dialog-confirm');
  app.click('ask-reset');
  app.click('dialog-confirm');
  const saved = app.saved();
  assert.deepEqual(saved.disabledQuestions, [2]);
  assert.deepEqual(saved.disabledCards, ['c01']);
  assert.deepEqual(saved.cards, {});
  assert.equal(saved.session, null);
  assert.equal(app.sandbox.Scheduler.isQuestionDisabled(saved, 2), true);
  assert.equal(app.sandbox.Scheduler.isCardDisabled(saved, 'c01'), true);
  assert.ok(app.rootEl.innerHTML.includes('>0 из 1<'));
});

test('render preserves dialog scrollTop when toggling a setting', () => {
  const app = loadApp();
  let dialogEl = null;
  app.rootEl.querySelector = function (selector) {
    return selector === '.dialog' ? dialogEl : null;
  };
  const insert = app.rootEl.insertAdjacentHTML.bind(app.rootEl);
  app.rootEl.insertAdjacentHTML = function (position, html) {
    insert(position, html);
    dialogEl = { scrollTop: 0 };
  };

  app.click('open-question-settings', 'ch01');
  dialogEl.scrollTop = 140;
  app.click('toggle-question', '2');
  assert.equal(dialogEl.scrollTop, 140);
  assert.deepEqual(app.saved().disabledQuestions, [2]);
});

test('search filters questions by title, prompt, options and explain, keeps focus/caret and starts lesson', () => {
  const data = {
    meta: { version: 1 },
    chapters: [{ id: 'ch01', title: 'Раздел Java', questions: [1, 2] }],
    questions: { '1': 'Вопрос про коллекции', '2': 'SQL запросы' },
    cards: [
      {
        id: 'c01', type: 'choice4', facts: ['f1'], q: 1, chapter: 'ch01', level: 1,
        prompt: 'Что выбрать?', options: ['Java Stream API', 'Map', 'Set', 'List'],
        answer: 0, explain: 'Про ёжика'
      },
      {
        id: 'c02', type: 'truefalse', facts: ['f2'], q: 2, chapter: 'ch01', level: 1,
        prompt: 'Утверждение', answer: true, explain: 'SELECT читает строки'
      }
    ]
  };
  const app = loadApp(data);
  let focused = 0;
  let selection = null;
  const searchInputEl = {
    focus: () => { focused++; },
    setSelectionRange: (start, end) => { selection = [start, end]; }
  };
  app.rootEl.querySelector = function (selector) {
    if (selector.indexOf('search-input') !== -1) return searchInputEl;
    return null;
  };

  app.input('search-input', 'ежик', 4, 4);
  assert.ok(app.rootEl.innerHTML.includes('class="search-results"'));
  assert.ok(app.rootEl.innerHTML.includes('Вопрос про коллекции'));
  assert.ok(app.rootEl.innerHTML.includes('value="ежик"'));
  assert.ok(focused >= 1);
  assert.deepEqual(selection, [4, 4]);

  app.input('search-input', 'stream', 6, 6);
  assert.ok(app.rootEl.innerHTML.includes('Вопрос про коллекции'));

  app.input('search-input', 'sql', 3, 3);
  assert.ok(app.rootEl.innerHTML.includes('SQL запросы'));

  app.input('search-input', 'нет-совпадений', 14, 14);
  assert.ok(app.rootEl.innerHTML.includes('Ничего не найдено'));

  app.input('search-input', 'коллекции', 9, 9);
  app.click('search-question', '1', { 'data-chapter': 'ch01' });
  assert.ok(app.saved().session);
  assert.equal(app.saved().session.mode, 'question');
  assert.equal(app.saved().session.q, 1);
  assert.ok(app.rootEl.innerHTML.includes('Что выбрать?'));
});

test('copy-code action copies the code text, marks the button and does not trigger other actions', async () => {
  const app = loadApp();
  app.click('open-chapter', 'ch01');
  app.click('start-chapter', 'ch01');
  const before = app.saved().session;
  assert.ok(before);

  let copied = null;
  app.sandbox.navigator = {
    clipboard: {
      writeText: function (text) { copied = text; return Promise.resolve(); }
    }
  };
  const codeEl = { textContent: 'int x = 1;' };
  const block = { querySelector: function (selector) { return selector === 'code' ? codeEl : null; } };
  const button = {
    textContent: 'Копировать',
    getAttribute: function (name) { return name === 'data-action' ? 'copy-code' : null; },
    closest: function (selector) { return selector === '.code-block' ? block : null; }
  };
  let stopped = false;
  app.rootEl.listeners.click({
    target: {
      closest: function (selector) { return selector === '[data-action]' ? button : null; }
    },
    preventDefault: function () {},
    stopPropagation: function () { stopped = true; }
  });
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(copied, 'int x = 1;');
  assert.equal(button.textContent, 'Скопировано');
  assert.equal(stopped, true);
  assert.equal(app.saved().session.current, before.current);
});

test('code_build actions route through app without formula actions', () => {
  const data = {
    meta: { version: 1 },
    chapters: [{ id: 'ch01', title: 'Раздел', questions: [1] }],
    questions: { '1': 'Кодовый вопрос' },
    cards: [{
      id: 'cb1', type: 'code_build', facts: ['f1'], q: 1, chapter: 'ch01', level: 2,
      prompt: 'Соберите код', language: 'java',
      answer: ['public class A {\n', '    int x = 1;\n', '}'],
      extra: ['public class B {\n', '    int y = 2;\n'],
      explain: 'Порядок строк'
    }]
  };
  const app = loadApp(data);
  app.click('open-chapter', 'ch01');
  app.click('start-chapter', 'ch01');
  assert.ok(app.rootEl.innerHTML.includes('data-action="code-add"'));
  assert.equal(app.rootEl.innerHTML.includes('data-action="formula-add"'), false);

  app.click('code-add', 't0');
  assert.ok(app.rootEl.innerHTML.includes('data-action="code-remove"'));
  app.click('code-remove', '0');
  assert.equal(app.rootEl.innerHTML.includes('data-action="code-remove"'), false);

  app.click('code-add', 't1');
  assert.ok(app.rootEl.innerHTML.includes('data-action="code-remove"'));
});

test('dialogs support Escape close, focus return, Tab trap and aria attributes', () => {
  const app = loadApp();
  app.click('open-question-settings', 'ch01');
  let html = app.rootEl.innerHTML;
  assert.ok(html.includes('role="dialog"'));
  assert.ok(html.includes('aria-modal="true"'));
  assert.ok(html.includes('aria-labelledby="dialog-title"'));

  let triggerFocused = 0;
  app.rootEl.querySelector = function (selector) {
    if (selector === '[data-key="question-settings-ch01"]') {
      return { focus: function () { triggerFocused++; } };
    }
    return null;
  };
  let prevented = false;
  app.document.listeners.keydown({
    key: 'Escape',
    preventDefault: function () { prevented = true; }
  });
  assert.equal(prevented, true);
  assert.equal(app.rootEl.innerHTML.includes('role="dialog"'), false);
  assert.equal(triggerFocused, 1);

  app.click('open-question-settings', 'ch01');
  let firstFocused = 0;
  let lastFocused = 0;
  const first = { focus: function () { firstFocused++; } };
  const last = { focus: function () { lastFocused++; } };
  const dialogEl = {
    contains: function (el) { return el === first || el === last; },
    querySelectorAll: function () { return [first, last]; }
  };
  app.rootEl.querySelector = function (selector) {
    return selector === '.dialog' ? dialogEl : null;
  };
  app.document.activeElement = last;
  let tabPrevented = false;
  app.document.listeners.keydown({
    key: 'Tab', shiftKey: false,
    preventDefault: function () { tabPrevented = true; }
  });
  assert.equal(tabPrevented, true);
  assert.equal(firstFocused, 1);

  app.document.activeElement = first;
  app.document.listeners.keydown({
    key: 'Tab', shiftKey: true,
    preventDefault: function () {}
  });
  assert.equal(lastFocused, 1);
});

function captureFocus(app) {
  const focused = [];
  app.rootEl.querySelector = function (selector) {
    const match = /^\[data-key="([^"]+)"\]$/.exec(selector);
    if (match) {
      focused.push(match[1]);
      return { focus: function () {} };
    }
    return null;
  };
  return focused;
}

function assertFocus(app, focused, expectedKey) {
  assert.equal(focused[focused.length - 1], expectedKey);
  const match = app.rootEl.innerHTML.match(new RegExp('data-key="' + expectedKey + '"[^>]*>'));
  assert.ok(match, 'focus target exists: ' + expectedKey);
  assert.equal(/\bdisabled\b/.test(match[0]), false, 'focus target is enabled: ' + expectedKey);
}

function singleCardData(card) {
  return {
    meta: { version: 1 },
    chapters: [{ id: 'ch01', title: 'Раздел', questions: [1] }],
    questions: { '1': 'Вопрос' },
    cards: [Object.assign({ id: 'c01', facts: ['f1'], q: 1, chapter: 'ch01', level: 1, prompt: 'Задание' }, card)]
  };
}

test('focus survives code_build add/remove and sort-remove actions', () => {
  const codeApp = loadApp(singleCardData({
    type: 'code_build', prompt: 'Соберите код', language: 'java',
    answer: ['public class A {\n', '    int x = 1;\n', '}'],
    extra: ['public class B {\n', '    int y = 2;\n'],
    explain: 'Порядок'
  }));
  codeApp.click('open-chapter', 'ch01');
  codeApp.click('start-chapter', 'ch01');
  const codeFocus = captureFocus(codeApp);
  codeApp.click('code-add', 't0');
  assertFocus(codeApp, codeFocus, 'assembled-0');
  codeApp.click('code-remove', '0');
  assertFocus(codeApp, codeFocus, 'tile-t0');

  const sortApp = loadApp(singleCardData({
    type: 'sort', prompt: 'Разложите', groups: ['G1', 'G2'],
    items: [['I1', 0], ['I2', 1]]
  }));
  sortApp.click('open-chapter', 'ch01');
  sortApp.click('start-chapter', 'ch01');
  const sortFocus = captureFocus(sortApp);
  sortApp.click('sort-item', '0');
  sortApp.click('sort-group', '0');
  sortApp.click('sort-remove', '0');
  assertFocus(sortApp, sortFocus, 'item-0');
});

test('focus moves to the active or next empty blank after cloze and code_cloze word chips', () => {
  const clozeApp = loadApp(singleCardData({
    type: 'cloze', prompt: 'Вставьте', text: 'Один {0} и два {1}.',
    blanks: ['one', 'two'], bank: ['one', 'two', 'x', 'y']
  }));
  clozeApp.click('open-chapter', 'ch01');
  clozeApp.click('start-chapter', 'ch01');
  const clozeFocus = captureFocus(clozeApp);
  clozeApp.click('blank', '0');
  clozeApp.click('word', 'w0');
  assertFocus(clozeApp, clozeFocus, 'blank-1');
  clozeApp.click('blank', '1');
  clozeApp.click('word', 'w1');
  assertFocus(clozeApp, clozeFocus, 'blank-1');

  const codeClozeApp = loadApp(singleCardData({
    type: 'code_cloze', prompt: 'Заполните', language: 'java',
    code: 'int a = {0};\nint b = {1};', blanks: ['1', '2'],
    bank: ['1', '2', '3', '4']
  }));
  codeClozeApp.click('open-chapter', 'ch01');
  codeClozeApp.click('start-chapter', 'ch01');
  const codeClozeFocus = captureFocus(codeClozeApp);
  codeClozeApp.click('code-blank', '0');
  codeClozeApp.click('code-word', 'w0');
  assertFocus(codeClozeApp, codeClozeFocus, 'code-blank-1');
});

test('focus moves to an available match control and the moved item arrow for order', () => {
  const matchApp = loadApp(singleCardData({
    type: 'match', prompt: 'Сопоставьте',
    pairs: [['L1', 'R1'], ['L2', 'R2']], extra: ['X']
  }));
  matchApp.click('open-chapter', 'ch01');
  matchApp.click('start-chapter', 'ch01');
  const matchFocus = captureFocus(matchApp);
  matchApp.click('match-left', '0');
  matchApp.click('match-right', '0');
  const matchKey = matchFocus[matchFocus.length - 1];
  assert.ok(/^right-/.test(matchKey), 'focus stays on the right column: ' + matchKey);
  assert.notEqual(matchKey, 'right-0');
  assertFocus(matchApp, matchFocus, matchKey);

  const orderApp = loadApp(singleCardData({
    type: 'order', prompt: 'Расставьте', items: ['First', 'Second', 'Third']
  }));
  orderApp.click('open-chapter', 'ch01');
  orderApp.click('start-chapter', 'ch01');
  const orderFocus = captureFocus(orderApp);
  orderApp.click('move-down', '0');
  assertFocus(orderApp, orderFocus, 'down-1');
  orderApp.click('move-up', '1');
  assertFocus(orderApp, orderFocus, 'down-0');
});

test('copy-code updates button aria-label and live status; feedback-status is populated after render', async () => {
  const app = loadApp();
  app.click('open-chapter', 'ch01');
  app.click('start-chapter', 'ch01');

  let copied = null;
  app.sandbox.navigator = {
    clipboard: { writeText: function (text) { copied = text; return Promise.resolve(); } }
  };
  const attributes = {};
  const status = { textContent: '' };
  app.rootEl.querySelector = function (selector) {
    if (selector === '[data-role="copy-status"]') return status;
    return null;
  };
  const codeEl = { textContent: 'int x = 1;' };
  const block = { querySelector: function (selector) { return selector === 'code' ? codeEl : null; } };
  const button = {
    textContent: 'Копировать',
    setAttribute: function (name, value) { attributes[name] = value; },
    getAttribute: function (name) { return name === 'data-action' ? 'copy-code' : null; },
    closest: function (selector) { return selector === '.code-block' ? block : null; }
  };
  app.rootEl.listeners.click({
    target: { closest: function (selector) { return selector === '[data-action]' ? button : null; } },
    preventDefault: function () {},
    stopPropagation: function () {}
  });
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(copied, 'int x = 1;');
  assert.equal(button.textContent, 'Скопировано');
  assert.equal(attributes['aria-label'], 'Скопировано');
  assert.equal(status.textContent, 'Код скопирован');

  let feedbackStatus = null;
  app.rootEl.querySelector = function (selector) {
    if (selector === '[data-role="feedback-status"]') {
      feedbackStatus = { textContent: '' };
      return feedbackStatus;
    }
    return null;
  };
  app.click('dont-know');
  assert.ok(feedbackStatus);
  assert.equal(feedbackStatus.textContent, 'Неверно');
  assert.ok(app.rootEl.innerHTML.includes('data-action="override-correct"'));

  app.click('next');
  app.click('mark-card-solved');
  assert.equal(feedbackStatus.textContent, 'Верно');
});

test('search filters disabled/empty questions and dead search clicks stay on search', () => {
  const data = {
    meta: { version: 1 },
    chapters: [{ id: 'ch01', title: 'Раздел', questions: [1, 2, 3] }],
    questions: { '1': 'Первый вопрос', '2': 'Второй вопрос', '3': 'Третий вопрос' },
    cards: [
      { id: 'c01', type: 'truefalse', facts: ['f1'], q: 1, chapter: 'ch01', level: 1, prompt: 'Утверждение 1', answer: true },
      { id: 'c02', type: 'truefalse', facts: ['f2'], q: 2, chapter: 'ch01', level: 1, prompt: 'Утверждение 2', answer: true }
    ]
  };
  const app = loadApp(data);
  app.rootEl.querySelector = function () { return null; };

  app.input('search-input', 'третий', 6, 6);
  assert.ok(app.rootEl.innerHTML.includes('Ничего не найдено'));
  app.click('search-question', '3', { 'data-chapter': 'ch01' });
  assert.equal(app.saved() && app.saved().session, null);
  assert.ok(app.rootEl.innerHTML.includes('class="screen home"'));
  assert.ok(app.rootEl.innerHTML.includes('data-role="search-input"'));
  assert.equal(app.rootEl.innerHTML.includes('class="screen chapter"'), false);
  assert.ok(app.rootEl.innerHTML.includes('value="третий"'));

  app.input('search-input', '', 0, 0);
  app.click('open-question-settings', 'ch01');
  app.click('toggle-question', '1');
  app.click('dialog-cancel');
  app.input('search-input', 'первый', 6, 6);
  assert.ok(app.rootEl.innerHTML.includes('Ничего не найдено'));
  app.click('search-question', '1', { 'data-chapter': 'ch01' });
  assert.equal(app.saved() && app.saved().session, null);
  assert.ok(app.rootEl.innerHTML.includes('value="первый"'));
  assert.equal(app.rootEl.innerHTML.includes('class="screen chapter"'), false);

  app.input('search-input', 'второй', 6, 6);
  assert.ok(app.rootEl.innerHTML.includes('Второй вопрос'));
  app.input('search-input', '', 0, 0);
  app.click('open-card-settings', '2');
  app.click('toggle-card', 'c02');
  app.click('dialog-cancel');
  app.input('search-input', 'второй', 6, 6);
  assert.ok(app.rootEl.innerHTML.includes('Ничего не найдено'));
});

function installFakeAudio(app, behavior) {
  const instances = [];
  function FakeAudio() {
    this.listeners = {};
    this.preload = '';
    this.src = '';
    this.volume = 0;
    this.playCalls = 0;
    this.pauseCalls = 0;
    this.currentTime = 0;
    instances.push(this);
  }
  FakeAudio.prototype.addEventListener = function (type, handler) {
    this.listeners[type] = handler;
  };
  FakeAudio.prototype.play = function () {
    this.playCalls++;
    if (behavior && behavior.reject) return Promise.reject(new Error('play failed'));
    return Promise.resolve();
  };
  FakeAudio.prototype.pause = function () {
    this.pauseCalls++;
  };
  app.sandbox.Audio = FakeAudio;
  return { instances: instances, FakeAudio: FakeAudio };
}

function installExportMocks(app) {
  const calls = { revoke: [], appended: [], removed: [], clicked: [] };
  let blobParts = null;
  app.sandbox.Blob = function (parts, options) {
    this.parts = parts;
    this.type = options && options.type;
    blobParts = parts;
  };
  app.sandbox.URL = {
    createObjectURL: function (blob) {
      calls.blob = blob;
      return 'blob:test';
    },
    revokeObjectURL: function (url) {
      calls.revoke.push(url);
    }
  };
  const anchor = {
    attrs: {},
    setAttribute: function (name, value) { this.attrs[name] = String(value); },
    click: function () { calls.clicked.push(this); }
  };
  const body = {
    children: [],
    appendChild: function (node) { this.children.push(node); calls.appended.push(node); },
    removeChild: function (node) {
      this.children = this.children.filter((child) => child !== node);
      calls.removed.push(node);
    }
  };
  app.document.body = body;
  app.document.createElement = function (tag) {
    return tag === 'a' ? anchor : {};
  };
  return {
    calls: calls,
    anchor: anchor,
    body: body,
    getBlobParts: function () { return blobParts; }
  };
}

test('settings gear is on every screen, modal has all controls and dark theme persists', () => {
  const app = loadApp();
  assert.ok(app.rootEl.innerHTML.includes('data-action="open-settings"'));
  assert.ok(app.rootEl.innerHTML.includes('data-key="settings-trigger"'));
  assert.ok(app.rootEl.innerHTML.includes('aria-label="Настройки"'));

  app.click('open-chapter', 'ch01');
  assert.ok(app.rootEl.innerHTML.includes('data-key="settings-trigger"'));
  app.click('home');

  app.click('open-chapter', 'ch01');
  app.click('start-chapter', 'ch01');
  assert.ok(app.rootEl.innerHTML.includes('data-key="settings-trigger"'));
  for (let i = 0; i < 3; i++) {
    app.click('mark-card-solved');
    app.click('next');
  }
  assert.ok(app.rootEl.innerHTML.includes('class="screen result"'));
  assert.ok(app.rootEl.innerHTML.includes('data-key="settings-trigger"'));
  app.click('home');
  app.click('open-stats');
  assert.ok(app.rootEl.innerHTML.includes('data-key="settings-trigger"'));
  assert.ok(app.rootEl.innerHTML.includes('class="screen stats"'));
  app.click('home');

  app.click('open-settings');
  let html = app.rootEl.innerHTML;
  assert.ok(html.includes('role="dialog"'));
  assert.ok(html.includes('aria-modal="true"'));
  assert.ok(html.includes('Настройки'));
  assert.ok(html.includes('Тёмная тема'));
  assert.ok(html.includes('Тёмное оформление интерфейса'));
  assert.ok(html.includes('Оформление, музыка и данные'));
  assert.equal((html.match(/class="settings-card"/g) || []).length, 3);
  assert.ok(html.includes('icon-button settings-close'));
  assert.ok(html.includes('aria-label="Закрыть" title="Закрыть"'));
  assert.ok(html.includes('data-action="toggle-theme"'));
  assert.ok(/data-action="toggle-theme"[^>]*role="switch"[^>]*aria-checked="false"[^>]*aria-pressed="false"/.test(html));
  assert.ok(html.includes('data-action="toggle-music"'));
  assert.ok(html.includes('When on deadline'));
  assert.ok(html.includes('>When on deadline</button>'));
  assert.ok(html.includes('Резервная копия и перенос между браузерами'));
  assert.ok(html.includes('<label for="music-volume">Громкость</label>'));
  assert.ok(html.includes('data-role="volume-slider"'));
  assert.ok(html.includes('data-key="volume-slider"'));
  assert.ok(html.includes('aria-label="Громкость"'));
  assert.ok(html.includes('data-action="export-progress"'));
  assert.ok(html.includes('data-action="import-progress"'));
  assert.ok(html.includes('data-role="import-file"'));
  assert.ok(html.includes('accept="application/json,.json"'));
  assert.ok(html.includes('Закрыть'));

  assert.equal(app.document.documentElement.getAttribute('data-theme'), null);
  app.click('toggle-theme');
  assert.equal(app.saved().settings.theme, 'dark');
  assert.equal(app.document.documentElement.getAttribute('data-theme'), 'dark');
  html = app.rootEl.innerHTML;
  assert.ok(html.includes('role="dialog"'));
  assert.ok(/data-action="toggle-theme"[^>]*aria-checked="true"[^>]*aria-pressed="true"/.test(html));
  app.click('toggle-theme');
  assert.equal(app.saved().settings.theme, 'light');
  assert.equal(app.document.documentElement.getAttribute('data-theme'), null);
  assert.ok(/data-action="toggle-theme"[^>]*aria-checked="false"[^>]*aria-pressed="false"/.test(app.rootEl.innerHTML));

  let focusedSelector = null;
  app.rootEl.querySelector = function (selector) {
    focusedSelector = selector;
    return { focus: function () {} };
  };
  app.document.listeners.keydown({ key: 'Escape', preventDefault: function () {} });
  assert.equal(focusedSelector, '[data-key="settings-trigger"]');
  assert.equal(app.rootEl.innerHTML.includes('role="dialog"'), false);

  const darkApp = loadApp(APP_DATA, {
    'stsr-cards-v1': JSON.stringify({
      version: 1,
      cards: {},
      session: null,
      settings: { theme: 'dark', volume: 0.3 }
    })
  });
  assert.equal(darkApp.document.documentElement.getAttribute('data-theme'), 'dark');
  darkApp.click('open-settings');
  assert.ok(/data-action="toggle-theme"[^>]*aria-checked="true"[^>]*aria-pressed="true"/.test(darkApp.rootEl.innerHTML));
  assert.ok(darkApp.rootEl.innerHTML.includes('value="30"'));
  assert.ok(darkApp.rootEl.innerHTML.includes('30%'));
});

test('When on deadline plays the local playlist, advances on ended, updates volume and handles errors', async () => {
  const app = loadApp();
  const env = installFakeAudio(app);
  app.click('open-settings');
  assert.equal(env.instances.length, 0);
  assert.ok(app.rootEl.innerHTML.includes('<div class="music-status" data-role="music-status" aria-live="polite">Выкл</div>'));
  assert.ok(app.rootEl.innerHTML.includes('value="50"'));
  assert.ok(app.rootEl.innerHTML.includes('50%'));

  app.click('toggle-music');
  assert.equal(env.instances.length, 1);
  const audio = env.instances[0];
  assert.equal(audio.preload, 'none');
  assert.equal(audio.src, 'audio/beethoven-symphony-5-allegro-con-brio.mp3');
  assert.equal(audio.playCalls, 1);
  assert.equal(audio.volume, 0.5);
  assert.ok(/data-action="toggle-music"[^>]*aria-pressed="true"/.test(app.rootEl.innerHTML));
  assert.ok(app.rootEl.innerHTML.includes('Играет: Бетховен — Симфония № 5, Allegro con brio'));

  audio.listeners.ended();
  assert.equal(audio.src, 'audio/mozart-requiem-dies-irae.mp3');
  assert.equal(audio.playCalls, 2);
  assert.ok(app.rootEl.innerHTML.includes('Играет: Моцарт — Реквием, Dies irae'));
  for (let i = 0; i < 4; i++) audio.listeners.ended();
  assert.equal(audio.src, 'audio/beethoven-symphony-5-allegro-con-brio.mp3');

  let valueEl = { textContent: '' };
  app.rootEl.querySelector = function (selector) {
    return selector === '[data-role="volume-value"]' ? valueEl : null;
  };
  app.rootEl.listeners.input({
    target: {
      value: '75',
      getAttribute: function (name) { return name === 'data-role' ? 'volume-slider' : null; }
    }
  });
  assert.equal(audio.volume, 0.75);
  assert.equal(app.saved().settings.volume, 0.75);
  assert.equal(valueEl.textContent, '75%');
  assert.ok(app.rootEl.innerHTML.includes('role="dialog"'));

  app.rootEl.querySelector = function () { return null; };
  app.click('toggle-music');
  assert.equal(audio.pauseCalls, 1);
  assert.ok(/data-action="toggle-music"[^>]*aria-pressed="false"/.test(app.rootEl.innerHTML));
  assert.ok(app.rootEl.innerHTML.includes('>Выкл<'));
  assert.equal(app.saved().settings.volume, 0.75);

  app.click('toggle-music');
  audio.listeners.error();
  assert.ok(app.rootEl.innerHTML.includes('Не удалось воспроизвести трек'));
  assert.equal(app.saved().settings.volume, 0.75);

  const rejectedApp = loadApp();
  const rejectedEnv = installFakeAudio(rejectedApp, { reject: true });
  rejectedApp.click('open-settings');
  rejectedApp.click('toggle-music');
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(rejectedEnv.instances.length, 1);
  assert.ok(rejectedApp.rootEl.innerHTML.includes('Не удалось воспроизвести трек'));
  assert.ok(/data-action="toggle-music"[^>]*aria-pressed="false"/.test(rejectedApp.rootEl.innerHTML));

  const noAudioApp = loadApp();
  delete noAudioApp.sandbox.Audio;
  noAudioApp.click('open-settings');
  assert.doesNotThrow(() => noAudioApp.click('toggle-music'));
  assert.ok(noAudioApp.rootEl.innerHTML.includes('Не удалось воспроизвести трек'));
});

test('global hotkeys focus search, select visible options, toggle theme/music and ignore typing', () => {
  const choiceData = {
    meta: { version: 1 },
    chapters: [{ id: 'ch01', title: 'Раздел', questions: [1] }],
    questions: { '1': 'Вопрос' },
    cards: [{
      id: 'c01', type: 'choice4', facts: ['f1'], q: 1, chapter: 'ch01', level: 1,
      prompt: 'Выберите', options: ['A', 'B', 'C', 'D'], answer: 0, explain: 'A'
    }]
  };
  const app = loadApp(choiceData);
  let focused = 0;
  let prevented = false;
  app.rootEl.querySelector = function (selector) {
    if (selector === '[data-role="search-input"]') {
      return { focus: function () { focused++; } };
    }
    return null;
  };
  app.document.listeners.keydown({
    key: '/',
    target: { tagName: 'BODY' },
    preventDefault: function () { prevented = true; }
  });
  assert.equal(prevented, true);
  assert.equal(focused, 1);

  prevented = false;
  focused = 0;
  app.document.listeners.keydown({
    key: '/',
    target: { tagName: 'INPUT' },
    preventDefault: function () { prevented = true; }
  });
  assert.equal(prevented, false);
  assert.equal(focused, 0);

  const themeApp = loadApp();
  themeApp.document.listeners.keydown({
    key: 't',
    target: { tagName: 'BODY' },
    preventDefault: function () {}
  });
  assert.equal(themeApp.saved().settings.theme, 'dark');
  assert.equal(themeApp.document.documentElement.getAttribute('data-theme'), 'dark');
  themeApp.document.listeners.keydown({
    key: 't',
    target: { tagName: 'INPUT' },
    preventDefault: function () {}
  });
  assert.equal(themeApp.saved().settings.theme, 'dark');
  themeApp.document.listeners.keydown({
    key: 't',
    target: { tagName: 'BODY' },
    preventDefault: function () {}
  });
  assert.equal(themeApp.saved().settings.theme, 'light');
  assert.equal(themeApp.document.documentElement.getAttribute('data-theme'), null);

  const musicApp = loadApp();
  const env = installFakeAudio(musicApp);
  musicApp.document.listeners.keydown({
    key: 'm',
    target: { tagName: 'BODY' },
    preventDefault: function () {}
  });
  assert.equal(env.instances.length, 1);
  assert.equal(env.instances[0].playCalls, 1);
  musicApp.document.listeners.keydown({
    key: 'm',
    target: { tagName: 'INPUT' },
    preventDefault: function () {}
  });
  assert.equal(env.instances[0].pauseCalls, 0);
  musicApp.document.listeners.keydown({
    key: 'm',
    target: { tagName: 'BODY' },
    preventDefault: function () {}
  });
  assert.equal(env.instances[0].pauseCalls, 1);

  app.rootEl.querySelector = function () { return null; };
  app.click('open-chapter', 'ch01');
  app.click('start-chapter', 'ch01');
  assert.equal(app.rootEl.innerHTML.includes('is-selected'), false);
  app.document.listeners.keydown({
    key: '1',
    target: { tagName: 'BODY' },
    preventDefault: function () {}
  });
  assert.ok(app.rootEl.innerHTML.includes('is-selected'));
  const tfApp = loadApp(singleCardData({ type: 'truefalse', prompt: 'Утверждение', answer: true }));
  tfApp.click('open-chapter', 'ch01');
  tfApp.click('start-chapter', 'ch01');
  tfApp.document.listeners.keydown({
    key: '2',
    target: { tagName: 'BODY' },
    preventDefault: function () {}
  });
  assert.ok(/data-action="truefalse" data-value="false"[^>]*aria-pressed="true"/.test(tfApp.rootEl.innerHTML));
  tfApp.document.listeners.keydown({
    key: '1',
    target: { tagName: 'INPUT' },
    preventDefault: function () {}
  });
  assert.ok(/data-action="truefalse" data-value="false"[^>]*aria-pressed="true"/.test(tfApp.rootEl.innerHTML));
  tfApp.document.listeners.keydown({
    key: '8',
    target: { tagName: 'BODY' },
    preventDefault: function () {}
  });
  assert.ok(/data-action="truefalse" data-value="false"[^>]*aria-pressed="true"/.test(tfApp.rootEl.innerHTML));
  tfApp.click('check');
  const beforeFeedback = tfApp.rootEl.innerHTML;
  tfApp.document.listeners.keydown({
    key: '1',
    target: { tagName: 'BODY' },
    preventDefault: function () {}
  });
  assert.equal(tfApp.rootEl.innerHTML, beforeFeedback);
});

test('question and card bookmarks stay independent, persist and union in the bookmarks lesson', () => {
  const app = loadApp();
  assert.ok(/data-action="start-bookmarks"[^>]*disabled/.test(app.rootEl.innerHTML));
  assert.ok(app.rootEl.innerHTML.includes('Закладки (0)'));
  app.click('open-chapter', 'ch01');
  assert.ok(app.rootEl.innerHTML.includes('data-action="toggle-question-bookmark"'));
  assert.ok(app.rootEl.innerHTML.includes('aria-label="Добавить вопрос в закладки"'));
  assert.ok(app.rootEl.innerHTML.includes('title="Добавить вопрос в закладки"'));
  const focus = captureFocus(app);
  app.click('toggle-question-bookmark', '1');
  assert.deepEqual(app.saved().bookmarkedQuestions, [1]);
  assert.deepEqual(app.saved().bookmarks, []);
  assert.ok(app.rootEl.innerHTML.includes('class="screen chapter"'));
  assert.ok(/data-key="question-bookmark-1"[^>]*aria-pressed="true"/.test(app.rootEl.innerHTML));
  assert.ok(app.rootEl.innerHTML.includes('aria-label="Убрать вопрос из закладок"'));
  assert.ok(app.rootEl.innerHTML.includes('title="Убрать вопрос из закладок"'));
  assert.equal(focus[focus.length - 1], 'question-bookmark-1');

  app.click('home');
  assert.ok(app.rootEl.innerHTML.includes('Закладки (2)'));
  assert.equal(/data-action="start-bookmarks"[^>]*disabled/.test(app.rootEl.innerHTML), false);
  app.click('start-bookmarks');
  assert.equal(app.saved().session.mode, 'bookmarks');
  assert.equal(app.saved().session.total, 2);
  assert.deepEqual(app.saved().session.scope.slice().sort(), ['c01', 'c02']);
  assert.ok(/data-key="toggle-bookmark"[^>]*aria-pressed="false"/.test(app.rootEl.innerHTML));
  assert.ok(app.rootEl.innerHTML.includes('aria-label="Добавить карточку в закладки"'));

  app.click('exit-session');
  app.click('dialog-confirm');
  assert.ok(app.rootEl.innerHTML.includes('class="screen home"'));
  app.click('open-chapter', 'ch01');
  app.click('start-question', '1');
  assert.ok(/data-key="toggle-bookmark"[^>]*aria-pressed="false"/.test(app.rootEl.innerHTML));
  assert.ok(app.rootEl.innerHTML.includes('aria-label="Добавить карточку в закладки"'));
  assert.ok(app.rootEl.innerHTML.includes('title="Добавить карточку в закладки"'));
  app.click('toggle-bookmark');
  assert.deepEqual(app.saved().bookmarks, ['c01']);
  assert.deepEqual(app.saved().bookmarkedQuestions, [1]);
  assert.ok(/data-key="toggle-bookmark"[^>]*aria-pressed="true"/.test(app.rootEl.innerHTML));
  assert.ok(app.rootEl.innerHTML.includes('aria-label="Убрать из закладок"'));
  assert.ok(app.rootEl.innerHTML.includes('title="Убрать из закладок"'));

  app.click('dont-know');
  assert.ok(app.rootEl.innerHTML.includes('data-action="override-correct"'));
  app.click('toggle-bookmark');
  assert.deepEqual(app.saved().bookmarks, []);
  assert.ok(app.rootEl.innerHTML.includes('data-action="override-correct"'));
  assert.ok(/data-key="toggle-bookmark"[^>]*aria-pressed="false"/.test(app.rootEl.innerHTML));
  app.click('toggle-bookmark');
  assert.deepEqual(app.saved().bookmarks, ['c01']);
  assert.ok(app.rootEl.innerHTML.includes('data-action="override-correct"'));

  app.click('exit-session');
  app.click('dialog-confirm');
  assert.ok(app.rootEl.innerHTML.includes('class="screen chapter"'));
  assert.ok(/data-key="question-bookmark-1"[^>]*aria-pressed="true"/.test(app.rootEl.innerHTML));
  app.click('toggle-question-bookmark', '1');
  assert.deepEqual(app.saved().bookmarkedQuestions, []);
  assert.deepEqual(app.saved().bookmarks, ['c01']);
  assert.ok(/data-key="question-bookmark-1"[^>]*aria-pressed="false"/.test(app.rootEl.innerHTML));
  assert.ok(app.rootEl.innerHTML.includes('aria-label="Добавить вопрос в закладки"'));

  app.click('home');
  assert.ok(app.rootEl.innerHTML.includes('Закладки (1)'));
  assert.equal(/data-action="start-bookmarks"[^>]*disabled/.test(app.rootEl.innerHTML), false);
  app.click('start-bookmarks');
  assert.equal(app.saved().session.mode, 'bookmarks');
  assert.equal(app.saved().session.total, 1);
  assert.deepEqual(app.saved().session.scope, ['c01']);
  assert.ok(/data-key="toggle-bookmark"[^>]*aria-pressed="true"/.test(app.rootEl.innerHTML));
  assert.ok(app.rootEl.innerHTML.includes('aria-label="Убрать из закладок"'));
});

test('statistics screen opens from home, shows tables and starts a question lesson', () => {
  const app = loadApp();
  app.click('open-stats');
  const html = app.rootEl.innerHTML;
  assert.ok(html.includes('class="screen stats"'));
  assert.ok(html.includes('<h1 class="h1">Статистика</h1>'));
  assert.ok(html.includes('<table'));
  assert.ok(html.includes('<th scope="col">Раздел</th>'));
  assert.ok(html.includes('<th scope="col">Тип</th>'));
  assert.ok(html.includes('data-action="start-stats-question"'));
  assert.ok(html.includes('data-action="home"'));
  app.click('start-stats-question', '1');
  assert.equal(app.saved().session.mode, 'question');
  assert.equal(app.saved().session.q, 1);
  assert.ok(app.rootEl.innerHTML.includes('Утверждение 1'));
});

test('export progress downloads the full JSON payload with bookmarks and settings', () => {
  const app = loadApp();
  app.click('open-chapter', 'ch01');
  app.click('toggle-question-bookmark', '1');
  app.click('start-question', '1');
  app.click('toggle-bookmark');
  app.click('exit-session');
  app.click('dialog-confirm');
  app.click('home');
  app.click('open-settings');
  app.click('toggle-theme');
  app.rootEl.listeners.input({
    target: {
      value: '60',
      getAttribute: function (name) { return name === 'data-role' ? 'volume-slider' : null; }
    }
  });
  const mocks = installExportMocks(app);
  app.click('export-progress');
  assert.equal(mocks.calls.clicked.length, 1);
  assert.equal(mocks.calls.appended.length, 1);
  assert.equal(mocks.calls.removed.length, 1);
  assert.equal(mocks.anchor.attrs.href, 'blob:test');
  assert.equal(mocks.anchor.attrs.download, mocks.anchor.download);
  assert.match(mocks.anchor.attrs.download, /^stsr-progress-\d{4}-\d{2}-\d{2}\.json$/);
  assert.deepEqual(mocks.calls.revoke, ['blob:test']);
  const payload = JSON.parse(mocks.getBlobParts()[0]);
  assert.equal(payload.version, 1);
  assert.deepEqual(payload.bookmarks, ['c01']);
  assert.deepEqual(payload.bookmarkedQuestions, [1]);
  assert.deepEqual(payload.settings, { theme: 'dark', volume: 0.6 });
  assert.equal(typeof payload.cards, 'object');
  assert.ok(Array.isArray(payload.disabledQuestions));
  assert.ok(Array.isArray(payload.disabledCards));
  assert.ok(app.rootEl.innerHTML.includes('Прогресс экспортирован'));

  const failApp = loadApp();
  failApp.click('open-settings');
  failApp.sandbox.URL = undefined;
  failApp.sandbox.Blob = undefined;
  failApp.click('export-progress');
  assert.ok(failApp.rootEl.innerHTML.includes('Не удалось экспортировать'));
});

test('import validates files, confirms replacement and restores state, bookmarks and settings', async () => {
  const app = loadApp();
  app.click('open-chapter', 'ch01');
  app.click('toggle-question-bookmark', '1');
  app.click('start-question', '1');
  app.click('toggle-bookmark');
  app.click('exit-session');
  app.click('dialog-confirm');
  app.click('home');
  app.click('open-settings');
  app.click('toggle-theme');
  assert.deepEqual(app.saved().bookmarks, ['c01']);
  assert.deepEqual(app.saved().bookmarkedQuestions, [1]);
  assert.equal(app.saved().settings.theme, 'dark');

  let fileClicks = 0;
  const baseQuery = app.rootEl.querySelector;
  app.rootEl.querySelector = function (selector) {
    if (selector === '[data-role="import-file"]') {
      return { click: function () { fileClicks++; } };
    }
    return baseQuery.call(this, selector);
  };
  app.click('import-progress');
  assert.equal(fileClicks, 1);

  function changeFile(file) {
    app.rootEl.listeners.change({
      target: {
        value: 'selected',
        files: [file],
        getAttribute: function (name) { return name === 'data-role' ? 'import-file' : null; }
      }
    });
  }
  await Promise.resolve();
  await Promise.resolve();

  changeFile({ text: function () { return Promise.resolve('not json'); } });
  await Promise.resolve();
  await Promise.resolve();
  assert.ok(app.rootEl.innerHTML.includes('Не удалось импортировать: неверный файл'));
  assert.ok(app.rootEl.innerHTML.includes('role="dialog"'));
  assert.deepEqual(app.saved().bookmarks, ['c01']);
  assert.equal(app.saved().settings.theme, 'dark');

  changeFile({ text: function () { return Promise.resolve(JSON.stringify({ version: 2, cards: {} })); } });
  await Promise.resolve();
  await Promise.resolve();
  assert.ok(app.rootEl.innerHTML.includes('Не удалось импортировать: неверный файл'));
  assert.deepEqual(app.saved().bookmarks, ['c01']);

  const imported = {
    version: 1,
    cards: {
      c01: { box: 4, lapses: 0, relearn: false, relearnHits: 0, deferred: false, due: 0, lastSeen: 1, seen: true, correct: true }
    },
    session: null,
    disabledQuestions: [2],
    disabledCards: [],
    bookmarks: ['c02'],
    bookmarkedQuestions: [2],
    settings: { theme: 'light', volume: 0.25 }
  };
  changeFile({ text: function () { return Promise.resolve(JSON.stringify(imported)); } });
  await Promise.resolve();
  await Promise.resolve();
  assert.ok(app.rootEl.innerHTML.includes('Заменить текущий прогресс?'));
  assert.ok(app.rootEl.innerHTML.includes('Импортировать'));
  app.click('dialog-cancel');
  assert.deepEqual(app.saved().bookmarks, ['c01']);
  assert.deepEqual(app.saved().bookmarkedQuestions, [1]);
  assert.equal(app.saved().settings.theme, 'dark');
  assert.equal(app.saved().session, null);

  app.click('open-settings');
  changeFile({ text: function () { return Promise.resolve(JSON.stringify(imported)); } });
  await Promise.resolve();
  await Promise.resolve();
  app.click('dialog-confirm');
  const saved = app.saved();
  assert.equal(saved.cards.c01.box, 4);
  assert.deepEqual(saved.bookmarks, ['c02']);
  assert.deepEqual(saved.bookmarkedQuestions, [2]);
  assert.deepEqual(saved.settings, { theme: 'light', volume: 0.25 });
  assert.deepEqual(saved.disabledQuestions, [2]);
  assert.equal(saved.session, null);
  assert.equal(app.document.documentElement.getAttribute('data-theme'), null);
  assert.ok(app.rootEl.innerHTML.includes('class="screen home"'));
  assert.equal(app.rootEl.innerHTML.includes('role="dialog"'), false);
});

test('playlist references existing mp3 audio files matching CREDITS', () => {
  const appSource = fs.readFileSync(path.join(ROOT, 'app/js/app.js'), 'utf8');
  const files = Array.from(appSource.matchAll(/file:\s*'audio\/([^']+)'/g)).map((match) => match[1]);
  const expected = [
    'beethoven-symphony-5-allegro-con-brio.mp3',
    'mozart-requiem-dies-irae.mp3',
    'grieg-hall-of-the-mountain-king.mp3',
    'vivaldi-summer-presto.mp3',
    'beethoven-moonlight-sonata-presto.mp3'
  ];
  assert.deepEqual(files, expected);
  const credits = fs.readFileSync(path.join(ROOT, 'app/audio/CREDITS.md'), 'utf8');
  files.forEach((file) => {
    assert.ok(file.endsWith('.mp3'));
    assert.ok(fs.existsSync(path.join(ROOT, 'app/audio', file)), file + ' exists in app/audio');
    assert.ok(credits.includes('`' + file + '`'), file + ' listed in CREDITS.md');
  });
});

test('preferences changed during wrong-answer feedback survive override and markQuestionSolved', () => {
  const app = loadApp();
  const env = installFakeAudio(app);
  app.click('open-chapter', 'ch01');
  app.click('start-question', '1');
  app.click('truefalse', 'false');
  app.click('check');
  assert.ok(app.rootEl.innerHTML.includes('data-action="override-correct"'));
  app.click('toggle-bookmark');
  assert.deepEqual(app.saved().bookmarks, ['c01']);
  app.click('open-settings');
  app.click('toggle-theme');
  app.click('toggle-music');
  app.rootEl.listeners.input({
    target: {
      value: '80',
      getAttribute: function (name) { return name === 'data-role' ? 'volume-slider' : null; }
    }
  });
  assert.equal(env.instances[0].volume, 0.8);
  app.click('dialog-cancel');
  assert.ok(app.rootEl.innerHTML.includes('data-action="override-correct"'));
  app.click('override-correct');
  let saved = app.saved();
  assert.deepEqual(saved.bookmarks, ['c01']);
  assert.deepEqual(saved.settings, { theme: 'dark', volume: 0.8 });
  assert.equal(app.document.documentElement.getAttribute('data-theme'), 'dark');
  assert.equal(env.instances[0].volume, 0.8);

  const app2 = loadApp();
  app2.click('open-chapter', 'ch01');
  app2.click('start-question', '1');
  app2.click('truefalse', 'false');
  app2.click('check');
  app2.click('toggle-bookmark');
  app2.click('open-settings');
  app2.click('toggle-theme');
  app2.click('dialog-cancel');
  app2.click('mark-question-solved');
  saved = app2.saved();
  assert.deepEqual(saved.bookmarks, ['c01']);
  assert.equal(saved.settings.theme, 'dark');
  assert.equal(app2.document.documentElement.getAttribute('data-theme'), 'dark');
});

test('import rejects malformed sessions, opens valid unfinished sessions and applies imported volume', async () => {
  const app = loadApp();
  const env = installFakeAudio(app);
  app.click('open-settings');
  app.click('toggle-music');
  assert.equal(env.instances.length, 1);
  let query = app.rootEl.querySelector;

  function changeFile(textOrPromise) {
    app.rootEl.listeners.change({
      target: {
        value: 'picked',
        files: [{
          text: function () {
            return textOrPromise && typeof textOrPromise.then === 'function'
              ? textOrPromise : Promise.resolve(textOrPromise);
          }
        }],
        getAttribute: function (name) { return name === 'data-role' ? 'import-file' : null; }
      }
    });
  }

  const malformed = {
    version: 1,
    cards: {},
    session: {
      mode: 'question',
      scope: ['c01'],
      pending: ['c01'],
      retry: [],
      total: 1,
      resolvedCount: 0,
      current: 'c01'
    }
  };
  changeFile(JSON.stringify(malformed));
  await Promise.resolve();
  await Promise.resolve();
  assert.ok(app.rootEl.innerHTML.includes('Не удалось импортировать: неверный файл'));
  assert.ok(app.rootEl.innerHTML.includes('Настройки'));
  assert.equal(env.instances[0].volume, 0.5);
  assert.equal(app.saved() && app.saved().session, null);

  const validSession = {
    mode: 'question',
    chapter: 'ch01',
    q: 1,
    scope: ['c01', 'c02'],
    total: 2,
    pending: ['c02'],
    retry: [],
    resolved: [],
    resolvedCount: 0,
    current: 'c01',
    mistakes: [],
    errors: {},
    recentTypes: [],
    lastCard: null,
    factPos: {},
    factCard: {},
    answered: 0,
    startedAt: 0,
    finished: false
  };
  changeFile(JSON.stringify({
    version: 1,
    cards: {},
    session: validSession,
    disabledQuestions: [],
    disabledCards: [],
    bookmarks: ['c02'],
    bookmarkedQuestions: [2],
    settings: { theme: 'dark', volume: 0.2 }
  }));
  await Promise.resolve();
  await Promise.resolve();
  assert.ok(app.rootEl.innerHTML.includes('Заменить текущий прогресс?'));
  app.click('dialog-confirm');
  assert.ok(app.rootEl.innerHTML.includes('class="screen card"'));
  assert.ok(app.rootEl.innerHTML.includes('Утверждение 1'));
  assert.equal(app.saved().session.current, 'c01');
  assert.equal(app.saved().session.mode, 'question');
  assert.equal(env.instances[0].volume, 0.2);
  assert.equal(app.document.documentElement.getAttribute('data-theme'), 'dark');
  assert.ok(query);
});

test('dialog copy status is scoped and settings/music live regions are populated after render', async () => {
  const app = loadApp();
  app.click('open-chapter', 'ch01');
  app.click('open-card-settings', '1');
  assert.ok(app.rootEl.innerHTML.includes('data-action="copy-code"'));
  const dialogStatus = { textContent: '' };
  const mainStatus = { textContent: 'main' };
  app.rootEl.querySelector = function (selector) {
    if (selector === '.dialog [data-role="copy-status"]') return dialogStatus;
    if (selector === '[data-role="copy-status"]') return mainStatus;
    return null;
  };
  app.sandbox.navigator = {
    clipboard: { writeText: function () { return Promise.resolve(); } }
  };
  const codeEl = { textContent: 'int x = 1;' };
  const block = { querySelector: function (selector) { return selector === 'code' ? codeEl : null; } };
  const button = {
    textContent: 'Копировать',
    getAttribute: function (name) { return name === 'data-action' ? 'copy-code' : null; },
    closest: function (selector) { return selector === '.code-block' ? block : null; }
  };
  app.rootEl.listeners.click({
    target: { closest: function (selector) { return selector === '[data-action]' ? button : null; } },
    preventDefault: function () {},
    stopPropagation: function () {}
  });
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(dialogStatus.textContent, 'Код скопирован');
  assert.equal(mainStatus.textContent, 'main');

  const app2 = loadApp();
  installFakeAudio(app2);
  let musicEl = { textContent: 'stale' };
  let settingsEl = { textContent: 'stale' };
  const baseQuery = app2.rootEl.querySelector;
  app2.rootEl.querySelector = function (selector) {
    if (selector.indexOf('music-status') !== -1) return musicEl;
    if (selector.indexOf('settings-status') !== -1) return settingsEl;
    return baseQuery.call(this, selector);
  };
  app2.click('open-settings');
  assert.equal(musicEl.textContent, 'Выкл');
  assert.equal(settingsEl.textContent, '');
  app2.click('toggle-music');
  assert.equal(musicEl.textContent, 'Играет: Бетховен — Симфония № 5, Allegro con brio');
  app2.sandbox.URL = undefined;
  app2.sandbox.Blob = undefined;
  app2.click('export-progress');
  assert.equal(settingsEl.textContent, 'Не удалось экспортировать');
});

test('question, card and theme toggle buttons expose contextual aria-labels', () => {
  const app = loadApp();
  app.click('open-question-settings', 'ch01');
  assert.ok(app.rootEl.innerHTML.includes('aria-label="Вопрос 1: Первый вопрос — Включён"'));
  assert.ok(app.rootEl.innerHTML.includes('>Включён</button>'));
  app.click('toggle-question', '1');
  assert.ok(app.rootEl.innerHTML.includes('aria-label="Вопрос 1: Первый вопрос — Отключён"'));
  assert.ok(app.rootEl.innerHTML.includes('>Отключён</button>'));
  app.click('dialog-cancel');
  app.click('open-card-settings', '1');
  assert.ok(app.rootEl.innerHTML.includes('aria-label="Карточка вопроса 1: Утверждение 1 — Включена"'));
  assert.ok(app.rootEl.innerHTML.includes('>Включена</button>'));
  app.click('toggle-card', 'c01');
  assert.ok(app.rootEl.innerHTML.includes('aria-label="Карточка вопроса 1: Утверждение 1 — Отключена"'));
  assert.ok(app.rootEl.innerHTML.includes('>Отключена</button>'));
  app.click('dialog-cancel');
  app.click('open-settings');
  assert.ok(app.rootEl.innerHTML.includes('data-action="toggle-theme"'));
  assert.ok(app.rootEl.innerHTML.includes('aria-label="Тёмная тема"'));
});

test('keyboard focus moves to the result primary action when a lesson finishes', () => {
  const app = loadApp(singleCardData({ type: 'truefalse', prompt: 'Утверждение', answer: true }));
  app.click('open-chapter', 'ch01');
  app.click('start-chapter', 'ch01');
  const focus1 = captureFocus(app);
  app.click('mark-card-solved');
  app.click('next');
  assert.ok(app.rootEl.innerHTML.includes('class="screen result"'));
  assert.equal(focus1[focus1.length - 1], 'again');

  const app2 = loadApp(singleCardData({ type: 'truefalse', prompt: 'Утверждение', answer: true }));
  app2.click('open-chapter', 'ch01');
  app2.click('start-chapter', 'ch01');
  const focus2 = captureFocus(app2);
  app2.click('dont-know');
  app2.click('mark-question-solved');
  assert.ok(app2.rootEl.innerHTML.includes('class="screen result"'));
  assert.equal(focus2[focus2.length - 1], 'again');

  const app3 = loadApp(singleCardData({ type: 'truefalse', prompt: 'Утверждение', answer: true }));
  app3.click('open-chapter', 'ch01');
  app3.click('start-chapter', 'ch01');
  const focus3 = captureFocus(app3);
  app3.click('ask-exclude-question');
  app3.click('exclude-question-session');
  assert.ok(app3.rootEl.innerHTML.includes('class="screen result"'));
  assert.equal(focus3[focus3.length - 1], 'again');
});

test('cancelling import confirmation returns to Settings and stale async reads are ignored', async () => {
  const app = loadApp();
  app.click('open-settings');
  let resolveRead = null;
  const pendingRead = new Promise((resolve) => { resolveRead = resolve; });
  function changeFile(textPromise) {
    app.rootEl.listeners.change({
      target: {
        value: 'picked',
        files: [{ text: function () { return textPromise; } }],
        getAttribute: function (name) { return name === 'data-role' ? 'import-file' : null; }
      }
    });
  }
  changeFile(pendingRead);
  app.click('dialog-cancel');
  assert.equal(app.rootEl.innerHTML.includes('role="dialog"'), false);
  resolveRead(JSON.stringify({ version: 1, cards: {} }));
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(app.rootEl.innerHTML.includes('role="dialog"'), false);
  assert.equal(app.rootEl.innerHTML.includes('Не удалось импортировать'), false);
  assert.equal(app.saved() && app.saved().session, null);

  app.click('open-settings');
  const valid = JSON.stringify({
    version: 1, cards: {}, session: null,
    disabledQuestions: [], disabledCards: [], bookmarks: [],
    settings: { theme: 'light', volume: 0.5 }
  });
  changeFile(Promise.resolve(valid));
  await Promise.resolve();
  await Promise.resolve();
  assert.ok(app.rootEl.innerHTML.includes('Заменить текущий прогресс?'));
  app.click('dialog-cancel');
  assert.ok(app.rootEl.innerHTML.includes('role="dialog"'));
  assert.ok(app.rootEl.innerHTML.includes('Настройки'));
  assert.ok(app.rootEl.innerHTML.includes('data-action="toggle-theme"'));
  assert.ok(app.rootEl.innerHTML.includes('data-role="volume-slider"'));

  let resolveBad = null;
  const badRead = new Promise((resolve) => { resolveBad = resolve; });
  changeFile(badRead);
  app.click('dialog-cancel');
  resolveBad('not json');
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(app.rootEl.innerHTML.includes('role="dialog"'), false);
  assert.equal(app.rootEl.innerHTML.includes('Не удалось импортировать'), false);
});


test('list picker dialogs open wide with a header close and preserve internal scroll', () => {
  const app = loadApp();
  app.click('open-question-settings', 'ch01');
  let html = app.rootEl.innerHTML;
  assert.ok(html.includes('class="dialog dialog-picker"'));
  assert.ok(html.includes('class="dialog-picker-header"'));
  assert.ok(html.includes('class="dialog-scroll"'));
  assert.ok(html.includes('icon-button settings-close picker-close'));
  assert.ok(html.includes('aria-label="Закрыть" title="Закрыть"'));
  assert.equal((html.match(/data-key="dialog-cancel"/g) || []).length, 1);
  assert.equal((html.match(/data-action="dialog-cancel"/g) || []).length, 1);
  assert.equal(html.includes('class="dialog-actions"'), false);

  let dialogEl = { scrollTop: 20 };
  let listEl = { scrollTop: 140 };
  const insert = app.rootEl.insertAdjacentHTML.bind(app.rootEl);
  app.rootEl.querySelector = function (selector) {
    if (selector === '.dialog') return dialogEl;
    if (selector === '.dialog .dialog-scroll' || selector === '.dialog-scroll') return listEl;
    return null;
  };
  app.rootEl.insertAdjacentHTML = function (position, markup) {
    insert(position, markup);
    dialogEl = { scrollTop: 0 };
    listEl = { scrollTop: 0 };
  };
  app.click('toggle-question', '2');
  assert.equal(listEl.scrollTop, 140);
  assert.equal(dialogEl.scrollTop, 20);

  app.rootEl.querySelector = function () { return null; };
  app.click('dialog-cancel');
  assert.equal(app.rootEl.innerHTML.includes('role="dialog"'), false);

  const cardApp = loadApp();
  cardApp.click('open-card-settings', '1');
  html = cardApp.rootEl.innerHTML;
  assert.ok(html.includes('class="dialog dialog-picker"'));
  assert.ok(html.includes('class="dialog-picker-header"'));
  assert.ok(html.includes('Карточки вопроса 1'));
  assert.ok(html.includes('data-key="card-toggle-0"'));
  assert.equal((html.match(/data-key="dialog-cancel"/g) || []).length, 1);
  cardApp.click('dialog-cancel');
  assert.equal(cardApp.rootEl.innerHTML.includes('role="dialog"'), false);
});
