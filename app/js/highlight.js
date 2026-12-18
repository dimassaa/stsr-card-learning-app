/* Lightweight syntax highlighter used by the app and Node tests.
 * UMD classic script; returns escaped HTML with <span class="tok-...">.
 * Every character of the input is emitted exactly once (escaped), so
 * whitespace and newlines are preserved and no input HTML can execute.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CodeHighlight = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var LANGUAGES = [
    'java', 'xml', 'html', 'jsp', 'sql', 'yaml', 'json',
    'bash', 'dockerfile', 'http', 'gitignore', 'text'
  ];

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function rule(cls, source, flags) {
    return { cls: cls, re: new RegExp(source, (flags || '') + 'y') };
  }

  var JAVA_KEYWORDS = 'abstract|assert|boolean|break|byte|case|catch|char|class|const|continue|' +
    'default|do|double|else|enum|extends|final|finally|float|for|goto|if|implements|import|' +
    'instanceof|int|interface|long|native|new|package|private|protected|public|return|short|' +
    'static|strictfp|super|switch|synchronized|this|throw|throws|transient|try|void|volatile|' +
    'while|true|false|null|var|record|sealed|permits|yield';

  var SQL_KEYWORDS = 'SELECT|FROM|WHERE|INSERT|INTO|VALUES|UPDATE|SET|DELETE|CREATE|TABLE|ALTER|' +
    'DROP|JOIN|LEFT|RIGHT|INNER|OUTER|ON|AS|AND|OR|NOT|NULL|PRIMARY|KEY|FOREIGN|REFERENCES|' +
    'INDEX|ORDER|BY|GROUP|HAVING|LIMIT|OFFSET|DISTINCT|UNION|ALL|CHECK|DEFAULT|CONSTRAINT|' +
    'UNIQUE|INT|INTEGER|VARCHAR|TEXT|DATE|TIMESTAMP|BOOLEAN|AUTO_INCREMENT|IF|EXISTS|IN|IS|' +
    'LIKE|BETWEEN|CASE|WHEN|THEN|ELSE|END|BEGIN|COMMIT|ROLLBACK';

  var BASH_COMMANDS = 'git|cd|ls|cp|mv|rm|mkdir|touch|echo|cat|grep|sed|awk|find|curl|wget|' +
    'docker|kubectl|mvn|javac|java|npm|node|sudo|chmod|chown|tar|zip|unzip|ssh|scp|make|' +
    'export|if|then|else|fi|for|in|do|done|while|case|esac|function|return|set|source|' +
    'apt|apt-get|yum|systemctl|ps|kill|sleep|test';

  var DOCKER_INSTRUCTIONS = 'FROM|RUN|CMD|LABEL|EXPOSE|ENV|ADD|COPY|ENTRYPOINT|VOLUME|USER|' +
    'WORKDIR|ARG|ONBUILD|STOPSIGNAL|HEALTHCHECK|SHELL|MAINTAINER';

  var STRING_RULE = '"(?:\\\\.|[^"\\\\])*"|\'(?:\\\\.|[^\'\\\\])*\'';

  function markupRules(includeJsp) {
    var rules = [];
    if (includeJsp) {
      rules.push(rule('com', '<%--[\\s\\S]*?--%>'));
      rules.push(rule('ann', '<%[\\s\\S]*?%>'));
    }
    rules.push(rule('com', '<!--[\\s\\S]*?-->'));
    rules.push(rule('tag', '<[!?/]?[A-Za-z_][\\w:.-]*'));
    rules.push(rule('attr', '[A-Za-z_:][\\w:.-]*(?=\\s*=)'));
    rules.push(rule('str', STRING_RULE));
    rules.push(rule('num', '\\b\\d+(?:\\.\\d+)?\\b'));
    return rules;
  }

  var RULES = {
    java: [
      rule('com', '\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/'),
      rule('str', '"""[\\s\\S]*?"""|"(?:\\\\.|[^"\\\\\\n])*"|\'(?:\\\\.|[^\'\\\\\\n])*\''),
      rule('ann', '@[A-Za-z_$][\\w$.]*'),
      rule('key', '\\b(?:' + JAVA_KEYWORDS + ')\\b'),
      rule('num', '\\b(?:0[xX][0-9a-fA-F]+|\\d+(?:\\.\\d+)?[fFdDlL]?)\\b')
    ],
    xml: markupRules(false),
    html: markupRules(false),
    jsp: markupRules(true),
    sql: [
      rule('com', '--[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/'),
      rule('str', '\'(?:\'\'|[^\'])*\'|"(?:""|[^"])*"'),
      rule('key', '\\b(?:' + SQL_KEYWORDS + ')\\b', 'i'),
      rule('num', '\\b\\d+(?:\\.\\d+)?\\b')
    ],
    yaml: [
      rule('com', '#[^\\n]*'),
      rule('str', '"(?:\\\\.|[^"\\\\\\n])*"|\'(?:[^\'\\n]|\'\')*\''),
      rule('keyname', '[A-Za-z_][\\w.-]*(?=\\s*:)'),
      rule('key', '\\b(?:true|false|null|yes|no|on|off)\\b', 'i'),
      rule('num', '\\b-?\\d+(?:\\.\\d+)?\\b')
    ],
    json: [
      rule('keyname', '"(?:\\\\.|[^"\\\\])*"(?=\\s*:)'),
      rule('str', '"(?:\\\\.|[^"\\\\])*"'),
      rule('key', '\\b(?:true|false|null)\\b'),
      rule('num', '-?\\b\\d+(?:\\.\\d+)?(?:[eE][+-]?\\d+)?\\b')
    ],
    bash: [
      rule('com', '#[^\\n]*'),
      rule('str', STRING_RULE),
      rule('cmd', '\\b(?:' + BASH_COMMANDS + ')\\b'),
      rule('num', '\\b\\d+\\b')
    ],
    dockerfile: [
      rule('com', '#[^\\n]*'),
      rule('str', STRING_RULE),
      rule('cmd', '\\b(?:' + DOCKER_INSTRUCTIONS + ')\\b', 'i'),
      rule('num', '\\b\\d+(?:\\.\\d+)?\\b')
    ],
    http: [
      rule('com', '#[^\\n]*'),
      rule('key', '\\b(?:GET|POST|PUT|DELETE|PATCH|HEAD|OPTIONS)\\b'),
      rule('attr', '[A-Za-z][A-Za-z0-9-]*(?=\\s*:)'),
      rule('str', STRING_RULE),
      rule('num', '\\bHTTP\\/\\d(?:\\.\\d)?\\b|\\b\\d+(?:\\.\\d+)?\\b')
    ],
    gitignore: [
      rule('com', '#[^\\n]*')
    ],
    text: []
  };

  function resolveLanguage(language) {
    var lang = String(language == null ? '' : language).trim().toLowerCase();
    if (Object.prototype.hasOwnProperty.call(RULES, lang)) return lang;
    return 'text';
  }

  function highlight(code, language) {
    var source = String(code == null ? '' : code);
    var lang = resolveLanguage(language);
    var rules = RULES[lang];
    if (!rules.length) return esc(source);

    var out = '';
    var plain = '';
    var i = 0;

    function flushPlain() {
      if (plain) {
        out += esc(plain);
        plain = '';
      }
    }

    while (i < source.length) {
      var matched = false;
      for (var r = 0; r < rules.length; r++) {
        var ruleItem = rules[r];
        ruleItem.re.lastIndex = i;
        var match = ruleItem.re.exec(source);
        if (match && match[0].length > 0) {
          flushPlain();
          out += '<span class="tok-' + ruleItem.cls + '">' + esc(match[0]) + '</span>';
          i += match[0].length;
          matched = true;
          break;
        }
      }
      if (!matched) {
        plain += source.charAt(i);
        i++;
      }
    }
    flushPlain();
    return out;
  }

  return {
    LANGUAGES: LANGUAGES,
    highlight: highlight,
    escape: esc
  };
}));
