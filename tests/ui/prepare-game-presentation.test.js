import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createEventPreparationScreen } from '../../src/ui/event-preparation-screen.js';
import { createGameSession } from '../../src/application/game-session.js';
import { createGameState } from '../../src/state/game-state.js';
import { registerCoreCommandHandlers } from '../../src/engine/register-core-commands.js';
import { clearCommandHandlers } from '../../src/engine/command-engine.js';
import { preparationIssues } from '../../src/rules/event-preparation.js';
import { renderShell } from '../../src/ui/battle-shell-view.js';
import { renderShellHeader } from '../../src/ui/battle-shell-phase-header.js';

clearCommandHandlers();
registerCoreCommandHandlers();

function element() {
  const listeners = new Map();
  const fields = new Map();
  return {
    innerHTML: '',
    fields,
    contains: () => true,
    replaceChildren() { this.innerHTML = ''; },
    addEventListener(kind, fn) {
      if (!listeners.has(kind)) listeners.set(kind, new Set());
      listeners.get(kind).add(fn);
    },
    removeEventListener() {},
    querySelector(selector) { return fields.get(selector) ?? null; },
    querySelectorAll() { return []; },
    click(attrs) {
      const target = {
        disabled: attrs.disabled === true,
        hasAttribute: key => key === 'disabled' ? attrs.disabled === true : Object.hasOwn(attrs, key),
        getAttribute: key => attrs[key] ?? null,
        closest(selector) {
          return selector === 'button' || Object.keys(attrs).some(key => selector === '[' + key + ']') ? this : null;
        }
      };
      for (const fn of [...(listeners.get('click') ?? [])]) fn({ target });
    }
  };
}

function sessionFor(missionSetup) {
  return createGameSession(createGameState({
    battle: { id: 'test', status: 'setup', round: 0 },
    battleSetup: { battleSize: 'strike_force' },
    battlefieldMap: { missionSetup },
    players: [{ id: 'p1', name: 'Mine' }, { id: 'p2', name: 'Other' }],
    units: [
      { id: 'a', name: 'A', ownerId: 'p1', status: 'reserves', points: 100 },
      { id: 'b', name: 'B', ownerId: 'p2', status: 'reserves', points: 100 }
    ]
  }));
}

const css = name => fs.readFileSync(new URL('../../src/ui/styles/' + name, import.meta.url), 'utf8');

test('mission setup asks for a mission and layout instead of a completed-sounding bullet', () => {
  const empty = preparationIssues(sessionFor({}).getState(), 'mission');
  assert.ok(empty.includes('Select a mission and a battlefield layout'));
  assert.equal(empty.includes('Mission selected'), false);
  assert.equal(empty.some(item => item.startsWith('Confirm both Force Dispositions')), false);
  const ready = preparationIssues(sessionFor({
    myDisposition: 'Take and Hold',
    opponentDisposition: 'Take and Hold',
    layout: 'A'
  }).getState(), 'mission');
  assert.equal(ready.includes('Select a mission and a battlefield layout'), false);
});

test('View terrain sits below the layout diagrams and stays disabled until a layout is chosen', () => {
  const waiting = element();
  const waitingChild = element();
  waiting.fields.set('[data-prep-child]', waitingChild);
  const waitingScreen = createEventPreparationScreen(waiting, { session: sessionFor({}) });
  assert.match(waiting.innerHTML, /Still to do/);
  assert.match(waiting.innerHTML, /Select a mission and a battlefield layout/);
  assert.doesNotMatch(waiting.innerHTML, /Mission selected/);
  assert.match(waitingChild.innerHTML, /data-prep-terrain-reference disabled/);
  const actionsAt = waitingChild.innerHTML.indexOf('live-preparation__actions');
  const promptAt = waitingChild.innerHTML.indexOf('Choose both dispositions');
  assert.ok(promptAt >= 0 && actionsAt > promptAt);

  const chosen = element();
  const chosenChild = element();
  chosen.fields.set('[data-prep-child]', chosenChild);
  const chosenScreen = createEventPreparationScreen(chosen, {
    session: sessionFor({ myDisposition: 'Take and Hold', opponentDisposition: 'Take and Hold', layout: 'A' })
  });
  const html = chosenChild.innerHTML;
  const diagrams = html.indexOf('event-companion-layout-diagrams');
  const actions = html.indexOf('live-preparation__actions');
  const terrain = html.indexOf('data-prep-terrain-reference');
  const next = html.indexOf('data-prep-next');
  assert.ok(diagrams >= 0 && actions > diagrams, 'action row follows the layout diagrams');
  assert.ok(terrain > diagrams && next > terrain, 'View terrain comes before Continue');
  assert.doesNotMatch(html.slice(terrain, next), /disabled/);
  assert.doesNotMatch(html, /— Selected/);
  assert.match(html, /data-event-companion-layout="A"[^>]*aria-pressed="true"/);
  waiting.click({ 'data-prep-terrain-reference': '', disabled: true });
  assert.doesNotMatch(waiting.innerHTML, /role="dialog"/);
  chosenScreen.destroy();
  waitingScreen.destroy();
});

test('setup tabs hide the live phase row and live phases still list Command and Movement', () => {
  const setup = { innerHTML: '' };
  renderShell(setup, {
    phase: 'setup',
    activePlayer: 'p1',
    players: [{ id: 'p1', name: 'You' }, { id: 'p2', name: 'Opponent' }],
    battle: { status: 'setup', round: 0, activePlayerId: 'p1' },
    units: [],
    preparation: { mode: 'combined' }
  }, 'setup', null, true, { layoutMode: 'tabletop', setupWorkspaceTab: 'pre-game' });
  assert.doesNotMatch(setup.innerHTML, /class="battle-shell__phases"/);
  assert.doesNotMatch(setup.innerHTML, /data-battle-phase-button="command"/);
  assert.match(setup.innerHTML, /Step 2 · Prepare Game/);

  const live = renderShellHeader({ battle: { status: 'active' } }, {
    viewedPhase: 'movement',
    layoutMode: 'classic',
    missionReviewOpen: false,
    appTheme: 'classic',
    statusSummary: '',
    tabletopExperiment: false
  });
  assert.match(live, /class="battle-shell__phases"/);
  assert.match(live, /data-battle-phase-button="command"/);
  assert.match(live, /data-battle-phase-button="movement"/);
  assert.match(live, /battle-phase is-active/);
  const tabletop = renderShellHeader({ battle: { status: 'active' } }, {
    viewedPhase: 'movement',
    layoutMode: 'tabletop',
    missionReviewOpen: false,
    appTheme: 'custodes',
    statusSummary: '<section data-battle-status-summary></section>',
    tabletopExperiment: true
  });
  assert.match(tabletop, /battle-shell__tabletop-header/);
  assert.match(tabletop, /data-battle-status-summary/);
});

test('Prepare Game controls meet the touch size and narrow maps stack', () => {
  const actions = css('deploy-begin.css');
  const layouts = css('prototype-workspace.css');
  const custodes = css('custodes-theme.css');
  const battle = fs.readFileSync(new URL('../../battle.html', import.meta.url), 'utf8');
  assert.match(actions, /\.live-preparation__actions button \{[^}]*min-height:48px/);
  assert.match(actions, /\.live-preparation__actions \[data-prep-next\]:not\(:disabled\) \{[^}]*background:#c4e99b/);
  assert.match(actions, /\.live-preparation__missing/);
  assert.match(actions, /\.deploy-reference-overlay > section > header button,\s*\.terrain-focus-controls button \{[^}]*min-height:44px/);
  assert.match(actions, /\.terrain-focus-controls button \{[^}]*min-height:44px/);
  assert.match(actions, /flex-direction:column/);
  assert.match(layouts, /\.event-companion-layout-select \{[^}]*min-height:48px/);
  assert.match(layouts, /\.event-companion-layout-select\[aria-pressed="true"\]/);
  const narrow = layouts.slice(layouts.lastIndexOf('@media (max-width:759px)'));
  assert.match(narrow, /grid-template-columns:minmax\(0,1fr\) !important/);
  assert.match(custodes, /\.event-companion-layout-select\[aria-pressed="true"\]/);
  assert.match(custodes, /--custodes-gold/);
  assert.match(custodes, /\.event-companion-mission-setup/);
  assert.match(battle, /\.battlefield-map-section__heading button \{[^}]*min-height:44px/);
  assert.match(battle, /\.battle-shell:has\(\.battle-shell__setup-tabs\) \{ padding-bottom: max\(16px/);
  assert.match(battle, /\.battle-shell:has\(\.battle-shell__setup-tabs\) > \.battle-shell__phases \{ display: none; \}/);
});
