import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (path) => fs.readFileSync(new URL("../../" + path, import.meta.url), "utf8");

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

test("Select Armies uses Army Builder tokens, dark fields, and 44px controls", () => {
  const css = read("src/ui/styles/army-selection.css");
  const theme = read("src/ui/styles/custodes-theme.css");
  const battle = read("battle.html");
  const prototype = read("src/ui/styles/prototype-workspace.css");
  const panel = read("src/ui/army-selection-panel.js");
  assert.match(battle, /army-selection\.css/);
  assert.match(css, /--as-primary-bg:#c8e99c/);
  assert.match(css, /--as-text:#e9eee7/);
  assert.match(css, /--as-panel:#1a2b33/);
  assert.match(css, /color-scheme:\s*dark/);
  assert.match(css, /@media \(max-width:900px\), \(orientation:portrait\)/);
  assert.match(css, /\.army-selection summary[\s\S]*min-height:44px/);
  assert.match(css, /\.army-selection summary[\s\S]*font-size:16px/);
  assert.match(css, /\.army-selection-card__file[\s\S]*min-height:44px/);
  assert.match(css, /\.army-selection select,\s*\.army-selection input,\s*\.army-selection textarea[\s\S]*font-size:16px/);
  assert.match(theme, /\.battle-shell\[data-app-theme="custodes"\] \.army-selection/);
  assert.match(theme, /--as-primary-bg:#64212a/);
  assert.match(theme, /--as-primary-text:#fff1d8/);
  assert.match(theme, /--as-text:#f8f0de/);
  assert.match(theme, /--as-panel:#1c1a1a/);
  assert.doesNotMatch(panel, /<style>/);
  assert.doesNotMatch(battle, /\.army-selection \{[^}]*#f8fafc/);
  assert.doesNotMatch(battle, /max-width:\s*760px[\s\S]{0,80}\.army-selection__sides/);
  assert.doesNotMatch(prototype, /army-selection[\s\S]{0,120}#101820 !important/);
  const pairs = [
    ["#e9eee7", "#1a2b33"],
    ["#d5e4e6", "#132127"],
    ["#d5e4e6", "#1a2b33"],
    ["#172119", "#c8e99c"],
    ["#ffe7b8", "#3a3018"],
    ["#ffd6d6", "#3a1e24"],
    ["#d7f5c4", "#163024"],
    ["#2a1014", "#e08a8a"],
    ["#f8f0de", "#1c1a1a"],
    ["#d5c3a5", "#1c1a1a"],
    ["#d5c3a5", "#251e1d"],
    ["#fff1d8", "#64212a"],
    ["#ffe7b8", "#3a2d14"],
    ["#ffe4e4", "#4a2228"],
    ["#e7f6d8", "#243028"]
  ];
  for (const [ink, surface] of pairs) assert.ok(contrast(ink, surface) >= 4.5, ink + " on " + surface + " = " + contrast(ink, surface).toFixed(2));
});
