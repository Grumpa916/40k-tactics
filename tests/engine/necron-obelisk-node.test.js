import test from 'node:test';
import assert from 'node:assert/strict';
import { getObeliskNodeControlSources } from '../../src/rules/necron-obelisk-node.js';
import { transferMapReserve } from '../../src/engine/map-reserve-transitions.js';
import { renderMapReserveTray } from '../../src/ui/map-reserve-tray.js';

const state = () => ({ phase: 'movement', turn: 2, activePlayer: 'p2',
  battle: { status: 'active', round: 1, activePlayerId: 'p2' }, history: [],
  players: [{ id: 'p1' }, { id: 'p2' }],
  armyRosters: { p1: { faction: 'Necrons', units: [{ id: 'geo', datasheetId: 'necrons:geomancer' }] },
    p2: { faction: 'Space Marines', units: [] } },
  objectives: [{ id: 'center', position: { x: 30, y: 22 }, control: { controlState: 'controlled', controllerId: 'p1' } }],
  units: [{ id: 'geo1', name: 'Geomancer', ownerId: 'p1', status: 'deployed',
    metadata: { rosterUnitId: 'geo' }, position: { x: 30, y: 22 } },
  { id: 'arrival', name: 'Scouts', ownerId: 'p2', status: 'reserves' }], battlefieldMap: {} });

test('enemy reserve arrival surfaces Obelisk Node and records tabletop confirmation', () => {
  const battle = state();
  assert.deepEqual(getObeliskNodeControlSources(battle, 'p2').map(unit => unit.id), ['geo1']);
  assert.match(renderMapReserveTray(battle, { playerId: 'p2', selectedUnitId: 'arrival' }), /data-obelisk-placement-confirmed/);
  assert.throws(() => transferMapReserve(battle, { unitId: 'arrival', destination: 'battlefield', position: { x: 45, y: 22 } }), /Obelisk Node Control/);
  const next = transferMapReserve(battle, { unitId: 'arrival', destination: 'battlefield', position: { x: 45, y: 22 }, obeliskPlacementConfirmed: true });
  assert.equal(next.units[1].status, 'deployed');
  assert.equal(next.history.at(-1).payload.obeliskPlacementConfirmed, true);
});

test('passive restriction clears when objective control is lost or Geomancer leaves battlefield', () => {
  const battle = state();
  const contested = { ...battle, objectives: [{ ...battle.objectives[0], control: { controlState: 'contested', controllerId: null } }] };
  assert.deepEqual(getObeliskNodeControlSources(contested, 'p2'), []);
  const arrived = transferMapReserve(contested, { unitId: 'arrival', destination: 'battlefield', position: { x: 30, y: 22 } });
  assert.equal(arrived.units[1].status, 'deployed');
  const gone = { ...battle, units: [{ ...battle.units[0], status: 'destroyed' }, battle.units[1]] };
  assert.deepEqual(getObeliskNodeControlSources(gone, 'p2'), []);
  assert.doesNotMatch(renderMapReserveTray(gone, { playerId: 'p2', selectedUnitId: 'arrival' }), /data-obelisk-placement-confirmed/);
});
