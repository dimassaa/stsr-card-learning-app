'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Check = require('../app/js/check.js');
const CodeHighlight = require('../app/js/highlight.js');

const ROOT = path.join(__dirname, '..');

function loadScreens() {
  const sandbox = { Check: Check, CodeHighlight: CodeHighlight, console: console };
  sandbox.self = sandbox;
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'app/js/types.js'), 'utf8'), sandbox, { filename: 'types.js' });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'app/js/screens.js'), 'utf8'), sandbox, { filename: 'screens.js' });
  return sandbox;
}

function sampleCard() {
  return {
    id: 'c01',
    q: 1,
    chapter: 'ch01',
    type: 'choice4',
    prompt: 'Вопрос ```java\nint x = 1;\n```',
    options: ['A', 'B', 'C', 'D'],
    answer: 0,
    facts: ['f1'],
    explain: 'Пояснение'
  };
}

const STATS = {
  total: 5,
  learned: 2,
  consolidated: 1,
  mistakes: 1,
  chapters: [
    { id: 'ch01', title: 'Раздел 1', number: 1, total: 5, learned: 2, consolidated: 1 },
    { id: 'ch02', title: 'Пустой раздел', number: 2, total: 0, learned: 0, consolidated: 0 }
  ]
};

test('home screen has СТСР title, subtitle, search input, chapters and main actions', () => {
  const app = loadScreens();
  const html = app.Screens.home({ stats: STATS, storageWarning: '' });
  assert.ok(html.includes('СТСР'));
  assert.ok(html.includes('Карточки для подготовки к экзамену'));
  assert.ok(html.includes('data-role="search-input"'));
  assert.ok(html.includes('aria-label="Поиск по вопросам и терминам"'));
  assert.ok(html.includes('data-key="search-input"'));
  assert.ok(html.includes('class="search-input"'));
  assert.ok(html.includes('class="chapter-item"'));
  assert.ok(html.includes('data-action="open-question-settings"'));
  assert.ok(html.includes('data-value="ch01"'));
  assert.ok(html.includes('aria-label="Настроить вопросы раздела «Раздел 1»"'));
  assert.ok(html.includes('data-action="start-random"'));
  assert.ok(html.includes('data-key="start-random"'));
  assert.ok(html.includes('Случайные 20 карточек'));
  assert.ok(html.includes('data-action="start-mixed"'));
  assert.ok(html.includes('data-action="start-mistakes"'));
  assert.ok(html.includes('data-action="ask-reset"'));
  assert.equal(/data-action="start-random"[^>]*disabled/.test(html), false);
  assert.equal(/data-action="start-mixed"[^>]*disabled/.test(html), false);

  const empty = app.Screens.home({
    stats: { total: 0, learned: 0, consolidated: 0, mistakes: 0, chapters: STATS.chapters },
    storageWarning: ''
  });
  assert.ok(/data-action="start-random"[^>]*disabled/.test(empty));
  assert.ok(/data-action="start-mixed"[^>]*disabled/.test(empty));
});

test('home search swaps chapters for matching results and shows empty state', () => {
  const app = loadScreens();
  const query = app.Screens.home({
    stats: STATS,
    storageWarning: '',
    searchQuery: 'коллекц',
    searchResults: [
      { number: 7, title: 'Коллекции', chapterId: 'ch01', chapterTitle: 'Раздел 1' }
    ]
  });
  assert.ok(query.includes('class="search-results"'));
  assert.ok(query.includes('data-action="search-question"'));
  assert.ok(query.includes('data-value="7"'));
  assert.ok(query.includes('data-chapter="ch01"'));
  assert.ok(query.includes('Коллекции'));
  assert.ok(query.includes('Раздел 1'));
  assert.ok(query.includes('value="коллекц"'));
  assert.equal(query.includes('class="chapter-item"'), false);

  const none = app.Screens.home({
    stats: STATS,
    storageWarning: '',
    searchQuery: 'нет-такого',
    searchResults: []
  });
  assert.ok(none.includes('Ничего не найдено'));
  assert.equal(none.includes('class="chapter-item"'), false);
});

test('chapter screen wraps question rows, preserves pencil when disabled and shows active stats', () => {
  const app = loadScreens();
  const view = {
    chapter: { id: 'ch01', title: 'Раздел 1' },
    stats: { total: 5, learned: 1, consolidated: 0 },
    canContinue: false,
    questions: [
      { number: 1, title: 'Первый вопрос', cards: 3, disabled: false },
      { number: 2, title: 'Второй вопрос', cards: 0, disabled: true }
    ]
  };
  const html = app.Screens.chapter(view);
  assert.ok(html.includes('class="question-item"'));
  assert.ok(html.includes('data-action="open-card-settings"'));
  assert.ok(html.includes('aria-label="Настроить карточки вопроса 1"'));
  assert.ok(html.includes('aria-label="Настроить карточки вопроса 2"'));
  assert.ok(html.includes('Вопрос 1'));
  assert.ok(html.includes('3 карточки'));
  assert.ok(html.includes('Отключён'));
  assert.ok(/data-action="start-question"[^>]*data-value="2"[^>]*disabled/.test(html));
  assert.equal(/data-action="open-card-settings"[^>]*data-value="2"[^>]*disabled/.test(html), false);

  const empty = app.Screens.chapter({
    chapter: view.chapter,
    stats: { total: 0, learned: 0, consolidated: 0 },
    canContinue: false,
    questions: [{ number: 1, title: 'Первый вопрос', cards: 0, disabled: true }]
  });
  assert.ok(empty.includes('нет активных карточек'));
  assert.equal(empty.includes('data-action="start-chapter"'), false);
  assert.equal(empty.includes('data-action="resume-session"'), false);
});

test('card screen formats prompt with code/copy and exposes pre-answer actions', () => {
  const app = loadScreens();
  const card = sampleCard();
  const ui = app.CardTypes.prepare(card, () => 0.5);
  const baseView = {
    card: card,
    ui: ui,
    feedback: false,
    correct: false,
    reference: '',
    questionTitle: 'Вопрос 1',
    resolved: 0,
    total: 5,
    progressPercent: 0,
    ready: false,
    canOverride: false
  };
  const before = app.Screens.card(baseView);
  assert.ok(before.includes('code-block'));
  assert.ok(before.includes('data-action="copy-code"'));
  assert.ok(before.includes('tok-key'));
  assert.ok(before.includes('data-action="ask-exclude-question"'));
  assert.ok(before.includes('aria-label="Исключить вопрос"'));
  assert.ok(before.includes('data-action="mark-card-solved"'));
  assert.ok(before.includes('data-key="mark-card-solved"'));
  assert.ok(before.includes('data-action="mark-question-solved"'));
  assert.ok(before.includes('data-key="mark-question-solved"'));
  assert.ok(before.includes('Засчитать карточку решённой'));
  assert.ok(before.includes('Засчитать вопрос решённым'));
  assert.ok(/data-action="check"[^>]*disabled/.test(before));
  assert.equal(before.includes('data-action="override-correct"'), false);
});

test('wrong feedback offers override, shows reference/explain; correct feedback only offers next', () => {
  const app = loadScreens();
  const card = sampleCard();
  card.explain = 'Пояснение ```java\nint y = 2;\n```';
  const ui = app.CardTypes.prepare(card, () => 0.5);
  const baseView = {
    card: card,
    ui: ui,
    feedback: true,
    correct: false,
    reference: app.CardTypes.reference(card),
    questionTitle: 'Вопрос 1',
    resolved: 0,
    total: 5,
    progressPercent: 0,
    ready: false,
    canOverride: true
  };
  const wrong = app.Screens.card(baseView);
  assert.ok(wrong.includes('feedback-wrong'));
  assert.ok(wrong.includes('Неверно'));
  assert.ok(wrong.includes('Правильный ответ'));
  assert.ok(wrong.includes('data-action="override-correct"'));
  assert.ok(wrong.includes('Засчитать карточку решённой'));
  assert.ok(wrong.includes('data-action="mark-question-solved"'));
  assert.ok(wrong.includes('data-action="next"'));
  assert.ok(wrong.includes('Пояснение'));
  assert.ok((wrong.match(/data-action="copy-code"/g) || []).length >= 2);
  assert.equal(wrong.includes('data-action="mark-card-solved"'), false);

  const dontKnow = app.Screens.card(Object.assign({}, baseView, { canOverride: false }));
  assert.equal(dontKnow.includes('data-action="override-correct"'), false);
  assert.ok(dontKnow.includes('data-action="mark-question-solved"'));

  const correct = app.Screens.card(Object.assign({}, baseView, {
    correct: true, canOverride: false, reference: app.CardTypes.reference(card)
  }));
  assert.ok(correct.includes('feedback-correct'));
  assert.ok(correct.includes('Верно'));
  assert.ok(correct.includes('data-action="next"'));
  assert.equal(correct.includes('data-action="mark-question-solved"'), false);
  assert.equal(correct.includes('data-action="override-correct"'), false);
});

test('dialog renderer supports confirm, multi-action and rich scrollable settings lists', () => {
  const app = loadScreens();
  const confirm = app.Screens.dialog({ title: 'Сбросить?', text: 'Текст', confirmLabel: 'Сбросить' });
  assert.ok(confirm.includes('role="dialog"'));
  assert.ok(confirm.includes('aria-modal="true"'));
  assert.ok(confirm.includes('aria-labelledby="dialog-title"'));
  assert.ok(confirm.includes('data-action="dialog-cancel"'));
  assert.ok(confirm.includes('data-action="dialog-confirm"'));
  assert.ok(confirm.includes('Сбросить'));

  const actions = app.Screens.dialog({
    title: 'Вопрос 1. Название',
    text: 'Что сделать?',
    actions: [
      { label: 'Исключить на этот сеанс', action: 'exclude-question-session', key: 'exclude-question-session' },
      { label: 'Отключить вопрос навсегда', action: 'disable-question-forever', key: 'disable-question-forever' },
      { label: 'Отмена', action: 'dialog-cancel', key: 'dialog-cancel' }
    ]
  });
  assert.ok(actions.includes('data-action="exclude-question-session"'));
  assert.ok(actions.includes('data-action="disable-question-forever"'));
  assert.ok(actions.includes('Исключить на этот сеанс'));
  assert.ok(actions.includes('Отключить вопрос навсегда'));
  assert.ok(actions.includes('Отмена'));

  const settings = app.Screens.dialog({
    title: 'Карточки вопроса 1',
    text: 'Название',
    note: 'Вопрос отключён.',
    cancelLabel: 'Закрыть',
    items: [
      {
        key: 'card-toggle-0',
        prompt: 'Первая ```java\nint x = 1;\n```',
        disabled: false,
        action: 'toggle-card', value: 'c01', onLabel: 'Включена', offLabel: 'Отключена'
      },
      {
        key: 'card-toggle-1', prompt: 'Вторая карточка', disabled: true,
        action: 'toggle-card', value: 'c02', onLabel: 'Включена', offLabel: 'Отключена'
      }
    ]
  });
  assert.ok(settings.includes('class="settings-list"'));
  assert.ok(settings.includes('data-action="toggle-card"'));
  assert.ok(settings.includes('code-block'));
  assert.ok(settings.includes('data-action="copy-code"'));
  assert.ok(settings.includes('data-value="c01"'));
  assert.ok(settings.includes('aria-pressed="true"'));
  assert.ok(settings.includes('aria-pressed="false"'));
  assert.ok(settings.includes('Включена'));
  assert.ok(settings.includes('Отключена'));
  assert.ok(settings.includes('data-key="dialog-cancel"'));
  assert.ok(settings.includes('Закрыть'));
  assert.equal(settings.includes('data-value="c01" disabled'), false);
});

test('index.html loads highlight.js in order, has no KaTeX and KaTeX files are removed', () => {
  const html = fs.readFileSync(path.join(ROOT, 'app/index.html'), 'utf8');
  assert.equal(/katex/i.test(html), false);
  assert.equal(fs.existsSync(path.join(ROOT, 'app/lib/katex')), false);
  const scripts = Array.from(html.matchAll(/<script src="([^"]+)"><\/script>/g)).map((m) => m[1]);
  assert.deepEqual(scripts, [
    'data/cards.js',
    'js/scheduler.js',
    'js/check.js',
    'js/storage.js',
    'js/highlight.js',
    'js/types.js',
    'js/screens.js',
    'js/app.js'
  ]);
  const css = Array.from(html.matchAll(/<link[^>]+href="([^"]+)"/g)).map((m) => m[1]);
  assert.deepEqual(css, ['style.css']);
});

test('all screens expose consistent copy-status live regions and result screen supports copy announcements', () => {
  const app = loadScreens();
  const card = sampleCard();
  card.prompt = 'Код:\n```java\nint x = 1;\n```';
  const ui = app.CardTypes.prepare(card, () => 0.5);
  const result = app.Screens.result({
    resolved: 1,
    total: 2,
    mistakes: [{ number: 1, prompt: card.prompt }]
  });
  assert.ok(result.includes('data-role="copy-status"'));
  assert.ok(result.includes('class="sr-only" data-role="copy-status" aria-live="polite"'));
  assert.ok(result.includes('data-action="copy-code"'));
  assert.ok(result.includes('Решено 1 из 2'));

  const chapter = app.Screens.chapter({
    chapter: { id: 'ch01', title: 'Раздел 1' },
    stats: { total: 1, learned: 0, consolidated: 0 },
    canContinue: false,
    questions: [{ number: 1, title: 'Вопрос', cards: 1, disabled: false }]
  });
  assert.ok(chapter.includes('data-role="copy-status"'));
  assert.ok(chapter.includes('aria-live="polite"'));

  const home = app.Screens.home({ stats: STATS, storageWarning: '' });
  assert.ok(home.includes('data-role="copy-status"'));

  const baseView = {
    card: card,
    ui: ui,
    feedback: false,
    correct: false,
    reference: '',
    questionTitle: 'Вопрос 1',
    resolved: 0,
    total: 5,
    progressPercent: 0,
    ready: false,
    canOverride: false
  };
  const cardBefore = app.Screens.card(baseView);
  assert.ok(cardBefore.includes('data-role="copy-status"'));
  assert.ok(/<div class="sr-only" data-role="feedback-status" aria-live="polite"[^>]*><\/div>/.test(cardBefore));

  const cardAfter = app.Screens.card(Object.assign({}, baseView, {
    feedback: true,
    correct: false,
    reference: app.CardTypes.reference(card),
    canOverride: true
  }));
  assert.ok(/<div class="sr-only" data-role="feedback-status" aria-live="polite"[^>]*><\/div>/.test(cardAfter));
  assert.ok(cardAfter.includes('role="status"'));
  assert.ok(cardAfter.includes('feedback-wrong'));
});

test('home exposes bookmarks and statistics actions, chapter/card expose bookmarks', () => {
  const app = loadScreens();
  const empty = app.Screens.home({ stats: STATS, storageWarning: '', bookmarksCount: 0 });
  assert.ok(empty.includes('data-action="start-bookmarks"'));
  assert.ok(empty.includes('Закладки (0)'));
  assert.ok(/data-action="start-bookmarks"[^>]*disabled/.test(empty));
  assert.ok(empty.includes('data-action="open-stats"'));
  assert.ok(empty.includes('Статистика'));

  const withBookmarks = app.Screens.home({ stats: STATS, storageWarning: '', bookmarksCount: 3 });
  assert.ok(withBookmarks.includes('Закладки (3)'));
  assert.equal(/data-action="start-bookmarks"[^>]*disabled/.test(withBookmarks), false);

  const chapter = app.Screens.chapter({
    chapter: { id: 'ch01', title: 'Раздел 1' },
    stats: { total: 1, learned: 0, consolidated: 0 },
    canContinue: false,
    questions: [
      { number: 1, title: 'Вопрос 1', cards: 2, disabled: false, bookmarked: false },
      { number: 2, title: 'Вопрос 2', cards: 1, disabled: false, bookmarked: true }
    ]
  });
  assert.ok(chapter.includes('data-action="toggle-question-bookmark"'));
  assert.ok(chapter.includes('data-value="1" data-key="question-bookmark-1" aria-pressed="false" aria-label="Добавить вопрос в закладки" title="Добавить вопрос в закладки"'));
  assert.ok(chapter.includes('data-value="2" data-key="question-bookmark-2" aria-pressed="true" aria-label="Убрать вопрос из закладок" title="Убрать вопрос из закладок"'));
  assert.equal(chapter.includes('data-action="toggle-bookmark"'), false);
  assert.ok(chapter.includes('class="icon-button settings-button bookmark-button"'));
  assert.ok(chapter.includes('data-action="open-card-settings"'));

  const card = sampleCard();
  const ui = app.CardTypes.prepare(card, () => 0.5);
  const bookmarked = app.Screens.card({
    card: card, ui: ui, feedback: false, correct: false, reference: '',
    questionTitle: 'Вопрос 1', resolved: 0, total: 5, progressPercent: 0,
    ready: false, canOverride: false, bookmarked: true
  });
  assert.ok(/data-action="toggle-bookmark" data-key="toggle-bookmark"[^>]*aria-pressed="true"[^>]*aria-label="Убрать из закладок"[^>]*title="Убрать из закладок"/.test(bookmarked));
  const plain = app.Screens.card({
    card: card, ui: ui, feedback: false, correct: false, reference: '',
    questionTitle: 'Вопрос 1', resolved: 0, total: 5, progressPercent: 0,
    ready: false, canOverride: false, bookmarked: false
  });
  assert.ok(/data-action="toggle-bookmark" data-key="toggle-bookmark"[^>]*aria-pressed="false"[^>]*aria-label="Добавить карточку в закладки"[^>]*title="Добавить карточку в закладки"/.test(plain));
});

test('settings dialog renders theme, music, volume, export/import controls and status regions', () => {
  const app = loadScreens();
  const html = app.Screens.dialog({
    kind: 'settings',
    title: 'Настройки',
    theme: 'dark',
    volume: 0.6,
    musicPlaying: true,
    trackTitle: 'Бетховен — Симфония № 5, Allegro con brio',
    musicStatusText: 'Играет: Бетховен — Симфония № 5, Allegro con brio',
    status: 'Не удалось экспортировать',
    cancelLabel: 'Закрыть'
  });
  assert.ok(html.includes('role="dialog"'));
  assert.ok(html.includes('aria-modal="true"'));
  assert.ok(html.includes('aria-labelledby="dialog-title"'));
  assert.ok(html.includes('<h2 class="dialog-title" id="dialog-title">Настройки</h2>'));
  assert.ok(html.includes('Оформление, музыка и данные'));
  assert.ok(html.includes('icon-button settings-close'));
  assert.ok(html.includes('aria-label="Закрыть" title="Закрыть"'));
  assert.equal((html.match(/data-action="dialog-cancel"/g) || []).length, 1);
  assert.equal((html.match(/class="settings-card"/g) || []).length, 3);
  assert.ok(html.includes('>Оформление</h3>'));
  assert.ok(html.includes('>Музыка</h3>'));
  assert.ok(html.includes('>Прогресс</h3>'));
  assert.ok(html.includes('Тёмная тема'));
  assert.ok(html.includes('Тёмное оформление интерфейса'));
  assert.ok(/data-action="toggle-theme"[^>]*role="switch"[^>]*aria-checked="true"[^>]*aria-pressed="true"[^>]*aria-label="Тёмная тема"/.test(html));
  assert.ok(html.includes('data-action="toggle-music"'));
  assert.ok(html.includes('>When on deadline</button>'));
  assert.ok(/data-action="toggle-music"[^>]*aria-pressed="true"/.test(html));
  assert.equal(html.includes('>Вкл</button>'), false);
  assert.ok(html.includes('data-role="music-status"'));
  assert.ok(html.includes('aria-live="polite"'));
  assert.ok(html.includes('Играет: Бетховен — Симфония № 5, Allegro con brio'));
  assert.ok(html.includes('<label for="music-volume">Громкость</label>'));
  assert.ok(html.includes('id="music-volume"'));
  assert.ok(html.includes('type="range"'));
  assert.ok(html.includes('min="0" max="100" step="1"'));
  assert.ok(html.includes('data-role="volume-slider"'));
  assert.ok(html.includes('data-key="volume-slider"'));
  assert.ok(html.includes('aria-label="Громкость"'));
  assert.ok(html.includes('value="60"'));
  assert.ok(html.includes('60%'));
  assert.ok(html.includes('Резервная копия и перенос между браузерами'));
  assert.ok(html.includes('data-action="export-progress"'));
  assert.ok(html.includes('Экспорт прогресса'));
  assert.ok(html.includes('data-action="import-progress"'));
  assert.ok(html.includes('Импорт прогресса'));
  assert.ok(html.includes('type="file"'));
  assert.ok(html.includes('accept="application/json,.json"'));
  assert.ok(html.includes('data-role="import-file"'));
  assert.ok(html.includes('data-role="settings-status"'));
  assert.ok(html.includes('Не удалось экспортировать'));
  assert.ok(html.includes('data-action="dialog-cancel"'));
  assert.ok(html.includes('Закрыть'));
});

test('statistics screen renders summary, semantic tables and weak-question lesson buttons', () => {
  const app = loadScreens();
  const html = app.Screens.stats({
    stats: {
      total: { total: 4, learned: 2, consolidated: 1, mistakes: 1 },
      chapters: [
        { id: 'ch01', title: 'Раздел 1', total: 4, learned: 2, consolidated: 1, mistakes: 1, learnedPercent: 50 }
      ],
      types: [
        { type: 'choice4', total: 2, learned: 1, consolidated: 1, mistakes: 0 },
        { type: 'input', total: 2, learned: 1, consolidated: 0, mistakes: 1 }
      ],
      weak: [
        { q: 1, title: 'Первый вопрос', total: 2, learned: 0, mistakes: 2, learnedPercent: 0 },
        { q: 2, title: 'Второй вопрос', total: 2, learned: 2, mistakes: 0, learnedPercent: 100 }
      ]
    }
  });
  assert.ok(html.includes('class="screen stats"'));
  assert.ok(html.includes('Статистика'));
  assert.ok(html.includes('Изучено'));
  assert.ok(html.includes('2 из 4'));
  assert.ok(html.includes('<table class="stats-table">'));
  assert.ok(html.includes('<thead>'));
  assert.ok(html.includes('<th scope="col">Раздел</th>'));
  assert.ok(html.includes('<th scope="col">Тип</th>'));
  assert.ok(html.includes('<th scope="row">Раздел 1</th>'));
  assert.ok(html.includes('50%'));
  assert.ok(html.includes('data-action="start-stats-question"'));
  assert.ok(html.includes('data-value="1"'));
  assert.ok(html.includes('Ошибок: 2'));
  assert.ok(html.includes('data-action="home"'));
  assert.ok(html.includes('aria-label="На главную"'));
});

test('index.html applies saved dark theme before app scripts run', () => {
  const html = fs.readFileSync(path.join(ROOT, 'app/index.html'), 'utf8');
  assert.ok(html.includes("localStorage.getItem('stsr-cards-v1')"));
  assert.ok(html.includes('data-theme'));
  const headScripts = html.slice(0, html.indexOf('</head>'));
  assert.ok(headScripts.includes('<script>'));
});

test('settings dialog volume input has slider class, theme toggle aria-label and item toggle labels', () => {
  const app = loadScreens();
  const settings = app.Screens.dialog({
    kind: 'settings',
    title: 'Настройки',
    theme: 'light',
    volume: 0.5,
    musicPlaying: false,
    musicStatusText: 'Выкл',
    status: '',
    cancelLabel: 'Закрыть'
  });
  assert.ok(settings.includes('<input id="music-volume" class="volume-slider" type="range"'));
  assert.ok(settings.includes('data-action="toggle-theme"'));
  assert.ok(settings.includes('aria-label="Тёмная тема"'));
  assert.ok(/data-action="toggle-theme"[^>]*role="switch"[^>]*aria-checked="false"[^>]*aria-pressed="false"/.test(settings));
  assert.equal(settings.includes('>Выкл</button>'), false);

  const questionDialog = app.Screens.dialog({
    title: 'Вопросы раздела',
    text: 'Раздел 1',
    items: [{
      key: 'question-toggle-3',
      title: 'Вопрос 3',
      subtitle: 'Третий вопрос',
      ariaLabel: 'Вопрос 3: Третий вопрос — Отключён',
      disabled: true,
      action: 'toggle-question',
      value: 3,
      onLabel: 'Включён',
      offLabel: 'Отключён'
    }],
    cancelLabel: 'Закрыть'
  });
  assert.ok(questionDialog.includes('aria-label="Вопрос 3: Третий вопрос — Отключён"'));
  assert.ok(questionDialog.includes('>Отключён</button>'));
  assert.ok(questionDialog.includes('aria-pressed="false"'));
});


test('settings trigger uses a symmetrical standard cog SVG and accessible title', () => {
  const app = loadScreens();
  const html = app.Screens.settingsTrigger();
  assert.ok(html.includes('data-action="open-settings"'));
  assert.ok(html.includes('data-key="settings-trigger"'));
  assert.ok(html.includes('aria-label="Настройки"'));
  assert.ok(html.includes('title="Настройки"'));
  assert.ok(html.includes('viewBox="0 0 24 24"'));
  assert.ok(html.includes('width="24" height="24"'));
  assert.ok(html.includes('fill="none"'));
  assert.ok(html.includes('stroke="currentColor"'));
  assert.ok(html.includes('stroke-width="1.9"'));
  assert.ok(html.includes('stroke-linecap="round"'));
  assert.ok(html.includes('stroke-linejoin="round"'));
  assert.ok(html.includes('<circle cx="12" cy="12" r="3"'));
  assert.ok(html.includes('<path d="M12.22 2h-.44'));
  assert.equal(html.includes('M12 8.2a3.8'), false);
});

test('every icon-only control has matching non-empty title and aria-label across screens, dialogs and cards', () => {
  const app = loadScreens();
  const card = sampleCard();
  const ui = app.CardTypes.prepare(card, () => 0.5);
  const baseCard = {
    card: card, ui: ui, feedback: false, correct: false, reference: '',
    questionTitle: 'Вопрос 1', resolved: 0, total: 5, progressPercent: 0,
    ready: false, canOverride: false, bookmarked: false
  };
  const chapter = app.Screens.chapter({
    chapter: { id: 'ch01', title: 'Раздел 1' },
    stats: { total: 1, learned: 0, consolidated: 0 },
    canContinue: false,
    questions: [{ number: 1, title: 'Вопрос 1', cards: 1, disabled: false }]
  });
  const order = {
    id: 'order', q: 1, type: 'order', prompt: 'Расставьте',
    items: ['First', 'Second', 'Third'], answer: [0, 1, 2]
  };
  const orderUi = app.CardTypes.prepare(order, () => 0.5);
  const settingsDialog = app.Screens.dialog({
    kind: 'settings', title: 'Настройки', theme: 'light', volume: 0.5,
    musicPlaying: false, musicStatusText: 'Выкл', status: '', cancelLabel: 'Закрыть'
  });
  const cardSettingsDialog = app.Screens.dialog({
    kind: 'picker', title: 'Карточки вопроса 1', text: 'Вопрос 1', cancelLabel: 'Закрыть',
    items: [{
      key: 'card-toggle-0', prompt: card.prompt, disabled: false,
      action: 'toggle-card', value: 'c01', onLabel: 'Включена', offLabel: 'Отключена'
    }]
  });
  const samples = {
    home: app.Screens.home({ stats: STATS, storageWarning: '' }),
    chapter: chapter,
    card: app.Screens.card(baseCard),
    result: app.Screens.result({ resolved: 0, total: 1, mistakes: [{ number: 1, prompt: card.prompt }] }),
    stats: app.Screens.stats({
      stats: {
        total: { total: 0, learned: 0, consolidated: 0, mistakes: 0 },
        chapters: [], types: [], weak: []
      }
    }),
    order: app.CardTypes.render(order, orderUi, {}),
    settingsDialog: settingsDialog,
    cardSettingsDialog: cardSettingsDialog
  };
  let totalChecked = 0;
  Object.keys(samples).forEach((name) => {
    const tags = samples[name].match(/<button\b[^>]*>/g) || [];
    tags.forEach((tag) => {
      const isIconControl = /class="[^"]*\b(icon-button|arrow-button|copy-button|settings-close)\b/.test(tag);
      if (!isIconControl) return;
      const aria = tag.match(/aria-label="([^"]+)"/);
      const title = tag.match(/title="([^"]+)"/);
      assert.ok(aria && aria[1].trim(), name + ' icon control needs aria-label: ' + tag);
      assert.ok(title && title[1].trim(), name + ' icon control needs title: ' + tag);
      assert.equal(title[1], aria[1], name + ' title must match aria-label: ' + tag);
      totalChecked++;
    });
  });
  assert.ok(totalChecked >= 8, 'checked icon controls: ' + totalChecked);
  assert.ok(settingsDialog.includes('class="icon-button settings-close"'));
  assert.ok(settingsDialog.includes('title="Закрыть"'));
});


test('picker dialogs have a wide scrollable layout with a header close button', () => {
  const app = loadScreens();
  const html = app.Screens.dialog({
    kind: 'picker',
    title: 'Карточки вопроса 7',
    text: 'Название вопроса',
    note: 'Вопрос отключён: его карточки сейчас не используются.',
    items: [
      {
        key: 'card-toggle-0',
        prompt: 'Первая ```java\nint x = 1;\n```',
        ariaLabel: 'Карточка вопроса 7: Первая — Включена',
        disabled: false,
        action: 'toggle-card', value: 'c01', onLabel: 'Включена', offLabel: 'Отключена'
      },
      {
        key: 'card-toggle-1',
        prompt: 'Вторая карточка',
        ariaLabel: 'Карточка вопроса 7: Вторая карточка — Отключена',
        disabled: true,
        action: 'toggle-card', value: 'c02', onLabel: 'Включена', offLabel: 'Отключена'
      }
    ],
    cancelLabel: 'Закрыть'
  });
  assert.ok(html.includes('class="dialog dialog-picker"'));
  assert.ok(html.includes('class="dialog-picker-header"'));
  assert.ok(html.includes('<div class="dialog-scroll">'));
  assert.ok(html.includes('role="dialog"'));
  assert.ok(html.includes('aria-modal="true"'));
  assert.ok(html.includes('aria-labelledby="dialog-title"'));
  assert.ok(html.includes('<h2 class="dialog-title" id="dialog-title">Карточки вопроса 7</h2>'));
  assert.ok(html.includes('icon-button settings-close picker-close'));
  assert.ok(html.includes('data-action="dialog-cancel" data-key="dialog-cancel" aria-label="Закрыть" title="Закрыть"'));
  assert.equal((html.match(/data-key="dialog-cancel"/g) || []).length, 1);
  assert.equal((html.match(/data-action="dialog-cancel"/g) || []).length, 1);
  assert.equal(html.includes('class="dialog-actions"'), false);
  assert.ok(html.includes('code-block'));
  assert.ok(html.includes('data-action="toggle-card"'));
  assert.ok(html.includes('data-key="card-toggle-0"'));
  assert.ok(html.includes('data-key="card-toggle-1"'));
  assert.ok(html.indexOf('dialog-picker-header') < html.indexOf('dialog-scroll'));
  assert.ok(html.indexOf('dialog-scroll') < html.indexOf('settings-list'));
});

test('chapter question bookmark button uses active bookmark icon and tooltip', () => {
  const app = loadScreens();
  const html = app.Screens.chapter({
    chapter: { id: 'ch01', title: 'Раздел 1' },
    stats: { total: 1, learned: 0, consolidated: 0 },
    canContinue: false,
    questions: [
      { number: 1, title: 'Вопрос 1', cards: 2, disabled: false, bookmarked: false },
      { number: 2, title: 'Вопрос 2', cards: 1, disabled: false, bookmarked: true }
    ]
  });
  const offMatch = html.match(/<button[^>]*data-key="question-bookmark-1"[^>]*>([\s\S]*?)<\/button>/);
  const onMatch = html.match(/<button[^>]*data-key="question-bookmark-2"[^>]*>([\s\S]*?)<\/button>/);
  assert.ok(offMatch && onMatch);
  assert.ok(offMatch[0].includes('aria-label="Добавить вопрос в закладки"'));
  assert.ok(offMatch[0].includes('title="Добавить вопрос в закладки"'));
  assert.ok(offMatch[1].includes('fill="none"'));
  assert.ok(onMatch[0].includes('aria-label="Убрать вопрос из закладок"'));
  assert.ok(onMatch[0].includes('title="Убрать вопрос из закладок"'));
  assert.ok(onMatch[1].includes('fill="currentColor"'));
});
