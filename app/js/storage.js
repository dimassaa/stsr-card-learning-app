/* Persistence in localStorage under stsr-cards-v1.
 * UMD and injectable backend so the same code can be tested in Node.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.AppStorage = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var KEY = 'stsr-cards-v1';
  var VERSION = 1;
  var SESSION_MODES = ['chapter', 'question', 'mistakes', 'random', 'mixed', 'bookmarks'];

  function isPlainObject(value) {
    return !!value && typeof value === 'object' && !Array.isArray(value);
  }

  function isStringArray(value) {
    if (!Array.isArray(value)) return false;
    for (var i = 0; i < value.length; i++) {
      if (typeof value[i] !== 'string') return false;
    }
    return true;
  }

  function normalizeSession(session) {
    if (!isPlainObject(session)) return null;
    if (SESSION_MODES.indexOf(session.mode) === -1) return null;
    if (!isStringArray(session.scope) || !isStringArray(session.pending) ||
        !isStringArray(session.resolved) || !isStringArray(session.mistakes) ||
        !isStringArray(session.recentTypes)) return null;
    if (!Array.isArray(session.retry)) return null;
    var retry = [];
    for (var r = 0; r < session.retry.length; r++) {
      var entry = session.retry[r];
      if (!isPlainObject(entry) || typeof entry.id !== 'string' ||
          typeof entry.wait !== 'number' || !isFinite(entry.wait)) return null;
      retry.push({ id: entry.id, wait: entry.wait });
    }
    if (!isPlainObject(session.errors) || !isPlainObject(session.factPos) ||
        !isPlainObject(session.factCard)) return null;
    if (typeof session.total !== 'number' || !isFinite(session.total) ||
        typeof session.resolvedCount !== 'number' || !isFinite(session.resolvedCount) ||
        typeof session.answered !== 'number' || !isFinite(session.answered)) return null;
    var finished = !!session.finished;
    if (finished) {
      if (session.current !== null && typeof session.current !== 'string') return null;
    } else if (typeof session.current !== 'string' || !session.current) {
      return null;
    }
    return {
      mode: session.mode,
      chapter: typeof session.chapter === 'string' ? session.chapter : null,
      q: typeof session.q === 'number' && isFinite(session.q) ? session.q : null,
      scope: session.scope.slice(),
      total: session.total,
      pending: session.pending.slice(),
      retry: retry,
      resolved: session.resolved.slice(),
      resolvedCount: session.resolvedCount,
      current: typeof session.current === 'string' ? session.current : null,
      mistakes: session.mistakes.slice(),
      errors: Object.assign({}, session.errors),
      recentTypes: session.recentTypes.slice(),
      lastCard: typeof session.lastCard === 'string' ? session.lastCard : null,
      factPos: Object.assign({}, session.factPos),
      factCard: Object.assign({}, session.factCard),
      answered: session.answered,
      startedAt: typeof session.startedAt === 'number' && isFinite(session.startedAt)
        ? session.startedAt : 0,
      finished: finished
    };
  }

  function normalizeBookmarkedQuestions(list) {
    if (!Array.isArray(list)) return [];
    var seen = {};
    var result = [];
    list.forEach(function (item) {
      if (typeof item !== 'number' || !Number.isInteger(item) || item <= 0 || seen[item]) return;
      seen[item] = true;
      result.push(item);
    });
    result.sort(function (a, b) { return a - b; });
    return result;
  }

  function normalizeSettings(settings) {
    var input = settings && typeof settings === 'object' && !Array.isArray(settings) ? settings : {};
    var rawVolume = input.volume === undefined ? 0.5 : input.volume;
    var volume = typeof rawVolume === 'number' ? rawVolume :
      (typeof rawVolume === 'string' && rawVolume.trim() !== '' ? Number(rawVolume) : NaN);
    if (!isFinite(volume)) volume = 0.5;
    volume = Math.max(0, Math.min(1, volume));
    return {
      theme: input.theme === 'dark' ? 'dark' : 'light',
      volume: volume
    };
  }

  function normalizeBookmarks(list) {
    if (!Array.isArray(list)) return [];
    var seen = {};
    var result = [];
    list.forEach(function (item) {
      if (typeof item !== 'string') return;
      var id = item.trim();
      if (!id || seen[id]) return;
      seen[id] = true;
      result.push(id);
    });
    result.sort();
    return result;
  }

  function normalizePayload(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
    if (data.version !== VERSION) return null;
    if (!data.cards || typeof data.cards !== 'object' || Array.isArray(data.cards)) return null;
    return {
      version: VERSION,
      cards: data.cards,
      session: normalizeSession(data.session),
      disabledQuestions: Array.isArray(data.disabledQuestions) ? data.disabledQuestions : [],
      disabledCards: Array.isArray(data.disabledCards) ? data.disabledCards : [],
      bookmarks: normalizeBookmarks(data.bookmarks),
      bookmarkedQuestions: normalizeBookmarkedQuestions(data.bookmarkedQuestions),
      settings: normalizeSettings(data.settings)
    };
  }

  function payload(state) {
    var source = state && typeof state === 'object' ? state : {};
    return {
      version: VERSION,
      cards: source.cards && typeof source.cards === 'object' ? source.cards : {},
      session: source.session && typeof source.session === 'object' ? source.session : null,
      disabledQuestions: Array.isArray(source.disabledQuestions) ? source.disabledQuestions : [],
      disabledCards: Array.isArray(source.disabledCards) ? source.disabledCards : [],
      bookmarks: normalizeBookmarks(source.bookmarks),
      bookmarkedQuestions: normalizeBookmarkedQuestions(source.bookmarkedQuestions),
      settings: normalizeSettings(source.settings)
    };
  }

  function make(backend) {
    function load() {
      try {
        var raw = backend.getItem(KEY);
        if (!raw) return null;
        var data = JSON.parse(raw);
        return normalizePayload(data);
      } catch (error) {
        return null;
      }
    }

    function save(state) {
      try {
        backend.setItem(KEY, JSON.stringify(payload(state)));
        return true;
      } catch (error) {
        return false;
      }
    }

    function clear() {
      try {
        backend.removeItem(KEY);
        return true;
      } catch (error) {
        return false;
      }
    }

    function available() {
      try {
        var probe = KEY + '-test';
        backend.setItem(probe, '1');
        backend.removeItem(probe);
        return true;
      } catch (error) {
        return false;
      }
    }

    return {
      KEY: KEY,
      VERSION: VERSION,
      load: load,
      save: save,
      clear: clear,
      available: available,
      payload: payload,
      normalizePayload: normalizePayload,
      normalizeSession: normalizeSession,
      normalizeBookmarkedQuestions: normalizeBookmarkedQuestions
    };
  }

  var browserBackend = null;
  try {
    if (typeof localStorage !== 'undefined') browserBackend = localStorage;
  } catch (error) {
    browserBackend = null;
  }

  var defaultStore = browserBackend ? make(browserBackend) : null;

  return {
    KEY: KEY,
    VERSION: VERSION,
    make: make,
    normalizeSettings: normalizeSettings,
    normalizeBookmarks: normalizeBookmarks,
    normalizeBookmarkedQuestions: normalizeBookmarkedQuestions,
    normalizeSession: normalizeSession,
    normalizePayload: normalizePayload,
    payload: payload,
    load: function () { return defaultStore ? defaultStore.load() : null; },
    save: function (state) { return defaultStore ? defaultStore.save(state) : false; },
    clear: function () { return defaultStore ? defaultStore.clear() : false; },
    available: function () { return defaultStore ? defaultStore.available() : false; }
  };
}));
