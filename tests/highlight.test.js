'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const H = require('../app/js/highlight.js');

function unescapeHtml(value) {
  return value
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

test('LANGUAGES lists the twelve supported languages', () => {
  assert.deepEqual(H.LANGUAGES.slice().sort(), [
    'bash', 'dockerfile', 'gitignore', 'html', 'http', 'java', 'json',
    'jsp', 'sql', 'text', 'xml', 'yaml'
  ].sort());
});

test('highlight escapes HTML and preserves whitespace and newlines exactly', () => {
  const source = '  <script>alert("x")</script>\n\tint a = 1;\n';
  const html = H.highlight(source, 'text');
  assert.equal(html.includes('<script>'), false);
  assert.ok(html.includes('&lt;script&gt;'));
  assert.equal(unescapeHtml(html), source);
  assert.ok(html.includes('\n'));

  const unknown = H.highlight('<img src=x onerror=alert(1)> & "q"', 'unknown-lang');
  assert.equal(unknown.includes('<img'), false);
  assert.ok(unknown.includes('&lt;img'));
  assert.equal(unescapeHtml(unknown), '<img src=x onerror=alert(1)> & "q"');
  assert.equal(unknown.includes('class="tok-'), false);
});

test('highlight tokenizes Java', () => {
  const code = 'public class A {\n  // note\n  @Override\n  String s = "x";\n  int n = 42;\n}';
  const html = H.highlight(code, 'java');
  assert.ok(html.includes('tok-key'));
  assert.ok(html.includes('tok-com'));
  assert.ok(html.includes('tok-ann'));
  assert.ok(html.includes('tok-str'));
  assert.ok(html.includes('tok-num'));
  assert.equal(unescapeHtml(html), code);
  assert.equal(html.includes('&lt;script'), false);
});

test('highlight tokenizes XML, HTML and JSP', () => {
  const xml = '<note id="1"><body>42</body></note>';
  ['xml', 'html'].forEach((lang) => {
    const html = H.highlight(xml, lang);
    assert.ok(html.includes('tok-tag'), lang);
    assert.ok(html.includes('tok-attr'), lang);
    assert.ok(html.includes('tok-str'), lang);
    assert.ok(html.includes('tok-num'), lang);
    assert.equal(unescapeHtml(html), xml);
  });
  const jsp = '<%@ page %><%-- comment --%><div class="x"><%= name %></div>';
  const jspHtml = H.highlight(jsp, 'jsp');
  assert.ok(jspHtml.includes('tok-com'));
  assert.ok(jspHtml.includes('tok-ann'));
  assert.ok(jspHtml.includes('tok-tag'));
  assert.equal(unescapeHtml(jspHtml), jsp);
});

test('highlight tokenizes SQL, YAML, JSON, bash, Dockerfile, HTTP and gitignore', () => {
  const sql = 'SELECT id FROM users WHERE n = 10 -- comment';
  const sqlHtml = H.highlight(sql, 'sql');
  assert.ok(sqlHtml.includes('tok-key'));
  assert.ok(sqlHtml.includes('tok-num'));
  assert.ok(sqlHtml.includes('tok-com'));
  assert.equal(unescapeHtml(sqlHtml), sql);

  const yaml = 'server:\n  port: 8080 # port\n  enabled: true';
  const yamlHtml = H.highlight(yaml, 'yaml');
  assert.ok(yamlHtml.includes('tok-keyname'));
  assert.ok(yamlHtml.includes('tok-com'));
  assert.ok(yamlHtml.includes('tok-key'));
  assert.ok(yamlHtml.includes('tok-num'));
  assert.equal(unescapeHtml(yamlHtml), yaml);

  const json = '{"name": "value", "n": 12, "ok": true}';
  const jsonHtml = H.highlight(json, 'json');
  assert.ok(jsonHtml.includes('tok-keyname'));
  assert.ok(jsonHtml.includes('tok-str'));
  assert.ok(jsonHtml.includes('tok-num'));
  assert.ok(jsonHtml.includes('tok-key'));
  assert.equal(unescapeHtml(jsonHtml), json);

  const bash = '# cleanup\ngit fetch --prune 42';
  const bashHtml = H.highlight(bash, 'bash');
  assert.ok(bashHtml.includes('tok-com'));
  assert.ok(bashHtml.includes('tok-cmd'));
  assert.ok(bashHtml.includes('tok-num'));
  assert.equal(unescapeHtml(bashHtml), bash);

  const docker = 'FROM java:17\nRUN echo "hi" # comment';
  const dockerHtml = H.highlight(docker, 'dockerfile');
  assert.ok(dockerHtml.includes('tok-cmd'));
  assert.ok(dockerHtml.includes('tok-str'));
  assert.ok(dockerHtml.includes('tok-com'));
  assert.ok(dockerHtml.includes('tok-num'));
  assert.equal(unescapeHtml(dockerHtml), docker);

  const http = 'GET /api/users HTTP/1.1\nHost: example.com';
  const httpHtml = H.highlight(http, 'http');
  assert.ok(httpHtml.includes('tok-key'));
  assert.ok(httpHtml.includes('tok-attr'));
  assert.ok(httpHtml.includes('tok-num'));
  assert.equal(unescapeHtml(httpHtml), http);

  const ignore = '# build output\nbuild/\n!keep.txt';
  const ignoreHtml = H.highlight(ignore, 'gitignore');
  assert.ok(ignoreHtml.includes('tok-com'));
  assert.equal(unescapeHtml(ignoreHtml), ignore);
});

test('highlight escapes dangerous characters inside highlighted tokens', () => {
  const code = 'String s = "<img src=x onerror=alert(1)>";';
  const html = H.highlight(code, 'java');
  assert.equal(html.includes('<img'), false);
  assert.ok(html.includes('&lt;img'));
  assert.equal(unescapeHtml(html), code);
});
