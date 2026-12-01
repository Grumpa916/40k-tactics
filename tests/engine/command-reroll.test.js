import test from 'node:test';
import assert from 'node:assert/strict';
import { recordCommandReroll, undoCommandReroll, getCommandRerollBlock } from '../../src/engine/command-reroll-transitions.js';
import { getStratagemUseBlock } from '../../src/rules/stratagem-use-state.js';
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
