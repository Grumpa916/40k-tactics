import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { plainAuthMessage } from '../../src/ui/supabase-auth-panel.js';
import { phaseLabel } from '../../src/ui/battle-shell-scoreboard.js';
import { setupTabLabel } from '../../src/ui/setup-navigation-labels.js';

const html = readFileSync(new URL('../../battle.html', import.meta.url), 'utf8');
const view = readFileSync(new URL('../../src/ui/battle-shell-view.js', import.meta.url), 'utf8');
const header = readFileSync(new URL('../../src/ui/battle-shell-phase-header.js', import.meta.url), 'utf8');

test('setup continue footer is a full-width bar and the label is not capped at 190px', () => {
  assert.equal(html.match(/\.battle-shell__setup-bottom-nav \{[^}]*position:/g).length, 1);
  assert.match(html, /\.battle-shell__setup-bottom-nav \{[^}]*position:static/);
  assert.match(html, /\.battle-shell__setup-bottom-nav \{[^}]*width:100%/);
  assert.doesNotMatch(html, /\.battle-shell__setup-bottom-nav \{[^}]*left:50%/);
  assert.doesNotMatch(html, /\.battle-shell__setup-bottom-nav \{[^}]*transform:translateX/);
  assert.match(view, /min-height:48px/);
  assert.doesNotMatch(view, /max-width:190px/);
  assert.match(html, /\.battle-shell__setup-bottom-nav button \{[^}]*min-height:48px/);
});

test('classic score chips and sign-in controls are at least 44px with 16px type', () => {
  assert.match(html, /\.battle-shell:not\(\.is-tabletop-experiment\) \.battle-shell__summary-value,\s*\.battle-shell:not\(\.is-tabletop-experiment\) \.battle-shell__summary-time \{[^}]*min-height:44px[^}]*font-size:16px/);
  assert.match(html, /#battle-save-name, #battle-saved-select \{[^}]*min-height:44px[^}]*font-size:16px/);
  assert.match(html, /\.supabase-auth button, \.battle-persistence button \{[^}]*min-height:44px[^}]*font-size:16px/);
  assert.match(html, /#64212a/);
  assert.match(html, /#e0b673/);
});

test('setup screen uses one Account & Saves label and hides the view note', () => {
  assert.equal(phaseLabel('setup'), 'Account & Saves');
  assert.equal(setupTabLabel('saves'), 'Account & Saves');
  assert.equal(setupTabLabel('army-selection'), 'Step 1 · Select Armies');
  assert.match(view, /<h2>Account &amp; Saves<\/h2>/);
  assert.doesNotMatch(view, /Account &amp; Cloud Saves|Setup &amp; Saves/);
  assert.match(view, /viewedPhase === "setup" \? "" : '<p class="battle-shell__view-note">/);
  assert.match(header, /label: "Account & Saves"/);
  assert.match(header, /'<strong>' \+ phase\.label \+ '<\/strong><\/button>/);
  assert.doesNotMatch(header, /phase\.id === "setup" \? "Account & Saves"/);
  assert.doesNotMatch(header, /Setup & Saves|Pre-game & cloud saves/);
});

test('raw auth session errors are shown in plain language', () => {
  assert.equal(plainAuthMessage({message: 'Auth session missing!'}), 'Sign in to enable cloud saves.');
  assert.match(plainAuthMessage({message: 'Invalid login credentials'}), /not recognized/);
  assert.equal(plainAuthMessage({message: 'Something else went wrong.'}), 'Something else went wrong.');
});
