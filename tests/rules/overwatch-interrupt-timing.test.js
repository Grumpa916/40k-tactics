import test from 'node:test';
import assert from 'node:assert/strict';
import { getOverwatchOffer, declineOverwatch, recordOverwatchUse } from '../../src/rules/overwatch-interrupt.js';
import { renderOverwatchInterrupt } from '../../src/ui/overwatch-interrupt-controls.js';

const battle = () => ({
  battle: { status: 'active', round: 2 }, activePlayer: 'p2', turn: 2, phase: 'movement',
  players: [{ id: 'p1', name: 'You' }, { id: 'p2', name: 'Opponent' }],
  commandPoints: { p1: 3, p2: 2 },
  units: [
    { id: 'guard', name: 'Custodian Guard', ownerId: 'p1', status: 'deployed' },
    { id: 'enemy', name: 'Intercessors', ownerId: 'p2', status: 'deployed' }
  ], history: []
});

test('11th edition Overwatch is offered to the reacting player at the end of Movement', () => {
  const state = battle(), offer = getOverwatchOffer(state);
  assert.equal(offer.playerId, 'p1');
  assert.equal(offer.phase, 'movement');
  assert.match(renderOverwatchInterrupt(state), /Fire Overwatch/);
  assert.equal(getOverwatchOffer({ ...state, phase: 'charge' }), null);
  assert.equal(getOverwatchOffer({ ...state, phase: 'shooting' }), null);
  assert.equal(getOverwatchOffer(declineOverwatch(state, { triggerKey: offer.triggerKey })), null);
});

test('Overwatch records 1 CP and cannot be used twice in the same phase', () => {
  const state = battle(), offer = getOverwatchOffer(state);
  assert.throws(() => recordOverwatchUse(state, { triggerKey: offer.triggerKey, firingUnitId: 'guard', targetUnitId: 'enemy' }), /confirm|Confirm/i);
  const used = recordOverwatchUse(state, {
    triggerKey: offer.triggerKey, firingUnitId: 'guard', targetUnitId: 'enemy',
    timingConfirmed: true, inRangeConfirmed: true, visibilityConfirmed: true, unengagedConfirmed: true
  });
  assert.equal(used.commandPoints.p1, 2);
  assert.equal(getOverwatchOffer(used), null);
});
test('Overwatch excludes units that already received a stratagem in this phase', () => {
  const state=battle();
  const key=[state.battle.round,state.turn,state.activePlayer??state.battle.activePlayerId,state.phase].join(':');
  state.history.push({type:'custodes.detachment_stratagem_used',payload:{playerId:'p1',unitId:'guard',stratagemId:'test',contextKey:key,round:state.battle.round,turn:state.turn,phase:'movement'}});
  assert.equal(getOverwatchOffer(state),null);
});

test('Overwatch rejects invalid confirmations and stale offers without CP changes; save/resume prevents duplicate use',()=>{
  const state=battle(),offer=getOverwatchOffer(state);
  const input={triggerKey:offer.triggerKey,firingUnitId:'guard',targetUnitId:'enemy',
    timingConfirmed:true,inRangeConfirmed:true,visibilityConfirmed:true,unengagedConfirmed:true};
  const original=JSON.stringify(state);
  for(const field of ['timingConfirmed','inRangeConfirmed','visibilityConfirmed','unengagedConfirmed']){
    assert.throws(()=>recordOverwatchUse(state,{...input,[field]:false}),/Confirm/);
    assert.equal(JSON.stringify(state),original);
  }
  assert.throws(()=>recordOverwatchUse(state,{...input,triggerKey:'stale'}),/not available/);
  const poor={...state,commandPoints:{...state.commandPoints,p1:0}};
  const poorBefore=JSON.stringify(poor);
  assert.throws(()=>recordOverwatchUse(poor,input),/needs 1 CP/);
  assert.equal(JSON.stringify(poor),poorBefore);
  const restored=JSON.parse(JSON.stringify(recordOverwatchUse(state,input)));
  assert.equal(restored.commandPoints.p1,2);
  assert.equal(getOverwatchOffer(restored),null);
  assert.throws(()=>recordOverwatchUse(restored,input),/not available/);
  assert.equal(restored.commandPoints.p1,2);
  assert.ok(getOverwatchOffer({...restored,turn:3}));
  assert.equal(JSON.stringify(state),original);
});
