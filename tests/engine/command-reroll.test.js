import test from 'node:test';
import assert from 'node:assert/strict';
import { recordCommandReroll, undoCommandReroll, getCommandRerollBlock } from '../../src/engine/command-reroll-transitions.js';
import { getStratagemUseBlock } from '../../src/rules/stratagem-use-state.js';
import { getOverwatchOffer, recordOverwatchUse } from '../../src/rules/overwatch-interrupt.js';
import { rulesContextKey } from '../../src/rules/rules-phase-window.js';

const state=()=>({battle:{status:'active',round:1,activePlayerId:'p2'},activePlayer:'p2',turn:2,phase:'shooting',
  players:[{id:'p1'},{id:'p2'}],units:[{id:'a',ownerId:'p1',status:'deployed'},{id:'b',ownerId:'p1',status:'deployed'},{id:'c',ownerId:'p2',status:'deployed'}],commandPoints:{p1:3,p2:2},history:[]});
const use=(s,unitId='a',rollType='save')=>recordCommandReroll(s,{unitId,rollType,timingConfirmed:true,notRerolledConfirmed:true,legalRollConfirmed:true});

test('defender pays, entire army is locked, other army is independent, new phase resets',()=>{
 const original=state(), s=use(original);
 assert.equal(original.commandPoints.p1,3);
 assert.deepEqual(s.commandPoints,{p1:2,p2:2});
 assert.equal(s.history.at(-1).payload.rollType,'save');
 assert.match(getCommandRerollBlock(s,{unitId:'b'}),/Already used/);
 assert.match(getStratagemUseBlock(s,{playerId:'p1',unitId:'a',stratagemId:'other'}),/already received/);
 assert.throws(()=>use(s,'b'),/Already used/);
 assert.equal(use(s,'c','hit').commandPoints.p2,1);
 assert.equal(use({...s,phase:'fight'},'b','wound').commandPoints.p1,1);
});
test('reject shock, insufficient CP, previous stratagem and illegal or unconfirmed roll',()=>{
 const s=state();
 assert.throws(()=>use({...s,units:s.units.map(u=>u.id==='a'?{...u,battleShocked:true}:u)}),/Battle-shocked/);
 assert.throws(()=>use({...s,commandPoints:{p1:0,p2:2}}),/Not enough/);
 assert.throws(()=>use({...s,history:[{type:'space_marines.stratagem_used',payload:{playerId:'p1',unitId:'a',stratagemId:'other',contextKey:rulesContextKey(s)}}]}),/already received/);
 assert.throws(()=>use(s,'a','battle-shock'),/not eligible/);
 assert.throws(()=>use(s,'a','advance'),/Movement/);
 assert.throws(()=>recordCommandReroll(s,{unitId:'a',rollType:'hit',timingConfirmed:true}),/Confirm/);
});
test('immediate undo restores CP, history and eligibility; later actions block undo',()=>{
 const s=state(), used=use(s);
 assert.deepEqual(undoCommandReroll(used,{unitId:'a'}),s);
 assert.equal(getCommandRerollBlock(undoCommandReroll(used,{unitId:'a'}),{unitId:'b'}),null);
 assert.throws(()=>undoCommandReroll({...used,history:[...used.history,{type:'combat.attack_resolved'}]},{unitId:'a'}),/immediately preceding/);
});

test('snap shooting prohibits hit re-rolls but not otherwise eligible wound and save rolls',()=>{
 const s=state(), confirmations={timingConfirmed:true,notRerolledConfirmed:true,legalRollConfirmed:true,snapShooting:true};
 assert.throws(()=>recordCommandReroll(s,{unitId:'c',rollType:'hit',...confirmations}),/snap shooting/);
 assert.equal(recordCommandReroll(s,{unitId:'c',rollType:'wound',...confirmations}).commandPoints.p2,1);
 assert.equal(recordCommandReroll(s,{unitId:'a',rollType:'save',...confirmations}).commandPoints.p1,2);
});

// A defending formation can re-roll its save during snap shooting; the firing
// formation cannot receive another stratagem in the same phase.
test('Overwatch and confirmed defender save re-roll spend one CP from each owner atomically',()=>{
 const s={...state(),phase:'movement'};
 const offer=getOverwatchOffer(s);
 assert.ok(offer);
 const payload={triggerKey:offer.triggerKey,firingUnitId:'a',targetUnitId:'c',timingConfirmed:true,inRangeConfirmed:true,visibilityConfirmed:true,unengagedConfirmed:true,actualDamage:0,defenderRerollConfirmed:true};
 const next=recordOverwatchUse(s,payload);
 assert.deepEqual(s.commandPoints,{p1:3,p2:2});
 assert.deepEqual(next.commandPoints,{p1:2,p2:1});
 assert.equal(next.history.find(event=>event.type==='core.command_reroll_used').payload.unitId,'c');
 assert.equal(next.history.at(-1).type,'overwatch.interrupt_answered');
 assert.match(getCommandRerollBlock(next,{unitId:'a',rollType:'wound'}),/already received/);
 const poor={...s,commandPoints:{p1:3,p2:0}};
 assert.throws(()=>recordOverwatchUse(poor,payload),/Not enough/);
 assert.deepEqual(poor.commandPoints,{p1:3,p2:0});
 assert.equal(poor.history.length,0);
});

test('ordinary Hazardous re-roll requires a recorded weapon attack and confirmation before finish',()=>{
 const s=state(), attack={type:'combat.attack_resolved',payload:{attackerId:'c',phase:'shooting',round:1,turn:2,hazardousWeapon:true,firingDeck:false}};
 assert.throws(()=>use(s,'c','hazard'),/Record a Hazardous/);
 const ready={...s,history:[attack]};
 assert.throws(()=>use(ready,'c','hazard'),/Confirm all attacks/);
 const next=recordCommandReroll(ready,{unitId:'c',rollType:'hazard',timingConfirmed:true,notRerolledConfirmed:true,legalRollConfirmed:true,hazardWindowConfirmed:true});
 assert.equal(next.commandPoints.p2,1);
 assert.throws(()=>use({...ready,history:[attack,{type:'combat.activation_finished',payload:{unitId:'c',phase:'shooting',round:1,turn:2}}]},'c','hazard'),/Record a Hazardous/);
 assert.doesNotThrow(()=>recordCommandReroll({...ready,history:[{...attack,payload:{...attack.payload,firingDeck:true}}]},{unitId:'c',rollType:'hazard',timingConfirmed:true,notRerolledConfirmed:true,legalRollConfirmed:true,hazardWindowConfirmed:true}));
});

test('Desperate Escape hazard re-roll is limited to the active unshocked unit before movement',()=>{
 const s={...state(),phase:'movement'};
 const options={unitId:'c',rollType:'hazard',hazardContext:'desperate-escape',timingConfirmed:true,legalRollConfirmed:true,notRerolledConfirmed:true};
 assert.equal(recordCommandReroll(s,options).commandPoints.p2,1);
 assert.equal(recordCommandReroll(s,options).history.at(-1).payload.hazardContext,'desperate-escape');
 assert.throws(()=>recordCommandReroll(s,{...options,unitId:'a'}),/your Movement/);
 assert.throws(()=>recordCommandReroll({...s,units:s.units.map(u=>u.id==='c'?{...u,battleShocked:true}:u)},options),/Battle-shocked/);
 assert.throws(()=>recordCommandReroll({...s,history:[{type:'unit.normal_move_resolved',payload:{unitId:'c',turn:s.turn}}]},options),/before moving/);
 assert.throws(()=>recordCommandReroll(s,{...options,hazardContext:null}),/supported Movement hazard/);
 assert.throws(()=>recordCommandReroll(state(),options),/your Movement/);
});


test('unspecified ordinary attack re-roll is scoped to an open active Shooting formation, not another phase or snap shooting',()=>{
 const original=state();
 const ready={...original,history:[{type:'shooting.unit_activated',payload:{unitId:'c',phase:'shooting',round:1,turn:2,actionType:'shoot'}}]};
 assert.throws(()=>use(original,'c','shooting-attack'),/active shooting formation/);
 assert.throws(()=>use(ready,'a','shooting-attack'),/attacking army/);
 assert.throws(()=>use({...ready,phase:'fight'},'c','shooting-attack'),/Shooting phase/);
 assert.throws(()=>recordCommandReroll(ready,{unitId:'c',rollType:'shooting-attack',snapShooting:true,timingConfirmed:true,notRerolledConfirmed:true,legalRollConfirmed:true}),/Shooting phase/);
 const finished={...ready,history:[...ready.history,{type:'combat.activation_finished',payload:{unitId:'c',phase:'shooting',round:1,turn:2}}]};
 assert.throws(()=>use(finished,'c','shooting-attack'),/active shooting formation/);
 const used=use(ready,'c','shooting-attack');
 assert.equal(used.commandPoints.p2,1);
 assert.equal(used.history.at(-1).payload.rollType,'shooting-attack');
 assert.throws(()=>use(used,'c','hit'),/Already used/);
 assert.deepEqual(undoCommandReroll(used,{unitId:'c'}),ready);
 assert.equal(use(used,'a','save').commandPoints.p1,2);
});
