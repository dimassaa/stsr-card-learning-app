/* The twelve card types: interaction state, rendering and evaluation.
 * Loaded as a classic script after check.js and highlight.js.
 */
(function (root) {
  'use strict';

  var Check = root.Check || {};
  var Highlight = root.CodeHighlight || null;

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function highlightCode(code, language) {
    if (Highlight && typeof Highlight.highlight === 'function') {
      return Highlight.highlight(code, language);
    }
    return esc(code);
  }

  function languageBadge(language) {
    return String(language == null || language === '' ? 'text' : language).trim() || 'text';
  }

  /* Fenced code block with a language badge and optional copy button.
   * Copy is disabled inside clickable elements so a <button> is never nested. */
  function codeBlock(code, language, copy) {
    var lang = languageBadge(language);
    var html = '<div class="code-block" data-lang="' + esc(lang) + '">' +
      '<div class="code-head">' +
      '<span class="code-lang">' + esc(lang) + '</span>';
    if (copy !== false) {
      html += '<button type="button" class="copy-button" data-action="copy-code"' +
        ' aria-label="Копировать код" title="Копировать код">Копировать</button>';
    }
    html += '</div><pre><code>' + highlightCode(code, lang) + '</code></pre></div>';
    return html;
  }

  function formatPlainText(segment) {
    return esc(segment).replace(/\r\n|\r|\n/g, '<br>');
  }

  function formatInline(segment) {
    if (!segment) return '';
    var out = '';
    var pos = 0;
    var re = /`([^`]+)`/g;
    var match;
    while ((match = re.exec(segment)) !== null) {
      out += formatPlainText(segment.slice(pos, match.index));
      out += '<code class="inline-code">' + esc(match[1]) + '</code>';
      pos = match.index + match[0].length;
    }
    out += formatPlainText(segment.slice(pos));
    return out;
  }

  /* Rich formatting for card text: fenced code blocks and inline backticks.
   * All text is escaped; newlines become <br> outside code blocks.
   * Options: {copy: false} removes copy buttons inside clickable controls. */
  function format(value, options) {
    var text = String(value == null ? '' : value);
    var copy = !(options && options.copy === false);
    var out = '';
    var pos = 0;
    var fenceRe = /```([^\r\n]*)\r?\n([\s\S]*?)```/g;
    var match;
    while ((match = fenceRe.exec(text)) !== null) {
      out += formatInline(text.slice(pos, match.index));
      var lang = match[1].trim() || 'text';
      var code = match[2];
      if (code.slice(-2) === '\r\n') code = code.slice(0, -2);
      else if (code.slice(-1) === '\n') code = code.slice(0, -1);
      out += codeBlock(code, lang, copy);
      pos = match.index + match[0].length;
    }
    out += formatInline(text.slice(pos));
    return out;
  }

  /* Replace {n} placeholders with unique identifier-like sentinels before
   * rich formatting, then swap the sentinels for rendered blanks. Keeping the
   * sentinel alphanumeric lets inline/fenced code and the highlighter see it
   * as a token continuation, so placeholders inside `code` or @{n} survive. */
  function uniquePrefix(source, base) {
    var prefix = base;
    while (source.indexOf(prefix) !== -1) prefix += 'X';
    return prefix;
  }

  function renderWithPlaceholders(source, options, renderBlank) {
    var text = String(source == null ? '' : source);
    var prefix = uniquePrefix(text, 'STSRPLACE');
    var tokens = [];
    var marked = text.replace(/\{(\d+)\}/g, function (match, digits) {
      var token = prefix + '_' + tokens.length + '_';
      tokens.push({ token: token, index: Number(digits) });
      return token;
    });
    var html = format(marked, options);
    tokens.forEach(function (entry) {
      html = html.split(entry.token).join(renderBlank(entry.index));
    });
    return html;
  }

  function verdictKind(classes) {
    if (classes.indexOf('is-correct') !== -1) return 'correct';
    if (classes.indexOf('is-wrong') !== -1) return 'wrong';
    return '';
  }

  function answerMark(kind) {
    if (!kind) return '';
    return '<span class="answer-mark answer-mark-' + kind + '" aria-hidden="true">' +
      (kind === 'correct' ? '✓' : '✗') + '</span>';
  }

  function srVerdict(kind) {
    if (!kind) return '';
    return '<span class="sr-only"> ' + (kind === 'correct' ? 'Верно' : 'Неверно') + '</span>';
  }

  function verdictTitle(kind) {
    if (!kind) return '';
    return ' title="' + (kind === 'correct' ? 'Верно' : 'Неверно') + '"';
  }

  function shuffle(list, rng) {
    var random = typeof rng === 'function' ? rng : Math.random;
    var result = list.slice();
    for (var i = result.length - 1; i > 0; i--) {
      var j = Math.floor(random() * (i + 1));
      var tmp = result[i];
      result[i] = result[j];
      result[j] = tmp;
    }
    return result;
  }

  function shuffledOptions(options, answerIndex) {
    var items = options.map(function (text, index) {
      return { key: index, text: text };
    });
    var result = shuffle(items);
    if (result.length > 1) {
      var first = result[0].key;
      if (first === answerIndex) {
        var swapWith = 1;
        var tmp = result[0];
        result[0] = result[swapWith];
        result[swapWith] = tmp;
      }
    }
    return result;
  }

  function prepare(card, rng) {
    var ui = { type: card.type };
    switch (card.type) {
      case 'choice4':
      case 'choice8':
        ui.options = shuffledOptions(card.options || [], card.answer);
        ui.selected = null;
        break;
      case 'multi':
        ui.options = shuffledOptions(card.options || [], -1);
        ui.selected = [];
        break;
      case 'cloze':
        ui.bank = shuffle((card.bank || []).map(function (text, index) {
          return { key: 'w' + index, text: text };
        }), rng);
        ui.values = (card.blanks || []).map(function () { return null; });
        ui.active = null;
        break;
      case 'input':
      case 'code_input':
        ui.value = '';
        break;
      case 'match':
        ui.lefts = shuffle((card.pairs || []).map(function (pair, index) {
          return { key: index, text: pair[0] };
        }), rng);
        ui.rights = shuffle((card.pairs || []).map(function (pair, index) {
          return { key: index, text: pair[1] };
        }).concat((card.extra || []).map(function (text, index) {
          return { key: 'x' + index, text: text };
        })), rng);
        ui.selectedLeft = null;
        ui.assignments = {};
        break;
      case 'sort':
        ui.groups = card.groups || [];
        ui.items = shuffle((card.items || []).map(function (item, index) {
          return { key: index, text: item[0], group: item[1] };
        }), rng);
        ui.selected = null;
        ui.placements = {};
        break;
      case 'order':
        ui.order = shuffle((card.items || []).map(function (text, index) {
          return index;
        }), rng);
        if (ui.order.length > 1) {
          var isCorrect = ui.order.every(function (value, index) { return value === index; });
          if (isCorrect) {
            var first = ui.order[0];
            ui.order[0] = ui.order[1];
            ui.order[1] = first;
          }
        }
        break;
      case 'code_build':
        ui.bank = shuffle((card.answer || []).concat(card.extra || []).map(function (text, index) {
          return { key: 't' + index, text: String(text) };
        }), rng);
        ui.assembled = [];
        break;
      case 'code_cloze':
        ui.bank = shuffle((card.bank || []).map(function (text, index) {
          return { key: 'w' + index, text: String(text) };
        }), rng);
        ui.values = (card.blanks || []).map(function () { return null; });
        ui.active = null;
        break;
      case 'truefalse':
        ui.selected = null;
        break;
      default:
        break;
    }
    return ui;
  }

  function isReady(card, ui) {
    switch (card.type) {
      case 'choice4':
      case 'choice8':
        return ui.selected !== null && ui.selected !== undefined;
      case 'multi':
        return ui.selected.length > 0;
      case 'cloze':
      case 'code_cloze':
        return ui.values.length > 0 && ui.values.every(function (value) { return value !== null; });
      case 'input':
      case 'code_input':
        return String(ui.value || '').trim().length > 0;
      case 'match':
        return (card.pairs || []).every(function (pair, index) {
          return ui.assignments[index] !== undefined;
        });
      case 'sort':
        return (card.items || []).every(function (item, index) {
          return ui.placements[index] !== undefined;
        });
      case 'order':
        return true;
      case 'code_build':
        return ui.assembled.length > 0;
      case 'truefalse':
        return ui.selected !== null;
      default:
        return false;
    }
  }

  function usedBankKeys(ui) {
    var used = {};
    ui.values.forEach(function (value) {
      if (value) used[value.key] = true;
    });
    return used;
  }

  function render(card, ui, context) {
    context = context || {};
    var checked = !!context.checked;
    // Checked feedback for a solved card (normal correct answer, override or
    // pre-answer "mark solved") always shows the solution, not the old attempt.
    var solved = checked && !!context.correct;
    var html = '';
    var i;

    switch (card.type) {
      case 'choice4':
      case 'choice8':
        html += '<div class="options" role="group" aria-label="Варианты ответа">';
        ui.options.forEach(function (option) {
          var classes = ['option'];
          var pressed = solved ? option.key === card.answer : ui.selected === option.key;
          if (checked) {
            if (option.key === card.answer) classes.push('is-correct');
            else if (solved) classes.push('is-muted');
            else if (pressed) classes.push('is-wrong');
            else classes.push('is-muted');
          } else if (pressed) {
            classes.push('is-selected');
          }
          var selectKind = verdictKind(classes);
          html += '<button type="button" class="' + classes.join(' ') + '"' +
            ' data-action="select" data-value="' + option.key + '" data-key="option-' + option.key + '"' +
            ' aria-pressed="' + (pressed ? 'true' : 'false') + '"' + verdictTitle(selectKind) +
            (checked ? ' disabled' : '') + '>' + format(option.text, { copy: false }) +
            answerMark(selectKind) + srVerdict(selectKind) + '</button>';
        });
        html += '</div>';
        break;

      case 'multi':
        html += '<div class="options" role="group" aria-label="Выберите все верные варианты">';
        ui.options.forEach(function (option) {
          var classes = ['option'];
          var isAnswer = (card.answer || []).indexOf(option.key) !== -1;
          var pressed = solved ? isAnswer : ui.selected.indexOf(option.key) !== -1;
          if (checked) {
            if (isAnswer) classes.push('is-correct');
            else if (solved) classes.push('is-muted');
            else if (pressed) classes.push('is-wrong');
            else classes.push('is-muted');
          } else if (pressed) {
            classes.push('is-selected');
          }
          var toggleKind = verdictKind(classes);
          html += '<button type="button" class="' + classes.join(' ') + '"' +
            ' data-action="toggle" data-value="' + option.key + '" data-key="option-' + option.key + '"' +
            ' aria-pressed="' + (pressed ? 'true' : 'false') + '"' + verdictTitle(toggleKind) +
            (checked ? ' disabled' : '') + '>' + format(option.text, { copy: false }) +
            answerMark(toggleKind) + srVerdict(toggleKind) + '</button>';
        });
        html += '</div>';
        break;

      case 'cloze':
        var used = usedBankKeys(ui);
        html += '<div class="cloze-text">';
        html += renderWithPlaceholders(card.text, undefined, function (index) {
          var value = ui.values[index];
          var classes = ['blank'];
          if (value || solved) classes.push('is-filled');
          if (!solved && ui.active === index) classes.push('is-selected');
          if (checked) {
            if (solved) classes.push('is-correct');
            else classes.push(value && value.text === card.blanks[index] ? 'is-correct' : 'is-wrong');
          }
          var blankKind = verdictKind(classes);
          return '<button type="button" class="' + classes.join(' ') + '"' +
            ' data-action="blank" data-value="' + index + '" data-key="blank-' + index + '"' +
            verdictTitle(blankKind) +
            (checked ? ' disabled' : '') + '>' +
            (solved
              ? format(card.blanks[index], { copy: false })
              : value ? format(value.text, { copy: false }) : '<span class="blank-empty">выбрать</span>') +
            answerMark(blankKind) + srVerdict(blankKind) + '</button>';
        });
        html += '</div>';
        html += '<div class="bank" role="group" aria-label="Банк слов">';
        ui.bank.forEach(function (word) {
          var isUsed = used[word.key];
          html += '<button type="button" class="chip' + (isUsed ? ' is-used' : '') + '"' +
            ' data-action="word" data-value="' + esc(word.key) + '" data-key="word-' + esc(word.key) + '"' +
            ' aria-pressed="' + (isUsed ? 'true' : 'false') + '"' +
            (checked || isUsed ? ' disabled' : '') + '>' + format(word.text, { copy: false }) + '</button>';
        });
        html += '</div>';
        break;

      case 'input':
        var inputValue = ui.value;
        if (solved && !Check.checkInput(ui.value, card.accept)) {
          inputValue = (card.accept || [])[0] || '';
        }
        var inputKind = checked ? (context.correct ? 'correct' : 'wrong') : '';
        var inputVerdict = inputKind
          ? '<div class="input-verdict" id="answer-verdict">' + answerMark(inputKind) +
            '<span class="input-verdict-text">' + (inputKind === 'correct' ? 'Верно' : 'Неверно') + '</span></div>'
          : '';
        html += '<label class="field-label" for="answer-input">Ваш ответ</label>' +
          '<input id="answer-input" class="answer-input' + (inputKind ? ' is-' + inputKind : '') + '"' +
          ' type="text" autocomplete="off" autocapitalize="off" spellcheck="false"' +
          ' data-role="answer-input" value="' + esc(inputValue) + '"' +
          (checked ? ' disabled aria-invalid="' + (context.correct ? 'false' : 'true') +
            '" aria-describedby="answer-verdict"' : '') + '>' + inputVerdict;
        break;

      case 'code_input':
        var codeValue = ui.value;
        if (solved && !Check.checkCodeInput(ui.value, card.accept)) {
          codeValue = (card.accept || [])[0] || '';
        }
        var codeKind = checked ? (context.correct ? 'correct' : 'wrong') : '';
        var codeVerdict = codeKind
          ? '<div class="input-verdict" id="answer-verdict">' + answerMark(codeKind) +
            '<span class="input-verdict-text">' + (codeKind === 'correct' ? 'Верно' : 'Неверно') + '</span></div>'
          : '';
        html += '<label class="field-label" for="answer-input">Код или команда' +
          (card.language ? ' · ' + esc(card.language) : '') + '</label>' +
          '<input id="answer-input" class="answer-input code-input' + (codeKind ? ' is-' + codeKind : '') + '"' +
          ' type="text" autocomplete="off" autocapitalize="off" spellcheck="false"' +
          ' placeholder="Введите код/команду"' +
          ' data-role="answer-input" value="' + esc(codeValue) + '"' +
          (checked ? ' disabled aria-invalid="' + (context.correct ? 'false' : 'true') +
            '" aria-describedby="answer-verdict"' : '') + '>' + codeVerdict;
        break;

      case 'match':
        var rightUsed = {};
        if (solved) {
          (card.pairs || []).forEach(function (pair, index) { rightUsed[index] = true; });
        } else {
          Object.keys(ui.assignments).forEach(function (leftKey) {
            rightUsed[ui.assignments[leftKey]] = true;
          });
        }
        html += '<div class="match-columns">';
        html += '<div class="match-col" role="group" aria-label="Левая часть">';
        ui.lefts.forEach(function (left) {
          var assigned = ui.assignments[left.key];
          var assignedText = '';
          if (solved) {
            assignedText = card.pairs[left.key] ? card.pairs[left.key][1] : '';
          } else if (assigned !== undefined) {
            if (typeof assigned === 'string' && assigned.charAt(0) === 'x') {
              assignedText = (card.extra || [])[Number(assigned.slice(1))] || '';
            } else {
              assignedText = card.pairs[Number(assigned)][1];
            }
          }
          var classes = ['pair-button'];
          if (!solved && ui.selectedLeft === left.key) classes.push('is-selected');
          if (solved) {
            classes.push('is-assigned', 'is-correct');
          } else {
            if (assigned !== undefined) classes.push('is-assigned');
            if (checked && assigned !== undefined) {
              classes.push(assigned === left.key ? 'is-correct' : 'is-wrong');
            }
          }
          var pairKind = verdictKind(classes);
          html += '<button type="button" class="' + classes.join(' ') + '"' +
            ' data-action="match-left" data-value="' + left.key + '" data-key="left-' + left.key + '"' +
            verdictTitle(pairKind) + (checked ? ' disabled' : '') + '>' + format(left.text, { copy: false }) +
            ((solved || assigned !== undefined)
              ? '<span class="pair-note">' + format(assignedText, { copy: false }) + '</span>'
              : '') +
            answerMark(pairKind) + srVerdict(pairKind) + '</button>';
        });
        html += '</div><div class="match-col" role="group" aria-label="Правая часть">';
        ui.rights.forEach(function (right) {
          var usedRight = rightUsed[right.key];
          var classes = ['pair-button'];
          if (usedRight) classes.push('is-used');
          html += '<button type="button" class="' + classes.join(' ') + '"' +
            ' data-action="match-right" data-value="' + esc(right.key) + '" data-key="right-' + esc(right.key) + '"' +
            (checked || usedRight ? ' disabled' : '') + '>' + format(right.text, { copy: false }) + '</button>';
        });
        html += '</div></div>';
        break;

      case 'sort':
        var placed = {};
        Object.keys(ui.placements).forEach(function (key) {
          placed[key] = true;
        });
        html += '<div class="sort-pool" role="group" aria-label="Элементы">';
        ui.items.forEach(function (item) {
          if (solved || placed[item.key]) return;
          var classes = ['chip'];
          if (ui.selected === item.key) classes.push('is-selected');
          html += '<button type="button" class="' + classes.join(' ') + '"' +
            ' data-action="sort-item" data-value="' + item.key + '" data-key="item-' + item.key + '"' +
            (checked ? ' disabled' : '') + '>' + format(item.text, { copy: false }) + '</button>';
        });
        html += '</div>';
        ui.groups.forEach(function (groupText, groupIndex) {
          html += '<div class="sort-group" role="group" aria-label="Группа ' + esc(groupText) + '">';
          if (checked) {
            html += '<div class="sort-group-title">' + format(groupText, { copy: false }) + '</div>';
          } else {
            html += '<button type="button" class="sort-group-target" data-action="sort-group"' +
              ' data-value="' + groupIndex + '" data-key="group-' + groupIndex + '"' +
              ' aria-label="Поместить элемент в группу ' + esc(groupText) + '">' +
              '<span class="sort-group-title">' + format(groupText, { copy: false }) + '</span></button>';
          }
          ui.items.forEach(function (item) {
            if (solved) {
              if (item.group !== groupIndex) return;
            } else if (ui.placements[item.key] !== groupIndex) {
              return;
            }
            var itemClasses = ['chip', 'is-placed'];
            if (checked) {
              if (solved) itemClasses.push('is-correct');
              else itemClasses.push(item.group === groupIndex ? 'is-correct' : 'is-wrong');
            }
            var placedKind = verdictKind(itemClasses);
            html += '<button type="button" class="' + itemClasses.join(' ') + '"' +
              ' data-action="sort-remove" data-value="' + item.key + '" data-key="placed-' + item.key + '"' +
              verdictTitle(placedKind) + (checked ? ' disabled' : '') + '>' + format(item.text, { copy: false }) +
              answerMark(placedKind) + srVerdict(placedKind) + '</button>';
          });
          html += '</div>';
        });
        break;

      case 'order':
        var ordered = solved
          ? (card.items || []).map(function (_, index) { return index; })
          : ui.order;
        html += '<ol class="order-list">';
        ordered.forEach(function (originalIndex, position) {
          var orderKind = checked ? (originalIndex === position ? 'correct' : 'wrong') : '';
          var orderClasses = ['order-row'];
          if (orderKind) orderClasses.push(orderKind === 'correct' ? 'is-correct' : 'is-wrong');
          html += '<li class="' + orderClasses.join(' ') + '"' + verdictTitle(orderKind) + '>' +
            '<span class="order-text">' + format(card.items[originalIndex]) + '</span>' +
            '<span class="order-verdict">' + answerMark(orderKind) + srVerdict(orderKind) + '</span>' +
            '<span class="order-arrows">' +
            '<button type="button" class="arrow-button" data-action="move-up" data-value="' + position + '" data-key="up-' + position + '" aria-label="Выше" title="Выше"' +
            (checked || position === 0 ? ' disabled' : '') + '><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="M12 19V5M6 11l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' +
            '<button type="button" class="arrow-button" data-action="move-down" data-value="' + position + '" data-key="down-' + position + '" aria-label="Ниже" title="Ниже"' +
            (checked || position === ordered.length - 1 ? ' disabled' : '') + '><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="M12 5v14M6 13l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' +
            '</span></li>';
        });
        html += '</ol>';
        break;

      case 'code_build':
        var buildLang = languageBadge(card.language);
        var assembledTiles = solved
          ? (card.answer || []).map(function (text) { return { text: text }; })
          : ui.assembled;
        html += '<div class="code-build-meta">Язык: <span class="code-lang">' + esc(buildLang) + '</span></div>';
        html += '<div class="code-build-answer' + (assembledTiles.length ? '' : ' is-empty') + '" aria-label="Собранный код">';
        if (!assembledTiles.length) {
          html += '<span class="code-build-hint">Нажимайте фрагменты ниже, чтобы собрать код</span>';
        } else {
          assembledTiles.forEach(function (tile, index) {
            var classes = ['code-tile'];
            if (checked) {
              if (solved) classes.push('is-correct');
              else classes.push(card.answer && card.answer[index] === tile.text ? 'is-correct' : 'is-wrong');
            }
            var tileKind = verdictKind(classes);
            html += '<button type="button" class="' + classes.join(' ') + '"' +
              ' data-action="code-remove" data-value="' + index + '" data-key="assembled-' + index + '"' +
              verdictTitle(tileKind) + (checked ? ' disabled' : '') + '>' +
              '<pre class="code-chunk">' + esc(tile.text) + '</pre>' +
              answerMark(tileKind) + srVerdict(tileKind) + '</button>';
          });
        }
        html += '</div><div class="bank code-build-bank" role="group" aria-label="Фрагменты кода">';
        // In solved mode the assembled tiles already show the answer; keeping
        // the old bank would duplicate the correct tiles as disabled extras.
        if (!solved) {
          ui.bank.forEach(function (tile) {
            html += '<button type="button" class="code-tile" data-action="code-add"' +
              ' data-value="' + esc(tile.key) + '" data-key="tile-' + esc(tile.key) + '"' +
              (checked ? ' disabled' : '') + '><pre class="code-chunk">' + esc(tile.text) + '</pre></button>';
          });
        }
        html += '</div>';
        break;

      case 'code_cloze':
        var clozeLang = languageBadge(card.language);
        var clozeUsed = {};
        if (solved) {
          var blanksUsed = card.blanks || [];
          blanksUsed.forEach(function (blankText) {
            for (var b = 0; b < ui.bank.length; b++) {
              var bankWord = ui.bank[b];
              if (!clozeUsed[bankWord.key] && String(bankWord.text) === String(blankText)) {
                clozeUsed[bankWord.key] = true;
                break;
              }
            }
          });
        } else {
          clozeUsed = usedBankKeys(ui);
        }
        var codeSource = String(card.code || '');
        var codePrefix = uniquePrefix(codeSource, 'STSRCLOZE');
        var codeTokens = [];
        var markedCode = codeSource.replace(/\{(\d+)\}/g, function (match, digits) {
          var token = codePrefix + '_' + codeTokens.length + '_';
          codeTokens.push({ token: token, index: Number(digits) });
          return token;
        });
        var highlightedCode = highlightCode(markedCode, clozeLang);
        var renderCodeClozeBlank = function (index) {
          var value = ui.values[index];
          var classes = ['code-blank'];
          if (value || solved) classes.push('is-filled');
          if (!solved && ui.active === index) classes.push('is-selected');
          if (checked) {
            if (solved) classes.push('is-correct');
            else classes.push(value && value.text === card.blanks[index] ? 'is-correct' : 'is-wrong');
          }
          var blankKind = verdictKind(classes);
          var rawLabel = solved
            ? String(card.blanks[index] == null ? '' : card.blanks[index])
            : value ? String(value.text) : '{' + index + '}';
          var label;
          if (solved) label = esc(card.blanks[index]);
          else if (value) label = esc(value.text);
          else label = '<span class="blank-empty">' + esc('{' + index + '}') + '</span>';
          var stateAttrs = '';
          if (blankKind) {
            var stateWord = blankKind === 'correct' ? 'Верно' : 'Неверно';
            stateAttrs = ' title="' + stateWord + '"' +
              ' aria-label="' + esc(rawLabel + ' — ' + stateWord.toLowerCase()) + '"';
          }
          return '<button type="button" class="' + classes.join(' ') + '"' +
            ' data-action="code-blank" data-value="' + index + '" data-key="code-blank-' + index + '"' +
            stateAttrs + (checked ? ' disabled' : '') + '>' + label + '</button>' +
            answerMark(blankKind);
        };
        codeTokens.forEach(function (entry) {
          highlightedCode = highlightedCode.split(entry.token).join(renderCodeClozeBlank(entry.index));
        });
        html += '<div class="code-block code-cloze-block" data-lang="' + esc(clozeLang) + '">' +
          '<div class="code-head"><span class="code-lang">' + esc(clozeLang) + '</span></div>' +
          '<pre class="code-cloze"><code>' + highlightedCode + '</code></pre></div>';
        html += '<div class="bank code-bank" role="group" aria-label="Банк фрагментов кода">';
        ui.bank.forEach(function (word) {
          var isUsed = clozeUsed[word.key];
          html += '<button type="button" class="chip code-chip' + (isUsed ? ' is-used' : '') + '"' +
            ' data-action="code-word" data-value="' + esc(word.key) + '" data-key="code-word-' + esc(word.key) + '"' +
            ' aria-pressed="' + (isUsed ? 'true' : 'false') + '"' +
            (checked || isUsed ? ' disabled' : '') + '>' + esc(word.text) + '</button>';
        });
        html += '</div>';
        break;

      case 'truefalse':
        html += '<div class="options options-row" role="group" aria-label="Верно или неверно">';
        [true, false].forEach(function (value) {
          var classes = ['option'];
          var pressed = solved ? card.answer === value : ui.selected === value;
          if (checked) {
            if (card.answer === value) classes.push('is-correct');
            else if (solved) classes.push('is-muted');
            else if (pressed) classes.push('is-wrong');
            else classes.push('is-muted');
          } else if (pressed) {
            classes.push('is-selected');
          }
          var tfKind = verdictKind(classes);
          html += '<button type="button" class="' + classes.join(' ') + '"' +
            ' data-action="truefalse" data-value="' + value + '" data-key="tf-' + value + '"' +
            ' aria-pressed="' + (pressed ? 'true' : 'false') + '"' + verdictTitle(tfKind) +
            (checked ? ' disabled' : '') + '>' + (value ? 'Верно' : 'Неверно') +
            answerMark(tfKind) + srVerdict(tfKind) + '</button>';
        });
        html += '</div>';
        break;

      default:
        html += '<p class="empty-note">Неизвестный тип карточки.</p>';
    }

    return html;
  }

  function evaluate(card, ui) {
    switch (card.type) {
      case 'choice4':
      case 'choice8':
        return !!Check.checkChoice(card.answer, ui.selected);
      case 'multi':
        return !!Check.checkMulti(card.answer, ui.selected);
      case 'cloze':
        return !!Check.checkCloze(card.blanks, ui.values.map(function (value) {
          return value ? value.text : '';
        }));
      case 'input':
        return !!Check.checkInput(ui.value, card.accept);
      case 'code_input':
        return !!Check.checkCodeInput(ui.value, card.accept);
      case 'match':
        var rights = (card.pairs || []).map(function (pair, index) {
          var key = ui.assignments[index];
          if (key === undefined) return '';
          if (typeof key === 'string' && key.charAt(0) === 'x') {
            return (card.extra || [])[Number(key.slice(1))] || '';
          }
          return card.pairs[Number(key)][1];
        });
        return !!Check.checkMatch(card.pairs, rights);
      case 'sort':
        var placements = (card.items || []).map(function (item, index) {
          return ui.placements[index];
        });
        return !!Check.checkSort(card.items, placements);
      case 'order':
        var current = ui.order.map(function (index) { return card.items[index]; });
        return !!Check.checkOrder(card.items, current);
      case 'code_build':
        var assembled = ui.assembled.map(function (tile) { return tile.text; });
        if (Check.checkOrder(card.answer || [], assembled)) return true;
        if (!Array.isArray(card.alt)) return false;
        for (var a = 0; a < card.alt.length; a++) {
          if (Check.checkOrder(card.alt[a], assembled)) return true;
        }
        return false;
      case 'code_cloze':
        return !!Check.checkCloze(card.blanks, ui.values.map(function (value) {
          return value ? value.text : '';
        }));
      case 'truefalse':
        return !!Check.checkTrueFalse(card.answer, ui.selected);
      default:
        return false;
    }
  }

  function reference(card) {
    var html = '';
    switch (card.type) {
      case 'choice4':
      case 'choice8':
        html = '<p class="reference-answer">' + format(card.options[card.answer]) + '</p>';
        break;
      case 'multi':
        html = '<ul class="reference-list">' +
          (card.answer || []).map(function (index) {
            return '<li>' + format(card.options[index]) + '</li>';
          }).join('') + '</ul>';
        break;
      case 'cloze':
        html = '<p class="reference-answer">' + renderWithPlaceholders(card.text, undefined, function (index) {
          var blankText = (card.blanks || [])[index];
          return '<strong>' + format(blankText == null ? '' : blankText) + '</strong>';
        }) + '</p>';
        break;
      case 'input':
        html = '<p class="reference-answer">' + (card.accept || []).map(function (value) {
          return format(value);
        }).join(' <span class="sep">/</span> ') + '</p>';
        break;
      case 'match':
        html = '<ul class="reference-list">' +
          (card.pairs || []).map(function (pair) {
            return '<li>' + format(pair[0]) + ' &rarr; ' + format(pair[1]) + '</li>';
          }).join('') + '</ul>';
        if (card.extra && card.extra.length) {
          html += '<p class="reference-note">Лишние справа: ' + card.extra.map(function (value) {
            return format(value);
          }).join('; ') + '</p>';
        }
        break;
      case 'sort':
        html = '<div class="reference-groups">';
        (card.groups || []).forEach(function (group, groupIndex) {
          html += '<div class="reference-group"><div class="reference-group-title">' + format(group) + '</div><ul class="reference-list">';
          (card.items || []).forEach(function (item) {
            if (item[1] === groupIndex) html += '<li>' + format(item[0]) + '</li>';
          });
          html += '</ul></div>';
        });
        html += '</div>';
        break;
      case 'order':
        html = '<ol class="reference-list">' + (card.items || []).map(function (item) {
          return '<li>' + format(item) + '</li>';
        }).join('') + '</ol>';
        break;
      case 'truefalse':
        html = '<p class="reference-answer">' + (card.answer ? 'Верно' : 'Неверно') + '</p>';
        break;
      case 'code_build':
        html = codeBlock((card.answer || []).join(''), card.language || 'text', true);
        break;
      case 'code_cloze':
        var filled = String(card.code || '').replace(/\{(\d+)\}/g, function (match, digits) {
          var index = Number(digits);
          var blanks = card.blanks || [];
          if (index < 0 || index >= blanks.length) return match;
          return String(blanks[index]);
        });
        html = codeBlock(filled, card.language || 'text', true);
        break;
      case 'code_input':
        html = '<p class="reference-answer">' + (card.accept || []).map(function (value) {
          return '<code class="inline-code">' + esc(value) + '</code>';
        }).join(' <span class="sep">/</span> ') + '</p>';
        break;
      default:
        html = '';
    }
    return html;
  }

  function handle(card, ui, action, value, rng) {
    var index;
    switch (action) {
      case 'select':
        ui.selected = Number(value);
        return true;
      case 'toggle':
        index = Number(value);
        var at = ui.selected.indexOf(index);
        if (at === -1) ui.selected.push(index);
        else ui.selected.splice(at, 1);
        return true;
      case 'blank':
      case 'code-blank':
        index = Number(value);
        if (ui.values[index]) {
          ui.values[index] = null;
          ui.active = index;
        } else {
          ui.active = ui.active === index ? null : index;
        }
        return true;
      case 'word':
      case 'code-word':
        if (ui.active === null) return false;
        var used = usedBankKeys(ui);
        if (used[value]) return false;
        var word = null;
        ui.bank.forEach(function (item) {
          if (item.key === value) word = item;
        });
        if (!word) return false;
        ui.values[ui.active] = { key: word.key, text: word.text };
        ui.active = null;
        return true;
      case 'match-left':
        index = Number(value);
        if (ui.assignments[index] !== undefined) {
          delete ui.assignments[index];
          ui.selectedLeft = index;
        } else {
          ui.selectedLeft = ui.selectedLeft === index ? null : index;
        }
        return true;
      case 'match-right':
        var rightKey = /^x/.test(value) ? value : Number(value);
        var owner = null;
        Object.keys(ui.assignments).forEach(function (leftKey) {
          if (ui.assignments[leftKey] === rightKey) owner = Number(leftKey);
        });
        if (owner !== null) {
          delete ui.assignments[owner];
          return true;
        }
        if (ui.selectedLeft === null) return false;
        delete ui.assignments[ui.selectedLeft];
        ui.assignments[ui.selectedLeft] = rightKey;
        ui.selectedLeft = null;
        return true;
      case 'sort-item':
        index = Number(value);
        if (ui.placements[index] !== undefined) {
          delete ui.placements[index];
          ui.selected = null;
        } else {
          ui.selected = ui.selected === index ? null : index;
        }
        return true;
      case 'sort-group':
        if (ui.selected === null) return false;
        ui.placements[ui.selected] = Number(value);
        ui.selected = null;
        return true;
      case 'sort-remove':
        delete ui.placements[Number(value)];
        return true;
      case 'move-up':
        index = Number(value);
        if (index <= 0) return false;
        var up = ui.order[index - 1];
        ui.order[index - 1] = ui.order[index];
        ui.order[index] = up;
        return true;
      case 'move-down':
        index = Number(value);
        if (index >= ui.order.length - 1) return false;
        var down = ui.order[index + 1];
        ui.order[index + 1] = ui.order[index];
        ui.order[index] = down;
        return true;
      case 'code-add':
        if (!Array.isArray(ui.bank) || !Array.isArray(ui.assembled)) return false;
        var tileIndex = -1;
        ui.bank.forEach(function (tile, at) {
          if (tile.key === value) tileIndex = at;
        });
        if (tileIndex === -1) return false;
        ui.assembled.push(ui.bank[tileIndex]);
        ui.bank.splice(tileIndex, 1);
        return true;
      case 'code-remove':
        if (!Array.isArray(ui.bank) || !Array.isArray(ui.assembled)) return false;
        index = Number(value);
        var validIndex = isFinite(index) && String(index) === String(value) &&
          index >= 0 && index < ui.assembled.length;
        if (!validIndex) {
          index = -1;
          ui.assembled.forEach(function (tile, at) {
            if (index === -1 && tile.key === value) index = at;
          });
        }
        if (index < 0 || index >= ui.assembled.length) return false;
        ui.bank.push(ui.assembled[index]);
        ui.assembled.splice(index, 1);
        return true;
      case 'truefalse':
        ui.selected = value === 'true';
        return true;
      default:
        return false;
    }
  }

  root.CardTypes = {
    format: format,
    codeBlock: codeBlock,
    esc: esc,
    shuffle: shuffle,
    prepare: prepare,
    render: render,
    isReady: isReady,
    evaluate: evaluate,
    reference: reference,
    handle: handle
  };
}(typeof self !== 'undefined' ? self : this));
