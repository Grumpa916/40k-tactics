import test from 'node:test';
import assert from 'node:assert/strict';
import {custodesReminderState} from '../helpers/custodes-reminder-state.js';
import {getCustodesKatahState} from '../../src/rules/custodes-tactical-advisor.js';
import {recordCustodesKatahUse} from '../../src/engine/custodes-katah-transitions.js';
import {recordGuardiansStratagemUse} from '../../src/engine/guardians-stratagem-transitions.js';
import {getGuardiansStratagemOpportunities} from '../../src/rules/guardians-stratagem-opportunities.js';
import {recordCustodesDetachmentStratagemUse} from '../../src/engine/custodes-detachment-stratagem-transitions.js';
import {rulesContextKey} from '../../src/rules/rules-phase-window.js';
import {createGameSession} from '../../src/application/game-session.js';
import {clearCommandHandlers} from '../../src/engine/command-engine.js';
import {registerCoreCommandHandlers} from '../../src/engine/register-core-commands.js';

const clone=s=>JSON.parse(JSON.stringify(s));
function battle(phase='shooting',activePlayer='p1'){
  const s=custodesReminderState({phase,activePlayer});
  s.battle.round=2;s.battle.firstPlayerId='p2';s.turn=activePlayer==='p1'?4:3;
  s.armyRosters.p1.detachment="Emperor's Chosen";
  s.armyRosters.p1.detachments=["Emperor's Chosen","Lions of the Emperor","Might of the Moritoi"];
  const roster=s.armyRosters.p1.units;
  roster.find(u=>u.id==='r-trajann').attachedToBodyguardId='r-allarus';
  roster.find(u=>u.id==='r-wardens').attachedLeaderIds=[];
  roster.find(u=>u.id==='r-allarus').attachedLeaderIds=['r-trajann'];
  return s;
}
function advance(s,phase,round=s.battle.round,activePlayer=s.activePlayer,turn=s.turn){
  const n=clone(s);n.phase=phase;n.activePlayer=activePlayer;n.turn=turn;
  Object.assign(n.battle,{round,activePlayerId:activePlayer});
  n.history.push({type:'turn.phase_changed',payload:{phase,round,turn}});
  return n;
}
const ready=(s,id='allarus')=>getCustodesKatahState(s,{playerId:'p1',unitId:id});
const spend=(s,name,id='allarus')=>recordCustodesKatahUse(s,{playerId:'p1',unitId:id,katahName:name});
const payload=(id='allarus',extra={})=>({playerId:'p1',unitId:id,stratagemId:'superhuman-focus',timingConfirmed:true,unitLimitConfirmed:true,...extra});
const focus=(s,id='allarus',extra={})=>recordGuardiansStratagemUse(s,payload(id,extra));
const offer=(s,id='allarus')=>getGuardiansStratagemOpportunities(s,{playerId:'p1',stratagemId:'superhuman-focus'}).find(e=>e.unitId===id);
function rejectUnchanged(s,fn,pattern){
  const before=JSON.stringify(s);assert.throws(fn,pattern);assert.equal(JSON.stringify(s),before);
}

test('Emperor’s Chosen: Salvus then Focus then Rendax across phases for Trajann + Allarus',()=>{
  const s=battle(),used=spend(s,'Salvus','trajann');
  assert.equal(ready(used).readied,false);assert.equal(ready(used,'trajann').readied,false);
  assert.equal(ready(used,'galatus').readied,true);
  assert.equal(offer(used).cpCost,1);assert.equal(offer(used,'trajann'),undefined);
  const re=clone(focus(used));assert.equal(re.commandPoints.p1,2);
  assert.equal(ready(re).readied,true);assert.equal(ready(re,'trajann').readied,true);
  rejectUnchanged(re,()=>spend(re,'Salvus'),/end has been confirmed/);
  const fight=spend(advance(re,'fight'),'Rendax');
  assert.equal(ready(fight,'trajann').readied,false);
  assert.match(offer(fight).blockedReason,/already re-readied/);
  rejectUnchanged(fight,()=>focus(fight),/already re-readied/);
  assert.equal(fight.commandPoints.p1,2);
});

test('Focus is offered at end of all five phases for either player; requires both confirmations',()=>{
  for(const phase of ['command','movement','shooting','charge','fight'])for(const player of ['p1','p2']){
    const s=battle(phase,player);
    s.history.push({type:'custodes.katah_expended',payload:{playerId:'p1',unitId:'allarus',katahName:'Rendax',cycleRound:ready(s).cycleRound,round:2,turn:s.turn,phase}});
    assert.equal(offer(s).available,true);
    for(const extra of [{timingConfirmed:false},{unitLimitConfirmed:false}])rejectUnchanged(s,()=>focus(s,'allarus',extra),/Confirm/);
    const re=focus(s);assert.equal(re.commandPoints.p1,2);assert.equal(ready(re).readied,true);
  }
});

test('Focus rejects readied, enemy, Sisters, attached Leader, Battle-shock, reserve, destroyed, no CP or wrong detachment',()=>{
  const s=battle();rejectUnchanged(s,()=>focus(s),/unavailable/);
  for(const mutate of [
    s=>s.units.find(u=>u.id==='allarus').battleShocked=true,
    s=>s.units.find(u=>u.id==='trajann').battleShocked=true,
    s=>s.units.find(u=>u.id==='allarus').status='reserve',
    s=>s.units.find(u=>u.id==='allarus').status='destroyed',
    s=>s.commandPoints.p1=0,
    s=>{s.armyRosters.p1.detachment='Other';s.armyRosters.p1.detachments=['Other'];}
  ]){
    const used=spend(battle(),'Salvus');mutate(used);rejectUnchanged(used,()=>focus(used));
  }
  const used=spend(battle(),'Salvus');
  for(const id of ['marine','prosecutors','trajann'])rejectUnchanged(used,()=>focus(used,id));
  rejectUnchanged(used,()=>focus(used,'allarus',{playerId:'p2'}));
});

test('army-wide once per phase differs from each unit once per battle round',()=>{
  let s=spend(battle(),'Salvus');s=spend(s,'Salvus','galatus');
  s=focus(s);assert.match(offer(s,'galatus').blockedReason,/Already used/);
  rejectUnchanged(s,()=>focus(s,'galatus'),/Already used/);
  s=focus(advance(s,'charge'),'galatus');assert.equal(s.commandPoints.p1,1);
  assert.equal(ready(s).readied,true);assert.equal(ready(s,'galatus').readied,true);
});

test('other stratagem on the same formation blocks Focus, even when recorded on a Leader',()=>{
  const s=spend(battle(),'Salvus');
  s.history.push({type:'core.command_reroll_used',payload:{playerId:'p1',unitId:'trajann',stratagemId:'command-re-roll',contextKey:rulesContextKey(s)}});
  assert.match(offer(s).blockedReason,/already received/);
  rejectUnchanged(s,()=>focus(s),/already received/);
});

test('second-player cycle and battle-round Focus limit remain separate at round boundary',()=>{
  let s=spend(battle(),'Salvus');s=focus(s);
  s=spend(advance(s,'fight'),'Rendax');assert.equal(ready(s).cycleRound,2);
  s=advance(s,'command',3,'p2',5);assert.equal(ready(s).readied,false);
  assert.equal(ready(s).cycleRound,2);assert.equal(offer(s).available,true);
  s=focus(s);assert.equal(s.commandPoints.p1,1);assert.equal(ready(s).readied,true);
  s=spend(advance(s,'fight'),'Kaptaris');
  s=advance(s,'command',3,'p1',6);assert.equal(ready(s).readied,true);
  assert.equal(ready(s).cycleRound,3);
  s=spend(s,'Conservai');assert.match(offer(s).blockedReason,/already re-readied/);
});

test('actual Unleash the Lions split creates four independent readiness states',()=>{
  const s=battle('command');
  const u=s.units.find(u=>u.id==='allarus');Object.assign(u,{wounds:18,startingWounds:18,currentStrength:3,startingStrength:3});
  Object.assign(u.metadata,{modelCount:3,currentModelCount:3,datasheetId:'adeptus-custodes:allarus-custodians'});
  const r=s.armyRosters.p1.units.find(u=>u.id==='r-allarus');
  Object.assign(r,{datasheetId:'adeptus-custodes:allarus-custodians',points:270,equippedWeapons:[{name:'Castellan Axe',quantity:3},{name:'Balistus Grenade Launcher',quantity:3}],equippedWargear:[{name:'Castellan Axe',quantity:3},{name:'Balistus Grenade Launcher',quantity:3},{name:'Vexilla',quantity:1}],loadoutValidation:{status:'source-reviewed'}});
  const leader=s.armyRosters.p1.units.find(u=>u.id==='r-trajann');leader.datasheetId='adeptus-custodes:trajann-valoris';leader.points=265;
  const split=recordCustodesDetachmentStratagemUse(s,{playerId:'p1',unitId:'allarus',stratagemId:'unleash-the-lions',timingConfirmed:true,unitLimitConfirmed:true,woundsByModel:[6,6,6,10],vexillaModelIndex:2});
  const ids=split.history.at(-1).payload.unitIds;assert.equal(ids.length,4);
  assert.equal(split.commandPoints.p1,2);assert.ok(ids.every(id=>ready(split,id).readied));
  let shot=spend(advance(split,'shooting'),'Salvus',ids[1]);
  assert.equal(ready(shot,ids[1]).readied,false);
  assert.ok(ids.filter(id=>id!==ids[1]).every(id=>ready(shot,id).readied));
  shot=clone(focus(shot,ids[1]));assert.equal(shot.commandPoints.p1,1);
  assert.ok(ids.every(id=>ready(shot,id).readied));
  const fight=spend(advance(shot,'fight'),'Rendax',ids[1]);
  assert.match(offer(fight,ids[1]).blockedReason,/already re-readied/);
  assert.ok(ids.filter(id=>id!==ids[1]).every(id=>ready(fight,id).readied));
});

test('Focus CP, readiness and phase-end marker undo together; save/restore preserves all three',()=>{
  clearCommandHandlers();registerCoreCommandHandlers();
  const used=spend(battle(),'Salvus'),session=createGameSession(used),before=JSON.stringify(used);
  session.dispatch({type:'custodes.record_guardians_stratagem_use',payload:payload()});
  const saved=clone(session.getState());assert.equal(saved.commandPoints.p1,2);
  assert.equal(ready(saved).readied,true);rejectUnchanged(saved,()=>spend(saved,'Salvus'),/end has been confirmed/);
  assert.equal(session.undoLastAction(),true);assert.equal(JSON.stringify(session.getState()),before);
  assert.equal(ready(session.getState()).readied,false);
});
