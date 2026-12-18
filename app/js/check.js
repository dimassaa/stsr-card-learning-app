/* Answer checking shared by the app and Node tests.
 * UMD; no dependency on the DOM or on the clock.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.Check = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function normalizeText(value) {
    return String(value == null ? '' : value)
      .toLowerCase()
      .replace(/ё/g, 'е')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function compact(value) {
    return String(value == null ? '' : value)
      .toLowerCase()
      .replace(/ё/g, 'е')
      .replace(/[^\p{L}\p{N}]+/gu, '');
  }

  function letterCount(value) {
    var matches = String(value).match(/\p{L}/gu);
    return matches ? matches.length : 0;
  }

  function levenshtein(a, b) {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    var previous = [];
    var current = [];
    var i;
    var j;
    for (j = 0; j <= b.length; j++) previous[j] = j;
    for (i = 1; i <= a.length; i++) {
      current[0] = i;
      for (j = 1; j <= b.length; j++) {
        var cost = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1;
        current[j] = Math.min(
          previous[j] + 1,
          current[j - 1] + 1,
          previous[j - 1] + cost
        );
      }
      var swap = previous;
      previous = current;
      current = swap;
    }
    return previous[b.length];
  }

  function allowedTypos(letters) {
    if (letters >= 10) return 2;
    if (letters >= 5) return 1;
    return 0;
  }

  function checkInput(value, accept) {
    var variants = Array.isArray(accept) ? accept : [accept];
    var given = normalizeText(value);
    if (!given) return false;
    var givenFlat = compact(given);
    var hasDigit = /\d/.test(given);

    for (var i = 0; i < variants.length; i++) {
      var target = normalizeText(variants[i]);
      if (!target) continue;
      if (given === target) return true;
      var targetFlat = compact(target);
      if (givenFlat === targetFlat) return true;
      if (hasDigit || /\d/.test(target)) continue;
      var allowed = allowedTypos(letterCount(targetFlat));
      if (!allowed) continue;
      if (Math.abs(givenFlat.length - targetFlat.length) > allowed) continue;
      if (levenshtein(givenFlat, targetFlat) <= allowed) return true;
    }
    return false;
  }

  /* Code answers are stricter than natural-language input: guaranteed
   * normalization only, no typo tolerance and no case folding. Edges are
   * trimmed, whitespace runs collapse to one space, and a matching pair of
   * outer backtick runs (for example `@Override` or ```@Override```) is
   * removed. Comparison is then exact and case-sensitive. */
  function normalizeCodeInput(value) {
    var text = String(value == null ? '' : value).trim();
    var leading = (text.match(/^`+/) || [''])[0];
    var trailing = (text.match(/`+$/) || [''])[0];
    if (leading && leading === trailing) {
      text = text.slice(leading.length, text.length - trailing.length);
    }
    return text.replace(/\s+/g, ' ').trim();
  }

  function checkCodeInput(value, accept) {
    var variants = Array.isArray(accept) ? accept : [accept];
    var given = normalizeCodeInput(value);
    if (!given) return false;
    for (var i = 0; i < variants.length; i++) {
      var target = normalizeCodeInput(variants[i]);
      if (!target) continue;
      if (given === target) return true;
    }
    return false;
  }

  function sameSet(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b)) return false;
    if (a.length !== b.length) return false;
    var left = a.map(function (v) { return String(v); }).sort();
    var right = b.map(function (v) { return String(v); }).sort();
    for (var i = 0; i < left.length; i++) {
      if (left[i] !== right[i]) return false;
    }
    return true;
  }

  function checkChoice(answer, chosen) {
    return typeof answer === 'number' && answer === chosen;
  }

  function checkMulti(answer, chosen) {
    return sameSet(answer || [], chosen || []);
  }

  function checkCloze(blanks, values) {
    if (!Array.isArray(blanks) || !Array.isArray(values)) return false;
    if (blanks.length !== values.length) return false;
    for (var i = 0; i < blanks.length; i++) {
      if (String(values[i] == null ? '' : values[i]) !== String(blanks[i])) return false;
    }
    return true;
  }

  function checkMatch(pairs, selectedRights) {
    if (!Array.isArray(pairs) || !Array.isArray(selectedRights)) return false;
    if (pairs.length !== selectedRights.length) return false;
    for (var i = 0; i < pairs.length; i++) {
      if (String(selectedRights[i]) !== String(pairs[i][1])) return false;
    }
    return true;
  }

  function checkSort(items, placements) {
    if (!Array.isArray(items) || !Array.isArray(placements)) return false;
    if (items.length !== placements.length) return false;
    for (var i = 0; i < items.length; i++) {
      if (Number(placements[i]) !== Number(items[i][1])) return false;
    }
    return true;
  }

  function checkOrder(items, current) {
    if (!Array.isArray(items) || !Array.isArray(current)) return false;
    if (items.length !== current.length) return false;
    for (var i = 0; i < items.length; i++) {
      if (String(items[i]) !== String(current[i])) return false;
    }
    return true;
  }

  function checkTrueFalse(answer, chosen) {
    return typeof answer === 'boolean' && answer === chosen;
  }

  return {
    normalizeText: normalizeText,
    compact: compact,
    letterCount: letterCount,
    levenshtein: levenshtein,
    allowedTypos: allowedTypos,
    checkInput: checkInput,
    normalizeCodeInput: normalizeCodeInput,
    checkCodeInput: checkCodeInput,
    sameSet: sameSet,
    checkChoice: checkChoice,
    checkMulti: checkMulti,
    checkCloze: checkCloze,
    checkMatch: checkMatch,
    checkSort: checkSort,
    checkOrder: checkOrder,
    checkTrueFalse: checkTrueFalse
  };
}));
