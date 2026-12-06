import test from 'node:test';
import assert from 'node:assert/strict';
import {custodesReminderState} from '../helpers/custodes-reminder-state.js';
import {recordCustodesKatahUse} from '../../src/engine/custodes-katah-transitions.js';
import {resolveNormalMove,resolveAdvance,recordFallBack,recordStationary,undoMovementAction} from '../../src/engine/movement-transitions.js';
import {refineMovementAction,getEffectiveMovementAction} from '../../src/engine/movement-refinement-transitions.js';
import {getCalistusMovementPermission,getCalistusEffectiveMove} from '../../src/rules/calistus-movement-context.js';
import {getCustodesMovementContext,getCustodesKatahState} from '../../src/rules/custodes-tactical-advisor.js';
import {isFallBackActionRestricted} from '../../src/rules/fall-back-permissions.js';
const clone=s=>JSON.parse(JSON.stringify(s));
const u=(s,id='allarus')=>s.units.find(x=>x.id===id);
const use=(s,id='allarus')=>recordCustodesKatahUse(s,{playerId:'p1',unitId:id,katahName:'Calistus'});
const ctx=(s,id='allarus')=>getCustodesMovementContext(s,{playerId:'p1',unitId:id,baseMovement:5});
const ready=(s,id='allarus')=>getCustodesKatahState(s,{playerId:'p1',unitId:id});
const payload={unitId:'allarus',moves:[{modelId:'allarus',position:{x:25,y:20}}]};
function battle(solar=false){
 const s=custodesReminderState({phase:'movement',activePlayer:'p1'});
 s.battle.round=2;s.turn=4;
 s.armyRosters.p1.detachment=solar?'Solar Watch':'Guardians of the Throne';
 s.armyRosters.p1.detachments=[s.armyRosters.p1.detachment];
 u(s).movement=5;
 return s;
}
test('ordinary Calistus grants model passage, not extra Move, CP or additional movement actions',()=>{
 const s=battle();assert.equal(ctx(s).available,true);assert.equal(ctx(s).effectiveMovement,5);
 const n=clone(use(s));assert.equal(ready(n).readied,false);assert.deepEqual(n.commandPoints,s.commandPoints);
 assert.deepEqual(getCalistusMovementPermission(n,u(n)),{active:true,moveThroughModels:true,moveBonus:0});
 assert.equal(ctx(n).effectiveMovement,5);
 const moved=resolveNormalMove(n,payload);
 assert.equal(moved.history.at(-1).payload.moves[0].movement,5);
 assert.equal(moved.history.at(-1).payload.calistus.moveThroughModels,true);
 assert.throws(()=>resolveNormalMove(moved,payload),/only one/);
 assert.throws(()=>use(moved),/already expended/);
 assert.deepEqual(getCalistusMovementPermission(n,u(n,'galatus')),{active:false,moveThroughModels:false,moveBonus:0});
});
test('Solar Watch recorded Calistus adds two inches to each model Move for Normal and Advance, including saved history',()=>{
 const s=battle(true);assert.equal(ctx(s).effectiveMovement,7);
 const n=clone(use(s));assert.equal(ctx(n).active,true);assert.equal(ctx(n).effectiveMovement,7);
 assert.equal(getCalistusEffectiveMove(n,u(n)),7);
 const move=resolveNormalMove(n,payload);
 assert.equal(move.history.at(-1).payload.moves[0].movement,7);
 assert.equal(move.history.at(-1).payload.calistus.moveBonus,2);
 const adv=resolveAdvance(n,{...payload,advanceRoll:3});
 assert.equal(adv.history.at(-1).payload.moves[0].movement,7);
 assert.equal(adv.history.at(-1).payload.advanceRoll,3);
 const later={...n,phase:'shooting'};
 assert.equal(getCalistusEffectiveMove(later,u(later)),5);
 assert.equal(ctx(later).effectiveMovement,5);
 assert.equal(getCalistusEffectiveMove({...n,turn:5},u(n)),5);
});
test('Fall Back and map movement refinement preserve permission without bypassing ordinary restrictions',()=>{
 const n=use(battle());
 const back=recordFallBack(n,{unitId:'allarus'});
 assert.equal(back.history.at(-1).payload.calistus.moveThroughModels,true);
 assert.equal(isFallBackActionRestricted(back,'allarus'),true);
 const normal=resolveNormalMove(n,payload);
 const refined=refineMovementAction(normal,{unitId:'allarus',movementType:'fall_back'});
 assert.equal(getEffectiveMovementAction(refined,'allarus').movementType,'fall_back');
 assert.equal(getEffectiveMovementAction(refined,'allarus').baseEvent.payload.calistus.moveThroughModels,true);
 const undone=undoMovementAction(refined,{unitId:'allarus'});
 assert.deepEqual(undone,n);
});
test('Calistus cannot be spent after movement or stationary, on opponent turn or on Sisters',()=>{
 const s=battle();
 for(const moved of [resolveNormalMove(s,payload),resolveAdvance(s,{...payload,advanceRoll:2}),recordFallBack(s,{unitId:'allarus'}),recordStationary(s,{unitId:'allarus'})]){
  const before=JSON.stringify(moved);
  assert.equal(ctx(moved).available,false);
  assert.throws(()=>use(moved),/before recording/);assert.equal(JSON.stringify(moved),before);
 }
 assert.throws(()=>use({...s,activePlayer:'p2',battle:{...s.battle,activePlayerId:'p2'}}));
 assert.throws(()=>use(s,'prosecutors'));
});
test('attached Trajann shares the bodyguard permission and cannot activate Calistus after either member moves',()=>{
 const s=battle(true);
 const r=s.armyRosters.p1.units;
 r.find(x=>x.id==='r-trajann').attachedToBodyguardId='r-allarus';
 r.find(x=>x.id==='r-wardens').attachedLeaderIds=[];
 r.find(x=>x.id==='r-allarus').attachedLeaderIds=['r-trajann'];
 u(s,'trajann').movement=6;
 const n=use(s,'trajann');
 assert.equal(n.history.at(-1).payload.unitId,'allarus');
 assert.equal(getCalistusEffectiveMove(n,u(n,'trajann')),8);
 assert.equal(getCalistusEffectiveMove(n,u(n)),7);
 assert.throws(()=>use(resolveNormalMove(s,payload),'trajann'),/before recording/);
 const leaderMove=resolveNormalMove(s,{unitId:'trajann',moves:[{modelId:'trajann',position:{x:21,y:20}}]});
 assert.throws(()=>use(leaderMove),/before recording/);
});
