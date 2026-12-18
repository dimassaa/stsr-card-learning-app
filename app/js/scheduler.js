/* Scheduler of the learning session.
 * UMD: works in the browser (window.Scheduler) and in Node tests.
 * All functions take an explicit `now` (ms) and `rng`; the module never
 * reads the clock or Math.random itself.
 *
 * Semantics (PLAN.md 6): a lesson is a set of unique cards. A correct answer
 * resolves the card and removes it for the rest of the lesson; a wrong answer
 * keeps it unresolved and returns it after 5/3/2 other cards. The lesson ends
 * when every card in its scope is resolved.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.Scheduler = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var VERSION = 1;
  var BOX_MAX = 5;
  var INTERVALS = [3, 10, 30, 60, 120];
  var MAX_INTERVAL = 120;
  var MINUTE = 60 * 1000;
  var MIXED_TARGET = 20;
  var RANDOM_TARGET = 20;
  var FACT_GAP = 5;
  var RETRY_DELAYS = [5, 3, 2];

  function defaultCardState() {
    return {
      box: 0,
      lapses: 0,
      relearn: false,
      relearnHits: 0,
      deferred: false,
      due: 0,
      lastSeen: 0,
      seen: false,
      correct: false
    };
  }

  function clampVolume(value) {
    var number = typeof value === 'number' ? value :
      (typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN);
    if (!isFinite(number)) return 0.5;
    return Math.max(0, Math.min(1, number));
  }

  function normalizeSettings(settings) {
    var input = settings && typeof settings === 'object' && !Array.isArray(settings) ? settings : {};
    return {
      theme: input.theme === 'dark' ? 'dark' : 'light',
      volume: clampVolume(input.volume === undefined ? 0.5 : input.volume)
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

  function newState() {
    return {
      version: VERSION,
      cards: {},
      session: null,
      disabledQuestions: [],
      disabledCards: [],
      bookmarks: [],
      bookmarkedQuestions: [],
      settings: { theme: 'light', volume: 0.5 }
    };
  }

  /* Old saved states may miss the newer collections/settings. Every public
   * helper tolerates that shape instead of failing on undefined fields. */
  function ensureCollections(state) {
    if (!state || typeof state !== 'object') return state;
    if (!state.cards || typeof state.cards !== 'object') state.cards = {};
    if (!Array.isArray(state.disabledQuestions)) state.disabledQuestions = [];
    if (!Array.isArray(state.disabledCards)) state.disabledCards = [];
    state.bookmarks = normalizeBookmarks(state.bookmarks);
    state.bookmarkedQuestions = normalizeBookmarkedQuestions(state.bookmarkedQuestions);
    state.settings = normalizeSettings(state.settings);
    return state;
  }

  function ensureSessionShape(session) {
    if (!session || typeof session !== 'object') return session;
    if (!Array.isArray(session.scope)) session.scope = [];
    if (!Array.isArray(session.pending)) session.pending = [];
    if (!Array.isArray(session.retry)) session.retry = [];
    if (!Array.isArray(session.resolved)) session.resolved = [];
    if (!Array.isArray(session.mistakes)) session.mistakes = [];
    if (!Array.isArray(session.recentTypes)) session.recentTypes = [];
    if (!session.errors || typeof session.errors !== 'object' || Array.isArray(session.errors)) {
      session.errors = {};
    }
    if (!session.factPos || typeof session.factPos !== 'object' || Array.isArray(session.factPos)) {
      session.factPos = {};
    }
    if (!session.factCard || typeof session.factCard !== 'object' || Array.isArray(session.factCard)) {
      session.factCard = {};
    }
    if (typeof session.answered !== 'number' || !isFinite(session.answered)) session.answered = 0;
    if (typeof session.resolvedCount !== 'number' || !isFinite(session.resolvedCount)) {
      session.resolvedCount = session.resolved.length;
    }
    if (typeof session.total !== 'number' || !isFinite(session.total)) {
      session.total = session.scope.length;
    }
    return session;
  }

  function isCardBookmarked(state, id) {
    if (!state || !Array.isArray(state.bookmarks)) return false;
    if (typeof id !== 'string' || !id) return false;
    return state.bookmarks.indexOf(id) !== -1;
  }

  function setCardBookmark(state, id, enabled) {
    ensureCollections(state);
    if (typeof id !== 'string' || !id.trim()) return false;
    var cardId = id.trim();
    state.bookmarks = state.bookmarks.filter(function (item) {
      return item !== cardId;
    });
    if (enabled) state.bookmarks.push(cardId);
    state.bookmarks = normalizeBookmarks(state.bookmarks);
    return !!enabled;
  }

  function isQuestionBookmarked(state, q) {
    if (!state || !Array.isArray(state.bookmarkedQuestions)) return false;
    var num = Number(q);
    if (!Number.isInteger(num) || num <= 0) return false;
    return state.bookmarkedQuestions.indexOf(num) !== -1;
  }

  function setQuestionBookmark(state, q, enabled) {
    ensureCollections(state);
    var num = Number(q);
    if (!Number.isInteger(num) || num <= 0) return false;
    state.bookmarkedQuestions = state.bookmarkedQuestions.filter(function (item) {
      return item !== num;
    });
    if (enabled) state.bookmarkedQuestions.push(num);
    state.bookmarkedQuestions = normalizeBookmarkedQuestions(state.bookmarkedQuestions);
    return !!enabled;
  }

  function ensureCard(state, id) {
    if (!state.cards[id]) state.cards[id] = defaultCardState();
    return state.cards[id];
  }

  function isQuestionDisabled(state, q) {
    if (!state || !Array.isArray(state.disabledQuestions)) return false;
    var num = Number(q);
    for (var i = 0; i < state.disabledQuestions.length; i++) {
      if (Number(state.disabledQuestions[i]) === num) return true;
    }
    return false;
  }

  function isCardDisabled(state, id) {
    if (!state || !Array.isArray(state.disabledCards)) return false;
    var cardId = String(id);
    for (var i = 0; i < state.disabledCards.length; i++) {
      if (String(state.disabledCards[i]) === cardId) return true;
    }
    return false;
  }

  function setDisabledQuestion(state, q, disabled) {
    ensureCollections(state);
    var num = Number(q);
    if (!isFinite(num)) return isQuestionDisabled(state, q);
    state.disabledQuestions = state.disabledQuestions.filter(function (item) {
      return Number(item) !== num;
    });
    if (disabled) state.disabledQuestions.push(num);
    return !!disabled;
  }

  function setDisabledCard(state, id, disabled) {
    ensureCollections(state);
    var cardId = String(id);
    state.disabledCards = state.disabledCards.filter(function (item) {
      return String(item) !== cardId;
    });
    if (disabled) state.disabledCards.push(cardId);
    return !!disabled;
  }

  function isCardActive(state, card) {
    if (!card) return false;
    return !isQuestionDisabled(state, card.q) && !isCardDisabled(state, card.id);
  }

  function intervalMinutes(box, lapses) {
    if (box < 1) return 0;
    var minutes = INTERVALS[Math.min(box, BOX_MAX) - 1];
    if (lapses >= 3) minutes = Math.max(1, minutes / 2);
    return Math.min(minutes, MAX_INTERVAL);
  }

  function isLearned(cardState) {
    return !!(cardState && cardState.correct && !cardState.relearn);
  }

  function isConsolidated(cardState) {
    return !!(cardState && cardState.box >= 3 && !cardState.relearn);
  }

  function indexCards(data) {
    var byId = {};
    (data.cards || []).forEach(function (card) { byId[card.id] = card; });
    return byId;
  }

  function uniqueIds(ids) {
    var seen = {};
    var result = [];
    ids.forEach(function (id) {
      if (!seen[id]) {
        seen[id] = true;
        result.push(id);
      }
    });
    return result;
  }

  function idCompare(a, b) {
    return a < b ? -1 : a > b ? 1 : 0;
  }

  function scopeIds(data, state, mode, chapter, question) {
    var ids = [];
    (data.cards || []).forEach(function (card) {
      if (!isCardActive(state, card)) return;
      if (mode === 'chapter') {
        if (card.chapter === chapter) ids.push(card.id);
      } else if (mode === 'question') {
        if (card.q === question) ids.push(card.id);
      } else if (mode === 'mistakes') {
        var s = state.cards[card.id];
        if (s && (s.lapses >= 2 || s.relearn)) ids.push(card.id);
      } else if (mode === 'bookmarks') {
        if (isCardBookmarked(state, card.id) || isQuestionBookmarked(state, card.q)) {
          ids.push(card.id);
        }
      }
    });
    return uniqueIds(ids);
  }

  /* Mixed picks by priority: open errors, then due, then new, then weak cards.
   * It always returns at most 20 distinct ids and never fewer just because due
   * dates are in the future. Disabled cards/questions are never selected. */
  function selectMixed(data, state, now) {
    var byId = indexCards(data);
    var errors = [];
    var due = [];
    var fresh = [];
    var weak = [];

    (data.cards || []).forEach(function (card) {
      if (!isCardActive(state, card)) return;
      var id = card.id;
      var s = state.cards[id];
      if (!s || !s.seen) {
        fresh.push({ id: id, q: card.q || 0 });
        return;
      }
      if (s.relearn) {
        errors.push({ id: id, due: s.due || 0 });
      } else if (s.due <= now) {
        due.push({ id: id, due: s.due || 0 });
      } else {
        weak.push({ id: id, box: s.box || 0, lastSeen: s.lastSeen || 0, due: s.due || 0 });
      }
    });

    errors.sort(function (a, b) { return a.due - b.due || idCompare(a.id, b.id); });
    due.sort(function (a, b) { return a.due - b.due || idCompare(a.id, b.id); });
    fresh.sort(function (a, b) { return a.q - b.q || idCompare(a.id, b.id); });
    weak.sort(function (a, b) {
      return a.box - b.box || a.lastSeen - b.lastSeen || a.due - b.due || idCompare(a.id, b.id);
    });

    var result = [];
    var seen = {};
    [errors, due, fresh, weak].forEach(function (group) {
      group.forEach(function (entry) {
        if (result.length >= MIXED_TARGET) return;
        if (seen[entry.id] || !byId[entry.id]) return;
        seen[entry.id] = true;
        result.push(entry.id);
      });
    });
    return result;
  }

  /* Random mode shuffles every active card, regardless of progress state. */
  function selectRandom(data, state, rng) {
    var random = typeof rng === 'function' ? rng : function () { return 0.5; };
    var ids = [];
    (data.cards || []).forEach(function (card) {
      if (isCardActive(state, card)) ids.push(card.id);
    });
    ids = uniqueIds(ids);
    for (var i = ids.length - 1; i > 0; i--) {
      var roll = Number(random());
      if (!isFinite(roll)) roll = 0;
      var j = Math.floor(roll * (i + 1));
      if (j < 0) j = 0;
      if (j > i) j = i;
      var tmp = ids[i];
      ids[i] = ids[j];
      ids[j] = tmp;
    }
    return ids.slice(0, RANDOM_TARGET);
  }

  function createSession(data, state, options, now, rng) {
    options = options || {};
    ensureCollections(state);
    var mode = options.mode;
    if (mode !== 'chapter' && mode !== 'question' && mode !== 'mistakes' &&
        mode !== 'random' && mode !== 'mixed' && mode !== 'bookmarks') {
      mode = 'mixed';
    }
    var chapter = options.chapter || null;
    var question = mode === 'question' ? Number(options.q) : null;
    var session = {
      mode: mode,
      chapter: chapter,
      q: question,
      scope: [],
      total: 0,
      pending: [],
      retry: [],
      resolved: [],
      resolvedCount: 0,
      current: null,
      mistakes: [],
      errors: {},
      recentTypes: [],
      lastCard: null,
      factPos: {},
      factCard: {},
      answered: 0,
      startedAt: now || 0,
      finished: false
    };

    if (mode === 'mixed') {
      session.scope = selectMixed(data, state, now || 0);
    } else if (mode === 'random') {
      session.scope = selectRandom(data, state, rng);
    } else if (mode === 'bookmarks') {
      session.scope = scopeIds(data, state, 'bookmarks');
    } else if (mode === 'mistakes') {
      session.scope = scopeIds(data, state, 'mistakes');
    } else {
      session.scope = scopeIds(data, state, mode, chapter, question);
    }

    if (!session.scope.length) {
      session.finished = true;
      return session;
    }

    session.total = session.scope.length;
    session.pending = session.scope.slice();
    advance(data, state, session, now, rng);
    return session;
  }

  function decrementRetry(session) {
    if (!Array.isArray(session.retry)) session.retry = [];
    session.retry.forEach(function (entry) {
      if (entry && typeof entry === 'object' && typeof entry.wait === 'number' && entry.wait > 0) {
        entry.wait--;
      }
    });
  }

  function removeRetry(session, id) {
    session.retry = session.retry.filter(function (entry) { return entry.id !== id; });
  }

  function violationScore(card, session) {
    var score = 0;
    if (session.lastCard === card.id) score += 100;
    var types = session.recentTypes || [];
    if (types.length >= 2 &&
        types[types.length - 1] === card.type &&
        types[types.length - 2] === card.type) {
      score += 10;
    }
    var position = session.answered;
    (card.facts || []).forEach(function (fact) {
      var last = session.factPos[fact];
      if (last !== undefined && position - last < FACT_GAP &&
          session.factCard[fact] !== card.id) {
        score += 20;
      }
    });
    return score;
  }

  function chooseBest(ids, byId, session) {
    var best = null;
    var bestScore = Infinity;
    ids.forEach(function (id) {
      var card = byId[id];
      if (!card) return;
      var score = violationScore(card, session);
      if (score < bestScore) {
        bestScore = score;
        best = id;
      }
    });
    return best;
  }

  function readyRetryIds(session) {
    var ids = [];
    session.retry.forEach(function (entry) {
      if (entry.wait <= 0) ids.push(entry.id);
    });
    return ids;
  }

  function pickNext(data, state, session, now, rng) {
    if (session.finished) return null;
    ensureCollections(state);
    ensureSessionShape(session);
    var byId = indexCards(data);
    function activeId(id) {
      var card = byId[id];
      return !!card && isCardActive(state, card);
    }

    if (!Array.isArray(session.pending)) session.pending = [];
    if (!Array.isArray(session.retry)) session.retry = [];
    session.pending = session.pending.filter(activeId);
    session.retry = session.retry.filter(function (entry) {
      return entry && activeId(entry.id);
    });

    var chosen = null;
    var ready = readyRetryIds(session);
    if (ready.length) {
      chosen = chooseBest(ready, byId, session);
      removeRetry(session, chosen);
    } else if (session.pending.length) {
      chosen = chooseBest(session.pending, byId, session);
      session.pending = session.pending.filter(function (id) { return id !== chosen; });
    } else if (session.retry.length) {
      session.retry.sort(function (a, b) {
        return a.wait - b.wait || idCompare(a.id, b.id);
      });
      chosen = session.retry[0].id;
      removeRetry(session, chosen);
    }

    if (!chosen) {
      session.finished = true;
      session.current = null;
      return null;
    }

    session.current = chosen;
    return chosen;
  }

  function advance(data, state, session, now, rng) {
    if (session.finished) return null;
    if (session.current) {
      var byId = indexCards(data);
      var currentCard = byId[session.current];
      if (currentCard && isCardActive(state, currentCard)) return session.current;
      session.current = null;
    }
    return pickNext(data, state, session, now, rng);
  }

  function applyCorrectAnswer(state, cardId, now) {
    var cardState = ensureCard(state, cardId);
    cardState.seen = true;
    cardState.lastSeen = now;
    cardState.correct = true;
    if (cardState.relearn) {
      cardState.box = 1;
      cardState.due = now + 3 * MINUTE;
    } else {
      cardState.box = Math.min(BOX_MAX, cardState.box + 1);
      cardState.due = now + intervalMinutes(cardState.box, cardState.lapses) * MINUTE;
    }
    /* A correct answer clears the error history so the card immediately
     * leaves «Работа над ошибками» (scope and stats). Due is computed above
     * with the pre-reset lapses, preserving the existing interval semantics. */
    cardState.lapses = 0;
    cardState.relearn = false;
    cardState.relearnHits = 0;
    return cardState;
  }

  function answer(data, state, session, cardId, correct, now, rng) {
    var byId = indexCards(data);
    var card = byId[cardId];
    if (!card) return { state: state, session: session };
    ensureCollections(state);
    ensureSessionShape(session);

    removeRetry(session, cardId);
    session.pending = session.pending.filter(function (id) { return id !== cardId; });
    decrementRetry(session);

    if (correct) {
      applyCorrectAnswer(state, cardId, now);
      if (session.resolved.indexOf(cardId) === -1) {
        session.resolved.push(cardId);
        session.resolvedCount++;
      }
    } else {
      var cardState = ensureCard(state, cardId);
      cardState.seen = true;
      cardState.lastSeen = now;
      cardState.lapses++;
      cardState.box = 0;
      cardState.relearn = true;
      cardState.relearnHits = 0;
      cardState.due = now;

      session.errors[cardId] = (session.errors[cardId] || 0) + 1;
      if (session.mistakes.indexOf(cardId) === -1) session.mistakes.push(cardId);

      var count = session.errors[cardId];
      var delay = RETRY_DELAYS[Math.min(count - 1, RETRY_DELAYS.length - 1)];
      session.retry.push({ id: cardId, wait: delay });
    }

    var position = session.answered;
    (card.facts || []).forEach(function (fact) {
      session.factPos[fact] = position;
      session.factCard[fact] = cardId;
    });
    session.recentTypes.push(card.type);
    if (session.recentTypes.length > 2) session.recentTypes.shift();
    session.lastCard = cardId;
    session.answered++;
    session.current = null;

    if (session.resolvedCount >= session.total) {
      session.finished = true;
    } else {
      advance(data, state, session, now, rng);
    }
    return { state: state, session: session };
  }

  /* Recompute totals/counts after scope pruning and move to the next active
   * card or finish when nothing remains. */
  function syncSessionProgress(data, state, session, now, rng) {
    ensureSessionShape(session);
    var scopeMap = {};
    session.scope.forEach(function (id) { scopeMap[id] = true; });
    if (!Array.isArray(session.resolved)) session.resolved = [];
    var seenResolved = {};
    session.resolved = session.resolved.filter(function (id) {
      if (!scopeMap[id] || seenResolved[id]) return false;
      seenResolved[id] = true;
      return true;
    });
    session.resolvedCount = session.resolved.length;
    session.total = session.scope.length;
    if (session.total === 0 || session.resolvedCount >= session.total) {
      session.finished = true;
      session.current = null;
    } else if (!session.current) {
      advance(data, state, session, now, rng);
    }
    return session;
  }

  function excludeQuestionFromSession(data, state, session, q, now, rng) {
    if (!session) return session;
    ensureSessionShape(session);
    var num = Number(q);
    var qIds = {};
    (data.cards || []).forEach(function (card) {
      if (Number(card.q) === num) qIds[card.id] = true;
    });
    function keep(id) { return !qIds[id]; }
    if (Array.isArray(session.scope)) session.scope = session.scope.filter(keep);
    if (Array.isArray(session.pending)) session.pending = session.pending.filter(keep);
    if (Array.isArray(session.retry)) {
      session.retry = session.retry.filter(function (entry) {
        return entry && keep(entry.id);
      });
    }
    if (Array.isArray(session.resolved)) session.resolved = session.resolved.filter(keep);
    if (Array.isArray(session.mistakes)) session.mistakes = session.mistakes.filter(keep);
    if (session.errors && typeof session.errors === 'object') {
      Object.keys(session.errors).forEach(function (id) {
        if (qIds[id]) delete session.errors[id];
      });
    }
    if (session.current && qIds[session.current]) session.current = null;
    return syncSessionProgress(data, state, session, now, rng);
  }

  function pruneSession(data, state, session, now, rng) {
    if (!session) return null;
    ensureCollections(state);
    ensureSessionShape(session);
    var byId = indexCards(data);
    function activeId(id) {
      var card = byId[id];
      if (!card) return false;
      return isCardActive(state, card);
    }
    if (Array.isArray(session.scope)) session.scope = session.scope.filter(activeId);
    if (Array.isArray(session.pending)) session.pending = session.pending.filter(activeId);
    if (Array.isArray(session.retry)) {
      session.retry = session.retry.filter(function (entry) {
        return entry && activeId(entry.id);
      });
    }
    if (Array.isArray(session.resolved)) session.resolved = session.resolved.filter(activeId);
    if (Array.isArray(session.mistakes)) session.mistakes = session.mistakes.filter(activeId);
    if (session.errors && typeof session.errors === 'object') {
      Object.keys(session.errors).forEach(function (id) {
        if (!activeId(id)) delete session.errors[id];
      });
    }
    if (session.current && !activeId(session.current)) session.current = null;
    return syncSessionProgress(data, state, session, now, rng);
  }

  function markQuestionSolved(data, state, session, q, now, rng) {
    ensureCollections(state);
    var num = Number(q);
    var allQIds = {};
    var activeQIds = {};
    (data.cards || []).forEach(function (card) {
      if (Number(card.q) !== num) return;
      allQIds[card.id] = true;
      if (!isCardActive(state, card)) return;
      activeQIds[card.id] = true;
      applyCorrectAnswer(state, card.id, now);
    });

    if (session && typeof session === 'object') {
      ensureSessionShape(session);

      var scopeMap = {};
      session.scope.forEach(function (id) { scopeMap[id] = true; });
      Object.keys(activeQIds).forEach(function (id) {
        if (scopeMap[id] && session.resolved.indexOf(id) === -1) {
          session.resolved.push(id);
        }
      });
      session.pending = session.pending.filter(function (id) { return !allQIds[id]; });
      session.retry = session.retry.filter(function (entry) {
        return entry && !allQIds[entry.id];
      });
      session.mistakes = session.mistakes.filter(function (id) { return !allQIds[id]; });
      Object.keys(session.errors).forEach(function (id) {
        if (allQIds[id]) delete session.errors[id];
      });
      if (session.current && allQIds[session.current]) session.current = null;
      return { state: state, session: syncSessionProgress(data, state, session, now, rng) };
    }
    return { state: state, session: session || null };
  }

  function computeStats(data, state) {
    ensureCollections(state);
    var result = {
      total: 0,
      learned: 0,
      consolidated: 0,
      mistakes: 0,
      chapters: []
    };
    var chapters = {};
    (data.chapters || []).forEach(function (chapter) {
      chapters[chapter.id] = {
        id: chapter.id,
        title: chapter.title,
        number: result.chapters.length + 1,
        questions: chapter.questions || [],
        total: 0,
        learned: 0,
        consolidated: 0
      };
      result.chapters.push(chapters[chapter.id]);
    });

    (data.cards || []).forEach(function (card) {
      if (!isCardActive(state, card)) return;
      var s = state.cards[card.id];
      result.total++;
      if (s && isLearned(s)) result.learned++;
      if (s && isConsolidated(s)) result.consolidated++;
      if (s && (s.lapses >= 2 || s.relearn)) result.mistakes++;
      var chapter = chapters[card.chapter];
      if (chapter) {
        chapter.total++;
        if (s && isLearned(s)) chapter.learned++;
        if (s && isConsolidated(s)) chapter.consolidated++;
      }
    });

    return result;
  }

  function computeDetailedStats(data, state) {
    ensureCollections(state);
    var result = {
      total: { total: 0, learned: 0, consolidated: 0, mistakes: 0 },
      chapters: [],
      types: [],
      weak: []
    };
    var chaptersById = {};
    var typesByKey = {};
    var questionsByNum = {};

    (data.chapters || []).forEach(function (chapter) {
      var entry = {
        id: chapter.id,
        title: chapter.title,
        total: 0,
        learned: 0,
        consolidated: 0,
        mistakes: 0,
        learnedPercent: 0
      };
      chaptersById[chapter.id] = entry;
      result.chapters.push(entry);
    });

    function isMistake(s) {
      return !!(s && (s.lapses >= 2 || s.relearn));
    }

    (data.cards || []).forEach(function (card) {
      if (!isCardActive(state, card)) return;
      var s = state.cards[card.id];
      var learned = !!(s && isLearned(s));
      var consolidated = !!(s && isConsolidated(s));
      var mistake = isMistake(s);

      result.total.total++;
      if (learned) result.total.learned++;
      if (consolidated) result.total.consolidated++;
      if (mistake) result.total.mistakes++;

      var chapter = chaptersById[card.chapter];
      if (chapter) {
        chapter.total++;
        if (learned) chapter.learned++;
        if (consolidated) chapter.consolidated++;
        if (mistake) chapter.mistakes++;
      }

      var typeKey = String(card.type || 'unknown');
      if (!typesByKey[typeKey]) {
        typesByKey[typeKey] = {
          type: typeKey,
          total: 0,
          learned: 0,
          consolidated: 0,
          mistakes: 0
        };
        result.types.push(typesByKey[typeKey]);
      }
      var typeEntry = typesByKey[typeKey];
      typeEntry.total++;
      if (learned) typeEntry.learned++;
      if (consolidated) typeEntry.consolidated++;
      if (mistake) typeEntry.mistakes++;

      var num = Number(card.q);
      if (!isFinite(num)) return;
      if (!questionsByNum[num]) {
        questionsByNum[num] = {
          q: num,
          title: (data.questions && data.questions[String(num)]) || 'Вопрос ' + num,
          total: 0,
          learned: 0,
          mistakes: 0,
          learnedPercent: 0
        };
      }
      var qEntry = questionsByNum[num];
      qEntry.total++;
      if (learned) qEntry.learned++;
      if (mistake) qEntry.mistakes++;
    });

    result.chapters.forEach(function (chapter) {
      chapter.learnedPercent = chapter.total
        ? Math.round(100 * chapter.learned / chapter.total) : 0;
    });
    result.types.sort(function (a, b) {
      return a.type < b.type ? -1 : a.type > b.type ? 1 : 0;
    });
    Object.keys(questionsByNum).forEach(function (key) {
      var entry = questionsByNum[key];
      entry.learnedPercent = entry.total
        ? Math.round(100 * entry.learned / entry.total) : 0;
      result.weak.push(entry);
    });
    result.weak.sort(function (a, b) {
      return (b.mistakes - a.mistakes) ||
        (a.learnedPercent - b.learnedPercent) ||
        (a.q - b.q);
    });
    return result;
  }

  return {
    VERSION: VERSION,
    BOX_MAX: BOX_MAX,
    MIXED_TARGET: MIXED_TARGET,
    RANDOM_TARGET: RANDOM_TARGET,
    FACT_GAP: FACT_GAP,
    defaultCardState: defaultCardState,
    newState: newState,
    ensureCollections: ensureCollections,
    isQuestionDisabled: isQuestionDisabled,
    isCardDisabled: isCardDisabled,
    isCardBookmarked: isCardBookmarked,
    setCardBookmark: setCardBookmark,
    isQuestionBookmarked: isQuestionBookmarked,
    setQuestionBookmark: setQuestionBookmark,
    normalizeSettings: normalizeSettings,
    normalizeBookmarks: normalizeBookmarks,
    normalizeBookmarkedQuestions: normalizeBookmarkedQuestions,
    setDisabledQuestion: setDisabledQuestion,
    setDisabledCard: setDisabledCard,
    isCardActive: isCardActive,
    intervalMinutes: intervalMinutes,
    isLearned: isLearned,
    isConsolidated: isConsolidated,
    selectMixed: selectMixed,
    selectRandom: selectRandom,
    createSession: createSession,
    answer: answer,
    advance: advance,
    excludeQuestionFromSession: excludeQuestionFromSession,
    pruneSession: pruneSession,
    markQuestionSolved: markQuestionSolved,
    computeStats: computeStats,
    computeDetailedStats: computeDetailedStats
  };
}));
