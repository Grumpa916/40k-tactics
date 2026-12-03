import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveUnitAttack } from '../../src/engine/combat-transitions.js';
import { finishCombatActivation } from '../../src/engine/combat-activation-transitions.js';
import { recordShootingActivation } from '../../src/engine/shooting-transitions.js';
import { recordFightActivation } from '../../src/engine/fight-transitions.js';
import { changePhase } from '../../src/engine/state-transitions.js';
import { adjustUnitWounds } from '../../src/engine/unit-vitals-transitions.js';
import { resolveEmergencyDisembark } from '../../src/engine/emergency-disembark-transitions.js';
import { getPendingEmergencyDisembarks,isEmergencyDisembarkChargeRestricted } from '../../src/rules/emergency-disembark.js';
import { isDisembarkMovementRestricted } from '../../src/rules/disembark-modes.js';
import { getOverwatchOffer,recordOverwatchUse } from '../../src/rules/overwatch-interrupt.js';
import { transferMapReserve } from '../../src/engine/map-reserve-transitions.js';
import { getEndgameContext } from '../../src/rules/endgame-context.js';
import { getUnitDestructionsForTurn } from '../../src/rules/scoring-evidence-state.js';

const unit=(id,ownerId,extra={})=>({id,name:id,ownerId,status:'deployed',wounds:6,
  startingWounds:6,startingStrength:1,currentStrength:1,position:{x:12,y:10},
  characteristics:{toughness:6,save:3,ballisticSkill:3,weaponSkill:3},...extra});
const passenger=(id,transportId='impulsor')=>unit(id,'p2',{
  status:'embarked',transportId,position:null,startingStrength:3,currentStrength:3,
  startingWounds:9,wounds:9,keywords:['INFANTRY']});
const battle=(phase='shooting')=>({
  battle:{id:'transport-regression',status:'active',round:2,activePlayerId:phase==='movement'?'p2':'p1'},
  phase,turn:3,activePlayer:phase==='movement'?'p2':'p1',players:[{id:'p1'},{id:'p2'}],
  commandPoints:{p1:3,p2:3},armyRosters:{},objectives:[],
  units:[unit('attacker','p1'),unit('backup','p1'),unit('impulsor','p2',{
    wounds:11,startingWounds:11,keywords:['VEHICLE','TRANSPORT'],position:{x:10,y:10}}),
    passenger('eradicators'),unit('other-target','p2'),unit('other-transport','p2',{keywords:['VEHICLE','TRANSPORT']}),
    passenger('unrelated','other-transport')],
  preparation:{formations:{eradicators:{kind:'embarked',transportId:'impulsor'},unrelated:{kind:'embarked',transportId:'other-transport'}}},
  history:phase==='movement'?[]:[{type:phase+'.unit_activated',payload:{unitId:'attacker',playerId:'p1',actionType:phase==='shooting'?'shoot':'fight',round:2,turn:3}}]
});
const weapon=phase=>({id:'test-weapon',name:'Test weapon',type:phase==='fight'?'melee':'ranged',
  characteristics:{range:24,attacks:4,skill:3,strength:10,ap:-2,damage:3}});
const attack=(state,targetId,actualDamage)=>resolveUnitAttack(state,{attackerId:'attacker',targetId,weapon:weapon(state.phase),actualDamage});
const reload=state=>JSON.parse(JSON.stringify(state));
const find=(s,id)=>s.units.find(u=>u.id===id);
const pending=s=>getPendingEmergencyDisembarks(s).map(u=>u.id).sort();
const egress=(unitId='eradicators',changes={})=>({unitId,failedRolls:1,actualHazardDamage:1,
  remainingModels:3,remainingWounds:8,timingConfirmed:true,placementConfirmed:true,position:{x:12,y:10},...changes});

for(const phase of ['shooting','fight'])test(phase+' destruction interrupts attacks and survives reload until all passengers resolve',()=>{
  const original=battle(phase);
  original.units.push(passenger('second-passenger'));
  const initial=JSON.stringify(original);
  const damaged=attack(original,'impulsor',5);
  assert.equal(find(damaged,'impulsor').wounds,6);
  assert.deepEqual(pending(damaged),[]);
  const killed=attack(damaged,'impulsor',6);
  assert.equal(find(killed,'impulsor').status,'destroyed');
  assert.equal(find(killed,'eradicators').status,'embarked');
  assert.deepEqual(pending(killed),['eradicators','second-passenger']);
  assert.deepEqual(getUnitDestructionsForTurn(killed,3).map(e=>e.unitId),['impulsor']);
  const saved=reload(killed),snapshot=JSON.stringify(saved);
  const nextPhase=phase==='shooting'?'charge':'end_turn';
  const activation=phase==='shooting'?recordShootingActivation:recordFightActivation;
  for(const attempt of [
    ()=>attack(saved,'other-target',1),
    ()=>finishCombatActivation(saved,{unitId:'attacker'}),
    ()=>activation(saved,{unitId:'backup'}),
    ()=>changePhase(saved,{phase:nextPhase})
  ])assert.throws(attempt,/Emergency Disembark/);
  assert.equal(JSON.stringify(saved),snapshot);
  const first=resolveEmergencyDisembark(saved,egress());
  assert.deepEqual(pending(first),['second-passenger']);
  assert.equal(find(first,'eradicators').status,'deployed');
  assert.equal(find(first,'eradicators').transportId,null);
  assert.equal(find(first,'eradicators').wounds,8);
  assert.equal(find(first,'eradicators').battleShocked,true);
  assert.equal(isEmergencyDisembarkChargeRestricted(first,'eradicators'),true);
  assert.throws(()=>attack(first,'other-target',1),/Emergency Disembark/);
  const last=reload(resolveEmergencyDisembark(first,egress('second-passenger',{
    remainingModels:0,remainingWounds:0,position:null
  })));
  assert.deepEqual(pending(last),[]);
  const destructions=getUnitDestructionsForTurn(last,3);
  assert.deepEqual(destructions.map(e=>e.unitId),['impulsor','second-passenger']);
  assert.equal(destructions[1].attackerId,null);
  const losses=getEndgameContext(last).losses;
  assert.equal(losses.filter(e=>e.unitId==='second-passenger' && e.destroyed).length,1);
  assert.equal(losses.find(e=>e.unitId==='second-passenger').source,'Emergency Disembark');
  assert.equal(losses.find(e=>e.unitId==='second-passenger').modelsLost,3);
  assert.equal(losses.find(e=>e.unitId==='second-passenger').attackerId,null);

  assert.equal(find(last,'second-passenger').status,'destroyed');
  assert.equal(find(last,'second-passenger').position,null);
  assert.equal(find(last,'unrelated').status,'embarked');
  assert.equal(find(last,'unrelated').transportId,'other-transport');
  assert.deepEqual(last.commandPoints,original.commandPoints);
  assert.throws(()=>resolveEmergencyDisembark(last,egress()),/destroyed transport/);
  const continued=attack(last,'other-target',1);
  assert.equal(find(continued,'other-target').wounds,5);
  assert.equal(finishCombatActivation(continued,{unitId:'attacker'}).history.at(-1).type,'combat.activation_finished');
  assert.equal(JSON.stringify(original),initial);
});

test('Overwatch destruction requires emergency resolution before leaving Movement and restricts passenger actions',()=>{
  const s=battle('movement'),offer=getOverwatchOffer(s);
  const killed=recordOverwatchUse(s,{triggerKey:offer.triggerKey,firingUnitId:'attacker',targetUnitId:'impulsor',
    timingConfirmed:true,inRangeConfirmed:true,visibilityConfirmed:true,unengagedConfirmed:true,actualDamage:11});
  assert.deepEqual(killed.commandPoints,{p1:2,p2:3});
  assert.deepEqual(pending(killed),['eradicators']);
  const saved=reload(killed);
  assert.equal(getOverwatchOffer(saved),null);
  assert.throws(()=>changePhase(saved,{phase:'shooting'}),/Emergency Disembark/);
  assert.throws(()=>transferMapReserve(saved,{unitId:'eradicators',destination:'battlefield',position:{x:12,y:10}}),/Emergency Disembark/);
  const next=resolveEmergencyDisembark(saved,egress());
  assert.equal(isDisembarkMovementRestricted(next,'eradicators'),true);
  assert.equal(isEmergencyDisembarkChargeRestricted(next,'eradicators'),true);
  assert.equal(isDisembarkMovementRestricted({...next,turn:4},'eradicators'),false);
  assert.equal(isEmergencyDisembarkChargeRestricted({...next,turn:4},'eradicators'),false);
  assert.equal(changePhase(next,{phase:'shooting'}).phase,'shooting');
  assert.deepEqual(next.commandPoints,{p1:2,p2:3});
});

test('manual transport wound correction creates and clears pending emergency passengers without guessing casualties',()=>{
  const s=battle(),killed=adjustUnitWounds(s,{unitId:'impulsor',amount:-11});
  assert.deepEqual(pending(killed),['eradicators']);
  const restored=adjustUnitWounds(killed,{unitId:'impulsor',amount:11});
  assert.deepEqual(pending(restored),[]);
  assert.equal(find(restored,'impulsor').status,'deployed');
  assert.equal(find(restored,'eradicators').status,'embarked');
  assert.equal(find(restored,'eradicators').wounds,9);
  assert.deepEqual(restored.commandPoints,s.commandPoints);
});
