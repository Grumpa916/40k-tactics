import test from 'node:test';
import assert from 'node:assert/strict';
import { recordTectonicReverberations } from '../../src/engine/necron-geomancer-transitions.js';
import { getNecronPinnedStatus } from '../../src/rules/necron-pinned-status.js';
import { getBattleUnitMovement } from '../../src/rules/battle-unit-reference.js';
import { getChargeOpportunity, getChargeSuccessProbability } from '../../src/rules/tactical-charge-opportunity.js';
import { renderTectonicReverberationsControls } from '../../src/ui/necron-geomancer-controls.js';

function battle() {
  return { phase: 'movement', turn: 1, activePlayer: 'p1',
    battle: { status: 'active', round: 1, activePlayerId: 'p1' }, history: [],
    players: [{ id: 'p1' }, { id: 'p2' }],
    armyRosters: { p1: { faction: 'Necrons', units: [{ id: 'geo', datasheetId: 'necrons:geomancer' }] },
      p2: { faction: 'Space Marines', units: [] } },
    units: [{ id: 'geo1', name: 'Geomancer', ownerId: 'p1', status: 'deployed', metadata: { rosterUnitId: 'geo' } },
      { id: 'enemy', name: 'Enemy', ownerId: 'p2', status: 'deployed', movement: 6, wounds: 3 },
      { id: 'slow', name: 'Slow enemy', ownerId: 'p2', status: 'deployed', movement: 2, wounds: 3 }] };
}
const choice = { playerId: 'p1', sourceId: 'geo1', targetId: 'enemy', rangeConfirmed: true, visibilityConfirmed: true };

test('Geomancer pins a confirmed target once per Movement phase and adjusts movement and charge advice', () => {
  const state = battle();
  assert.match(renderTectonicReverberationsControls(state, 'p1'), /Pin target/);
  assert.throws(() => recordTectonicReverberations(state, { ...choice, visibilityConfirmed: false }), /visible/);
  assert.throws(() => recordTectonicReverberations(state, { ...choice, targetId: 'geo1' }), /enemy/);
  const next = recordTectonicReverberations(state, choice);
  assert.equal(getNecronPinnedStatus(next, 'enemy').chargeModifier, -2);
  assert.equal(getBattleUnitMovement(next, next.units[1]), 4);
  assert.equal(getBattleUnitMovement(next, next.units[2]), 2);
  assert.throws(() => recordTectonicReverberations(next, choice), /once/);
  const advice = getChargeOpportunity(next, { playerId: 'p2', attackerId: 'enemy', targetUnitId: 'geo1', measuredDistance: 7 });
  assert.equal(advice.chargeRollModifier, -2);
  assert.equal(advice.unmodifiedSuccessProbability, getChargeSuccessProbability(7));
  assert.equal(advice.successProbability, getChargeSuccessProbability(9));
  assert.match(advice.assumption, /pinned −2/);
});

test('Pinned status lasts through the opponent turn and expires at the Necron next Movement phase', () => {
  const pinned = recordTectonicReverberations(battle(), choice);
  const enemyTurn = { ...pinned, phase: 'charge', turn: 2, activePlayer: 'p2' };
  assert.equal(getBattleUnitMovement(enemyTurn, enemyTurn.units[1]), 4);
  const nextCommand = { ...pinned, phase: 'command', turn: 3, activePlayer: 'p1', battle: { ...pinned.battle, round: 2 } };
  assert.equal(getNecronPinnedStatus(nextCommand, 'enemy').pinned, true);
  const nextMovement = { ...nextCommand, phase: 'movement', history: [...pinned.history,
    { type: 'turn.phase_changed', payload: { phase: 'movement', activePlayerId: 'p1', round: 2, turn: 3 } }] };
  assert.equal(getNecronPinnedStatus(nextMovement, 'enemy'), null);
  assert.equal(getBattleUnitMovement(nextMovement, nextMovement.units[1]), 6);
  assert.equal(getNecronPinnedStatus({ ...pinned, phase: 'movement', turn: 3, battle: { ...pinned.battle, round: 2 } }, 'enemy'), null);
  assert.equal(getNecronPinnedStatus({ ...pinned, phase: 'movement', activePlayer: 'p2', turn: 2 }, 'enemy').pinned, true);
});

test('Movement floor is one inch and enemy phase cannot activate Geomancer', () => {
  const state = recordTectonicReverberations(battle(), { ...choice, targetId: 'slow' });
  assert.equal(getBattleUnitMovement(state, state.units[2]), 1);
  assert.throws(() => recordTectonicReverberations({ ...state, activePlayer: 'p2' }, choice), /Movement phase/);
});
