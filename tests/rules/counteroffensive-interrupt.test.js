import test from 'node:test';
import assert from 'node:assert/strict';
import { getCounteroffensiveAvailability, getCounteroffensiveOffer, recordCounteroffensiveUse, declineCounteroffensive } from '../../src/rules/counteroffensive-interrupt.js';
import { getFightCandidates } from '../../src/rules/fight-candidates.js';
import { nextFightSelection, recordFightActivation, completeFightPhase } from '../../src/engine/fight-transitions.js';
import { getStratagemUseBlock } from '../../src/rules/stratagem-use-state.js';
import { renderCounteroffensiveInterrupt } from '../../src/ui/counteroffensive-interrupt-controls.js';
const event=(type,payload)=>({type,payload:{round:1,turn:2,phase:'fight',...payload}});
function battle(finished=true) {
  return {battle:{status:'active',round:1},phase:'fight',turn:2,activePlayer:'p2',players:[{id:'p1'},{id:'p2'}],
    armyRosters:{},commandPoints:{p1:3,p2:3},units:[
      {id:'a',ownerId:'p1',name:'Allarus',status:'deployed'},{id:'b',ownerId:'p1',name:'Telemon',status:'deployed'},
      {id:'x',ownerId:'p2',name:'Enemy 1',status:'deployed'},{id:'y',ownerId:'p2',name:'Enemy 2',status:'deployed'}],
    history:[
      event('charge.outcome_recorded',{playerId:'p2',unitId:'x',outcome:'successful',targetIds:['a']}),
      event('charge.outcome_recorded',{playerId:'p2',unitId:'y',outcome:'successful',targetIds:['b']}),
      event('fight.unit_activated',{playerId:'p2',unitId:'x',fightsFirst:true,actionType:'fight'}),
      ...(finished?[event('combat.activation_finished',{unitId:'x'})]:[])
    ]};
}
test('after completed enemy activation, spend 2 CP and reserve next fight selection',()=>{
  assert.equal(getCounteroffensiveOffer(battle(false)),null);
  const state=battle(),offer=getCounteroffensiveOffer(state);
  assert.ok(offer);
  assert.match(renderCounteroffensiveInterrupt(state),/role="region" aria-label="Fight type options"/);
  assert.match(renderCounteroffensiveInterrupt(state),/Regular Fight/);
  assert.match(renderCounteroffensiveInterrupt(state),/Counter-offensive available/);
  assert.doesNotMatch(renderCounteroffensiveInterrupt(state),/data-counteroffensive-decline/);
  assert.match(getCounteroffensiveAvailability(battle(false)).reason,/Finish the active player/);
  assert.throws(()=>recordCounteroffensiveUse(state,{triggerKey:offer.triggerKey,unitId:'b'}),/Confirm/);
  const next=recordCounteroffensiveUse(state,{triggerKey:offer.triggerKey,unitId:'b',eligibleConfirmed:true});
  assert.equal(next.commandPoints.p1,1);
  assert.equal(state.commandPoints.p1,3);
  assert.equal(getCounteroffensiveOffer(next),null);
  assert.ok(getFightCandidates(next).fightsFirst.includes('b'));
  assert.deepEqual(nextFightSelection(next).unitIds,['b']);
  assert.throws(()=>recordFightActivation(next,{unitId:'y'}));
  assert.throws(()=>recordFightActivation(next,{unitId:'b',actionType:'not_fight'}));
  assert.throws(()=>completeFightPhase(next,{confirmRemaining:true}),/Counteroffensive/);
  assert.match(getStratagemUseBlock(next,{playerId:'p1',unitId:'b',stratagemId:'vigil-unending'}),/already received/);
  assert.ok(recordFightActivation(next,{unitId:'b'}).history.at(-1).payload.fightsFirst);
});
test('decline is free; battle-shock, insufficient CP and prior use exclude targets',()=>{
  const state=battle(),offer=getCounteroffensiveOffer(state);
  const declined=declineCounteroffensive(state,{triggerKey:offer.triggerKey});
  assert.equal(declined.commandPoints.p1,3);
  assert.equal(getCounteroffensiveOffer(declined),null);
  assert.equal(getCounteroffensiveOffer({...state,commandPoints:{p1:1,p2:3}}),null);
  assert.match(getCounteroffensiveAvailability({...state,commandPoints:{p1:1,p2:3}}).reason,/needs 2 CP/);
  state.units[0].battleShocked=true;
  state.history.push(event('custodes.guardians_stratagem_used',{playerId:'p1',unitId:'b',stratagemId:'vigil-unending',contextKey:'1:2:p2:fight'}));
  assert.equal(getCounteroffensiveOffer(state),null);
  assert.match(getCounteroffensiveAvailability(state).reason,/No eligible, unactivated reacting unit/);
});

test('after use and completion, a later enemy activation cannot offer Counteroffensive again in that phase',()=>{
  const initial=battle(), offer=getCounteroffensiveOffer(initial);
  const used=recordCounteroffensiveUse(initial,{triggerKey:offer.triggerKey,unitId:'b',eligibleConfirmed:true});
  const reacted=recordFightActivation(used,{unitId:'b'});
  reacted.history.push(event('combat.activation_finished',{unitId:'b'}));
  const subsequent=recordFightActivation(reacted,{unitId:'y'});
  subsequent.history.push(event('combat.activation_finished',{unitId:'y'}));
  const reloaded=JSON.parse(JSON.stringify(subsequent));
  assert.equal(getCounteroffensiveOffer(reloaded),null);
  assert.match(renderCounteroffensiveInterrupt(reloaded),/already used Counter-offensive this phase/);
  assert.doesNotMatch(renderCounteroffensiveInterrupt(reloaded),/data-counteroffensive-use=/);
  assert.equal(reloaded.commandPoints.p1,1);
  assert.throws(()=>recordCounteroffensiveUse(reloaded,{triggerKey:offer.triggerKey,unitId:'a',eligibleConfirmed:true}),/not available/);
});

test('15.12: only the non-active player may react after the active player finishes',()=>{
 const s=battle(),offer=getCounteroffensiveOffer(s);
 assert.equal(offer.playerId,'p1');
 assert.match(renderCounteroffensiveInterrupt(s,{viewingPlayerId:'p1'}),/data-counteroffensive-use="a"/);
 assert.match(renderCounteroffensiveInterrupt(s,{viewingPlayerId:'p2'}),/data-counteroffensive-use="a"/);
 const wrongTurn={...s,activePlayer:'p1'};
 const before=JSON.stringify(wrongTurn);
 assert.equal(getCounteroffensiveOffer(wrongTurn),null);
 assert.match(renderCounteroffensiveInterrupt(wrongTurn,{viewingPlayerId:'p1'}),/active player, not the defending army/);
 assert.doesNotMatch(renderCounteroffensiveInterrupt(wrongTurn,{viewingPlayerId:'p1'}),/data-counteroffensive-use=/);
 assert.throws(()=>recordCounteroffensiveUse(wrongTurn,{triggerKey:offer.triggerKey,unitId:'a',eligibleConfirmed:true}),/not available/);
 assert.equal(JSON.stringify(wrongTurn),before);
 // When p1 finishes an attack during p1's turn, p2 can react instead.
 const reverse={...wrongTurn,history:[...s.history,event('fight.unit_activated',{unitId:'a',playerId:'p1',actionType:'fight'}),event('combat.activation_finished',{unitId:'a'})]};
 const opposite=getCounteroffensiveOffer(reverse);
 assert.equal(opposite.playerId,'p2');assert.equal(opposite.enemyUnitId,'a');
 assert.match(renderCounteroffensiveInterrupt(reverse,{viewingPlayerId:'p1'}),/data-counteroffensive-use="y"/);
 assert.match(renderCounteroffensiveInterrupt(reverse,{viewingPlayerId:'p2'}),/data-counteroffensive-use="y"/);
 const used=recordCounteroffensiveUse(reverse,{triggerKey:opposite.triggerKey,unitId:'y',eligibleConfirmed:true});
 assert.deepEqual(used.commandPoints,{p1:3,p2:1});
 const restored=JSON.parse(JSON.stringify(used));
 assert.deepEqual(nextFightSelection(restored).unitIds,['y']);
 assert.throws(()=>recordFightActivation(restored,{unitId:'b',tabletopConfirmed:true}),/Counteroffensive/);
});
