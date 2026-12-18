'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const CSS = fs.readFileSync(path.join(ROOT, 'app/style.css'), 'utf8');

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function ruleBody(selector) {
  const match = CSS.match(new RegExp(escapeRegExp(selector) + '\\s*\\{([^}]*)\\}'));
  assert.ok(match, 'CSS rule exists: ' + selector);
  return match[1];
}

function rootVariables() {
  const body = ruleBody(':root');
  const vars = {};
  body.replace(/(--[\w-]+)\s*:\s*([^;]+);/g, (_, name, value) => {
    vars[name] = value.trim();
    return _;
  });
  return vars;
}

const VARS = rootVariables();

function propertyColor(body, property) {
  const match = body.match(new RegExp('(?:^|;)\\s*' + property + '\\s*:\\s*([^;]+)'));
  assert.ok(match, 'CSS property ' + property);
  let value = match[1].trim();
  const varMatch = value.match(/var\((--[\w-]+)\)/);
  if (varMatch) value = VARS[varMatch[1]];
  assert.ok(/^#[0-9a-fA-F]{6}$/.test(value), 'resolved hex color: ' + value);
  return value;
}

function luminance(hex) {
  const channels = hex.slice(1).match(/../g).map((part) => parseInt(part, 16) / 255).map((value) => (
    value <= 0.03928 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4)
  ));
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrast(a, b) {
  const left = luminance(a);
  const right = luminance(b);
  return (Math.max(left, right) + 0.05) / (Math.min(left, right) + 0.05);
}

test('muted options and disabled primary buttons meet 4.5:1 contrast without opacity tricks', () => {
  const muted = ruleBody('.option.is-muted');
  assert.equal(/\bopacity\s*:/.test(muted), false);
  const mutedRatio = contrast(propertyColor(muted, 'color'), propertyColor(muted, 'background'));
  assert.ok(mutedRatio >= 4.5, 'muted contrast ' + mutedRatio.toFixed(2));

  const disabled = ruleBody('.button-primary:disabled');
  const disabledRatio = contrast(propertyColor(disabled, 'color'), propertyColor(disabled, 'background'));
  assert.ok(disabledRatio >= 4.5, 'disabled primary contrast ' + disabledRatio.toFixed(2));

  const usedPair = ruleBody('.pair-button.is-used:disabled');
  assert.equal(/\bopacity\s*:/.test(usedPair), false);
});

test('code blank controls meet the 44px target size while flowing inline in code', () => {
  const blank = ruleBody('.code-blank');
  const minHeight = Number(blank.match(/min-height\s*:\s*([\d.]+)px/)[1]);
  assert.ok(minHeight >= 44, 'code-blank min-height ' + minHeight);
  assert.match(blank, /display\s*:\s*inline-flex/);
  assert.match(blank, /vertical-align\s*:\s*middle/);
});

function parseVariables(body) {
  const vars = {};
  body.replace(/(--[\w-]+)\s*:\s*([^;]+);/g, (_, name, value) => {
    vars[name] = value.trim();
    return _;
  });
  return vars;
}

test('dark theme tokens match DESIGN and all text pairs meet 4.5:1 contrast', () => {
  const darkBody = ruleBody('[data-theme="dark"]');
  const dark = parseVariables(darkBody);
  assert.equal(dark['--bg'], '#121417');
  assert.equal(dark['--paper'], '#1b1f24');
  assert.equal(dark['--sunken'], '#242a31');
  assert.equal(dark['--text'], '#e6e6e6');
  assert.equal(dark['--text-2'], '#b8bdc4');
  assert.equal(dark['--border'], '#353c45');
  assert.equal(dark['--blue'], '#4cc2ff');
  assert.equal(dark['--green-tint'], '#1f4d1a');
  assert.equal(dark['--red-tint'], '#4a1f1f');
  assert.equal(dark['--code-bg'], '#161a1f');
  assert.match(darkBody, /color-scheme\s*:\s*dark/);

  const pairs = [
    ['--text', '--paper'], ['--text', '--sunken'],
    ['--text-2', '--paper'], ['--text-2', '--sunken'],
    ['--text-3', '--paper'], ['--text-3', '--sunken'],
    ['--green-dark', '--green-tint'], ['--red', '--red-tint'],
    ['--red', '--paper'], ['--amber', '--sunken'],
    ['--text', '--selected-bg']
  ];
  pairs.forEach(([fg, bg]) => {
    const ratio = contrast(dark[fg], dark[bg]);
    assert.ok(ratio >= 4.5, 'dark contrast ' + fg + ' on ' + bg + ': ' + ratio.toFixed(2));
  });

  const tokens = {
    'tok-key': '#c9a7ff',
    'tok-str': '#7fe0b0',
    'tok-com': '#9aa3ad',
    'tok-ann': '#f0b36a',
    'tok-num': '#8ab4ff',
    'tok-tag': '#7ad7cf'
  };
  Object.keys(tokens).forEach((name) => {
    const match = CSS.match(new RegExp('\\[data-theme="dark"\\] \\.' + name + '\\s*\\{\\s*color:\\s*(#[0-9a-fA-F]{6})'));
    assert.ok(match, 'dark token rule for ' + name);
    assert.equal(match[1].toLowerCase(), tokens[name]);
    const ratio = contrast(tokens[name], dark['--code-bg']);
    assert.ok(ratio >= 4.5, 'dark token contrast ' + name + ': ' + ratio.toFixed(2));
  });
});

test('fixed gear trigger is 48px, keyboard focusable and layered below dialogs', () => {
  const trigger = ruleBody('.settings-trigger');
  assert.match(trigger, /position\s*:\s*fixed/);
  assert.match(trigger, /width\s*:\s*48px/);
  assert.match(trigger, /height\s*:\s*48px/);
  assert.match(trigger, /min-height\s*:\s*48px/);
  assert.match(trigger, /border-radius\s*:\s*50%/);
  assert.match(trigger, /border\s*:\s*1\.5px\s+solid/);
  const triggerZ = Number(trigger.match(/z-index\s*:\s*(\d+)/)[1]);
  const overlay = ruleBody('.overlay');
  const overlayZ = Number(overlay.match(/z-index\s*:\s*(\d+)/)[1]);
  assert.ok(triggerZ < overlayZ, 'gear below modal overlay');
  assert.match(CSS, /button:focus-visible/);
  assert.match(CSS, /\[data-theme="dark"\]/);
});

function pixelValue(body, property) {
  const match = body.match(new RegExp(property + '\\s*:\\s*([\\d.]+)px'));
  assert.ok(match, 'pixel property ' + property);
  return Number(match[1]);
}

test('fixed settings trigger has a reserved gutter and never overlaps right-side content', () => {
  const appBody = ruleBody('.app');
  const maxWidthMatch = appBody.match(/max-width\s*:\s*var\(--page-max\)/);
  assert.ok(maxWidthMatch, 'app uses page max width token');
  const maxWidth = Number(VARS['--page-max'].replace('px', ''));
  const paddingMatch = appBody.match(/padding\s*:\s*([^;]+)/);
  assert.ok(paddingMatch);
  const paddingParts = paddingMatch[1].trim().split(/\s+/);
  const paddingRight = Number((paddingParts[1] || paddingParts[0]).replace('px', ''));
  assert.ok(paddingRight >= 72, 'reserved right gutter ' + paddingRight);

  const trigger = ruleBody('.settings-trigger');
  const triggerWidth = pixelValue(trigger, 'width');
  const triggerRight = pixelValue(trigger, 'right');
  [1000, 1280, 1440, 800, 667].forEach((viewport) => {
    const appWidth = Math.min(viewport, maxWidth);
    const appLeft = (viewport - appWidth) / 2;
    const contentRight = appLeft + appWidth - paddingRight;
    const triggerLeft = viewport - triggerRight - triggerWidth;
    assert.ok(contentRight <= triggerLeft,
      'no overlap at viewport ' + viewport + ': contentRight=' + contentRight + ' triggerLeft=' + triggerLeft);
  });
});

test('volume slider class, settings dialog max-width and copy button target size are defined', () => {
  assert.match(CSS, /\.volume-slider\s*\{[^}]*accent-color/);
  const baseDialog = ruleBody('.dialog');
  const settingsDialog = ruleBody('.dialog.dialog-settings');
  assert.equal(pixelValue(baseDialog, 'max-width'), 360);
  assert.equal(pixelValue(settingsDialog, 'max-width'), 560);
  assert.ok(CSS.lastIndexOf('.dialog.dialog-settings') > CSS.indexOf('\n.dialog {'),
    'settings dialog override comes after base dialog rule');
  const copyButton = ruleBody('.copy-button');
  assert.ok(pixelValue(copyButton, 'min-height') >= 44);
});


test('settings redesign CSS uses cards, switch, compact close and custom slider styles', () => {
  const card = ruleBody('.settings-card');
  assert.match(card, /background\s*:\s*var\(--sunken\)/);
  assert.match(card, /border\s*:\s*1px\s+solid\s+var\(--border\)/);
  assert.match(card, /border-radius\s*:\s*14px/);
  assert.match(card, /padding\s*:\s*18px/);

  const switchRule = ruleBody('.theme-switch');
  assert.match(switchRule, /width\s*:\s*52px/);
  assert.match(switchRule, /height\s*:\s*30px/);
  assert.match(switchRule, /border-radius\s*:\s*999px/);
  const knob = ruleBody('.theme-switch-knob');
  assert.match(knob, /width\s*:\s*22px/);
  assert.match(knob, /height\s*:\s*22px/);

  const close = ruleBody('.settings-close');
  assert.ok(pixelValue(close, 'width') >= 40);
  assert.ok(pixelValue(close, 'height') >= 40);
  assert.ok(pixelValue(close, 'min-height') >= 40);

  const settingsDialog = ruleBody('.dialog.dialog-settings');
  assert.ok(pixelValue(settingsDialog, 'padding') >= 24);

  assert.match(CSS, /\.settings-trigger svg\s*\{[^}]*display\s*:\s*block/);
  assert.match(CSS, /\.volume-slider::-webkit-slider-thumb/);
  assert.match(CSS, /\.volume-slider::-moz-range-thumb/);
});


test('picker dialogs are wider than base/settings dialogs with sticky header and scrolling list', () => {
  const baseDialog = ruleBody('.dialog');
  const settingsDialog = ruleBody('.dialog.dialog-settings');
  const picker = ruleBody('.dialog.dialog-picker');
  assert.equal(pixelValue(baseDialog, 'max-width'), 360);
  assert.equal(pixelValue(settingsDialog, 'max-width'), 560);
  const pickerWidth = pixelValue(picker, 'max-width');
  assert.ok(pickerWidth >= 760 && pickerWidth <= 800, 'picker width ' + pickerWidth);
  assert.match(picker, /max-height\s*:\s*calc\(100vh - 32px\)/);
  assert.match(picker, /display\s*:\s*flex/);
  assert.match(picker, /flex-direction\s*:\s*column/);
  assert.match(picker, /overflow\s*:\s*hidden/);
  assert.match(picker, /padding\s*:\s*0/);

  const header = ruleBody('.dialog-picker-header');
  assert.match(header, /position\s*:\s*sticky/);
  assert.match(header, /top\s*:\s*0/);
  assert.match(header, /flex\s*:\s*0 0 auto/);
  assert.match(header, /border-bottom\s*:\s*1px solid var\(--border\)/);

  const scroll = ruleBody('.dialog-picker .dialog-scroll');
  assert.match(scroll, /flex\s*:\s*1 1 auto/);
  assert.match(scroll, /min-height\s*:\s*0/);
  assert.match(scroll, /overflow-y\s*:\s*auto/);

  assert.match(CSS, /\.dialog-picker \.settings-row\s*\{[^}]*padding\s*:\s*12px 14px/);
});
