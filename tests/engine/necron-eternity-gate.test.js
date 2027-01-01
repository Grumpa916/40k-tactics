import test from 'node:test';
import assert from 'node:assert/strict';
import { getEternityGateWindow, isEternityGateChargeRestricted } from '../../src/rules/necron-eternity-gate.js';
import { recordEternityGate } from '../../src/engine/necron-eternity-gate-transitions.js';
import { resolveNormalMove } from '../../src/engine/movement-transitions.js';
import { recordChargeOutcome } from '../../src/engine/charge-transitions.js';
import { getChargeViewModel } from '../../src/application/charge-workflow.js';
import { renderEternityGateControls } from '../../src/ui/necron-eternity-gate-controls.js';

function game() {
  return { phase: 'movement', turn: 3, activePlayer: 'p1',
    battle: { status: 'active', round: 2, activePlayerId: 'p1' }, history: [],
    players: [{ id: 'p1' }, { id: 'p2' }],
    armyRosters: { p1: { faction: 'Necrons', units: [
      { id: 'monolith', datasheetId: 'necrons:monolith' },
      { id: 'warriors', datasheetId: 'necrons:necron-warriors' },
      { id: 'immortals', datasheetId: 'necrons:immortals' }] },
      p2: { faction: 'Space Marines', units: [] } },
    battlefieldMap: {}, objectives: [],
    units: [
      { id: 'gate', name: 'Monolith', ownerId: 'p1', status: 'deployed', position: { x: 30, y: 22 }, metadata: { rosterUnitId: 'monolith' } },
      { id: 'board', name: 'Warriors', ownerId: 'p1', status: 'deployed', position: { x: 15, y: 15 }, metadata: { rosterUnitId: 'warriors' } },
      { id: 'reserve', name: 'Immortals', ownerId: 'p1', status: 'reserves', metadata: { rosterUnitId: 'immortals' } },
      { id: 'foe', name: 'Enemy', ownerId: 'p2', status: 'deployed', position: { x: 32, y: 24 } }
    ] };
}
const placement = { playerId: 'p1', sourceId: 'gate', unitId: 'board', position: { x: 32, y: 22 },
  withinSixConfirmed: true, unengagedConfirmed: true };

test('Monolith repositions unmoved Infantry via Strategic Reserves into an ingress move and bars Charge', () => {
  const state = game();
  assert.deepEqual(getEternityGateWindow(state, 'p1').targets.map(unit => unit.id), ['board', 'reserve']);
  assert.match(renderEternityGateControls(state, 'p1'), /Choose map destination/);
  assert.throws(() => recordEternityGate(state, { ...placement, withinSixConfirmed: false }), /wholly within 6/);
  const next = recordEternityGate(state, placement);
  assert.equal(next.units[1].status, 'deployed');
  assert.deepEqual(next.units[1].position, placement.position);
  assert.deepEqual(next.history.map(event => event.type), [
    'unit.entered_reserves', 'unit.arrived_from_reserves', 'necrons.eternity_gate_recorded'
  ]);
  assert.equal(next.history.at(-1).payload.chargeRestricted, true);
  assert.equal(isEternityGateChargeRestricted(next, 'board'), true);
  assert.throws(() => resolveNormalMove(next, { unitId: 'board', moves: [{ modelId: 'board', position: { x: 33, y: 22 } }] }), /Eternity Gate ingress/);
  assert.throws(() => recordEternityGate(next, placement), /unused deployed Monolith/);
  const charge = { ...next, phase: 'charge' };
  assert.throws(() => recordChargeOutcome(charge, { unitId: 'board', succeeded: false, targetIds: ['foe'], measuredDistances: { foe: 6 } }), /Eternity Gate ingress/);
  assert.equal(getChargeViewModel(charge, { perspectivePlayerId: 'p1' }).candidates.some(item => item.unit.unitId === 'board'), false);
  assert.equal(isEternityGateChargeRestricted({ ...charge, turn: 5, battle: { ...charge.battle, round: 3 } }, 'board'), false);
});

test('Strategic Reserves target arrives directly, while non-Infantry and already moved units are rejected', () => {
  const state = game();
  const arrived = recordEternityGate(state, { ...placement, unitId: 'reserve' });
  assert.equal(arrived.units[2].status, 'deployed');
  assert.equal(arrived.history.filter(event => event.type === 'unit.entered_reserves').length, 0);
  assert.equal(arrived.history.at(-1).payload.fromBattlefield, false);
  assert.throws(() => recordEternityGate(state, { ...placement, unitId: 'gate' }), /Necrons Infantry/);
  const moved = resolveNormalMove(state, { unitId: 'board', moves: [{ modelId: 'board', position: { x: 17, y: 15 } }] });
  assert.throws(() => recordEternityGate(moved, placement), /unmoved/);
  assert.equal(getEternityGateWindow({ ...state, battle: { ...state.battle, round: 1 } }, 'p1'), null);
});
