/* Screen templates. They return HTML; app.js owns state and events. */
(function (root) {
  'use strict';

  var T = root.CardTypes;
  var format = T.format;
  var esc = T.esc;

  var backIcon = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">' +
    '<path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var checkIcon = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">' +
    '<path d="m4 12 5 5L20 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var crossIcon = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">' +
    '<path d="M5 5l14 14M19 5 5 19" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';
  var pencilIcon = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">' +
    '<path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path d="m13.5 6.5 3 3" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
  var gearIcon = '<svg class="settings-gear-icon" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' +
    '<circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.9"/>' +
    '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function bookmarkIcon(active) {
    return '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">' +
      '<path d="M6 3h12v18l-6-4-6 4z" fill="' + (active ? 'currentColor' : 'none') +
      '" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/></svg>';
  }

  function settingsTrigger() {
    return '<button type="button" class="icon-button settings-trigger" data-action="open-settings"' +
      ' data-key="settings-trigger" aria-label="Настройки" title="Настройки">' + gearIcon + '</button>';
  }

  function progress(percent, label) {
    var value = Math.max(0, Math.min(100, Math.round(percent || 0)));
    return '<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + value + '"' +
      (label ? ' aria-label="' + esc(label) + '"' : '') + '><span style="width:' + value + '%"></span></div>';
  }

  function pad(value) {
    return value < 10 ? '0' + value : String(value);
  }

  function cardsLabel(count) {
    var mod10 = count % 10;
    var mod100 = count % 100;
    if (mod10 === 1 && mod100 !== 11) return count + ' карточка';
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return count + ' карточки';
    return count + ' карточек';
  }

  function home(view) {
    var stats = view.stats;
    var percent = stats.total ? 100 * stats.learned / stats.total : 0;
    var query = view.searchQuery == null ? '' : String(view.searchQuery);
    var hasQuery = query.trim().length > 0;
    var results = Array.isArray(view.searchResults) ? view.searchResults : [];
    var html = '<main class="screen home">';
    html += '<header class="home-header">' +
      '<h1 class="display">СТСР</h1>' +
      '<p class="home-subtitle">Карточки для подготовки к экзамену</p>';
    if (view.storageWarning) {
      html += '<p class="warning">' + esc(view.storageWarning) + '</p>';
    }
    html += '</header>';
    html += '<section class="overall" aria-label="Общий прогресс">' +
      '<div class="overall-line"><span class="overall-label">Изучено</span>' +
      '<span class="overall-value">' + stats.learned + ' из ' + stats.total + '</span></div>' +
      progress(percent, 'Общий прогресс') +
      '</section>';
    html += '<section class="search-box" aria-label="Поиск">' +
      '<label class="sr-only" for="search-input">Поиск по вопросам и терминам</label>' +
      '<input id="search-input" class="search-input" type="search" data-role="search-input"' +
      ' data-key="search-input" aria-label="Поиск по вопросам и терминам"' +
      ' placeholder="Поиск по вопросам и терминам" autocomplete="off"' +
      ' value="' + esc(query) + '">' +
      '</section>';
    if (hasQuery) {
      if (results.length) {
        html += '<section class="search-results" aria-label="Результаты поиска">';
        results.forEach(function (item) {
          html += '<button type="button" class="search-result" data-action="search-question"' +
            ' data-value="' + esc(item.number) + '" data-chapter="' + esc(item.chapterId || '') + '"' +
            ' data-key="search-result-' + esc(item.number) + '">' +
            '<span class="search-result-number">Вопрос ' + esc(item.number) +
            (item.chapterTitle ? ' · ' + esc(item.chapterTitle) : '') + '</span>' +
            '<span class="search-result-title">' + esc(item.title) + '</span>' +
            '</button>';
        });
        html += '</section>';
      } else {
        html += '<p class="empty-note">Ничего не найдено</p>';
      }
    } else {
      html += '<section class="chapters" aria-label="Разделы">';
      stats.chapters.forEach(function (chapter) {
        var chapterPercent = chapter.total ? 100 * chapter.learned / chapter.total : 0;
        var noCards = chapter.total === 0;
        html += '<div class="chapter-item">' +
          '<button type="button" class="chapter-row" data-action="open-chapter" data-value="' + esc(chapter.id) + '"' +
          ' data-key="chapter-' + esc(chapter.id) + '"' + (noCards ? ' disabled' : '') + '>' +
          '<span class="chapter-number">' + pad(chapter.number) + '</span>' +
          '<span class="chapter-body">' +
          '<span class="chapter-title">' + esc(chapter.title) + '</span>' +
          '<span class="chapter-meta">' + (chapter.total
            ? 'Изучено ' + chapter.learned + '/' + chapter.total + ' · Закреплено ' + chapter.consolidated
            : 'Нет активных карточек') + '</span>' +
          progress(chapterPercent, 'Прогресс раздела ' + chapter.title) +
          '</span></button>' +
          '<button type="button" class="icon-button settings-button" data-action="open-question-settings"' +
          ' data-value="' + esc(chapter.id) + '" data-key="question-settings-' + esc(chapter.id) + '" aria-label="Настроить вопросы раздела «' + esc(chapter.title) + '»"' +
          ' title="Настроить вопросы раздела «' + esc(chapter.title) + '»">' +
          pencilIcon + '</button>' +
          '</div>';
      });
      html += '</section>';
    }
    html += '<section class="home-actions">' +
      '<button type="button" class="button button-primary" data-action="start-mixed" data-key="start-mixed"' +
      (stats.total ? '' : ' disabled') + '>Смешанная тренировка</button>' +
      '<button type="button" class="button button-secondary" data-action="start-random" data-key="start-random"' +
      (stats.total ? '' : ' disabled') + '>Случайные 20 карточек</button>' +
      '<button type="button" class="button button-secondary" data-action="start-mistakes" data-key="start-mistakes"' +
      (stats.mistakes ? '' : ' disabled') + '>Работа над ошибками (' + stats.mistakes + ')</button>' +
      '<button type="button" class="button button-secondary" data-action="start-bookmarks" data-key="start-bookmarks"' +
      (view.bookmarksCount ? '' : ' disabled') + '>Закладки (' + (view.bookmarksCount || 0) + ')</button>' +
      '<button type="button" class="button button-secondary" data-action="open-stats" data-key="open-stats">Статистика</button>' +
      '<button type="button" class="button button-quiet" data-action="ask-reset" data-key="ask-reset">Сбросить прогресс</button>' +
      '</section>';
    html += '<div class="sr-only" data-role="copy-status" aria-live="polite"></div>';
    html += '</main>';
    return html;
  }

  function chapter(view) {
    var chapter = view.chapter;
    var stats = view.stats;
    var percent = stats.total ? 100 * stats.learned / stats.total : 0;
    var html = '<main class="screen chapter">';
    html += '<div class="topbar">' +
      '<button type="button" class="icon-button" data-action="home" data-key="home" aria-label="На главную" title="На главную">' + backIcon + '</button>' +
      '</div>';
    html += '<h1 class="h1">' + esc(chapter.title) + '</h1>';
    html += '<section class="overall" aria-label="Прогресс раздела">' +
      '<div class="overall-line"><span class="overall-label">Изучено</span>' +
      '<span class="overall-value">' + stats.learned + ' из ' + stats.total + '</span></div>' +
      progress(percent, 'Прогресс раздела') +
      '<p class="chapter-meta">Закреплено ' + stats.consolidated + ' из ' + stats.total + '</p>' +
      '</section>';
    if (stats.total === 0) {
      html += '<p class="empty-note">В этом разделе нет активных карточек. Включите вопросы или карточки в настройках.</p>';
    } else {
      html += '<button type="button" class="button button-primary"' +
        (view.canContinue
          ? ' data-action="resume-session" data-key="resume-session">Продолжить'
          : ' data-action="start-chapter" data-value="' + esc(chapter.id) + '" data-key="start-chapter">Учить') +
        '</button>';
      if (stats.total < 30 && stats.learned === stats.total) {
        html += '<p class="empty-note">Все карточки раздела уже изучены — попробуйте смешанную тренировку.</p>';
      }
    }
    html += '<section class="question-list" aria-label="Вопросы раздела">';
    view.questions.forEach(function (question) {
      var questionDisabled = !!question.disabled;
      var mainDisabled = questionDisabled || question.cards === 0;
      var questionBookmarked = !!question.bookmarked;
      var questionBookmarkLabel = questionBookmarked
        ? 'Убрать вопрос из закладок'
        : 'Добавить вопрос в закладки';
      html += '<div class="question-item">' +
        '<button type="button" class="question-row" data-action="start-question"' +
        ' data-value="' + question.number + '" data-key="question-' + question.number + '"' +
        (mainDisabled ? ' disabled' : '') + '>' +
        '<span class="question-number">Вопрос ' + question.number + '</span>' +
        '<span class="question-title">' + esc(question.title) + '</span>' +
        '<span class="question-cards">' + (questionDisabled ? 'Отключён' : cardsLabel(question.cards)) + '</span>' +
        '</button>' +
        '<button type="button" class="icon-button settings-button bookmark-button" data-action="toggle-question-bookmark"' +
        ' data-value="' + question.number + '" data-key="question-bookmark-' + question.number + '"' +
        ' aria-pressed="' + (questionBookmarked ? 'true' : 'false') + '"' +
        ' aria-label="' + questionBookmarkLabel + '" title="' + questionBookmarkLabel + '">' +
        bookmarkIcon(questionBookmarked) + '</button>' +
        '<button type="button" class="icon-button settings-button" data-action="open-card-settings"' +
        ' data-value="' + question.number + '" data-key="card-settings-' + question.number + '" aria-label="Настроить карточки вопроса ' + question.number + '"' +
        ' title="Настроить карточки вопроса ' + question.number + '">' +
        pencilIcon + '</button>' +
        '</div>';
    });
    html += '</section>';
    html += '<div class="sr-only" data-role="copy-status" aria-live="polite"></div>';
    html += '</main>';
    return html;
  }

  function feedback(card, view) {
    var correct = view.correct;
    var html = '<section class="feedback ' + (correct ? 'feedback-correct' : 'feedback-wrong') + '" aria-live="polite" role="status">' +
      '<div class="feedback-verdict">' + (correct ? checkIcon : crossIcon) +
      '<span>' + (correct ? 'Верно' : 'Неверно') + '</span></div>' +
      '<div class="feedback-meta">Вопрос ' + esc(card.q) + '. ' + esc(view.questionTitle) + '</div>' +
      '<div class="feedback-label">Правильный ответ</div>' +
      '<div class="feedback-answer">' + view.reference + '</div>';
    if (card.explain) {
      html += '<div class="feedback-explain">' + format(card.explain) + '</div>';
    }
    if (!correct) {
      if (view.canOverride) {
        html += '<button type="button" class="button button-secondary override" data-action="override-correct" data-key="override-correct">Засчитать карточку решённой</button>';
      }
      html += '<button type="button" class="button button-secondary override" data-action="mark-question-solved" data-key="mark-question-solved">Засчитать вопрос решённым</button>';
    }
    html += '</section>';
    return html;
  }

  function card(view) {
    var card = view.card;
    var html = '<main class="screen card">';
    var cardBookmarked = !!view.bookmarked;
    var bookmarkLabel = cardBookmarked ? 'Убрать из закладок' : 'Добавить карточку в закладки';
    html += '<div class="card-topbar">' +
      '<button type="button" class="icon-button" data-action="exit-session" data-key="exit-session" aria-label="Назад" title="Назад">' + backIcon + '</button>' +
      '<span class="card-counter" aria-label="Решено карточек">Решено ' + view.resolved + ' из ' + view.total + '</span>' +
      '<button type="button" class="icon-button bookmark-button" data-action="toggle-bookmark" data-key="toggle-bookmark"' +
      ' aria-pressed="' + (cardBookmarked ? 'true' : 'false') + '"' +
      ' aria-label="' + bookmarkLabel + '" title="' + bookmarkLabel + '">' +
      bookmarkIcon(cardBookmarked) + '</button>' +
      '<button type="button" class="icon-button" data-action="ask-exclude-question" data-key="ask-exclude-question" aria-label="Исключить вопрос" title="Исключить вопрос">' + pencilIcon + '</button>' +
      '</div>';
    html += progress(view.progressPercent, 'Прогресс тренировки');
    html += '<div class="prompt">' + format(card.prompt) + '</div>';
    html += '<section class="type-area" aria-label="Ответ">' +
      T.render(card, view.ui, { checked: !!view.feedback, correct: view.correct }) +
      '</section>';
    // Persistent empty live region; app.js fills it after the DOM update so
    // the verdict is announced reliably instead of arriving with new nodes.
    html += '<div class="sr-only" data-role="feedback-status" aria-live="polite" aria-atomic="true"></div>';

    if (view.feedback) {
      html += feedback(card, view);
      html += '<div class="card-actions">' +
        '<button type="button" class="button button-primary" data-action="next" data-key="next">Дальше</button>' +
        '</div>';
    } else {
      html += '<div class="card-actions">' +
        '<button type="button" class="button button-primary" data-action="check" data-key="check"' +
        (view.ready ? '' : ' disabled') + '>Проверить</button>' +
        '<button type="button" class="button button-quiet" data-action="dont-know" data-key="dont-know">Не знаю</button>' +
        '<button type="button" class="button button-secondary" data-action="mark-card-solved" data-key="mark-card-solved">Засчитать карточку решённой</button>' +
        '<button type="button" class="button button-secondary" data-action="mark-question-solved" data-key="mark-question-solved">Засчитать вопрос решённым</button>' +
        '</div>';
    }
    html += '<div class="sr-only" data-role="copy-status" aria-live="polite"></div>';
    html += '</main>';
    return html;
  }

  function result(view) {
    var html = '<main class="screen result">';
    html += '<h1 class="h2">Решено ' + view.resolved + ' из ' + view.total + '</h1>';
    if (view.mistakes.length) {
      html += '<section class="result-mistakes" aria-label="Ошибки">' +
        '<h2 class="result-title">Ошибки</h2><ul class="mistake-list">';
      view.mistakes.forEach(function (item) {
        html += '<li><span class="mistake-number">Вопрос ' + esc(item.number) + '</span>' +
          '<span class="mistake-prompt">' + format(item.prompt) + '</span></li>';
      });
      html += '</ul></section>';
    } else {
      html += '<p class="empty-note">Ошибок нет.</p>';
    }
    html += '<div class="card-actions">' +
      '<button type="button" class="button button-primary" data-action="again" data-key="again">Ещё</button>' +
      '<button type="button" class="button button-secondary" data-action="home" data-key="home">К разделам</button>' +
      '</div>';
    html += '<div class="sr-only" data-role="copy-status" aria-live="polite"></div>';
    html += '</main>';
    return html;
  }

  function stats(view) {
    var data = view.stats || {
      total: { total: 0, learned: 0, consolidated: 0, mistakes: 0 },
      chapters: [], types: [], weak: []
    };
    var total = data.total || { total: 0, learned: 0, consolidated: 0, mistakes: 0 };
    var percent = total.total ? 100 * total.learned / total.total : 0;
    var html = '<main class="screen stats">';
    html += '<div class="topbar">' +
      '<button type="button" class="icon-button" data-action="home" data-key="home" aria-label="На главную" title="На главную">' + backIcon + '</button>' +
      '</div>';
    html += '<h1 class="h1">Статистика</h1>';
    html += '<section class="stats-summary" aria-label="Общая статистика">' +
      '<div class="overall-line"><span class="overall-label">Изучено</span>' +
      '<span class="overall-value">' + total.learned + ' из ' + total.total + '</span></div>' +
      progress(percent, 'Общий прогресс') +
      '<dl class="stats-summary-grid">' +
      '<div><dt>Всего карточек</dt><dd>' + total.total + '</dd></div>' +
      '<div><dt>Изучено</dt><dd>' + total.learned + '</dd></div>' +
      '<div><dt>Закреплено</dt><dd>' + total.consolidated + '</dd></div>' +
      '<div><dt>Ошибки</dt><dd>' + total.mistakes + '</dd></div>' +
      '</dl></section>';

    html += '<section class="stats-section" aria-label="Статистика по разделам">' +
      '<h2 class="stats-title">По разделам</h2>' +
      '<div class="table-wrap"><table class="stats-table">' +
      '<thead><tr><th scope="col">Раздел</th><th scope="col">Изучено</th>' +
      '<th scope="col">Закреплено</th><th scope="col">Ошибки</th><th scope="col">Прогресс</th></tr></thead><tbody>';
    (data.chapters || []).forEach(function (chapter) {
      html += '<tr>' +
        '<th scope="row">' + esc(chapter.title) + '</th>' +
        '<td>' + chapter.learned + ' / ' + chapter.total + '</td>' +
        '<td>' + chapter.consolidated + '</td>' +
        '<td>' + chapter.mistakes + '</td>' +
        '<td class="stats-progress-cell">' + progress(chapter.learnedPercent, 'Прогресс раздела ' + chapter.title) +
        '<span class="stats-percent">' + chapter.learnedPercent + '%</span></td>' +
        '</tr>';
    });
    html += '</tbody></table></div></section>';

    html += '<section class="stats-section" aria-label="Статистика по типам карточек">' +
      '<h2 class="stats-title">По типам карточек</h2>' +
      '<div class="table-wrap"><table class="stats-table">' +
      '<thead><tr><th scope="col">Тип</th><th scope="col">Всего</th>' +
      '<th scope="col">Изучено</th><th scope="col">Закреплено</th><th scope="col">Ошибки</th></tr></thead><tbody>';
    (data.types || []).forEach(function (type) {
      html += '<tr>' +
        '<th scope="row"><code class="inline-code">' + esc(type.type) + '</code></th>' +
        '<td>' + type.total + '</td>' +
        '<td>' + type.learned + '</td>' +
        '<td>' + type.consolidated + '</td>' +
        '<td>' + type.mistakes + '</td>' +
        '</tr>';
    });
    html += '</tbody></table></div></section>';

    html += '<section class="stats-section" aria-label="Слабые вопросы">' +
      '<h2 class="stats-title">Слабые вопросы</h2>';
    if (data.weak && data.weak.length) {
      html += '<ul class="weak-list">';
      data.weak.forEach(function (item) {
        html += '<li><button type="button" class="weak-row" data-action="start-stats-question"' +
          ' data-value="' + esc(item.q) + '" data-key="stats-question-' + esc(item.q) + '">' +
          '<span class="weak-title">Вопрос ' + esc(item.q) + ' · ' + esc(item.title) + '</span>' +
          '<span class="weak-meta">Ошибок: ' + item.mistakes + ' · Изучено: ' +
          item.learned + ' из ' + item.total + ' (' + item.learnedPercent + '%)</span>' +
          '</button></li>';
      });
      html += '</ul>';
    } else {
      html += '<p class="empty-note">Нет активных вопросов для статистики.</p>';
    }
    html += '</section>';
    html += '<div class="card-actions">' +
      '<button type="button" class="button button-secondary" data-action="home" data-key="stats-home">На главную</button>' +
      '</div>';
    html += '<div class="sr-only" data-role="copy-status" aria-live="polite"></div>';
    html += '</main>';
    return html;
  }

  var closeIcon = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">' +
    '<path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  var musicIcon = '<svg class="button-icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">' +
    '<path d="M9 18V5l10-2v13M9 9l10-2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<circle cx="6.5" cy="18" r="2.5" fill="none" stroke="currentColor" stroke-width="2"/>' +
    '<circle cx="16.5" cy="16" r="2.5" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
  var downloadIcon = '<svg class="button-icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">' +
    '<path d="M12 3v12m0 0 4-4m-4 4-4-4M4 19h16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var uploadIcon = '<svg class="button-icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">' +
    '<path d="M12 16V4m0 0 4 4m-4-4-4 4M4 20h16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function settingsBody(view) {
    var dark = view.theme === 'dark';
    var volume = typeof view.volume === 'number' && isFinite(view.volume) ? view.volume : 0.5;
    var pct = Math.round(Math.max(0, Math.min(1, volume)) * 100);
    var playing = !!view.musicPlaying;
    var musicStatus = view.musicStatusText ||
      (playing ? 'Играет: ' + (view.trackTitle || '') : 'Выкл');
    var message = view.status || '';
    var html = '<div class="settings-header">' +
      '<div class="settings-heading">' +
      '<h2 class="dialog-title" id="dialog-title">' + esc(view.title || 'Настройки') + '</h2>' +
      '<p class="settings-subtitle">Оформление, музыка и данные</p>' +
      '</div>' +
      '<button type="button" class="icon-button settings-close" data-action="dialog-cancel"' +
      ' data-key="dialog-cancel" aria-label="Закрыть" title="Закрыть">' + closeIcon + '</button>' +
      '</div>';
    html += '<div class="settings-panel">';

    html += '<section class="settings-card" aria-labelledby="settings-appearance-title">' +
      '<h3 class="settings-card-title" id="settings-appearance-title">Оформление</h3>' +
      '<div class="settings-setting-row">' +
      '<div class="settings-setting-text">' +
      '<span class="settings-setting-name">Тёмная тема</span>' +
      '<span class="settings-setting-desc">Тёмное оформление интерфейса</span>' +
      '</div>' +
      '<button type="button" class="theme-switch" data-action="toggle-theme" data-key="toggle-theme"' +
      ' role="switch" aria-checked="' + (dark ? 'true' : 'false') + '"' +
      ' aria-pressed="' + (dark ? 'true' : 'false') + '"' +
      ' aria-label="Тёмная тема">' +
      '<span class="theme-switch-knob" aria-hidden="true"></span>' +
      '</button>' +
      '</div>' +
      '</section>';

    html += '<section class="settings-card" aria-labelledby="settings-music-title">' +
      '<h3 class="settings-card-title" id="settings-music-title">Музыка</h3>' +
      '<button type="button" class="button button-secondary music-toggle' + (playing ? ' is-active' : '') + '"' +
      ' data-action="toggle-music" data-key="toggle-music" aria-pressed="' + (playing ? 'true' : 'false') + '">' +
      musicIcon + 'When on deadline</button>' +
      '<div class="music-status" data-role="music-status" aria-live="polite">' + esc(musicStatus) + '</div>' +
      '<div class="volume-control">' +
      '<div class="volume-head">' +
      '<label for="music-volume">Громкость</label>' +
      '<span class="volume-value" data-role="volume-value">' + pct + '%</span>' +
      '</div>' +
      '<input id="music-volume" class="volume-slider" type="range" min="0" max="100" step="1"' +
      ' data-role="volume-slider" data-key="volume-slider" aria-label="Громкость" value="' + pct + '">' +
      '</div>' +
      '</section>';

    html += '<section class="settings-card" aria-labelledby="settings-progress-title">' +
      '<h3 class="settings-card-title" id="settings-progress-title">Прогресс</h3>' +
      '<p class="settings-card-desc">Резервная копия и перенос между браузерами</p>' +
      '<div class="settings-actions">' +
      '<button type="button" class="button button-secondary settings-action" data-action="export-progress" data-key="export-progress">' +
      downloadIcon + 'Экспорт прогресса</button>' +
      '<button type="button" class="button button-secondary settings-action" data-action="import-progress" data-key="import-progress">' +
      uploadIcon + 'Импорт прогресса</button>' +
      '<input type="file" accept="application/json,.json" data-role="import-file" data-key="import-file" hidden>' +
      '</div>' +
      '<div class="settings-status" data-role="settings-status" role="status" aria-live="polite">' + esc(message) + '</div>' +
      '</section>';

    html += '</div>';
    return html;
  }

  function dialogItemsHtml(items) {
    var html = '<div class="settings-list" role="group">';
    items.forEach(function (item) {
      var pressed = !item.disabled;
      html += '<div class="settings-row">' +
        '<div class="settings-item-text">' +
        (item.title ? '<span class="settings-item-title">' + esc(item.title) + '</span>' : '') +
        (item.subtitle ? '<span class="settings-item-subtitle">' + esc(item.subtitle) + '</span>' : '') +
        (item.prompt ? '<span class="settings-item-prompt">' + format(item.prompt) + '</span>' : '') +
        '</div>' +
        '<button type="button" class="toggle-button' + (item.disabled ? ' is-off' : ' is-on') + '"' +
        ' data-action="' + esc(item.action) + '" data-value="' + esc(item.value) + '"' +
        ' data-key="' + esc(item.key) + '" aria-pressed="' + (pressed ? 'true' : 'false') + '"' +
        ' aria-label="' + esc(item.ariaLabel || item.title || item.subtitle || item.key || '') + '">' +
        esc(item.disabled ? item.offLabel : item.onLabel) + '</button>' +
        '</div>';
    });
    html += '</div>';
    return html;
  }

  function dialog(view) {
    var isSettings = view.kind === 'settings';
    var isPicker = view.kind === 'picker';
    if (isPicker) {
      var pickerHtml = '<div class="overlay">' +
        '<div class="dialog dialog-picker" role="dialog" aria-modal="true" aria-labelledby="dialog-title">' +
        '<div class="dialog-picker-header">' +
        '<h2 class="dialog-title" id="dialog-title">' + esc(view.title) + '</h2>' +
        '<button type="button" class="icon-button settings-close picker-close" data-action="dialog-cancel"' +
        ' data-key="dialog-cancel" aria-label="Закрыть" title="Закрыть">' + closeIcon + '</button>' +
        '</div>' +
        '<div class="dialog-scroll">';
      if (view.text) {
        pickerHtml += '<p class="dialog-text">' + esc(view.text) + '</p>';
      }
      if (view.note) {
        pickerHtml += '<p class="dialog-note">' + esc(view.note) + '</p>';
      }
      if (Array.isArray(view.items)) {
        pickerHtml += dialogItemsHtml(view.items);
      }
      pickerHtml += '</div>';
      pickerHtml += '<div class="sr-only" data-role="copy-status" aria-live="polite"></div>';
      pickerHtml += '</div></div>';
      return pickerHtml;
    }
    var html = '<div class="overlay">' +
      '<div class="dialog' + (isSettings ? ' dialog-settings' : '') + '" role="dialog" aria-modal="true" aria-labelledby="dialog-title">';
    if (isSettings) {
      html += settingsBody(view);
      html += '<div class="sr-only" data-role="copy-status" aria-live="polite"></div>';
      html += '</div></div>';
      return html;
    }
    html += '<h2 class="dialog-title" id="dialog-title">' + esc(view.title) + '</h2>';
    if (view.text) {
      html += '<p class="dialog-text">' + esc(view.text) + '</p>';
    }
    if (view.note) {
      html += '<p class="dialog-note">' + esc(view.note) + '</p>';
    }
    if (Array.isArray(view.items)) {
      html += dialogItemsHtml(view.items);
      html += '<div class="dialog-actions">' +
        '<button type="button" class="button button-secondary" data-action="dialog-cancel" data-key="dialog-cancel">' +
        esc(view.cancelLabel || 'Закрыть') + '</button>' +
        '</div>';
    } else if (Array.isArray(view.actions)) {
      html += '<div class="dialog-actions">';
      view.actions.forEach(function (action) {
        html += '<button type="button" class="' + esc(action.className || 'button button-secondary') + '"' +
          ' data-action="' + esc(action.action) + '" data-key="' + esc(action.key) + '">' +
          esc(action.label) + '</button>';
      });
      html += '</div>';
    } else {
      html += '<div class="dialog-actions">' +
        '<button type="button" class="button button-quiet" data-action="dialog-cancel" data-key="dialog-cancel">Отмена</button>' +
        '<button type="button" class="button button-primary" data-action="dialog-confirm" data-key="dialog-confirm">' + esc(view.confirmLabel || 'Сбросить') + '</button>' +
        '</div>';
    }
    html += '<div class="sr-only" data-role="copy-status" aria-live="polite"></div>';
    html += '</div></div>';
    return html;
  }

  root.Screens = {
    home: home,
    chapter: chapter,
    card: card,
    result: result,
    stats: stats,
    dialog: dialog,
    settingsTrigger: settingsTrigger,
    progress: progress
  };
}(typeof self !== 'undefined' ? self : this));
