import test from 'node:test';
import assert from 'node:assert/strict';
import { createGameState } from '../../src/state/game-state.js';
import { createGameSession } from '../../src/application/game-session.js';
import { clearCommandHandlers } from '../../src/engine/command-engine.js';
import { registerCoreCommandHandlers } from '../../src/engine/register-core-commands.js';
import { COMMAND_TYPES } from '../../src/commands/game-commands.js';
import { getReserveCorrectionCandidates, renderReserveCorrection } from '../../src/ui/live-reserve-correction.js';
import { renderPrototypeWorkspaceTools } from '../../src/ui/prototype-workspace.js';

function fixture(phase, activePlayer = 'p1') {
  return createGameState({
    phase, turn: 2, activePlayer,
    players: [{ id:'p1', name:'You' }, { id:'p2', name:'Opponent' }],
    battle: { id:'b', status:'active', round:2, activePlayerId:activePlayer },
    units: [
      { id:'a', name:'Allarus', ownerId:'p1', status:'deployed', position:{x:10,y:10} },
      { id:'b', name:'Enemy', ownerId:'p2', status:'deployed', position:{x:20,y:20} },
      { id:'r', name:'Reserve', ownerId:'p1', status:'reserves' },
      { id:'e', name:'Passenger', ownerId:'p2', status:'embarked' },
      { id:'d', name:'Destroyed', ownerId:'p1', status:'destroyed' }
    ]
  });
}

test('reserve correction is available for both armies in every live phase and turn', () => {
  for (const phase of ['command','movement','shooting','charge','fight','end_turn']) {
    for (const activePlayer of ['p1','p2']) {
      const state = fixture(phase, activePlayer);
      assert.deepEqual(getReserveCorrectionCandidates(state).map(u=>u.id), ['a','b']);
      const markup = renderReserveCorrection(state, { selectedId:'b' });
      assert.match(markup, /data-reserve-correction-select="a"/);
      assert.match(markup, /data-reserve-correction-select="b" aria-pressed="true"/);
      assert.match(markup, /data-reserve-correction-confirm/);
      assert.doesNotMatch(markup, /data-reserve-correction-select="[red]"/);
    }
  }
  assert.match(renderPrototypeWorkspaceTools(), /data-open-reserve-correction/);
});

test('manual transfer records the selected opponent without advancing the phase', () => {
  clearCommandHandlers(); registerCoreCommandHandlers();
  const session = createGameSession(fixture('end_turn'));
  session.dispatch({ type:COMMAND_TYPES.TRANSFER_MAP_RESERVE, payload:{ unitId:'b', destination:'reserves' } });
  assert.equal(session.getState().phase, 'end_turn');
  assert.equal(session.getState().units.find(u=>u.id==='b').status, 'reserves');
  assert.equal(session.getState().units.find(u=>u.id==='a').status, 'deployed');
  assert.equal(session.getState().history.at(-1).type, 'unit.entered_reserves');
});

test('reserve undo and close are grouped separately from unit choices', () => {
  const markup = renderReserveCorrection(fixture('shooting'), { canUndo:true });
  const footer = markup.match(/<footer class="reserve-correction__actions">([\s\S]*?)<\/footer>/)?.[1];
  assert.ok(footer);
  assert.match(footer, /data-reserve-correction-undo/);
  assert.match(footer, /data-reserve-correction-close/);
  assert.doesNotMatch(footer, /data-reserve-correction-select/);
  assert.doesNotMatch(renderReserveCorrection(fixture('shooting')), /data-reserve-correction-undo/);
});
