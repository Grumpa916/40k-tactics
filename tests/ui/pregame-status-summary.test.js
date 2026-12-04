import test from 'node:test';
import assert from 'node:assert/strict';
import { renderShell } from '../../src/ui/battle-shell-view.js';
import { showsPersistentStatusSummary } from '../../src/ui/battle-shell-phase-header.js';

const SETUP_TABS = ['saves', 'army-builder', 'army-selection', 'pre-game'];
const LIVE_PHASES = ['command', 'movement', 'shooting', 'charge', 'fight', 'end_turn', 'review'];
const PREGAME_PHASES = ['setup', 'deployment'];

function stateFor(phase, status = phase === 'setup' || phase === 'deployment' ? phase : 'active') {
  return {
    phase,
    activePlayer: 'p1',
    players: [{ id: 'p1', name: 'You' }, { id: 'p2', name: 'Opponent' }],
    battle: { status, round: phase === 'setup' ? 0 : 1, activePlayerId: 'p1', id: 'battle' },
    units: [],
    objectives: [],
    preparation: { mode: 'combined' }
  };
}

function render(phase, extra = {}) {
  const container = { innerHTML: '' };
  renderShell(container, stateFor(phase, extra.battleStatus), phase, null, true, {
    layoutMode: 'tabletop',
    setupWorkspaceTab: extra.tab ?? 'saves',
    perspectivePlayerId: 'p1',
    clockPanelOpen: false
  });
  return container.innerHTML;
}

test('the round VP CP bar is absent on every pre-game tab and present once the battle is viewed', () => {
  for (const phase of PREGAME_PHASES) assert.equal(showsPersistentStatusSummary(phase), false, phase);
  for (const phase of LIVE_PHASES) assert.equal(showsPersistentStatusSummary(phase), true, phase);

  for (const tab of SETUP_TABS) {
    const html = render('setup', { tab });
    assert.match(html, new RegExp('data-setup-workspace-tab="' + tab + '"'));
    assert.doesNotMatch(html, /data-battle-status-summary/, tab);
    assert.doesNotMatch(html, /class="battle-shell__phases"/, tab);
    assert.match(html, /data-turn-clock-panel-host/);
    assert.match(html, /data-score-adjust-host/);
  }

  const deployment = render('deployment', { battleStatus: 'deployment' });
  assert.doesNotMatch(deployment, /data-battle-status-summary/);
  assert.match(deployment, /data-score-adjust-host/);
  assert.match(deployment, /data-turn-clock-panel-host/);
  assert.match(deployment, /battle-shell__tabletop-header|data-battle-phase-button/);

  for (const phase of LIVE_PHASES) {
    const html = render(phase);
    assert.match(html, /data-battle-status-summary/, phase);
    assert.match(html, /Round 1|Round —/);
    assert.match(html, /data-open-score-adjust="p1"/);
    assert.match(html, /data-open-score-adjust-kind="vp"/);
    assert.match(html, /data-open-score-adjust-kind="cp"/);
    assert.match(html, /data-toggle-turn-clock/);
    assert.match(html, /data-score-adjust-host/);
  }
});
