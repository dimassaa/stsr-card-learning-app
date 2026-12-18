'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../app/js/scheduler.js');
const Storage = require('../app/js/storage.js');

const TYPES = ['choice4', 'input', 'truefalse'];

function makeData(count, options) {
  options = options || {};
  const cards = [];
  for (let i = 0; i < count; i++) {
    cards.push({
      id: 'c' + String(i + 1).padStart(2, '0'),
      type: options.type ? options.type(i) : (options.types ? options.types[i % options.types.length] : TYPES[i % TYPES.length]),
      facts: options.facts ? options.facts(i) : ['f' + String(i + 1).padStart(2, '0')],
      q: options.q ? options.q(i) : 1 + Math.floor(i / 5),
      chapter: options.chapter ? options.chapter(i) : 'ch01',
      level: 2,
      prompt: 'Карточка ' + (i + 1)
    });
  }
  return {
    meta: { version: 1 },
    chapters: [
      { id: 'ch01', title: 'Глава 1', questions: [1, 2, 3, 4, 5, 6, 7, 8] },
      { id: 'ch02', title: 'Глава 2', questions: [5, 6, 7, 8] }
    ],
    questions: { '1': 'Вопрос 1', '2': 'Вопрос 2', '5': 'Вопрос 5' },
    cards: cards
  };
}

function start(data, state, mode, options) {
  options = options || {};
  return S.createSession(data, state, {
    mode: mode || 'mixed',
    chapter: options.chapter || null,
    q: options.q
  }, 0, () => 0.5);
}

function answerCurrent(data, state, session, correct, now) {
  return S.answer(data, state, session, session.current, correct, now || 0, () => 0.5);
}

function answerMany(data, state, session, count, correct, now) {
  for (let i = 0; i < count; i++) {
    answerCurrent(data, state, session, correct, now || 0);
  }
}

function retryEntry(session, id) {
  return session.retry.find((entry) => entry.id === id);
}

test('intervalMinutes: 3/10/30/60/120, half after 3 lapses, minimum 1 minute, cap 2 hours', () => {
  assert.equal(S.intervalMinutes(1, 0), 3);
  assert.equal(S.intervalMinutes(2, 0), 10);
  assert.equal(S.intervalMinutes(3, 0), 30);
  assert.equal(S.intervalMinutes(4, 0), 60);
  assert.equal(S.intervalMinutes(5, 0), 120);
  assert.equal(S.intervalMinutes(3, 3), 15);
  assert.equal(S.intervalMinutes(4, 3), 30);
  assert.equal(S.intervalMinutes(2, 3), 5);
  assert.equal(S.intervalMinutes(1, 3), 1.5);
  assert.equal(S.intervalMinutes(5, 3), 60);
  assert.equal(S.intervalMinutes(5, 10), 60);
});

test('correct answer advances the box and sets the due time from the interval table', () => {
  const data = makeData(3);
  const state = S.newState();
  const session = start(data, state);
  const id = session.current;
  S.answer(data, state, session, id, true, 1000, () => 0.5);
  assert.equal(state.cards[id].box, 1);
  assert.equal(state.cards[id].due, 1000 + 3 * 60 * 1000);
  assert.equal(state.cards[id].correct, true);
  assert.equal(session.resolvedCount, 1);
});

test('a card with 3 lapses gets half the interval', () => {
  const data = makeData(1);
  const state = S.newState();
  state.cards.c01 = {
    box: 3, lapses: 3, relearn: false, relearnHits: 0, deferred: false,
    due: 0, lastSeen: 0, seen: true, correct: true
  };
  const session = start(data, state);
  S.answer(data, state, session, session.current, true, 0, () => 0.5);
  assert.equal(state.cards.c01.box, 4);
  assert.equal(state.cards.c01.due, 30 * 60 * 1000);
});

test('wrong answers return the card after 5, then 3, then 2 other cards and never raise X', () => {
  const data = makeData(30);
  const state = S.newState();
  const session = start(data, state);
  const target = session.current;

  answerCurrent(data, state, session, false);
  assert.deepEqual(retryEntry(session, target), { id: target, wait: 5 });
  assert.equal(session.resolvedCount, 0);
  answerMany(data, state, session, 5, true);
  assert.equal(session.current, target);
  assert.equal(session.resolvedCount, 5);

  answerCurrent(data, state, session, false);
  assert.deepEqual(retryEntry(session, target), { id: target, wait: 3 });
  assert.equal(session.resolvedCount, 5);
  answerMany(data, state, session, 3, true);
  assert.equal(session.current, target);
  assert.equal(session.resolvedCount, 8);

  answerCurrent(data, state, session, false);
  assert.deepEqual(retryEntry(session, target), { id: target, wait: 2 });
  assert.equal(session.resolvedCount, 8);
  answerMany(data, state, session, 2, true);
  assert.equal(session.current, target);
  assert.equal(session.resolvedCount, 10);

  answerCurrent(data, state, session, true);
  assert.equal(session.resolvedCount, 11);
  assert.equal(state.cards[target].relearn, false);
  assert.equal(state.cards[target].box, 1);
});

test('a resolved card is never shown again; the lesson ends when every card is resolved', () => {
  const data = makeData(10);
  const state = S.newState();
  const session = start(data, state);
  const shown = [];

  let guard = 0;
  while (!session.finished && guard++ < 100) {
    assert.ok(session.current, 'queue must not be empty while cards are unresolved');
    shown.push(session.current);
    answerCurrent(data, state, session, true);
  }

  assert.equal(session.finished, true);
  assert.equal(session.current, null);
  assert.equal(session.resolvedCount, session.total);
  assert.equal(shown.length, session.total);
  assert.equal(session.answered, session.total);
  assert.deepEqual(shown.slice().sort(), session.scope.slice().sort());
  assert.equal(new Set(shown).size, shown.length, 'no duplicates inside a lesson');
});

test('a chapter lesson contains every chapter card exactly once and is not fixed at 20', () => {
  const data = makeData(30, { chapter: (i) => (i < 24 ? 'ch01' : 'ch02') });
  const state = S.newState();
  const session = start(data, state, 'chapter', { chapter: 'ch01' });

  const expected = data.cards.filter((card) => card.chapter === 'ch01').map((card) => card.id);
  assert.deepEqual(session.scope.slice().sort(), expected.sort());
  assert.equal(session.total, 24);
  assert.notEqual(session.total, S.MIXED_TARGET);
  assert.equal(new Set(session.scope).size, 24);

  let guard = 0;
  while (!session.finished && guard++ < 100) {
    answerCurrent(data, state, session, true);
  }
  assert.equal(session.resolvedCount, 24);
  assert.equal(session.finished, true);
});

test('a question lesson contains every card of that question', () => {
  const data = makeData(12, { q: (i) => (i < 6 ? 1 : 2) });
  const state = S.newState();
  const session = start(data, state, 'question', { chapter: 'ch01', q: 2 });

  const expected = data.cards.filter((card) => card.q === 2).map((card) => card.id);
  assert.deepEqual(session.scope.slice().sort(), expected.sort());
  assert.equal(session.total, 6);
  assert.equal(new Set(session.scope).size, 6);
});

test('mixed selects 20 unique cards and mistakes selects every error card', () => {
  const data = makeData(30);
  const state = S.newState();
  const mixed = start(data, state, 'mixed');
  assert.equal(mixed.scope.length, 20);
  assert.equal(mixed.total, 20);
  assert.equal(new Set(mixed.scope).size, 20);

  state.cards.c01 = {
    box: 0, lapses: 2, relearn: false, relearnHits: 0, deferred: false,
    due: 0, lastSeen: 0, seen: true, correct: true
  };
  state.cards.c04 = {
    box: 0, lapses: 0, relearn: true, relearnHits: 0, deferred: false,
    due: 0, lastSeen: 0, seen: true, correct: false
  };
  state.cards.c07 = {
    box: 1, lapses: 1, relearn: false, relearnHits: 0, deferred: false,
    due: 0, lastSeen: 0, seen: true, correct: true
  };
  const mistakes = start(data, state, 'mistakes');
  assert.deepEqual(mistakes.scope.slice().sort(), ['c01', 'c04']);
  assert.equal(mistakes.total, 2);

  const none = start(data, S.newState(), 'mistakes');
  assert.equal(none.finished, true);
  assert.equal(none.current, null);
});

test('correct answer resets lapses and removes the card from mistakes', () => {
  const data = makeData(3);
  const state = S.newState();
  state.cards.c01 = {
    box: 1, lapses: 2, relearn: false, relearnHits: 0, deferred: false,
    due: 0, lastSeen: 0, seen: true, correct: true
  };
  const session = start(data, state, 'chapter', { chapter: 'ch01' });
  assert.equal(session.current, 'c01');

  answerCurrent(data, state, session, true, 1000);

  assert.equal(state.cards.c01.lapses, 0);
  assert.equal(state.cards.c01.relearn, false);
  assert.equal(state.cards.c01.relearnHits, 0);
  assert.equal(S.computeStats(data, state).mistakes, 0);

  const mistakes = start(data, state, 'mistakes');
  assert.equal(mistakes.finished, true);
  assert.equal(mistakes.scope.indexOf('c01'), -1);
});

test('mistake then correct also clears lapses and leaves the mistakes scope', () => {
  const data = makeData(1);
  const state = S.newState();
  state.cards.c01 = {
    box: 1, lapses: 1, relearn: false, relearnHits: 0, deferred: false,
    due: 0, lastSeen: 0, seen: true, correct: true
  };
  const session = start(data, state, 'chapter', { chapter: 'ch01' });

  answerCurrent(data, state, session, false);
  assert.equal(state.cards.c01.lapses, 2);
  assert.equal(state.cards.c01.relearn, true);

  answerCurrent(data, state, session, true);
  assert.equal(state.cards.c01.lapses, 0);
  assert.equal(state.cards.c01.relearn, false);
  assert.equal(state.cards.c01.relearnHits, 0);
  assert.equal(S.computeStats(data, state).mistakes, 0);
  assert.equal(start(data, state, 'mistakes').finished, true);
});

test('computeStats mistakes decreases after a correct answer and the scope drops the card', () => {
  const data = makeData(2);
  const state = S.newState();
  state.cards.c01 = {
    box: 0, lapses: 2, relearn: true, relearnHits: 0, deferred: false,
    due: 0, lastSeen: 0, seen: true, correct: false
  };
  state.cards.c02 = {
    box: 0, lapses: 2, relearn: false, relearnHits: 0, deferred: false,
    due: 0, lastSeen: 0, seen: true, correct: true
  };
  assert.equal(S.computeStats(data, state).mistakes, 2);

  const session = start(data, state, 'chapter', { chapter: 'ch01' });
  assert.equal(session.current, 'c01');
  answerCurrent(data, state, session, true);

  assert.equal(S.computeStats(data, state).mistakes, 1);
  const mistakes = start(data, state, 'mistakes');
  assert.equal(mistakes.scope.indexOf('c01'), -1);
  assert.deepEqual(mistakes.scope, ['c02']);
});

test('mixed prioritizes open errors, then due cards, then new ones', () => {
  const data = makeData(8);
  const state = S.newState();
  state.cards.c05 = {
    box: 0, lapses: 1, relearn: true, relearnHits: 0, deferred: false,
    due: 0, lastSeen: 0, seen: true, correct: false
  };
  state.cards.c02 = {
    box: 1, lapses: 0, relearn: false, relearnHits: 0, deferred: false,
    due: 0, lastSeen: 0, seen: true, correct: true
  };
  const session = start(data, state, 'mixed');
  assert.equal(session.scope[0], 'c05');
  assert.ok(session.scope.indexOf('c02') < session.scope.indexOf('c01'));
});

test('after does not gate cards: every card is available in normal order', () => {
  const data = makeData(2);
  data.cards[1].after = data.cards[0].id;
  const state = S.newState();
  const session = start(data, state, 'chapter', { chapter: 'ch01' });
  assert.equal(session.scope.indexOf('c02') !== -1, true);
  assert.equal(session.current, 'c01');

  answerCurrent(data, state, session, false);
  assert.equal(session.current, 'c02', 'dependent card must not stay hidden');
});

test('chapter and question scopes ignore due dates', () => {
  const data = makeData(3);
  const state = S.newState();
  data.cards.forEach((card) => {
    state.cards[card.id] = {
      box: 4, lapses: 0, relearn: false, relearnHits: 0, deferred: false,
      due: 10 * 60 * 1000, lastSeen: 0, seen: true, correct: true
    };
  });
  const chapter = start(data, state, 'chapter', { chapter: 'ch01' });
  assert.equal(chapter.total, 3);
  assert.ok(chapter.current);
});

test('no immediate repeat, five-position fact gap and at most two same types when alternatives exist', () => {
  const data = makeData(30, {
    facts: (i) => (i === 0 || i === 1 ? ['shared'] : ['f' + String(i + 1).padStart(2, '0')])
  });
  const state = S.newState();
  const session = start(data, state, 'chapter', { chapter: 'ch01' });
  const cardsById = {};
  data.cards.forEach((card) => { cardsById[card.id] = card; });

  const seen = [];
  for (let i = 0; i < 15; i++) {
    seen.push(session.current);
    answerCurrent(data, state, session, true);
  }

  for (let i = 1; i < seen.length; i++) {
    assert.notEqual(seen[i], seen[i - 1], 'no immediate repeat');
  }

  const first = seen.indexOf('c01');
  const second = seen.indexOf('c02');
  assert.ok(first !== -1 && second !== -1);
  assert.ok(Math.abs(first - second) >= 5, 'cards on one fact must be at least 5 positions apart');

  const typed = makeData(30, { type: (i) => (i === 14 ? 'input' : 'choice4') });
  const typedState = S.newState();
  const typedSession = start(typed, typedState, 'chapter', { chapter: 'ch01' });
  const firstTypes = [];
  for (let i = 0; i < 3; i++) {
    firstTypes.push(typed.cards.find((card) => card.id === typedSession.current).type);
    answerCurrent(typed, typedState, typedSession, true);
  }
  assert.equal(firstTypes[2], 'input', 'a different type must break two identical types in a row');
});

test('session and progress survive a JSON round-trip; reset clears them', () => {
  const data = makeData(20);
  const state = S.newState();
  const session = start(data, state);
  state.session = session;
  answerMany(data, state, session, 3, true);
  const current = session.current;
  const resolved = session.resolvedCount;

  const restored = JSON.parse(JSON.stringify(state));
  assert.equal(restored.session.current, current);
  assert.equal(restored.session.resolvedCount, resolved);
  assert.equal(restored.cards.c01.box, 1);

  const backend = (() => {
    const map = {};
    return {
      getItem: (key) => (Object.prototype.hasOwnProperty.call(map, key) ? map[key] : null),
      setItem: (key, value) => { map[key] = String(value); },
      removeItem: (key) => { delete map[key]; }
    };
  })();
  const store = Storage.make(backend);
  assert.equal(store.save(state), true);
  const loaded = store.load();
  assert.equal(loaded.version, 1);
  assert.equal(loaded.session.current, current);
  assert.equal(loaded.session.resolvedCount, resolved);
  assert.equal(loaded.cards.c01.box, 1);
  assert.equal(store.clear(), true);
  assert.equal(store.load(), null);

  const fresh = S.newState();
  assert.deepEqual(fresh, {
    version: 1,
    cards: {},
    session: null,
    disabledQuestions: [],
    disabledCards: [],
    bookmarks: [],
    bookmarkedQuestions: [],
    settings: { theme: 'light', volume: 0.5 }
  });
});

test('computeStats counts learned, consolidated and mistakes per chapter', () => {
  const data = makeData(6);
  const state = S.newState();
  state.cards.c01 = { box: 3, lapses: 0, relearn: false, relearnHits: 0, deferred: false, due: 0, lastSeen: 0, seen: true, correct: true };
  state.cards.c02 = { box: 1, lapses: 2, relearn: false, relearnHits: 0, deferred: false, due: 0, lastSeen: 0, seen: true, correct: true };
  state.cards.c03 = { box: 0, lapses: 0, relearn: true, relearnHits: 0, deferred: false, due: 0, lastSeen: 0, seen: true, correct: true };
  const stats = S.computeStats(data, state);
  assert.equal(stats.total, 6);
  assert.equal(stats.learned, 2);
  assert.equal(stats.consolidated, 1);
  assert.equal(stats.mistakes, 2);
  assert.equal(stats.chapters[0].total, 6);
});

test('mixed fills exactly 20 in priority order: errors, then due, then new cards', () => {
  const data = makeData(30);
  const state = S.newState();
  for (let i = 1; i <= 5; i++) {
    const id = 'c' + String(i).padStart(2, '0');
    state.cards[id] = {
      box: 0, lapses: 1, relearn: true, relearnHits: 0, deferred: false,
      due: 0, lastSeen: 0, seen: true, correct: false
    };
  }
  for (let i = 6; i <= 15; i++) {
    const id = 'c' + String(i).padStart(2, '0');
    state.cards[id] = {
      box: 1, lapses: 0, relearn: false, relearnHits: 0, deferred: false,
      due: 0, lastSeen: 0, seen: true, correct: true
    };
  }

  const session = start(data, state, 'mixed');
  assert.equal(session.scope.length, 20);
  assert.equal(new Set(session.scope).size, 20);
  assert.deepEqual(session.scope.slice(0, 5), ['c01', 'c02', 'c03', 'c04', 'c05']);
  for (let i = 0; i < 10; i++) {
    const id = session.scope[5 + i];
    assert.ok(state.cards[id] && state.cards[id].seen, 'due card expected at ' + (5 + i));
  }
  for (let i = 15; i < 20; i++) {
    assert.equal(state.cards[session.scope[i]], undefined, 'unseen card expected at ' + i);
  }
});

test('mixed training is never empty when every card is scheduled in the future', () => {
  const data = makeData(30);
  const state = S.newState();
  data.cards.forEach((card) => {
    state.cards[card.id] = {
      box: 3, lapses: 0, relearn: false, relearnHits: 0, deferred: false,
      due: 10 * 60 * 1000, lastSeen: 0, seen: true, correct: true
    };
  });

  const session = start(data, state, 'mixed');
  assert.equal(session.finished, false);
  assert.equal(session.scope.length, S.MIXED_TARGET);
  assert.ok(session.current);
});

test('a one-card lesson requeues the card after a mistake until it is correct', () => {
  const data = makeData(1);
  const state = S.newState();
  const session = start(data, state, 'chapter', { chapter: 'ch01' });
  assert.equal(session.total, 1);

  answerCurrent(data, state, session, false);
  assert.equal(session.finished, false);
  assert.equal(session.resolvedCount, 0);
  assert.equal(session.current, 'c01');
  assert.equal(state.cards.c01.relearn, true);

  answerCurrent(data, state, session, true);
  assert.equal(session.finished, true);
  assert.equal(session.resolvedCount, 1);
  assert.equal(session.current, null);
  assert.equal(state.cards.c01.relearn, false);
  assert.equal(state.cards.c01.box, 1);
  assert.equal(state.cards.c01.due, 3 * 60 * 1000);
});

test('a pending retry survives a JSON round-trip and still returns after its other cards', () => {
  const data = makeData(10);
  const state = S.newState();
  const session = start(data, state, 'chapter', { chapter: 'ch01' });
  state.session = session;
  const target = session.current;

  answerCurrent(data, state, session, false);
  assert.deepEqual(retryEntry(session, target), { id: target, wait: 5 });

  const restored = JSON.parse(JSON.stringify(state));
  const session2 = restored.session;
  assert.deepEqual(retryEntry(session2, target), { id: target, wait: 5 });

  for (let i = 0; i < 5; i++) {
    S.answer(data, restored, session2, session2.current, true, 0, () => 0.5);
  }
  assert.equal(session2.current, target, 'retry must keep its place after reloading');
  assert.equal(session2.resolvedCount, 5);
});

function seeded(seed) {
  let value = seed >>> 0;
  return function () {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function progressedCard(overrides) {
  return Object.assign({
    box: 0, lapses: 0, relearn: false, relearnHits: 0, deferred: false,
    due: 0, lastSeen: 0, seen: false, correct: false
  }, overrides || {});
}

test('disabled collections: toggle helpers, no duplicates and old state tolerance', () => {
  const state = { version: 1, cards: {}, session: null };
  assert.equal(S.isQuestionDisabled(state, 1), false);
  assert.equal(S.isCardDisabled(state, 'c01'), false);

  assert.equal(S.setDisabledQuestion(state, 1, true), true);
  assert.equal(S.setDisabledQuestion(state, 1, true), true);
  assert.deepEqual(state.disabledQuestions, [1]);
  assert.equal(S.isQuestionDisabled(state, '1'), true);

  assert.equal(S.setDisabledCard(state, 'c01', true), true);
  assert.equal(S.setDisabledCard(state, 'c01', true), true);
  assert.deepEqual(state.disabledCards, ['c01']);
  assert.equal(S.isCardDisabled(state, 'c01'), true);

  assert.equal(S.setDisabledCard(state, 'c01', false), false);
  assert.equal(S.isCardDisabled(state, 'c01'), false);
  assert.equal(S.setDisabledQuestion(state, 1, false), false);
  assert.equal(S.isQuestionDisabled(state, 1), false);
  assert.deepEqual(state.disabledQuestions, []);

  const old = { version: 1, cards: {}, session: null };
  assert.equal(S.isQuestionDisabled(old, 1), false);
  assert.equal(S.isCardDisabled(old, 'c01'), false);
  assert.doesNotThrow(() => S.computeStats(makeData(1), old));
  assert.doesNotThrow(() => start(makeData(1), old, 'chapter', { chapter: 'ch01' }));
});

test('disabled questions and cards are excluded from chapter, question, mistakes, mixed and random', () => {
  const data = makeData(30);
  const state = S.newState();
  S.setDisabledQuestion(state, 1, true);
  S.setDisabledCard(state, 'c06', true);

  const chapter = start(data, state, 'chapter', { chapter: 'ch01' });
  assert.equal(chapter.total, 24);
  ['c01', 'c02', 'c03', 'c04', 'c05', 'c06'].forEach((id) => {
    assert.equal(chapter.scope.includes(id), false, id + ' must not be in chapter scope');
  });

  const question = start(data, state, 'question', { chapter: 'ch01', q: 1 });
  assert.equal(question.finished, true);
  assert.equal(question.total, 0);
  assert.deepEqual(question.scope, []);

  state.cards.c02 = progressedCard({ seen: true, lapses: 2, correct: true });
  state.cards.c06 = progressedCard({ seen: true, lapses: 2, correct: true });
  state.cards.c07 = progressedCard({ seen: true, lapses: 2, correct: true });
  const mistakes = start(data, state, 'mistakes');
  assert.deepEqual(mistakes.scope, ['c07']);

  const mixed = start(data, state, 'mixed');
  assert.equal(mixed.scope.length, S.MIXED_TARGET);
  assert.equal(new Set(mixed.scope).size, S.MIXED_TARGET);
  ['c01', 'c02', 'c03', 'c04', 'c05', 'c06'].forEach((id) => {
    assert.equal(mixed.scope.includes(id), false, id + ' must not be in mixed scope');
  });

  const random = S.createSession(data, state, { mode: 'random' }, 0, seeded(11));
  assert.equal(random.mode, 'random');
  assert.equal(random.chapter, null);
  assert.equal(random.q, null);
  assert.equal(random.scope.length, S.RANDOM_TARGET);
  assert.equal(new Set(random.scope).size, S.RANDOM_TARGET);
  ['c01', 'c02', 'c03', 'c04', 'c05', 'c06'].forEach((id) => {
    assert.equal(random.scope.includes(id), false, id + ' must not be in random scope');
  });
});

test('selectRandom includes every progress state, is deterministic and caps at 20 unique ids', () => {
  const data = makeData(8);
  const state = S.newState();
  state.cards.c01 = progressedCard({ seen: true, correct: true, box: 3, lastSeen: 1 });
  state.cards.c02 = progressedCard({ seen: true, correct: false, relearn: true, lapses: 2, lastSeen: 1 });
  state.cards.c03 = progressedCard({ seen: true, correct: true, box: 1, due: 50, lastSeen: 1 });
  S.setDisabledCard(state, 'c04', true);
  S.setDisabledQuestion(state, 2, true);

  assert.equal(S.RANDOM_TARGET, 20);
  const first = S.selectRandom(data, state, seeded(42));
  const second = S.selectRandom(data, state, seeded(42));
  assert.deepEqual(first, second);
  assert.deepEqual(first.slice().sort(), ['c01', 'c02', 'c03', 'c05']);

  const big = makeData(30);
  const bigState = S.newState();
  S.setDisabledQuestion(bigState, 6, true);
  const picked = S.selectRandom(big, bigState, seeded(7));
  assert.equal(picked.length, 20);
  assert.equal(new Set(picked).size, 20);
  assert.equal(picked.some((id) => big.cards.find((card) => card.id === id).q === 6), false);

  const session = S.createSession(big, bigState, { mode: 'random' }, 0, seeded(7));
  assert.deepEqual(session.scope, picked);
  assert.equal(session.total, 20);
  assert.equal(session.finished, false);
  assert.ok(session.current);
  assert.equal(session.scope.includes(session.current), true);

  const emptyState = S.newState();
  S.setDisabledQuestion(emptyState, 1, true);
  S.setDisabledQuestion(emptyState, 2, true);
  S.setDisabledQuestion(emptyState, 3, true);
  S.setDisabledQuestion(emptyState, 4, true);
  S.setDisabledQuestion(emptyState, 5, true);
  S.setDisabledQuestion(emptyState, 6, true);
  const empty = S.createSession(big, emptyState, { mode: 'random' }, 0, seeded(7));
  assert.equal(empty.finished, true);
  assert.equal(empty.total, 0);
  assert.deepEqual(empty.scope, []);
});

test('computeStats excludes disabled questions/cards and restores counters when re-enabled', () => {
  const data = makeData(6);
  const state = S.newState();
  state.cards.c01 = progressedCard({ seen: true, correct: true, box: 3, lapses: 2 });
  state.cards.c02 = progressedCard({ seen: true, correct: true, box: 1, lapses: 2 });
  state.cards.c03 = progressedCard({ seen: true, correct: true, box: 0, relearn: true });
  state.cards.c04 = progressedCard({ seen: true, correct: true, box: 3 });
  state.cards.c06 = progressedCard({ seen: true, correct: true, box: 4 });

  let stats = S.computeStats(data, state);
  assert.equal(stats.total, 6);
  assert.equal(stats.learned, 4);
  assert.equal(stats.consolidated, 3);
  assert.equal(stats.mistakes, 3);
  assert.equal(stats.chapters[0].total, 6);
  assert.equal(stats.chapters[0].learned, 4);
  assert.equal(stats.chapters[0].consolidated, 3);

  S.setDisabledCard(state, 'c01', true);
  S.setDisabledQuestion(state, 2, true);
  stats = S.computeStats(data, state);
  assert.equal(stats.total, 4);
  assert.equal(stats.learned, 2);
  assert.equal(stats.consolidated, 1);
  assert.equal(stats.mistakes, 2);
  assert.equal(stats.chapters.length, 2, 'chapters stay in the list');
  assert.equal(stats.chapters[0].total, 4);
  assert.equal(stats.chapters[0].learned, 2);
  assert.equal(stats.chapters[0].consolidated, 1);

  S.setDisabledCard(state, 'c01', false);
  S.setDisabledQuestion(state, 2, false);
  stats = S.computeStats(data, state);
  assert.equal(stats.total, 6);
  assert.equal(stats.learned, 4);
  assert.equal(stats.consolidated, 3);
  assert.equal(stats.mistakes, 3);
});

test('excludeQuestionFromSession removes only session q cards, keeps question enabled and survives JSON round-trip', () => {
  const data = makeData(10);
  const state = S.newState();
  const session = start(data, state, 'chapter', { chapter: 'ch01' });
  answerCurrent(data, state, session, false, 0);
  answerCurrent(data, state, session, true, 0);
  assert.equal(session.current, 'c03');
  assert.ok(session.resolved.includes('c02'));

  const returned = S.excludeQuestionFromSession(data, state, session, 1, 1000, () => 0.5);
  assert.equal(returned, session);
  const q1 = ['c01', 'c02', 'c03', 'c04', 'c05'];
  q1.forEach((id) => {
    assert.equal(session.scope.includes(id), false);
    assert.equal(session.pending.includes(id), false);
    assert.equal(session.retry.some((entry) => entry.id === id), false);
    assert.equal(session.resolved.includes(id), false);
    assert.equal(session.mistakes.includes(id), false);
    assert.equal(Object.prototype.hasOwnProperty.call(session.errors, id), false);
  });
  assert.equal(session.total, 5);
  assert.equal(session.total, session.scope.length);
  assert.equal(session.resolvedCount, 0);
  assert.equal(session.finished, false);
  assert.equal(session.current, 'c06');
  assert.deepEqual(state.disabledQuestions, []);
  assert.equal(S.isQuestionDisabled(state, 1), false);

  const future = start(data, state, 'question', { chapter: 'ch01', q: 1 });
  assert.equal(future.total, 5);

  const restored = JSON.parse(JSON.stringify(session));
  assert.equal(restored.current, 'c06');
  assert.equal(restored.total, 5);
  assert.equal(restored.resolvedCount, 0);
  assert.equal(restored.scope.some((id) => q1.includes(id)), false);

  const data3 = makeData(3);
  const state3 = S.newState();
  const single = start(data3, state3, 'chapter', { chapter: 'ch01' });
  S.excludeQuestionFromSession(data3, state3, single, 1, 0, () => 0.5);
  assert.equal(single.finished, true);
  assert.equal(single.current, null);
  assert.equal(single.total, 0);
  assert.equal(single.resolvedCount, 0);
  assert.deepEqual(single.scope, []);

  const empty = {
    mode: 'chapter', chapter: 'ch01', q: null, scope: [], total: 0,
    pending: [], retry: [], resolved: [], resolvedCount: 0, current: null,
    mistakes: [], errors: {}, recentTypes: [], lastCard: null,
    factPos: {}, factCard: {}, answered: 0, finished: false
  };
  assert.doesNotThrow(() => S.excludeQuestionFromSession(data3, state3, empty, 1, 0, () => 0.5));
  assert.equal(empty.finished, true);
  assert.equal(empty.current, null);
});

test('pruneSession removes newly disabled cards/questions, advances and finishes cleanly', () => {
  const data = makeData(10);
  const state = S.newState();
  const session = start(data, state, 'chapter', { chapter: 'ch01' });
  answerCurrent(data, state, session, true, 0);
  assert.equal(session.current, 'c02');

  S.setDisabledCard(state, 'c02', true);
  const same = S.pruneSession(data, state, session, 1000, () => 0.5);
  assert.equal(same, session);
  assert.equal(session.scope.includes('c02'), false);
  assert.equal(session.pending.includes('c02'), false);
  assert.equal(session.resolved.includes('c02'), false);
  assert.equal(session.total, 9);
  assert.equal(session.resolvedCount, 1);
  assert.equal(session.current, 'c03');

  S.setDisabledQuestion(state, 2, true);
  S.pruneSession(data, state, session, 1000, () => 0.5);
  assert.equal(session.total, 4);
  assert.equal(session.resolvedCount, 1);
  assert.deepEqual(session.scope.slice().sort(), ['c01', 'c03', 'c04', 'c05']);
  assert.equal(session.current, 'c03');

  S.setDisabledQuestion(state, 1, true);
  S.pruneSession(data, state, session, 1000, () => 0.5);
  assert.equal(session.total, 0);
  assert.equal(session.resolvedCount, 0);
  assert.equal(session.finished, true);
  assert.equal(session.current, null);

  assert.equal(S.pruneSession(data, state, null, 0, () => 0.5), null);

  const oldData = makeData(5);
  const oldSession = JSON.parse(JSON.stringify(start(oldData, S.newState(), 'chapter', { chapter: 'ch01' })));
  const oldState = { version: 1, cards: {}, session: null };
  S.setDisabledCard(oldState, 'c01', true);
  assert.doesNotThrow(() => S.pruneSession(oldData, oldState, oldSession, 0, () => 0.5));
  assert.equal(oldSession.scope.includes('c01'), false);

  const oldSession2 = JSON.parse(JSON.stringify(start(oldData, S.newState(), 'chapter', { chapter: 'ch01' })));
  const missingCollections = { version: 1, cards: {}, session: null };
  assert.doesNotThrow(() => S.pruneSession(oldData, missingCollections, oldSession2, 0, () => 0.5));
  assert.equal(oldSession2.current, 'c01');
});

test('markQuestionSolved marks active cards correct, updates session and advances or finishes', () => {
  const data = makeData(12, { q: (i) => (i < 6 ? 1 : 2) });
  const state = S.newState();
  state.cards.c01 = progressedCard({ seen: true, correct: true, box: 2, lapses: 1, lastSeen: 1 });
  state.cards.c02 = progressedCard({ seen: true, correct: false, box: 0, lapses: 2, relearn: true, relearnHits: 1, lastSeen: 1 });
  state.cards.c05 = progressedCard({ seen: true, correct: true, box: 3, lapses: 3, lastSeen: 1 });
  S.setDisabledCard(state, 'c03', true);

  const session = start(data, state, 'chapter', { chapter: 'ch01' });
  assert.equal(session.total, 11);
  session.retry.push({ id: 'c01', wait: 3 }, { id: 'c02', wait: 2 });
  session.mistakes.push('c01', 'c02');
  session.errors.c01 = 2;
  session.errors.c02 = 1;

  const now = 1000;
  const result = S.markQuestionSolved(data, state, session, 1, now, () => 0.5);
  assert.equal(result.state, state);
  assert.equal(result.session, session);

  assert.equal(state.cards.c03, undefined, 'disabled card must be skipped');
  assert.equal(state.cards.c04.seen, true);
  assert.equal(state.cards.c04.correct, true);
  assert.equal(state.cards.c04.box, 1);
  assert.equal(state.cards.c04.due, now + 3 * 60 * 1000);
  assert.equal(state.cards.c04.lapses, 0);
  assert.equal(state.cards.c04.relearn, false);
  assert.equal(state.cards.c04.relearnHits, 0);

  assert.equal(state.cards.c01.box, 3);
  assert.equal(state.cards.c01.due, now + 30 * 60 * 1000);
  assert.equal(state.cards.c01.lapses, 0);
  assert.equal(state.cards.c02.box, 1);
  assert.equal(state.cards.c02.due, now + 3 * 60 * 1000);
  assert.equal(state.cards.c02.relearn, false);
  assert.equal(state.cards.c02.relearnHits, 0);
  assert.equal(state.cards.c02.correct, true);
  assert.equal(state.cards.c05.box, 4);
  assert.equal(state.cards.c05.due, now + 30 * 60 * 1000);
  assert.equal(state.cards.c05.lapses, 0);
  assert.equal(state.cards.c06.correct, true);
  assert.equal(state.cards.c06.box, 1);

  ['c01', 'c02', 'c04', 'c05', 'c06'].forEach((id) => {
    assert.ok(session.scope.includes(id), id + ' stays in scope');
    assert.ok(session.resolved.includes(id), id + ' is resolved');
    assert.equal(session.pending.includes(id), false);
    assert.equal(session.retry.some((entry) => entry.id === id), false);
    assert.equal(session.mistakes.includes(id), false);
    assert.equal(Object.prototype.hasOwnProperty.call(session.errors, id), false);
  });
  assert.equal(session.resolved.includes('c03'), false);
  assert.equal(session.resolvedCount, session.resolved.length);
  assert.equal(session.total, 11);
  assert.equal(data.cards.find((card) => card.id === session.current).q, 2);

  const before = session.resolvedCount;
  S.markQuestionSolved(data, state, session, 1, now + 5000, () => 0.5);
  assert.equal(session.resolvedCount, before);
  assert.equal(new Set(session.resolved).size, session.resolved.length);

  const data5 = makeData(5);
  const state5 = S.newState();
  const session5 = start(data5, state5, 'chapter', { chapter: 'ch01' });
  S.markQuestionSolved(data5, state5, session5, 1, 2000, () => 0.5);
  assert.equal(session5.finished, true);
  assert.equal(session5.current, null);
  assert.equal(session5.resolvedCount, 5);
  assert.equal(session5.total, 5);

  const skipState = S.newState();
  S.setDisabledQuestion(skipState, 1, true);
  S.markQuestionSolved(data5, skipState, null, 1, 2000, () => 0.5);
  assert.deepEqual(skipState.cards, {});
});

test('storage persists disabled collections and tolerates old payloads and wrong types', () => {
  const backend = (() => {
    const map = {};
    return {
      getItem: (key) => (Object.prototype.hasOwnProperty.call(map, key) ? map[key] : null),
      setItem: (key, value) => { map[key] = String(value); },
      removeItem: (key) => { delete map[key]; },
      raw: map
    };
  })();
  const store = Storage.make(backend);

  const data = makeData(6);
  const state = S.newState();
  S.setDisabledQuestion(state, 2, true);
  S.setDisabledCard(state, 'c01', true);
  state.cards.c02 = progressedCard({ seen: true, correct: true, box: 1, lastSeen: 7 });
  const session = start(data, state, 'chapter', { chapter: 'ch01' });
  state.session = session;
  assert.equal(store.save(state), true);
  const loaded = store.load();
  assert.deepEqual(loaded.disabledQuestions, [2]);
  assert.deepEqual(loaded.disabledCards, ['c01']);
  assert.deepEqual(loaded.cards.c02, state.cards.c02);
  assert.equal(loaded.session.current, session.current);

  const oldPayload = {
    version: 1,
    cards: { c02: progressedCard({ seen: true, correct: true, box: 2, lastSeen: 9 }) },
    session: JSON.parse(JSON.stringify(session))
  };
  backend.setItem(Storage.KEY, JSON.stringify(oldPayload));
  const oldLoaded = store.load();
  assert.deepEqual(oldLoaded.disabledQuestions, []);
  assert.deepEqual(oldLoaded.disabledCards, []);
  assert.equal(oldLoaded.cards.c02.box, 2);
  assert.equal(oldLoaded.session.current, oldPayload.session.current);
  assert.equal(oldLoaded.session.resolvedCount, oldPayload.session.resolvedCount);

  // Old session resumes through pruneSession with an old state shape.
  const resumed = S.pruneSession(data, {
    version: 1, cards: oldLoaded.cards, session: oldLoaded.session
  }, oldLoaded.session, 1000, () => 0.5);
  assert.ok(resumed.current);
  assert.equal(resumed.finished, false);

  backend.setItem(Storage.KEY, JSON.stringify({
    version: 1, cards: {}, session: null,
    disabledQuestions: '1,2', disabledCards: { c01: true }
  }));
  const wrongTypes = store.load();
  assert.deepEqual(wrongTypes.disabledQuestions, []);
  assert.deepEqual(wrongTypes.disabledCards, []);

  const roundTrip = JSON.parse(JSON.stringify(state));
  assert.deepEqual(roundTrip.disabledQuestions, [2]);
  assert.deepEqual(roundTrip.disabledCards, ['c01']);
  assert.equal(store.clear(), true);
  assert.equal(store.load(), null);
});

test('bookmarks and settings helpers normalize old state shapes and persist via storage', () => {
  const old = { version: 1, cards: {}, session: null };
  S.ensureCollections(old);
  assert.deepEqual(old.bookmarks, []);
  assert.deepEqual(old.settings, { theme: 'light', volume: 0.5 });
  assert.equal(S.isCardBookmarked(old, 'c03'), false);

  S.setCardBookmark(old, 'c03', true);
  S.setCardBookmark(old, 'c01', true);
  S.setCardBookmark(old, 'c03', true);
  assert.deepEqual(old.bookmarks, ['c01', 'c03']);
  assert.equal(S.isCardBookmarked(old, 'c03'), true);
  S.setCardBookmark(old, 'c03', false);
  assert.deepEqual(old.bookmarks, ['c01']);
  assert.equal(S.isCardBookmarked(old, 'c03'), false);

  assert.deepEqual(old.bookmarkedQuestions, []);
  assert.equal(S.isQuestionBookmarked(old, 3), false);
  S.setQuestionBookmark(old, 3, true);
  S.setQuestionBookmark(old, 1, true);
  S.setQuestionBookmark(old, 3, true);
  assert.deepEqual(old.bookmarkedQuestions, [1, 3]);
  assert.equal(S.isQuestionBookmarked(old, 3), true);
  assert.equal(S.isQuestionBookmarked(old, '3'), true);
  S.setQuestionBookmark(old, 3, false);
  assert.deepEqual(old.bookmarkedQuestions, [1]);
  assert.equal(S.isQuestionBookmarked(old, 3), false);

  const weird = {
    version: 1, cards: {}, session: null,
    bookmarks: [2, 'c02', 0, -1, 'c02', '', 'c04', 'c02'],
    bookmarkedQuestions: [2, '2', 2, 0, -1, 1, 3.5, null, 1],
    settings: { theme: 'sepia', volume: 4 }
  };
  S.ensureCollections(weird);
  assert.deepEqual(weird.bookmarks, ['c02', 'c04']);
  assert.deepEqual(weird.bookmarkedQuestions, [1, 2]);
  assert.deepEqual(weird.settings, { theme: 'light', volume: 1 });

  const backend = (() => {
    const map = {};
    return {
      getItem: (key) => (Object.prototype.hasOwnProperty.call(map, key) ? map[key] : null),
      setItem: (key, value) => { map[key] = String(value); },
      removeItem: (key) => { delete map[key]; }
    };
  })();
  const store = Storage.make(backend);
  const state = S.newState();
  state.bookmarks = ['c05', 'c02'];
  state.bookmarkedQuestions = [4, 2, 2];
  state.settings = { theme: 'dark', volume: 0.25 };
  assert.equal(store.save(state), true);
  const loaded = store.load();
  assert.deepEqual(loaded.bookmarks, ['c02', 'c05']);
  assert.deepEqual(loaded.bookmarkedQuestions, [2, 4]);
  assert.deepEqual(loaded.settings, { theme: 'dark', volume: 0.25 });
  const exported = store.payload(state);
  assert.deepEqual(Object.keys(exported).sort(), [
    'bookmarkedQuestions', 'bookmarks', 'cards', 'disabledCards',
    'disabledQuestions', 'session', 'settings', 'version'
  ]);
  assert.deepEqual(exported.bookmarks, ['c02', 'c05']);
  assert.deepEqual(exported.bookmarkedQuestions, [2, 4]);
  assert.deepEqual(exported.settings, { theme: 'dark', volume: 0.25 });

  backend.setItem(Storage.KEY, JSON.stringify({
    version: 1, cards: {}, session: null,
    bookmarks: 'c01,c02', settings: { theme: 'blue', volume: 'loud' }
  }));
  const wrong = store.load();
  assert.deepEqual(wrong.bookmarks, []);
  assert.deepEqual(wrong.settings, { theme: 'light', volume: 0.5 });

  backend.setItem(Storage.KEY, JSON.stringify({
    version: 1, cards: {}, session: null,
    bookmarks: [1, 2, 'c01', 0, 'c01', '', null],
    bookmarkedQuestions: [2, '2', 0, 2, 1, 2.5, null]
  }));
  const mixed = store.load();
  assert.deepEqual(mixed.bookmarks, ['c01']);
  assert.deepEqual(mixed.bookmarkedQuestions, [1, 2]);

  const oldMissingQuestionBookmarks = store.normalizePayload({
    version: 1, cards: {}, session: null
  });
  assert.deepEqual(oldMissingQuestionBookmarks.bookmarkedQuestions, []);
});

test('bookmarks session mode unions active card and question bookmarks without duplicates', () => {
  const data = makeData(8, { q: (i) => (i < 4 ? 1 : 2) });
  const state = S.newState();
  S.setCardBookmark(state, 'c01', true);
  S.setCardBookmark(state, 'c02', true);
  S.setCardBookmark(state, 'c05', true);
  S.setQuestionBookmark(state, 1, true);
  S.setDisabledCard(state, 'c01', true);
  S.setDisabledQuestion(state, 2, true);

  const session = start(data, state, 'bookmarks');
  assert.equal(session.mode, 'bookmarks');
  assert.deepEqual(session.scope.slice().sort(), ['c02', 'c03', 'c04']);
  assert.equal(session.total, 3);
  assert.equal(session.finished, false);
  assert.ok(session.current);

  S.setDisabledQuestion(state, 1, true);
  const empty = start(data, state, 'bookmarks');
  assert.equal(empty.mode, 'bookmarks');
  assert.equal(empty.finished, true);
  assert.equal(empty.total, 0);
});

test('computeDetailedStats excludes disabled cards, groups chapters/types and orders weak questions', () => {
  const data = {
    meta: { version: 1 },
    chapters: [
      { id: 'ch01', title: 'Глава 1', questions: [1, 2] },
      { id: 'ch02', title: 'Глава 2', questions: [3] }
    ],
    questions: { '1': 'Вопрос 1', '2': 'Вопрос 2', '3': 'Вопрос 3' },
    cards: [
      { id: 'c1', type: 'choice4', q: 1, chapter: 'ch01', facts: ['f1'], level: 1 },
      { id: 'c2', type: 'choice4', q: 1, chapter: 'ch01', facts: ['f2'], level: 1 },
      { id: 'c3', type: 'input', q: 2, chapter: 'ch01', facts: ['f3'], level: 2 },
      { id: 'c4', type: 'input', q: 3, chapter: 'ch02', facts: ['f4'], level: 2 }
    ]
  };
  const state = S.newState();
  state.cards.c1 = { box: 3, lapses: 0, relearn: false, relearnHits: 0, deferred: false, due: 0, lastSeen: 1, seen: true, correct: true };
  state.cards.c2 = { box: 0, lapses: 2, relearn: true, relearnHits: 0, deferred: false, due: 0, lastSeen: 1, seen: true, correct: false };
  state.cards.c3 = { box: 1, lapses: 0, relearn: false, relearnHits: 0, deferred: false, due: 0, lastSeen: 1, seen: true, correct: true };
  state.cards.c4 = { box: 0, lapses: 3, relearn: true, relearnHits: 0, deferred: false, due: 0, lastSeen: 1, seen: true, correct: false };
  S.setDisabledCard(state, 'c4', true);

  const stats = S.computeDetailedStats(data, state);
  assert.deepEqual(stats.total, { total: 3, learned: 2, consolidated: 1, mistakes: 1 });
  const ch1 = stats.chapters.find((item) => item.id === 'ch01');
  assert.equal(ch1.total, 3);
  assert.equal(ch1.learned, 2);
  assert.equal(ch1.consolidated, 1);
  assert.equal(ch1.mistakes, 1);
  assert.equal(ch1.learnedPercent, 67);
  const ch2 = stats.chapters.find((item) => item.id === 'ch02');
  assert.equal(ch2.total, 0);
  assert.equal(ch2.learnedPercent, 0);

  const choice = stats.types.find((item) => item.type === 'choice4');
  assert.deepEqual(choice, { type: 'choice4', total: 2, learned: 1, consolidated: 1, mistakes: 1 });
  const input = stats.types.find((item) => item.type === 'input');
  assert.deepEqual(input, { type: 'input', total: 1, learned: 1, consolidated: 0, mistakes: 0 });

  assert.deepEqual(stats.weak.map((item) => item.q), [1, 2]);
  assert.equal(stats.weak[0].mistakes, 1);
  assert.equal(stats.weak[0].learnedPercent, 50);
  assert.equal(stats.weak[1].title, 'Вопрос 2');
  assert.equal(stats.weak[1].learnedPercent, 100);
});

test('storage normalizes malformed sessions and scheduler tolerates missing session collections', () => {
  const backend = (() => {
    const map = {};
    return {
      getItem: (key) => (Object.prototype.hasOwnProperty.call(map, key) ? map[key] : null),
      setItem: (key, value) => { map[key] = String(value); },
      removeItem: (key) => { delete map[key]; }
    };
  })();
  const store = Storage.make(backend);
  assert.equal(Storage.normalizeSession({
    mode: 'question', scope: ['c01'], pending: [], retry: [], total: 1,
    resolvedCount: 0, current: 'c01'
  }), null);
  assert.equal(Storage.normalizeSession({
    mode: 'unknown', scope: [], pending: [], retry: [], resolved: [],
    mistakes: [], errors: {}, factPos: {}, factCard: {}, recentTypes: [],
    total: 0, resolvedCount: 0, answered: 0, current: 'c01', finished: false
  }), null);
  assert.equal(Storage.normalizeSession('bad'), null);

  const data = makeData(2);
  const state = S.newState();
  const session = start(data, state);
  const complete = JSON.parse(JSON.stringify(session));
  assert.ok(Storage.normalizeSession(complete));
  const loaded = store.normalizePayload({
    version: 1, cards: {}, session: {
      mode: 'question', scope: ['c01'], pending: [], retry: [], total: 1,
      resolvedCount: 0, current: 'c01'
    }
  });
  assert.equal(loaded.session, null);

  const id = session.current;
  delete session.resolved;
  delete session.mistakes;
  delete session.errors;
  delete session.factPos;
  delete session.factCard;
  delete session.recentTypes;
  delete session.answered;
  assert.doesNotThrow(() => S.answer(data, state, session, id, true, 0, () => 0.5));
  assert.ok(Array.isArray(session.resolved));
  assert.ok(Array.isArray(session.mistakes));
  assert.ok(Array.isArray(session.recentTypes));
  assert.equal(typeof session.errors, 'object');
  assert.equal(typeof session.factPos, 'object');
  assert.equal(typeof session.factCard, 'object');
  assert.equal(typeof session.answered, 'number');
});
