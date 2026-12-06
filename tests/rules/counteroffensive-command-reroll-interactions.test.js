import test from 'node:test';
import assert from 'node:assert/strict';
import {custodesReminderState} from '../helpers/custodes-reminder-state.js';
import {getCounteroffensiveOffer,recordCounteroffensiveUse,declineCounteroffensive} from '../../src/rules/counteroffensive-interrupt.js';
import {recordCommandReroll,undoCommandReroll,getCommandRerollBlock} from '../../src/engine/command-reroll-transitions.js';
import {getPendingCounteroffensive,getStratagemUseBlock} from '../../src/rules/stratagem-use-state.js';
import {nextFightSelection,recordFightActivation,completeFightPhase} from '../../src/engine/fight-transitions.js';
import {getCombatFormationRoot} from '../../src/rules/battle-unit-reference.js';

const clone=s=>JSON.parse(JSON.stringify(s));
const find=(s,id)=>s.units.find(u=>u.id===id);
const event=(s,type,payload)=>({type,payload:{round:s.battle.round,turn:s.turn,phase:s.phase,...payload}});
function battle(){
  const s=custodesReminderState({phase:'fight',activePlayer:'p2'});
  s.turn=4;s.battle.round=2;
  const roster=s.armyRosters.p1.units;
  roster.find(u=>u.id==='r-trajann').attachedToBodyguardId='r-allarus';
  roster.find(u=>u.id==='r-wardens').attachedLeaderIds=[];
  roster.find(u=>u.id==='r-allarus').attachedLeaderIds=['r-trajann'];
  s.units.push({...find(s,'marine'),id:'marine2',position:{x:23,y:20}});
  s.history=[
    event(s,'charge.outcome_recorded',{phase:'charge',playerId:'p2',unitId:'marine',outcome:'successful',targetIds:['allarus']}),
    event(s,'charge.outcome_recorded',{phase:'charge',playerId:'p2',unitId:'marine2',outcome:'successful',targetIds:['galatus']}),
    event(s,'fight.unit_activated',{playerId:'p2',unitId:'marine',fightsFirst:true,actionType:'fight'}),
    event(s,'combat.activation_finished',{unitId:'marine'})
  ];
  return s;
}
const reroll=(s,unitId,rollType='save')=>recordCommandReroll(s,{unitId,rollType,timingConfirmed:true,notRerolledConfirmed:true,legalRollConfirmed:true});
const counter=(s,unitId)=>recordCounteroffensiveUse(s,{triggerKey:getCounteroffensiveOffer(s)?.triggerKey,unitId,eligibleConfirmed:true});
const offered=s=>getCounteroffensiveOffer(s)?.units.map(u=>u.id)??[];
function unchanged(s,fn,pattern){
  const before=JSON.stringify(s);assert.throws(fn,pattern);assert.equal(JSON.stringify(s),before);
}

test('Command Re-roll on attached Trajann blocks Counteroffensive on the whole formation but not Galatus',()=>{
  const s=battle();
  assert.equal(getCombatFormationRoot(s,find(s,'trajann')).id,'allarus');
  assert.ok(offered(s).includes('allarus'));assert.ok(offered(s).includes('galatus'));
  assert.ok(!offered(s).includes('trajann'));
  const used=clone(reroll(s,'trajann'));
  assert.equal(used.commandPoints.p1,2);
  assert.ok(!offered(used).includes('allarus'));assert.ok(offered(used).includes('galatus'));
  unchanged(used,()=>counter(used,'allarus'),/eligible friendly/);
  const next=counter(used,'galatus');
  assert.equal(next.commandPoints.p1,0);assert.equal(next.commandPoints.p2,3);
  assert.equal(getPendingCounteroffensive(next).unitId,'galatus');
  assert.deepEqual(nextFightSelection(next).unitIds,['galatus']);
});

test('Counteroffensive on Allarus blocks Command Re-roll on attached Trajann; another unit can still use it',()=>{
  const s=battle(),used=clone(counter(s,'allarus'));
  assert.equal(used.commandPoints.p1,1);
  assert.match(getCommandRerollBlock(used,{unitId:'trajann',rollType:'hit'}),/already received/);
  unchanged(used,()=>reroll(used,'trajann','hit'),/already received/);
  unchanged(used,()=>recordFightActivation(used,{unitId:'galatus'}),/Counteroffensive/);
  unchanged(used,()=>completeFightPhase(used,{confirmRemaining:true}),/Counteroffensive/);
  const rerolled=reroll(used,'galatus');
  assert.equal(rerolled.commandPoints.p1,0);
  assert.equal(getPendingCounteroffensive(rerolled).unitId,'allarus');
  const activated=recordFightActivation(rerolled,{unitId:'allarus'});
  assert.equal(getPendingCounteroffensive(activated),null);
  assert.equal(getCounteroffensiveOffer(activated),null);
  assert.equal(getStratagemUseBlock(activated,{playerId:'p1',unitId:'trajann',stratagemId:'other'}),'This unit already received a stratagem this phase.');
});

test('Undoing the immediately preceding Leader re-roll restores the formation Counteroffensive opportunity and CP',()=>{
  const s=battle(),used=reroll(s,'trajann');
  assert.ok(!offered(used).includes('allarus'));
  const restored=undoCommandReroll(used,{unitId:'trajann'});
  assert.deepEqual(restored,s);
  assert.ok(offered(restored).includes('allarus'));
  assert.equal(counter(restored,'allarus').commandPoints.p1,1);
});

test('Formation Battle-shock blocks both stratagems and rejected uses do not mutate CP or history',()=>{
  const s=battle();find(s,'trajann').battleShocked=true;
  assert.ok(!offered(s).includes('allarus'));assert.ok(offered(s).includes('galatus'));
  unchanged(s,()=>reroll(s,'allarus'),/Battle-shocked/);
  unchanged(s,()=>counter(s,'allarus'),/eligible friendly/);
  const poor=clone(s);poor.commandPoints.p1=0;
  assert.equal(getCounteroffensiveOffer(poor),null);
  unchanged(poor,()=>reroll(poor,'galatus'),/Not enough/);
});

test('Declining is free, distinct later enemy activation can offer again, and new phases clear use locks',()=>{
  const s=battle(),declined=declineCounteroffensive(s,{triggerKey:getCounteroffensiveOffer(s).triggerKey});
  assert.equal(declined.commandPoints.p1,3);
  assert.equal(getCounteroffensiveOffer(declined),null);
  const later=clone(declined);
  later.history.push(event(later,'fight.unit_activated',{playerId:'p2',unitId:'marine2',fightsFirst:true,actionType:'fight'}),event(later,'combat.activation_finished',{unitId:'marine2'}));
  assert.ok(getCounteroffensiveOffer(later));
  const used=counter(later,'allarus');
  const next={...clone(used),phase:'shooting',turn:5,activePlayer:'p1'};
  next.battle.activePlayerId='p1';
  assert.equal(getPendingCounteroffensive(next),null);
  assert.equal(getCommandRerollBlock(next,{unitId:'trajann',rollType:'hit'}),null);
  assert.equal(reroll(next,'trajann','hit').commandPoints.p1,0);
});
