/* Application controller: screens, session flow and persistence. */
(function (root, document) {
  'use strict';

  var data = root.DATA;
  var S = root.Scheduler;
  var T = root.CardTypes;
  var Screens = root.Screens;
  var StorageFactory = root.AppStorage;
  var rootEl = document.getElementById('app');

  var state;
  var store;
  var storageWarning = '';
  var view = { screen: 'home', chapterId: null, searchQuery: '', searchResults: [] };
  var cardUi = null;
  var cardUiFor = null;
  var feedback = null;
  var pendingSnapshot = null;
  var dialog = null;
  var lastResult = null;
  var focusKey = null;
  var settingsMessage = '';
  var pendingImport = null;
  var audio = null;
  var musicPlaying = false;
  var musicTrackIndex = 0;
  var musicErrorMessage = '';
  var loadedTrackFile = '';
  var importRequestToken = 0;

  var PLAYLIST = [
    {
      file: 'audio/beethoven-symphony-5-allegro-con-brio.mp3',
      title: 'Бетховен — Симфония № 5, Allegro con brio'
    },
    {
      file: 'audio/mozart-requiem-dies-irae.mp3',
      title: 'Моцарт — Реквием, Dies irae'
    },
    {
      file: 'audio/grieg-hall-of-the-mountain-king.mp3',
      title: 'Григ — В пещере горного короля'
    },
    {
      file: 'audio/vivaldi-summer-presto.mp3',
      title: 'Вивальди — Лето, Presto'
    },
    {
      file: 'audio/beethoven-moonlight-sonata-presto.mp3',
      title: 'Бетховен — Лунная соната, Presto agitato'
    }
  ];

  function now() { return Date.now(); }
  function rng() { return Math.random(); }

  function memoryBackend() {
    var values = {};
    return {
      getItem: function (key) { return Object.prototype.hasOwnProperty.call(values, key) ? values[key] : null; },
      setItem: function (key, value) { values[key] = String(value); },
      removeItem: function (key) { delete values[key]; }
    };
  }

  function cardById(id) {
    for (var i = 0; i < data.cards.length; i++) {
      if (data.cards[i].id === id) return data.cards[i];
    }
    return null;
  }

  function questionTitle(card) {
    return (data.questions && data.questions[String(card.q)]) || 'Вопрос ' + card.q;
  }

  function chapterById(id) {
    for (var i = 0; i < data.chapters.length; i++) {
      if (data.chapters[i].id === id) return data.chapters[i];
    }
    return null;
  }

  function questionChapter(number) {
    var num = Number(number);
    for (var i = 0; i < data.chapters.length; i++) {
      var chapter = data.chapters[i];
      if (Array.isArray(chapter.questions) &&
          chapter.questions.map(Number).indexOf(num) !== -1) {
        return chapter.id;
      }
    }
    for (var j = 0; j < data.cards.length; j++) {
      if (Number(data.cards[j].q) === num) return data.cards[j].chapter || null;
    }
    return null;
  }

  function questionCanStart(number) {
    var num = Number(number);
    if (!isFinite(num) || S.isQuestionDisabled(state, num)) return false;
    return (data.cards || []).some(function (card) {
      return Number(card.q) === num && !S.isCardDisabled(state, card.id);
    });
  }

  function clampVolume(value) {
    var number = typeof value === 'number' ? value :
      (typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN);
    if (!isFinite(number)) return 0.5;
    return Math.max(0, Math.min(1, number));
  }

  function isEditableTarget(target) {
    if (!target) return false;
    var tag = target.tagName ? String(target.tagName).toLowerCase() : '';
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
    if (target.isContentEditable) return true;
    if (typeof target.getAttribute === 'function') {
      var contentEditable = target.getAttribute('contenteditable');
      if (contentEditable === '' || contentEditable === 'true') return true;
      var role = target.getAttribute('data-role');
      if (role === 'search-input' || role === 'answer-input' || role === 'volume-slider') return true;
    }
    return false;
  }

  function applyTheme() {
    var rootElement = document && document.documentElement;
    if (!rootElement) return;
    var dark = !!(state && state.settings && state.settings.theme === 'dark');
    if (typeof rootElement.setAttribute === 'function') {
      if (dark) {
        rootElement.setAttribute('data-theme', 'dark');
      } else if (typeof rootElement.removeAttribute === 'function') {
        rootElement.removeAttribute('data-theme');
      } else {
        rootElement.setAttribute('data-theme', 'light');
      }
    }
    if (dark) rootElement['data-theme'] = 'dark';
    else delete rootElement['data-theme'];
    try {
      if (!rootElement.dataset) rootElement.dataset = {};
      rootElement.dataset.theme = dark ? 'dark' : '';
    } catch (error) {
      /* dataset is optional in Node test doubles. */
    }
  }

  function toggleTheme() {
    if (!state.settings) state.settings = { theme: 'light', volume: 0.5 };
    state.settings.theme = state.settings.theme === 'dark' ? 'light' : 'dark';
    applyTheme();
    saveState();
    if (dialog && dialog.type === 'settings') {
      focusKey = 'toggle-theme';
      render({ keepScroll: true });
    }
    return state.settings.theme;
  }

  function currentTrackTitle() {
    var track = PLAYLIST[musicTrackIndex] || PLAYLIST[0];
    return track ? track.title : '';
  }

  function musicStatusText() {
    if (musicErrorMessage) return musicErrorMessage;
    if (!musicPlaying) return 'Выкл';
    return 'Играет: ' + currentTrackTitle();
  }

  function handleMusicError() {
    musicErrorMessage = 'Не удалось воспроизвести трек';
    musicPlaying = false;
    if (dialog && dialog.type === 'settings') render({ keepScroll: true });
  }

  function ensureAudio() {
    if (audio) return audio;
    if (typeof Audio === 'undefined') return null;
    try {
      audio = new Audio();
      audio.preload = 'none';
      audio.volume = clampVolume(state && state.settings ? state.settings.volume : 0.5);
      var onEnded = function () {
        if (!musicPlaying) return;
        playTrack((musicTrackIndex + 1) % PLAYLIST.length);
        if (dialog && dialog.type === 'settings') {
          focusKey = 'toggle-music';
          render({ keepScroll: true });
        }
      };
      var onError = function () { handleMusicError(); };
      if (typeof audio.addEventListener === 'function') {
        audio.addEventListener('ended', onEnded);
        audio.addEventListener('error', onError);
      } else {
        audio.onended = onEnded;
        audio.onerror = onError;
      }
    } catch (error) {
      audio = null;
    }
    return audio;
  }

  function playTrack(index) {
    var player = ensureAudio();
    if (!player) {
      musicPlaying = false;
      musicErrorMessage = 'Не удалось воспроизвести трек';
      if (dialog && dialog.type === 'settings') render({ keepScroll: true });
      return false;
    }
    var count = PLAYLIST.length;
    musicTrackIndex = ((Number(index) || 0) % count + count) % count;
    var track = PLAYLIST[musicTrackIndex];
    try {
      player.preload = 'none';
      if (loadedTrackFile !== track.file) {
        player.src = track.file;
        loadedTrackFile = track.file;
      }
      player.volume = clampVolume(state && state.settings ? state.settings.volume : 0.5);
      var result = player.play();
      if (result && typeof result.then === 'function') {
        result.then(function () {}, function () { handleMusicError(); });
      }
    } catch (error) {
      handleMusicError();
      return false;
    }
    return true;
  }

  function toggleMusic() {
    if (!state.settings) state.settings = { theme: 'light', volume: 0.5 };
    if (musicPlaying) {
      musicPlaying = false;
      musicErrorMessage = '';
      if (audio && typeof audio.pause === 'function') {
        try { audio.pause(); } catch (error) { /* ignore */ }
      }
      if (dialog && dialog.type === 'settings') {
        focusKey = 'toggle-music';
        render({ keepScroll: true });
      }
      return false;
    }
    musicErrorMessage = '';
    musicPlaying = true;
    if (!playTrack(musicTrackIndex)) musicPlaying = false;
    if (dialog && dialog.type === 'settings') {
      focusKey = 'toggle-music';
      render({ keepScroll: true });
    }
    return musicPlaying;
  }

  function handleVolumeInput(target) {
    if (!state.settings) state.settings = { theme: 'light', volume: 0.5 };
    var raw = Number(target && target.value);
    if (!isFinite(raw)) raw = 0;
    var pct = Math.round(Math.max(0, Math.min(100, raw)));
    state.settings.volume = pct / 100;
    if (audio) {
      try { audio.volume = state.settings.volume; } catch (error) { /* ignore */ }
    }
    saveState();
    var valueEl = rootEl.querySelector('[data-role="volume-value"]');
    if (valueEl) valueEl.textContent = pct + '%';
  }

  function buildProgressPayload() {
    if (store && typeof store.payload === 'function') return store.payload(state);
    if (StorageFactory && typeof StorageFactory.payload === 'function') return StorageFactory.payload(state);
    var source = state || {};
    return {
      version: 1,
      cards: source.cards || {},
      session: source.session || null,
      disabledQuestions: Array.isArray(source.disabledQuestions) ? source.disabledQuestions : [],
      disabledCards: Array.isArray(source.disabledCards) ? source.disabledCards : [],
      bookmarks: S.normalizeBookmarks ? S.normalizeBookmarks(source.bookmarks) : [],
      bookmarkedQuestions: S.normalizeBookmarkedQuestions
        ? S.normalizeBookmarkedQuestions(source.bookmarkedQuestions) : [],
      settings: S.normalizeSettings ? S.normalizeSettings(source.settings) : { theme: 'light', volume: 0.5 }
    };
  }

  function exportDateStamp() {
    var date = new Date();
    var year = date.getFullYear();
    var month = date.getMonth() + 1;
    var day = date.getDate();
    function two(value) { return value < 10 ? '0' + value : String(value); }
    return year + '-' + two(month) + '-' + two(day);
  }

  function exportProgress() {
    var urlApi = root.URL || (typeof URL !== 'undefined' ? URL : null);
    var blobApi = root.Blob || (typeof Blob !== 'undefined' ? Blob : null);
    var succeeded = false;
    var url = null;
    try {
      if (!urlApi || typeof urlApi.createObjectURL !== 'function' ||
          !blobApi || !document || typeof document.createElement !== 'function') {
        throw new Error('export APIs are unavailable');
      }
      var json = JSON.stringify(buildProgressPayload());
      var blob = new blobApi([json], { type: 'application/json' });
      url = urlApi.createObjectURL(blob);
      var anchor = document.createElement('a');
      var filename = 'stsr-progress-' + exportDateStamp() + '.json';
      try { anchor.href = url; } catch (error) { /* ignore */ }
      try { anchor.download = filename; } catch (error) { /* ignore */ }
      if (typeof anchor.setAttribute === 'function') {
        anchor.setAttribute('href', url);
        anchor.setAttribute('download', filename);
      }
      var body = document.body;
      var appended = false;
      if (body && typeof body.appendChild === 'function') {
        try {
          body.appendChild(anchor);
          appended = true;
        } catch (error) { appended = false; }
      }
      if (typeof anchor.click === 'function') anchor.click();
      if (appended && typeof body.removeChild === 'function') {
        try { body.removeChild(anchor); } catch (error) { /* ignore */ }
      }
      if (typeof urlApi.revokeObjectURL === 'function') {
        try { urlApi.revokeObjectURL(url); } catch (error) { /* ignore */ }
      }
      succeeded = true;
    } catch (error) {
      if (url && urlApi && typeof urlApi.revokeObjectURL === 'function') {
        try { urlApi.revokeObjectURL(url); } catch (revokeError) { /* ignore */ }
      }
      succeeded = false;
    }
    settingsMessage = succeeded ? 'Прогресс экспортирован' : 'Не удалось экспортировать';
    if (dialog && dialog.type === 'settings') {
      focusKey = 'export-progress';
      render({ keepScroll: true });
    }
    return succeeded;
  }

  function triggerImport() {
    if (!dialog || dialog.type !== 'settings') return;
    var input = rootEl.querySelector('[data-role="import-file"]');
    if (input && typeof input.click === 'function') input.click();
  }

  function validateImportedState(text) {
    var parsed;
    try {
      parsed = JSON.parse(text);
    } catch (error) {
      return null;
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    if (parsed.version !== 1) return null;
    if (!parsed.cards || typeof parsed.cards !== 'object' || Array.isArray(parsed.cards)) return null;
    var arrayFields = ['disabledQuestions', 'disabledCards', 'bookmarks', 'bookmarkedQuestions'];
    for (var i = 0; i < arrayFields.length; i++) {
      var field = arrayFields[i];
      if (parsed[field] !== undefined && parsed[field] !== null && !Array.isArray(parsed[field])) {
        return null;
      }
    }
    if (parsed.settings !== undefined && parsed.settings !== null &&
        (typeof parsed.settings !== 'object' || Array.isArray(parsed.settings))) {
      return null;
    }
    if (parsed.session !== undefined && parsed.session !== null) {
      var normalizeSessionFn = store && typeof store.normalizeSession === 'function'
        ? store.normalizeSession
        : (StorageFactory && typeof StorageFactory.normalizeSession === 'function'
          ? StorageFactory.normalizeSession : null);
      if (normalizeSessionFn && !normalizeSessionFn(parsed.session)) return null;
    }
    if (store && typeof store.normalizePayload === 'function') return store.normalizePayload(parsed);
    if (StorageFactory && typeof StorageFactory.normalizePayload === 'function') {
      return StorageFactory.normalizePayload(parsed);
    }
    return parsed;
  }

  function isValidSession(session) {
    if (!session || typeof session !== 'object' || Array.isArray(session)) return false;
    var normalizeSessionFn = store && typeof store.normalizeSession === 'function'
      ? store.normalizeSession
      : (StorageFactory && typeof StorageFactory.normalizeSession === 'function'
        ? StorageFactory.normalizeSession : null);
    if (normalizeSessionFn && !normalizeSessionFn(session)) return false;
    if (!Array.isArray(session.scope) || !Array.isArray(session.pending) || !Array.isArray(session.retry) ||
        !Array.isArray(session.resolved) || !Array.isArray(session.mistakes) ||
        !Array.isArray(session.recentTypes)) return false;
    if (!session.errors || typeof session.errors !== 'object' ||
        !session.factPos || typeof session.factPos !== 'object' ||
        !session.factCard || typeof session.factCard !== 'object') return false;
    if (typeof session.total !== 'number' || typeof session.resolvedCount !== 'number' ||
        typeof session.answered !== 'number') return false;
    if (!session.mode || !session.current || !cardById(session.current)) return false;
    return true;
  }

  function applyImportedState(imported) {
    if (!imported || typeof imported !== 'object') return false;
    var next = imported;
    if (!next.cards || typeof next.cards !== 'object' || Array.isArray(next.cards)) return false;
    if (!isValidSession(next.session) || next.session.finished) next.session = null;
    S.ensureCollections(next);
    state = next;
    pendingImport = null;
    pendingSnapshot = null;
    importRequestToken++;
    dialog = null;
    feedback = null;
    cardUi = null;
    cardUiFor = null;
    lastResult = null;
    applyTheme();
    syncAudioVolume();
    if (state.session && !state.session.finished) {
      S.pruneSession(data, state, state.session, now(), rng);
      if (!state.session || state.session.finished || !isValidSession(state.session)) {
        state.session = null;
      }
    }
    saveState();
    view.searchQuery = '';
    view.searchResults = [];
    view.chapterId = null;
    if (state.session) {
      view.screen = 'card';
      if (!ensureCardUi()) {
        view.screen = 'home';
        focusKey = 'settings-trigger';
      } else {
        focusKey = 'exit-session';
      }
    } else {
      view.screen = 'home';
      focusKey = 'settings-trigger';
    }
    render();
    return true;
  }

  function readFileText(file, callback) {
    if (!file) {
      callback(new Error('missing file'));
      return;
    }
    var finished = false;
    function done(error, text) {
      if (finished) return;
      finished = true;
      callback(error, text);
    }
    try {
      if (typeof file.text === 'function') {
        var result = file.text();
        if (result && typeof result.then === 'function') {
          result.then(function (text) { done(null, String(text)); }, function () { done(new Error('read')); });
        } else {
          done(null, String(result));
        }
        return;
      }
    } catch (error) {
      /* fall through to FileReader */
    }
    var Reader = root.FileReader || (typeof FileReader !== 'undefined' ? FileReader : null);
    if (Reader) {
      try {
        var reader = new Reader();
        reader.onload = function () { done(null, String(reader.result)); };
        reader.onerror = function () { done(new Error('read')); };
        reader.onabort = function () { done(new Error('read')); };
        reader.readAsText(file);
        return;
      } catch (error) {
        /* fall through */
      }
    }
    done(new Error('read'));
  }

  function showImportError() {
    settingsMessage = 'Не удалось импортировать: неверный файл';
    if (dialog && dialog.type === 'settings') {
      focusKey = 'import-progress';
      render({ keepScroll: true });
    }
  }

  function handleImportFileChange(event) {
    var target = event && event.target;
    if (!target || !target.getAttribute || target.getAttribute('data-role') !== 'import-file') return;
    var file = target.files && target.files[0];
    if (!file) return;
    var sourceDialog = dialog;
    var requestToken = ++importRequestToken;
    try { target.value = ''; } catch (error) { /* ignore */ }
    readFileText(file, function (error, text) {
      if (requestToken !== importRequestToken || dialog !== sourceDialog) return;
      if (error) {
        showImportError();
        return;
      }
      var normalized = validateImportedState(text);
      if (!normalized) {
        showImportError();
        return;
      }
      settingsMessage = '';
      pendingImport = normalized;
      addDialog(
        'import-confirm',
        'Заменить текущий прогресс?',
        'Текущий прогресс, закладки и настройки будут заменены данными из файла.',
        'Импортировать',
        'settings-trigger'
      );
    });
  }

  function openSettings() {
    settingsMessage = '';
    dialog = { type: 'settings', returnKey: 'settings-trigger' };
    focusKey = 'toggle-theme';
    render({ keepScroll: true });
  }

  function bookmarksCardCount() {
    return (data.cards || []).filter(function (card) {
      return (S.isCardBookmarked(state, card.id) || S.isQuestionBookmarked(state, card.q)) &&
        S.isCardActive(state, card);
    }).length;
  }

  function toggleBookmark() {
    var card = displayedCard();
    if (!card) return;
    var enabled = !S.isCardBookmarked(state, card.id);
    S.setCardBookmark(state, card.id, enabled);
    saveState();
    if (view.screen === 'card') focusKey = 'toggle-bookmark';
    render({ keepScroll: true });
  }

  function toggleQuestionBookmark(value) {
    var number = Number(value);
    if (!Number.isInteger(number) || number <= 0) return;
    var enabled = !S.isQuestionBookmarked(state, number);
    S.setQuestionBookmark(state, number, enabled);
    saveState();
    focusKey = 'question-bookmark-' + number;
    render({ keepScroll: true });
  }

  function openStats() {
    view.screen = 'stats';
    view.chapterId = null;
    focusKey = 'home';
    render();
  }

  function selectOptionByHotkey(position) {
    var buttons = null;
    if (rootEl && typeof rootEl.querySelectorAll === 'function') {
      try { buttons = rootEl.querySelectorAll('.type-area .options .option'); } catch (error) { buttons = null; }
    }
    if (buttons && buttons.length) {
      var button = buttons[position - 1];
      if (!button || button.disabled) return false;
      if (typeof button.click === 'function') {
        button.click();
        return true;
      }
      return false;
    }
    var session = state.session;
    if (!session || !session.current || !cardUi) return false;
    var card = cardById(session.current);
    if (!card) return false;
    if (card.type === 'choice4' || card.type === 'choice8' || card.type === 'multi') {
      var option = cardUi.options && cardUi.options[position - 1];
      if (!option) return false;
      var action = card.type === 'multi' ? 'toggle' : 'select';
      return handleTypeAction(action, option.key, null);
    }
    if (card.type === 'truefalse') {
      if (position < 1 || position > 2) return false;
      return handleTypeAction('truefalse', position === 1 ? 'true' : 'false', null);
    }
    return false;
  }

  function foldSearch(value) {
    return String(value == null ? '' : value).toLowerCase().replace(/ё/g, 'е');
  }

  function cardSearchText(card) {
    var parts = [card.prompt, card.explain];
    if (Array.isArray(card.options)) parts = parts.concat(card.options);
    else if (card.options != null) parts.push(card.options);
    return foldSearch(parts.filter(function (part) { return part != null; }).join('\n'));
  }

  function computeSearchResults(query) {
    var needle = foldSearch(String(query == null ? '' : query).trim());
    if (!needle) return [];
    var numbers = {};
    if (data.questions && typeof data.questions === 'object') {
      Object.keys(data.questions).forEach(function (key) {
        var num = Number(key);
        if (isFinite(num)) numbers[num] = true;
      });
    }
    var cardsByQuestion = {};
    (data.cards || []).forEach(function (card) {
      var num = Number(card.q);
      if (!isFinite(num)) return;
      numbers[num] = true;
      if (!cardsByQuestion[num]) cardsByQuestion[num] = [];
      cardsByQuestion[num].push(card);
    });
    var results = [];
    Object.keys(numbers).map(Number).sort(function (a, b) { return a - b; }).forEach(function (num) {
      if (S.isQuestionDisabled(state, num)) return;
      var activeCards = (cardsByQuestion[num] || []).filter(function (card) {
        return !S.isCardDisabled(state, card.id);
      });
      if (!activeCards.length) return;
      var title = (data.questions && data.questions[String(num)]) || 'Вопрос ' + num;
      var matched = foldSearch(title).indexOf(needle) !== -1;
      if (!matched) {
        for (var i = 0; i < activeCards.length; i++) {
          if (cardSearchText(activeCards[i]).indexOf(needle) !== -1) {
            matched = true;
            break;
          }
        }
      }
      if (!matched) return;
      var chapterId = questionChapter(num);
      var chapter = chapterId ? chapterById(chapterId) : null;
      results.push({
        number: num,
        title: title,
        chapterId: chapterId || '',
        chapterTitle: chapter ? chapter.title : ''
      });
    });
    return results;
  }

  function handleSearchInput(target) {
    if (view.screen !== 'home') return;
    var start = null;
    var end = null;
    try {
      start = target.selectionStart;
      end = target.selectionEnd;
    } catch (error) {
      start = null;
      end = null;
    }
    view.searchQuery = String(target.value == null ? '' : target.value);
    view.searchResults = computeSearchResults(view.searchQuery);
    focusKey = 'search-input';
    render({ keepScroll: true });
    var input = rootEl.querySelector('[data-role="search-input"]');
    if (input && start !== null && start !== undefined && typeof input.setSelectionRange === 'function') {
      try {
        input.setSelectionRange(start, end == null ? start : end);
      } catch (error) {
        /* Some input types reject selection ranges; focus is still restored. */
      }
    }
  }

  function copyStatusElement() {
    if (dialog) {
      var dialogStatus = rootEl.querySelector('.dialog [data-role="copy-status"]');
      if (dialogStatus) return dialogStatus;
    }
    return rootEl.querySelector('[data-role="copy-status"]');
  }

  function markCopied(element) {
    if (element) {
      element.textContent = 'Скопировано';
      if (typeof element.setAttribute === 'function') {
        element.setAttribute('aria-label', 'Скопировано');
      }
    }
    var status = copyStatusElement();
    if (status) status.textContent = 'Код скопирован';
  }

  function fallbackCopy(text) {
    try {
      if (!document || typeof document.createElement !== 'function' || !document.body) return false;
      var area = document.createElement('textarea');
      area.value = text;
      if (area.setAttribute) area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.left = '-9999px';
      document.body.appendChild(area);
      if (typeof area.select === 'function') area.select();
      var ok = typeof document.execCommand === 'function' ? document.execCommand('copy') : false;
      if (document.body.removeChild) document.body.removeChild(area);
      return !!ok;
    } catch (error) {
      return false;
    }
  }

  function copyCode(element, event) {
    if (event && typeof event.preventDefault === 'function') event.preventDefault();
    var block = element && element.closest ? element.closest('.code-block') : null;
    var codeEl = block && block.querySelector ? block.querySelector('code') : null;
    var text = codeEl ? codeEl.textContent : '';
    function finish(ok) {
      if (ok) markCopied(element);
    }
    var nav = root.navigator || (typeof navigator !== 'undefined' ? navigator : null);
    try {
      if (nav && nav.clipboard && typeof nav.clipboard.writeText === 'function') {
        var promise = nav.clipboard.writeText(text);
        if (promise && typeof promise.then === 'function') {
          promise.then(function () { finish(true); }, function () { finish(fallbackCopy(text)); });
        } else {
          finish(true);
        }
        return;
      }
    } catch (error) {
      /* Fall through to the textarea fallback. */
    }
    finish(fallbackCopy(text));
  }

  function cardsOfQuestion(number) {
    var q = Number(number);
    return data.cards.filter(function (card) { return Number(card.q) === q; });
  }

  function questionEntries(chapterId) {
    var chapter = chapterById(chapterId);
    if (!chapter) return [];
    var numbers = Array.isArray(chapter.questions) ? chapter.questions.slice() : [];
    data.cards.forEach(function (card) {
      if (card.chapter === chapterId && numbers.indexOf(card.q) === -1) {
        numbers.push(card.q);
      }
    });
    return numbers.filter(function (number) {
      return data.cards.some(function (card) {
        return card.chapter === chapterId && card.q === number;
      });
    }).map(function (number) {
      var disabled = S.isQuestionDisabled(state, number);
      var activeCards = data.cards.filter(function (card) {
        return card.chapter === chapterId && card.q === number &&
          !disabled && !S.isCardDisabled(state, card.id);
      }).length;
      return {
        number: number,
        title: (data.questions && data.questions[String(number)]) || 'Вопрос ' + number,
        disabled: disabled,
        cards: activeCards,
        bookmarked: S.isQuestionBookmarked(state, number)
      };
    });
  }

  function displayedCard() {
    if (feedback && feedback.card) return feedback.card;
    var session = state.session;
    if (!session || !session.current) return null;
    return cardById(session.current);
  }

  function showStorageWarning() {
    return storageWarning;
  }

  function saveState() {
    if (!store) return;
    if (!store.save(state) && !storageWarning) {
      storageWarning = 'Прогресс не сохранится: браузер запретил localStorage.';
    }
  }

  function addDialog(type, title, text, confirmLabel, returnKey) {
    dialog = { type: type, title: title, text: text, confirmLabel: confirmLabel, returnKey: returnKey || null };
    focusKey = 'dialog-cancel';
    render({ keepScroll: true });
  }

  /* Cancelling returns focus to the control that opened the dialog, while the
   * dialog keeps its own scroll position across re-renders. */
  function closeDialog() {
    if (dialog && dialog.type === 'import-confirm') {
      pendingImport = null;
      importRequestToken++;
      dialog = { type: 'settings', returnKey: 'settings-trigger' };
      focusKey = 'import-progress';
      render({ keepScroll: true });
      return;
    }
    var returnKey = dialog && dialog.returnKey;
    if (dialog && dialog.type === 'settings') importRequestToken++;
    dialog = null;
    if (returnKey) focusKey = returnKey;
    render({ keepScroll: true });
  }

  function plainPromptText(value) {
    var text = String(value == null ? '' : value);
    text = text.replace(/```[\s\S]*?```/g, ' [код] ')
      .replace(/`([^`]*)`/g, '$1')
      .replace(/\s+/g, ' ')
      .trim();
    if (text.length > 80) text = text.slice(0, 77) + '...';
    return text || 'без текста';
  }

  function dialogView() {
    if (!dialog) return null;
    if (dialog.type === 'settings') {
      return {
        kind: 'settings',
        title: 'Настройки',
        theme: state.settings ? state.settings.theme : 'light',
        volume: state.settings ? state.settings.volume : 0.5,
        musicPlaying: musicPlaying,
        trackTitle: currentTrackTitle(),
        musicStatusText: musicStatusText(),
        status: settingsMessage,
        cancelLabel: 'Закрыть'
      };
    }
    if (dialog.type === 'question-settings') {
      var chapter = chapterById(dialog.chapterId);
      var entries = questionEntries(dialog.chapterId);
      var disabledCount = entries.filter(function (entry) { return entry.disabled; }).length;
      return {
        kind: 'picker',
        title: 'Вопросы раздела',
        text: (chapter ? chapter.title + '. ' : '') +
          'Отключено вопросов: ' + disabledCount + ' из ' + entries.length + '.',
        items: entries.map(function (entry) {
          return {
            key: 'question-toggle-' + entry.number,
            title: 'Вопрос ' + entry.number,
            subtitle: entry.title,
            ariaLabel: 'Вопрос ' + entry.number + ': ' + entry.title + ' — ' +
              (entry.disabled ? 'Отключён' : 'Включён'),
            disabled: entry.disabled,
            action: 'toggle-question',
            value: entry.number,
            onLabel: 'Включён',
            offLabel: 'Отключён'
          };
        }),
        cancelLabel: 'Закрыть'
      };
    }
    if (dialog.type === 'card-settings') {
      var number = Number(dialog.q);
      var title = (data.questions && data.questions[String(number)]) || 'Вопрос ' + number;
      var questionDisabled = S.isQuestionDisabled(state, number);
      return {
        kind: 'picker',
        title: 'Карточки вопроса ' + number,
        text: title,
        note: questionDisabled
          ? 'Вопрос отключён: его карточки сейчас не используются. Настройки карточек сохраняются.'
          : '',
        items: cardsOfQuestion(number).map(function (card, index) {
          var cardDisabled = S.isCardDisabled(state, card.id);
          return {
            key: 'card-toggle-' + index,
            prompt: card.prompt,
            ariaLabel: 'Карточка вопроса ' + number + ': ' + plainPromptText(card.prompt) +
              ' — ' + (cardDisabled ? 'Отключена' : 'Включена'),
            disabled: cardDisabled,
            action: 'toggle-card',
            value: card.id,
            onLabel: 'Включена',
            offLabel: 'Отключена'
          };
        }),
        cancelLabel: 'Закрыть'
      };
    }
    if (dialog.type === 'exclude-question') {
      return {
        title: 'Вопрос ' + dialog.q + '. ' + dialog.title,
        text: 'Что сделать с этим вопросом? Исключить только из текущей тренировки или отключить навсегда во всех тренировках.',
        actions: [
          {
            label: 'Исключить на этот сеанс',
            action: 'exclude-question-session',
            key: 'exclude-question-session',
            className: 'button button-secondary'
          },
          {
            label: 'Отключить вопрос навсегда',
            action: 'disable-question-forever',
            key: 'disable-question-forever',
            className: 'button button-secondary'
          },
          {
            label: 'Отмена',
            action: 'dialog-cancel',
            key: 'dialog-cancel',
            className: 'button button-quiet'
          }
        ]
      };
    }
    return dialog;
  }

  function restoreFocus() {
    if (!focusKey) return;
    var target = rootEl.querySelector('[data-key="' + focusKey + '"]');
    if (target && typeof target.focus === 'function') {
      try {
        target.focus({ preventScroll: true });
      } catch (error) {
        target.focus();
      }
    }
    focusKey = null;
  }

  function render(options) {
    options = options || {};
    var scroll = window.pageYOffset || document.documentElement.scrollTop || 0;
    var html = '';
    if (view.screen === 'chapter') {
      var chapter = chapterById(view.chapterId);
      if (!chapter) {
        view.screen = 'home';
      } else {
        var stats = S.computeStats(data, state);
        var chapterStats = null;
        stats.chapters.forEach(function (item) {
          if (item.id === chapter.id) chapterStats = item;
        });
        var questions = questionEntries(chapter.id);
        var canContinue = !!(
          state.session &&
          !state.session.finished &&
          ((state.session.mode === 'chapter' && state.session.chapter === chapter.id) ||
            (state.session.mode === 'question' && state.session.chapter === chapter.id))
        );
        html = Screens.chapter({
          chapter: chapter,
          stats: chapterStats || { total: 0, learned: 0, consolidated: 0 },
          questions: questions,
          canContinue: canContinue
        });
      }
    }
    if (!html && view.screen === 'card') {
      html = renderCardScreen();
    }
    if (!html && view.screen === 'result') {
      html = renderResultScreen();
    }
    if (!html && view.screen === 'stats') {
      html = Screens.stats({ stats: S.computeDetailedStats(data, state) });
    }
    if (!html) {
      view.screen = 'home';
      html = Screens.home({
        stats: S.computeStats(data, state),
        storageWarning: showStorageWarning(),
        searchQuery: view.searchQuery,
        searchResults: view.searchResults,
        bookmarksCount: bookmarksCardCount()
      });
    } else if (storageWarning) {
      html = '<p class="warning">' + T.esc(storageWarning) + '</p>' + html;
    }
    html += Screens.settingsTrigger();
    // Rebuilding the screen replaces the dialog node, so preserve its scroll
    // offset across setting toggles in long lists.
    var dialogScrollTop = 0;
    var listScrollTop = 0;
    if (dialog) {
      var oldDialog = rootEl.querySelector('.dialog');
      if (oldDialog) dialogScrollTop = oldDialog.scrollTop || 0;
      var oldList = rootEl.querySelector('.dialog .dialog-scroll') ||
        rootEl.querySelector('.dialog-scroll');
      if (oldList) listScrollTop = oldList.scrollTop || 0;
    }
    rootEl.innerHTML = html;
    if (dialog) {
      rootEl.insertAdjacentHTML('beforeend', Screens.dialog(dialogView()));
      var newDialog = rootEl.querySelector('.dialog');
      if (newDialog) newDialog.scrollTop = dialogScrollTop;
      var newList = rootEl.querySelector('.dialog .dialog-scroll') ||
        rootEl.querySelector('.dialog-scroll');
      if (newList) newList.scrollTop = listScrollTop;
    }
    if (dialog && dialog.type === 'settings') {
      var musicStatusEl = rootEl.querySelector('.dialog [data-role="music-status"]') ||
        rootEl.querySelector('[data-role="music-status"]');
      if (musicStatusEl) {
        musicStatusEl.textContent = '';
        musicStatusEl.textContent = musicStatusText();
      }
      var settingsStatusEl = rootEl.querySelector('.dialog [data-role="settings-status"]') ||
        rootEl.querySelector('[data-role="settings-status"]');
      if (settingsStatusEl) {
        settingsStatusEl.textContent = '';
        settingsStatusEl.textContent = settingsMessage || '';
      }
    }
    if (view.screen === 'card' && feedback) {
      var feedbackStatus = rootEl.querySelector('[data-role="feedback-status"]');
      if (feedbackStatus) {
        feedbackStatus.textContent = feedback.correct ? 'Верно' : 'Неверно';
      }
    }
    if (options.keepScroll) {
      window.scrollTo(0, scroll);
    } else {
      window.scrollTo(0, 0);
    }
    restoreFocus();
    if (options.focusFeedback) {
      var panel = rootEl.querySelector('.feedback');
      if (panel && panel.scrollIntoView) {
        panel.scrollIntoView({ block: 'start' });
      }
    }
  }

  function ensureCardUi() {
    var session = state.session;
    if (!session || session.finished) return false;
    if (!session.current) {
      S.advance(data, state, session, now(), rng);
      saveState();
    }
    if (!session.current) {
      finishSession();
      return false;
    }
    var card = cardById(session.current);
    if (!card) {
      session.finished = true;
      session.current = null;
      finishSession();
      return false;
    }
    if (!cardUi || cardUiFor !== card.id) {
      cardUi = T.prepare(card, rng);
      cardUiFor = card.id;
    }
    return true;
  }

  function renderCardScreen() {
    var session = state.session;
    if (!session) {
      view.screen = 'home';
      return '';
    }
    if (session.finished && !feedback) {
      finishSession();
      return Screens.result(resultView());
    }
    if (!feedback && !ensureCardUi()) {
      if (view.screen === 'result') return renderResultScreen();
      return Screens.home({
        stats: S.computeStats(data, state),
        storageWarning: showStorageWarning(),
        searchQuery: view.searchQuery,
        searchResults: view.searchResults
      });
    }

    var card = feedback ? feedback.card : cardById(session.current);
    if (!card) {
      finishSession();
      return Screens.result(resultView());
    }
    var ui = feedback ? feedback.ui : cardUi;
    var resolved = session.resolvedCount;
    var total = session.total;
    return Screens.card({
      card: card,
      ui: ui,
      feedback: !!feedback,
      correct: feedback ? feedback.correct : false,
      reference: feedback ? feedback.reference : '',
      questionTitle: questionTitle(card),
      resolved: resolved,
      total: total,
      progressPercent: total ? 100 * resolved / total : 0,
      ready: feedback ? false : T.isReady(card, ui),
      canOverride: !!pendingSnapshot,
      bookmarked: S.isCardBookmarked(state, card.id)
    });
  }

  function resultView() {
    var session = lastResult || { resolved: 0, total: 0, mistakes: [] };
    return {
      resolved: session.resolved,
      total: session.total,
      mistakes: session.mistakes
    };
  }

  function renderResultScreen() {
    return Screens.result(resultView());
  }

  function finishSession() {
    var session = state.session;
    if (!session) {
      view.screen = 'home';
      return;
    }
    var mistakes = [];
    (session.mistakes || []).forEach(function (id) {
      var card = cardById(id);
      if (card) {
        mistakes.push({
          number: card.q,
          prompt: card.prompt,
          title: questionTitle(card)
        });
      }
    });
    lastResult = {
      mode: session.mode,
      chapter: session.chapter,
      q: session.q,
      resolved: session.resolvedCount,
      total: session.total,
      mistakes: mistakes
    };
    state.session = null;
    saveState();
    feedback = null;
    cardUi = null;
    cardUiFor = null;
    view.screen = 'result';
    focusKey = 'again';
  }

  function startSession(mode, chapterId, question) {
    var session = S.createSession(data, state, {
      mode: mode,
      chapter: chapterId,
      q: question
    }, now(), rng);
    if (session.finished) {
      state.session = null;
      saveState();
      var staysInChapter = (mode === 'chapter' || mode === 'question') && chapterId;
      view.screen = staysInChapter ? 'chapter' : 'home';
      view.chapterId = staysInChapter ? chapterId : null;
      render();
      return;
    }
    state.session = session;
    saveState();
    feedback = null;
    pendingSnapshot = null;
    cardUi = null;
    cardUiFor = null;
    view.screen = 'card';
    focusKey = 'exit-session';
    render();
  }

  function exitSession() {
    var session = state.session;
    var mode = session ? session.mode : null;
    var chapter = session ? session.chapter : null;
    state.session = null;
    saveState();
    feedback = null;
    cardUi = null;
    cardUiFor = null;
    pendingSnapshot = null;
    if ((mode === 'chapter' || mode === 'question') && chapter) {
      view.screen = 'chapter';
      view.chapterId = chapter;
      focusKey = 'home';
    } else {
      view.screen = 'home';
      focusKey = mode === 'random' ? 'start-random' :
        mode === 'bookmarks' ? 'start-bookmarks' : 'start-mixed';
    }
    render();
  }

  function restorePendingSnapshot(snapshot) {
    var restored = JSON.parse(snapshot);
    var current = state || {};
    restored.disabledQuestions = Array.isArray(current.disabledQuestions)
      ? current.disabledQuestions.slice() : [];
    restored.disabledCards = Array.isArray(current.disabledCards)
      ? current.disabledCards.slice() : [];
    restored.bookmarks = Array.isArray(current.bookmarks) ? current.bookmarks.slice() : [];
    restored.bookmarkedQuestions = Array.isArray(current.bookmarkedQuestions)
      ? current.bookmarkedQuestions.slice() : [];
    restored.settings = current.settings
      ? { theme: current.settings.theme, volume: current.settings.volume }
      : { theme: 'light', volume: 0.5 };
    S.ensureCollections(restored);
    return restored;
  }

  function syncAudioVolume() {
    if (!audio) return;
    try {
      audio.volume = clampVolume(state && state.settings ? state.settings.volume : 0.5);
    } catch (error) {
      /* audio doubles in tests may reject volume writes */
    }
  }

  function commitAnswer(correct, allowOverride) {
    var session = state.session;
    if (!session || !session.current || feedback) return;
    var card = cardById(session.current);
    if (!card) return;

    var snapshot = allowOverride && !correct ? JSON.stringify(state) : null;
    S.answer(data, state, session, card.id, correct, now(), rng);
    saveState();

    feedback = {
      card: card,
      ui: cardUi,
      correct: correct,
      reference: T.reference(card),
      questionTitle: questionTitle(card)
    };
    pendingSnapshot = snapshot;
    focusKey = 'next';
    render({ focusFeedback: true });
  }

  function checkAnswer() {
    var session = state.session;
    if (!session || !session.current || feedback) return;
    var card = cardById(session.current);
    if (!card) return;
    if (!T.isReady(card, cardUi)) return;
    var correct = T.evaluate(card, cardUi);
    commitAnswer(correct, true);
  }

  function markCardSolved() {
    var session = state.session;
    if (!session || !session.current || feedback) return;
    var card = cardById(session.current);
    if (!card) return;
    S.answer(data, state, session, card.id, true, now(), rng);
    saveState();
    feedback = {
      card: card,
      ui: cardUi,
      correct: true,
      reference: T.reference(card),
      questionTitle: questionTitle(card)
    };
    pendingSnapshot = null;
    focusKey = 'next';
    render({ focusFeedback: true });
  }

  function markQuestionSolved() {
    var session = state.session;
    if (!session) return;
    var card = null;
    if (feedback) {
      if (feedback.correct) return;
      card = feedback.card;
      if (pendingSnapshot) {
        state = restorePendingSnapshot(pendingSnapshot);
        pendingSnapshot = null;
        session = state.session;
        applyTheme();
        syncAudioVolume();
      } else {
        feedback = null;
      }
    } else {
      if (!session.current) return;
      card = cardById(session.current);
    }
    if (!card || !session) return;
    S.markQuestionSolved(data, state, session, card.q, now(), rng);
    saveState();
    feedback = null;
    pendingSnapshot = null;
    cardUi = null;
    cardUiFor = null;
    if (!state.session || state.session.finished) {
      finishSession();
      render();
      return;
    }
    view.screen = 'card';
    if (!ensureCardUi()) {
      render();
      return;
    }
    focusKey = 'exit-session';
    render();
  }

  function askExcludeQuestion() {
    if (!state.session) return;
    var card = displayedCard();
    if (!card) return;
    dialog = { type: 'exclude-question', q: card.q, title: questionTitle(card), returnKey: 'ask-exclude-question' };
    focusKey = 'dialog-cancel';
    render({ keepScroll: true });
  }

  function excludeCurrentQuestion(disableForever) {
    var q = dialog && dialog.type === 'exclude-question' ? Number(dialog.q) : null;
    if (q === null) {
      var card = displayedCard();
      if (card) q = card.q;
    }
    dialog = null;
    if (q === null) {
      render({ keepScroll: true });
      return;
    }
    if (disableForever) {
      S.setDisabledQuestion(state, q, true);
    }
    if (state.session) {
      S.excludeQuestionFromSession(data, state, state.session, q, now(), rng);
      if (disableForever && state.session) {
        S.pruneSession(data, state, state.session, now(), rng);
      }
    }
    saveState();
    feedback = null;
    cardUi = null;
    cardUiFor = null;
    pendingSnapshot = null;
    if (!state.session) {
      view.screen = 'home';
      view.chapterId = null;
      focusKey = 'start-mixed';
      render();
      return;
    }
    if (state.session.finished) {
      finishSession();
      render();
      return;
    }
    view.screen = 'card';
    if (!ensureCardUi()) {
      render();
      return;
    }
    focusKey = 'exit-session';
    render();
  }

  function pruneAfterToggle() {
    if (!state.session) return;
    S.pruneSession(data, state, state.session, now(), rng);
    if (state.session && state.session.finished) state.session = null;
  }

  function openQuestionSettings(chapterId) {
    if (!chapterById(chapterId)) return;
    dialog = { type: 'question-settings', chapterId: chapterId, returnKey: 'question-settings-' + chapterId };
    focusKey = 'dialog-cancel';
    render({ keepScroll: true });
  }

  function openCardSettings(questionNumber) {
    var number = Number(questionNumber);
    if (!isFinite(number)) return;
    dialog = { type: 'card-settings', q: number, returnKey: 'card-settings-' + number };
    focusKey = 'dialog-cancel';
    render({ keepScroll: true });
  }

  function toggleQuestion(value) {
    var number = Number(value);
    if (!isFinite(number)) return;
    S.setDisabledQuestion(state, number, !S.isQuestionDisabled(state, number));
    pruneAfterToggle();
    saveState();
    focusKey = 'question-toggle-' + number;
    render({ keepScroll: true });
  }

  function toggleCard(value) {
    var id = String(value);
    S.setDisabledCard(state, id, !S.isCardDisabled(state, id));
    pruneAfterToggle();
    saveState();
    var focus = 'dialog-cancel';
    if (dialog && dialog.type === 'card-settings') {
      var cards = cardsOfQuestion(dialog.q);
      for (var i = 0; i < cards.length; i++) {
        if (cards[i].id === id) {
          focus = 'card-toggle-' + i;
          break;
        }
      }
    }
    focusKey = focus;
    render({ keepScroll: true });
  }

  function dontKnow() {
    if (feedback) return;
    var session = state.session;
    if (!session || !session.current) return;
    commitAnswer(false, true);
  }

  function nextCard() {
    if (!feedback) return;
    feedback = null;
    pendingSnapshot = null;
    if (!state.session) {
      view.screen = 'result';
      focusKey = 'again';
      render();
      return;
    }
    if (state.session.finished) {
      finishSession();
      render();
      return;
    }
    cardUi = null;
    cardUiFor = null;
    if (!ensureCardUi()) {
      render();
      return;
    }
    focusKey = 'exit-session';
    render();
  }

  function overrideCorrect() {
    if (!pendingSnapshot) return;
    state = restorePendingSnapshot(pendingSnapshot);
    pendingSnapshot = null;
    applyTheme();
    syncAudioVolume();
    feedback = null;
    var session = state.session;
    if (!session || !session.current) {
      render();
      return;
    }
    S.answer(data, state, session, session.current, true, now(), rng);
    saveState();
    var card = cardById(session.lastCard);
    if (!card) {
      render();
      return;
    }
    feedback = {
      card: card,
      ui: cardUi,
      correct: true,
      reference: T.reference(card),
      questionTitle: questionTitle(card)
    };
    focusKey = 'next';
    render({ focusFeedback: true });
  }

  function resetProgress() {
    // Disabling questions/cards, bookmarks and settings are preferences, not
    // learning progress, so they survive a progress reset.
    var disabledQuestions = Array.isArray(state.disabledQuestions) ? state.disabledQuestions.slice() : [];
    var disabledCards = Array.isArray(state.disabledCards) ? state.disabledCards.slice() : [];
    var bookmarks = Array.isArray(state.bookmarks) ? state.bookmarks.slice() : [];
    var bookmarkedQuestions = Array.isArray(state.bookmarkedQuestions)
      ? state.bookmarkedQuestions.slice() : [];
    var settings = state.settings ? { theme: state.settings.theme, volume: state.settings.volume } : { theme: 'light', volume: 0.5 };
    state = S.newState();
    state.disabledQuestions = disabledQuestions;
    state.disabledCards = disabledCards;
    state.bookmarks = bookmarks;
    state.bookmarkedQuestions = bookmarkedQuestions;
    state.settings = settings;
    store.clear();
    saveState();
    applyTheme();
    feedback = null;
    cardUi = null;
    cardUiFor = null;
    pendingSnapshot = null;
    lastResult = null;
    view.screen = 'home';
    view.chapterId = null;
    focusKey = 'chapter-ch01';
    render();
  }

  function nextFocusKeyForAction(action, value, card, ui, before) {
    switch (action) {
      case 'word':
      case 'code-word': {
        var blankPrefix = card.type === 'cloze' ? 'blank-' : 'code-blank-';
        var nextBlank = -1;
        if (ui && Array.isArray(ui.values)) {
          for (var i = 0; i < ui.values.length; i++) {
            if (ui.values[i] === null) {
              nextBlank = i;
              break;
            }
          }
        }
        if (nextBlank === -1) {
          nextBlank = before.active === null || before.active === undefined ? 0 : before.active;
        }
        return blankPrefix + nextBlank;
      }
      case 'match-right': {
        var assigned = {};
        Object.keys(ui.assignments || {}).forEach(function (leftKey) {
          assigned[ui.assignments[leftKey]] = true;
        });
        var clickedKey = /^x/.test(String(value)) ? String(value) : Number(value);
        if (!assigned[clickedKey]) return 'right-' + value;
        var rights = ui.rights || [];
        var clickedPos = -1;
        rights.forEach(function (right, at) {
          if (String(right.key) === String(clickedKey)) clickedPos = at;
        });
        for (var offset = 1; offset <= rights.length; offset++) {
          var candidate = rights[(clickedPos + offset + rights.length) % rights.length];
          if (candidate && !assigned[candidate.key]) return 'right-' + candidate.key;
        }
        if (T.isReady(card, ui)) return 'check';
        if (ui.lefts && ui.lefts.length) return 'left-' + ui.lefts[0].key;
        return null;
      }
      case 'sort-remove': {
        var items = ui.items || [];
        var returned = items.some(function (item) {
          return String(item.key) === String(value) && ui.placements[item.key] === undefined;
        });
        if (returned) return 'item-' + value;
        for (var s = 0; s < items.length; s++) {
          if (ui.placements[items[s].key] === undefined) return 'item-' + items[s].key;
        }
        if (ui.groups && ui.groups.length) return 'group-0';
        return null;
      }
      case 'sort-item': {
        var poolItems = ui.items || [];
        var exists = poolItems.some(function (item) {
          return String(item.key) === String(value) && ui.placements[item.key] === undefined;
        });
        if (exists) return 'item-' + value;
        for (var p = 0; p < poolItems.length; p++) {
          if (ui.placements[poolItems[p].key] === undefined) return 'item-' + poolItems[p].key;
        }
        return null;
      }
      case 'move-up':
      case 'move-down': {
        var orderLength = ui && Array.isArray(ui.order) ? ui.order.length : 0;
        var position = Number(value);
        if (!isFinite(position)) return null;
        var newPosition = action === 'move-up' ? position - 1 : position + 1;
        if (newPosition < 0 || newPosition >= orderLength) return null;
        var preferredDir = action === 'move-up' ? 'up' : 'down';
        var otherDir = action === 'move-up' ? 'down' : 'up';
        var preferredDisabled = (preferredDir === 'up' && newPosition === 0) ||
          (preferredDir === 'down' && newPosition === orderLength - 1);
        if (!preferredDisabled) return preferredDir + '-' + newPosition;
        var otherDisabled = (otherDir === 'up' && newPosition === 0) ||
          (otherDir === 'down' && newPosition === orderLength - 1);
        if (!otherDisabled) return otherDir + '-' + newPosition;
        return null;
      }
      case 'code-add':
        if (ui && Array.isArray(ui.assembled) && ui.assembled.length) {
          return 'assembled-' + (ui.assembled.length - 1);
        }
        return null;
      case 'code-remove': {
        var removedTile = before.removedTile;
        var removedIndex = before.removedIndex;
        var assembledAfter = ui && Array.isArray(ui.assembled) ? ui.assembled : [];
        if (removedIndex >= 0 && removedIndex < assembledAfter.length) {
          return 'assembled-' + removedIndex;
        }
        if (removedIndex > 0 && removedIndex - 1 < assembledAfter.length) {
          return 'assembled-' + (removedIndex - 1);
        }
        if (removedTile) return 'tile-' + removedTile.key;
        if (assembledAfter.length) return 'assembled-0';
        return null;
      }
      default:
        return null;
    }
  }

  function handleTypeAction(action, value, element) {
    var session = state.session;
    if (!session || !session.current || feedback) return false;
    var card = cardById(session.current);
    if (!card) return false;
    var before = {
      active: cardUi ? cardUi.active : null,
      removedTile: null,
      removedIndex: -1
    };
    if (action === 'code-remove' && cardUi && Array.isArray(cardUi.assembled)) {
      var requested = Number(value);
      if (isFinite(requested) && String(requested) === String(value) &&
          requested >= 0 && requested < cardUi.assembled.length) {
        before.removedIndex = requested;
      } else {
        cardUi.assembled.forEach(function (tile, at) {
          if (before.removedIndex === -1 && tile.key === value) before.removedIndex = at;
        });
      }
      if (before.removedIndex !== -1) before.removedTile = cardUi.assembled[before.removedIndex];
    }
    var changed = T.handle(card, cardUi, action, value, rng);
    if (!changed) return false;
    var fallbackKey = element ? element.getAttribute('data-key') : null;
    focusKey = nextFocusKeyForAction(action, value, card, cardUi, before) || fallbackKey;
    render({ keepScroll: true });
    return true;
  }

  var typeActions = {
    'select': true,
    'toggle': true,
    'blank': true,
    'word': true,
    'match-left': true,
    'match-right': true,
    'sort-item': true,
    'sort-group': true,
    'sort-remove': true,
    'move-up': true,
    'move-down': true,
    'code-add': true,
    'code-remove': true,
    'code-blank': true,
    'code-word': true,
    'truefalse': true
  };

  function onAction(action, value, element) {
    if (typeActions[action]) {
      handleTypeAction(action, value, element);
      return;
    }
    switch (action) {
      case 'open-chapter':
        view.screen = 'chapter';
        view.chapterId = value;
        focusKey = 'home';
        render();
        break;
      case 'open-settings':
        openSettings();
        break;
      case 'toggle-theme':
        toggleTheme();
        break;
      case 'toggle-music':
        toggleMusic();
        break;
      case 'export-progress':
        exportProgress();
        break;
      case 'import-progress':
        triggerImport();
        break;
      case 'toggle-bookmark':
        toggleBookmark();
        break;
      case 'toggle-question-bookmark':
        toggleQuestionBookmark(value);
        break;
      case 'open-stats':
        openStats();
        break;
      case 'start-bookmarks':
        if (bookmarksCardCount() > 0) startSession('bookmarks', null);
        else {
          focusKey = 'start-bookmarks';
          render({ keepScroll: true });
        }
        break;
      case 'start-stats-question':
        var statsNumber = Number(value);
        if (!questionCanStart(statsNumber)) {
          focusKey = 'home';
          render({ keepScroll: true });
          break;
        }
        startSession('question', questionChapter(statsNumber), statsNumber);
        break;
      case 'open-question-settings':
        openQuestionSettings(value);
        break;
      case 'open-card-settings':
        openCardSettings(value);
        break;
      case 'toggle-question':
        toggleQuestion(value);
        break;
      case 'toggle-card':
        toggleCard(value);
        break;
      case 'ask-exclude-question':
        askExcludeQuestion();
        break;
      case 'exclude-question-session':
        excludeCurrentQuestion(false);
        break;
      case 'disable-question-forever':
        excludeCurrentQuestion(true);
        break;
      case 'home':
        exitSessionWithoutConfirm();
        break;
      case 'start-mixed':
        startSession('mixed', null);
        break;
      case 'start-random':
        startSession('random', null);
        break;
      case 'start-mistakes':
        startSession('mistakes', null);
        break;
      case 'start-chapter':
        startSession('chapter', value);
        break;
      case 'start-question':
        if (view.screen === 'chapter' && view.chapterId) {
          startSession('question', view.chapterId, Number(value));
        } else {
          var questionNumber = Number(value);
          startSession('question', questionChapter(questionNumber), questionNumber);
        }
        break;
      case 'search-question':
        var searchNumber = Number(value);
        if (!questionCanStart(searchNumber)) {
          // A disabled or empty question cannot start a lesson; stay on the
          // search screen instead of bouncing to an empty chapter.
          focusKey = 'search-input';
          render({ keepScroll: true });
          break;
        }
        var searchChapter = (element && element.getAttribute && element.getAttribute('data-chapter')) ||
          questionChapter(searchNumber);
        startSession('question', searchChapter || null, searchNumber);
        break;
      case 'resume-session':
        if (state.session && !state.session.finished) {
          feedback = null;
          cardUi = null;
          cardUiFor = null;
          view.screen = 'card';
          if (!ensureCardUi()) {
            render();
            break;
          }
          focusKey = 'exit-session';
          render();
        }
        break;
      case 'exit-session':
        if (state.session) {
          addDialog('exit', 'Выйти из тренировки?', 'Ответы уже сохранены, прогресс карточек останется.', 'Выйти', 'exit-session');
        } else {
          exitSessionWithoutConfirm();
        }
        break;
      case 'ask-reset':
        addDialog('reset', 'Сбросить прогресс?', 'Весь прогресс будет удалён. Это нельзя отменить.', 'Сбросить', 'ask-reset');
        break;
      case 'dialog-cancel':
        closeDialog();
        break;
      case 'dialog-confirm':
        var type = dialog ? dialog.type : null;
        dialog = null;
        if (type === 'reset') resetProgress();
        else if (type === 'exit') exitSession();
        else if (type === 'import-confirm') {
          if (!applyImportedState(pendingImport)) {
            pendingImport = null;
            render({ keepScroll: true });
          }
        } else render({ keepScroll: true });
        break;
      case 'check':
        checkAnswer();
        break;
      case 'dont-know':
        dontKnow();
        break;
      case 'mark-card-solved':
        markCardSolved();
        break;
      case 'mark-question-solved':
        markQuestionSolved();
        break;
      case 'next':
        nextCard();
        break;
      case 'override-correct':
        overrideCorrect();
        break;
      case 'again':
        if (lastResult) startSession(lastResult.mode, lastResult.chapter, lastResult.q);
        else startSession('mixed', null);
        break;
      default:
        break;
    }
  }

  function exitSessionWithoutConfirm() {
    state.session = null;
    saveState();
    feedback = null;
    cardUi = null;
    cardUiFor = null;
    pendingSnapshot = null;
    view.screen = 'home';
    view.chapterId = null;
    focusKey = 'start-mixed';
    render();
  }

  rootEl.addEventListener('click', function (event) {
    var element = event.target.closest ? event.target.closest('[data-action]') : null;
    if (!element) return;
    var action = element.getAttribute('data-action');
    if (action === 'copy-code') {
      if (event.stopPropagation) event.stopPropagation();
      copyCode(element, event);
      return;
    }
    if (element.disabled) return;
    var value = element.getAttribute('data-value');
    onAction(action, value, element);
  });

  rootEl.addEventListener('input', function (event) {
    var target = event.target;
    if (!target || !target.getAttribute) return;
    var role = target.getAttribute('data-role');
    if (role === 'volume-slider') {
      handleVolumeInput(target);
      return;
    }
    if (role === 'search-input') {
      handleSearchInput(target);
      return;
    }
    if (role !== 'answer-input') return;
    if (!state.session || feedback) return;
    var card = cardById(state.session.current);
    if (!card) return;
    cardUi.value = target.value;
    var checkButton = rootEl.querySelector('[data-action="check"]');
    if (checkButton) checkButton.disabled = !T.isReady(card, cardUi);
  });

  rootEl.addEventListener('change', function (event) {
    var target = event.target;
    if (!target || !target.getAttribute) return;
    var role = target.getAttribute('data-role');
    if (role === 'volume-slider') {
      handleVolumeInput(target);
      return;
    }
    if (role === 'import-file') handleImportFileChange(event);
  });

  document.addEventListener('keydown', function (event) {
    if (dialog) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeDialog();
        return;
      }
      if (event.key === 'Tab') {
        var dialogEl = rootEl.querySelector('.dialog');
        if (dialogEl && dialogEl.querySelectorAll) {
          var focusables = Array.prototype.slice.call(
            dialogEl.querySelectorAll('button:not([disabled]):not([hidden]), input:not([disabled]):not([hidden]):not([type="file"]), a[href], [tabindex]:not([tabindex="-1"])')
          );
          if (focusables.length) {
            var first = focusables[0];
            var last = focusables[focusables.length - 1];
            var active = document.activeElement;
            var inside = focusables.indexOf(active) !== -1;
            if (event.shiftKey) {
              if (!inside || active === first) {
                event.preventDefault();
                if (last.focus) last.focus();
              }
            } else if (!inside || active === last) {
              event.preventDefault();
              if (first.focus) first.focus();
            }
          }
        }
        return;
      }
      // The settings dialog owns m/t as well so the open controls stay in
      // sync; other global hotkeys remain disabled while any modal is open.
      if (dialog.type === 'settings' && !isEditableTarget(event.target) &&
          !(event.ctrlKey || event.metaKey || event.altKey)) {
        if (event.key === 'm' || event.key === 'M') {
          event.preventDefault();
          toggleMusic();
          return;
        }
        if (event.key === 't' || event.key === 'T') {
          event.preventDefault();
          toggleTheme();
          return;
        }
      }
      return;
    }

    var hotkeyTarget = event.target;
    var editable = isEditableTarget(hotkeyTarget);
    var hasModifier = !!(event.ctrlKey || event.metaKey || event.altKey);
    var hotkey = event.key;
    if (!editable && !hasModifier) {
      if (hotkey === '/' && view.screen === 'home') {
        event.preventDefault();
        var searchEl = rootEl.querySelector('[data-role="search-input"]');
        if (searchEl && typeof searchEl.focus === 'function') searchEl.focus();
        return;
      }
      if (hotkey === 'm' || hotkey === 'M') {
        event.preventDefault();
        toggleMusic();
        return;
      }
      if (hotkey === 't' || hotkey === 'T') {
        event.preventDefault();
        toggleTheme();
        return;
      }
      if (view.screen === 'card' && !feedback && /^[1-8]$/.test(String(hotkey))) {
        event.preventDefault();
        selectOptionByHotkey(Number(hotkey));
        return;
      }
    }

    var target = event.target;
    var actionable = target && target.closest && target.closest('[data-action]');
    var nativeControl = target && target.closest &&
      target.closest('button, input, a, [contenteditable="true"]');

    // Enter means "Проверить"/"Дальше". Answer controls keep focus
    // after being used, so without this Enter would just reactivate the same
    // option instead of submitting. Space still activates the focused control.
    if (event.key === 'Enter' && view.screen === 'card' && target && target.closest &&
        target.closest('.type-area')) {
      var enterPrimary = feedback
        ? rootEl.querySelector('[data-key="next"]')
        : rootEl.querySelector('[data-key="check"]');
      if (enterPrimary && !enterPrimary.disabled) {
        event.preventDefault();
        enterPrimary.click();
        return;
      }
    }

    if (actionable && !nativeControl && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      actionable.click();
      return;
    }

    var interactive = nativeControl;

    if (event.key === 'Enter') {
      if (target && target.getAttribute && target.getAttribute('data-role') === 'answer-input') {
        event.preventDefault();
        if (feedback) nextCard();
        else checkAnswer();
        return;
      }
      if (interactive) return;
      var primary = null;
      if (feedback) {
        primary = rootEl.querySelector('[data-key="next"]');
      } else if (view.screen === 'card') {
        if (state.session) {
          primary = rootEl.querySelector('[data-key="check"]');
        }
      }
      if (primary && !primary.disabled) {
        event.preventDefault();
        primary.click();
      }
      return;
    }

    if (view.screen === 'card' && interactive && target && target.closest) {
      var container = target.closest('.type-area');
      if (container && (event.key === 'ArrowDown' || event.key === 'ArrowUp' ||
          event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
        var buttons = Array.prototype.slice.call(container.querySelectorAll('button:not([disabled])'));
        var index = buttons.indexOf(target);
        if (index !== -1 && buttons.length > 1) {
          event.preventDefault();
          var step = (event.key === 'ArrowDown' || event.key === 'ArrowRight') ? 1 : -1;
          var next = (index + step + buttons.length) % buttons.length;
          buttons[next].focus();
        }
      }
    }
  });

  try {
    if (root && typeof root.addEventListener === 'function') {
      root.addEventListener('beforeunload', function () {
        if (audio && typeof audio.pause === 'function') {
          try { audio.pause(); } catch (error) { /* ignore */ }
        }
      });
    }
  } catch (error) {
    /* beforeunload is optional. */
  }

  function init() {
    view.searchQuery = '';
    view.searchResults = [];
    if (!data || !Array.isArray(data.cards)) {
      rootEl.innerHTML = '<main class="screen"><p class="warning">Данные карточек не загрузились.</p></main>';
      return;
    }
    if (typeof StorageFactory.available === 'function') {
      var available = false;
      try { available = StorageFactory.available(); } catch (error) { available = false; }
      if (available) {
        store = StorageFactory;
      } else {
        store = StorageFactory.make(memoryBackend());
        storageWarning = 'Прогресс не сохранится: браузер запретил localStorage.';
      }
    } else {
      store = StorageFactory.make(memoryBackend());
      storageWarning = 'Прогресс не сохранится: браузер запретил localStorage.';
    }

    var loaded = store.load();
    state = loaded || S.newState();
    S.ensureCollections(state);
    applyTheme();

    if (state.session) {
      var session = state.session;
      var valid = isValidSession(session);
      if (!valid || session.finished) {
        state.session = null;
        saveState();
      } else {
        S.pruneSession(data, state, session, now(), rng);
        saveState();
        if (!state.session || state.session.finished) {
          state.session = null;
          saveState();
        } else {
          ensureCardUi();
        }
      }
    }

    if (state.session) {
      view.screen = 'card';
      focusKey = 'exit-session';
    } else {
      view.screen = 'home';
      focusKey = 'chapter-ch01';
    }
    render();
  }

  init();
}(typeof self !== 'undefined' ? self : this, document));
