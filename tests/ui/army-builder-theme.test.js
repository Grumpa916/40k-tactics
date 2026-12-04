import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (path) => fs.readFileSync(new URL('../../' + path, import.meta.url), 'utf8');

function contrast(hexA, hexB) {
  const lum = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    const channel = (c) => {
      const value = c / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
  };
  const [hi, lo] = [lum(hexA), lum(hexB)].sort((a, b) => b - a);
  return (hi + 0.05) / (lo + 0.05);
}

test('Army Builder exposes Classic and Custodes theme hooks with readable contrast', () => {
  const css = read('src/ui/styles/army-builder.css');
  const theme = read('src/ui/styles/custodes-theme.css');
  assert.match(css, /--ab-primary-bg:#c8e99c/);
  assert.match(css, /--ab-text:#e9eee7/);
  assert.match(css, /--ab-panel:#1a2b33/);
  assert.match(theme, /\.battle-shell\[data-app-theme="custodes"\] \.army-builder/);
  assert.match(theme, /--ab-primary-bg:#64212a/);
  assert.match(theme, /--ab-primary-text:#fff1d8/);
  assert.match(theme, /--ab-selected-bg:#f2d99c/);
  assert.match(theme, /--ab-text:#f8f0de/);
  assert.match(theme, /--ab-focus:#f5dda3/);
  assert.match(theme, /--ab-error-bg:#3c141c/);
  assert.match(theme, /--ab-error-text:#ffe9e9/);
  const pairs = [
    ['#e9eee7', '#1a2b33'],
    ['#172119', '#c8e99c'],
    ['#f8f0de', '#1c1a1a'],
    ['#fff1d8', '#64212a'],
    ['#2d2017', '#f2d99c'],
    ['#ffe9e9', '#3c141c'],
    ['#ffe7b8', '#3a2d14'],
    ['#d5c3a5', '#1c1a1a'],
    ['#ffb4b4', '#1c1a1a'],
    ['#f5dda3', '#1c1a1a']
  ];
  for (const [ink, surface] of pairs) assert.ok(contrast(ink, surface) >= 4.5, `${ink} on ${surface}`);
});

test('landscape panes, portrait stacking, choice chips, and 44px hit targets are styled', () => {
  const css = read('src/ui/styles/army-builder.css');
  const battle = read('battle.html');
  assert.match(css, /@media \(max-width:900px\), \(orientation:portrait\)/);
  assert.match(css, /max-height:calc\(100dvh - var\(--ab-pane-offset\)\)/);
  assert.match(css, /position:sticky/);
  assert.match(css, /\.ab-validation--ok/);
  assert.match(css, /\.ab-validation--error/);
  assert.match(css, /\.ab-validation--warn/);
  assert.match(css, /\.ab-choice-table td\[data-stat\]/);
  assert.match(css, /flex-wrap:wrap/);
  assert.match(css, /\.ab-detachment-select[\s\S]*min-height:44px/);
  assert.match(css, /\.ab-telemon-combo__heading input[\s\S]*min-height:44px/);
  assert.match(css, /var\(--ab-accent\)/);
  assert.doesNotMatch(css, /#73b9df|#86caeb|#77c7ec/);
  assert.doesNotMatch(battle, /#73b9df|#86caeb/);
});

test('Select Armies is the quieter exit and My lists stays the in-builder back control', () => {
  const view = read('src/ui/battle-shell-view.js');
  const builder = read('src/ui/army-builder-view.js');
  assert.match(view, /class="ab-setup-exit"/);
  assert.match(view, />Select Armies</);
  assert.doesNotMatch(view, /← Back to Select Armies/);
  assert.match(builder, /← My lists/);
});
