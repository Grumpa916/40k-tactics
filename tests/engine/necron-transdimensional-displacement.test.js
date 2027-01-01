import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveAdvance, undoMovementAction } from '../../src/engine/movement-transitions.js';
import { canUseTransdimensionalDisplacement } from '../../src/rules/necron-transdimensional-displacement.js';
import { renderMovementSelectedUnitCard } from '../../src/ui/movement-dashboard-view.js';

function state() {
  return { battle: { status: 'active', round: 2, activePlayerId: 'p1' }, phase: 'movement', turn: 3,
    activePlayer: 'p1', players: [{ id: 'p1' }, { id: 'p2' }], history: [],
    armyRosters: { p1: { faction: 'Necrons', units: [{ id: 'ctan', datasheetId: 'necrons:transcendent-ctan' }] } },
    units: [{ id: 'ctan1', name: 'Transcendent C’tan', ownerId: 'p1', status: 'deployed',
      metadata: { rosterUnitId: 'ctan' }, position: { x: 10, y: 10 }, movement: 10 },
    { id: 'enemy', ownerId: 'p2', status: 'deployed', position: { x: 40, y: 10 } }] };
}
const moves = [{ modelId: 'ctan1', position: { x: 29, y: 10 } }];

test('Transdimensional Displacement records a real Advance without inventing a D6 roll or a movement maximum', () => {
  const game = state();
  assert.equal(canUseTransdimensionalDisplacement(game, game.units[0]), true);
  assert.throws(() => resolveAdvance(game, { unitId: 'ctan1', moves, transdimensionalDisplacement: true }), /more than 8/);
  assert.throws(() => resolveAdvance(game, { unitId: 'ctan1', moves, transdimensionalDisplacement: true, placementConfirmed: true, advanceRoll: 5 }), /do not enter/);
  const next = resolveAdvance(game, { unitId: 'ctan1', moves, transdimensionalDisplacement: true, placementConfirmed: true });
  assert.equal(next.history.at(-1).type, 'unit.advanced');
  assert.equal(next.history.at(-1).payload.advanceRoll, undefined);
  assert.equal(next.history.at(-1).payload.maximumDistance, null);
  assert.equal(next.history.at(-1).payload.moves[0].distance, 19);
  assert.deepEqual(next.units[0].position, { x: 29, y: 10 });
  assert.match(renderMovementSelectedUnitCard(next, next.units[0], { action: next.history.at(-1) }), /ADVANCED/);
  assert.throws(() => resolveAdvance(next, { unitId: 'ctan1', moves, advanceRoll: 1 }), /one movement action/);
  const undone = undoMovementAction(next, { unitId: 'ctan1' });
  assert.deepEqual(undone.units[0].position, { x: 10, y: 10 });
  assert.equal(undone.history.some(event => event.type === 'unit.advanced'), false);
});

test('other units and the opponent turn cannot claim the special Advance', () => {
  const game = state();
  const ordinary = { ...game, units: [{ ...game.units[0], metadata: { datasheetId: 'necrons:necron-warriors' } }, game.units[1]],
    armyRosters: { p1: { faction: 'Necrons', units: [] } } };
  assert.throws(() => resolveAdvance(ordinary, { unitId: 'ctan1', moves, transdimensionalDisplacement: true, placementConfirmed: true }), /Transcendent C’tan/);
  assert.throws(() => resolveAdvance({ ...game, activePlayer: 'p2' }, { unitId: 'ctan1', moves, transdimensionalDisplacement: true, placementConfirmed: true }), /Transcendent C’tan/);
  assert.throws(() => resolveAdvance(game, { unitId: 'ctan1', moves }), /Advance roll/);
});
