import { areUnitsEngaged } from '../../src/rules/fight-engagement-state.js';
import { getFightCandidates } from '../../src/rules/fight-candidates.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveEmergencyDisembark } from '../../src/engine/emergency-disembark-transitions.js';
import { getPendingEmergencyDisembarks,isEmergencyDisembarkChargeRestricted } from '../../src/rules/emergency-disembark.js';
import { getCommandRerollBlock } from '../../src/engine/command-reroll-transitions.js';
import { recordChargeOutcome } from '../../src/engine/charge-transitions.js';

const battle=()=>({battle:{status:'active',round:1},turn:1,phase:'shooting',activePlayer:'p1',
  players:[{id:'p1'},{id:'p2'}],commandPoints:{p1:3,p2:2},history:[],
  units:[{id:'transport',ownerId:'p2',status:'destroyed',position:{x:10,y:10}},
    {id:'passenger',ownerId:'p2',name:'Test infantry',status:'embarked',transportId:'transport',startingStrength:3,currentStrength:3,startingWounds:9,wounds:9,keywords:['INFANTRY']},
    {id:'enemy',ownerId:'p1',status:'deployed'}]});
const input={unitId:'passenger',failedRolls:2,rerollResult:4,rerollConfirmed:true,timingConfirmed:true,
  actualHazardDamage:1,remainingModels:3,remainingWounds:8,position:{x:12,y:10},placementConfirmed:true};

test('pending passengers survive reload; re-roll spends owner CP before placement and Battle-shock',()=>{
  const original=battle();
  assert.equal(getPendingEmergencyDisembarks(JSON.parse(JSON.stringify(original)))[0].id,'passenger');
  const next=resolveEmergencyDisembark(original,input), passenger=next.units.find(u=>u.id==='passenger');
  assert.deepEqual(next.commandPoints,{p1:3,p2:1});
  assert.equal(original.units[1].status,'embarked');
  assert.equal(passenger.status,'deployed'); assert.equal(passenger.transportId,null);
  assert.equal(passenger.wounds,8); assert.equal(passenger.battleShocked,true);
  assert.deepEqual(passenger.position,{x:12,y:10});
  assert.equal(getPendingEmergencyDisembarks(next).length,0);
  assert.equal(next.history.at(-1).payload.mortalWoundsGenerated,1);
  assert.ok(next.history.findIndex(e=>e.type==='core.command_reroll_used')<next.history.findIndex(e=>e.type==='battle_shock.status_changed'));
  assert.equal(isEmergencyDisembarkChargeRestricted(next,'passenger'),true);
  assert.equal(isEmergencyDisembarkChargeRestricted({...next,turn:2},'passenger'),false);
  assert.throws(()=>recordChargeOutcome({...next,phase:'charge',activePlayer:'p2'},{unitId:'passenger',succeeded:true,targetIds:['enemy'],measuredDistances:{enemy:4}}),/Emergency Disembark/);
  assert.throws(()=>resolveEmergencyDisembark(next,input),/destroyed transport/);
});

test('invalid or unavailable re-roll is atomic; ordinary embarked re-roll remains blocked',()=>{
  const s=battle();
  assert.match(getCommandRerollBlock(s,{unitId:'passenger',rollType:'save'}),/deployed/);
  assert.throws(()=>resolveEmergencyDisembark({...s,commandPoints:{p1:3,p2:0}},input),/Not enough/);
  assert.throws(()=>resolveEmergencyDisembark({...s,units:s.units.map(u=>u.id==='passenger'?{...u,battleShocked:true}:u)},input),/Battle-shocked/);
  assert.throws(()=>resolveEmergencyDisembark(s,{...input,actualHazardDamage:2}),/must not exceed/);
  assert.throws(()=>resolveEmergencyDisembark(s,{...input,timingConfirmed:false}),/Confirm/);
  assert.throws(()=>resolveEmergencyDisembark({...s,units:s.units.map(u=>u.id==='transport'?{...u,status:'deployed'}:u)},input),/destroyed transport/);
  assert.equal(s.commandPoints.p2,2); assert.equal(s.history.length,0);
});

test('no re-roll records damage and no CP; complete loss does not deploy a marker',()=>{
  const s=battle();
  const next=resolveEmergencyDisembark(s,{...input,rerollResult:null,actualHazardDamage:2,remainingModels:3,remainingWounds:7});
  assert.equal(next.commandPoints.p2,2);
  const lost=resolveEmergencyDisembark(s,{...input,rerollResult:null,actualHazardDamage:2,remainingModels:0,remainingWounds:0,position:null});
  assert.equal(lost.units[1].status,'destroyed'); assert.equal(lost.units[1].position,null);
  assert.equal(lost.units[1].transportId,null);
});

function trackedBattle() {
  const s=battle();
  s.units[1]={...s.units[1],models:['m1','m2','m3'].map(id=>({id,position:{x:10,y:10}})),
    liveWargear:{activeSelections:{'melta rifle':2,'multi melta':1},modelsRemaining:3}};
  return s;
}
const partial={...input,rerollResult:null,failedRolls:3,actualHazardDamage:3,
  remainingModels:2,remainingWounds:6,removedModelIds:['m3'],
  survivingSelections:{'melta rifle':2,'multi melta':0}};
test('explicit emergency casualty retains surviving model IDs, placement and weapon counts',()=>{
  const s=trackedBattle(),snapshot=JSON.stringify(s);
  const next=resolveEmergencyDisembark(s,partial);
  const passenger=next.units[1];
  assert.deepEqual(passenger.models.map(m=>m.id),['m1','m2']);
  assert.ok(passenger.models.every(m=>m.position.x===12&&m.position.y===10));
  assert.equal(passenger.currentStrength,2);
  assert.equal(passenger.liveWargear.activeSelections['multi melta'],0);
  assert.equal(passenger.liveWargear.modelsRemaining,2);
  assert.deepEqual(next.history.at(-1).payload.removedModelIds,['m3']);
  assert.equal(JSON.stringify(s),snapshot);
});
test('missing, duplicate, foreign model IDs or invalid weapon quantities fail atomically',()=>{
  const s=trackedBattle(),snapshot=JSON.stringify(s);
  for(const ids of [[],['m1','m1'],['other']])
    assert.throws(()=>resolveEmergencyDisembark(s,{...partial,removedModelIds:ids}),/tracked model|belonging/);
  for(const quantities of [null,{'melta rifle':2},{'melta rifle':3,'multi melta':0},{'melta rifle':2,'multi melta':-1}])
    assert.throws(()=>resolveEmergencyDisembark(s,{...partial,survivingSelections:quantities}),/wargear|surviving quantity/);
  assert.equal(JSON.stringify(s),snapshot);
});
test('all passengers lost clears tracked models, active gear and stale deployment entries',()=>{
  const s=trackedBattle();
  s.battlefieldMap={declaredReserves:{passenger:true},actualDeployment:{passenger:{x:10,y:10}}};
  const next=resolveEmergencyDisembark(s,{...partial,remainingModels:0,remainingWounds:0,position:null,removedModelIds:[],survivingSelections:null});
  assert.deepEqual(next.units[1].models,[]);
  assert.deepEqual(next.units[1].liveWargear.activeSelections,{'melta rifle':0,'multi melta':0});
  assert.equal(next.battlefieldMap.declaredReserves.passenger,undefined);
  assert.equal(next.battlefieldMap.actualDeployment.passenger,undefined);
  assert.equal(getPendingEmergencyDisembarks(next).length,0);
});
test('no casualties cannot silently remove extra wounds',()=>{
  assert.throws(()=>resolveEmergencyDisembark(battle(),{...input,remainingWounds:7}),/must match/);
});

function attachedBattle(bodyguardStatus,leaderStatus) {
  const s=battle();
  s.armyRosters={p2:{units:[{id:'r-body',name:'Bodyguard',modelCount:3},{id:'r-leader',name:'Leader',modelCount:1,attachedToBodyguardId:'r-body'}]}};
  s.units[1]={...s.units[1],metadata:{rosterUnitId:'r-body'},status:bodyguardStatus,
    ...(bodyguardStatus==='destroyed'?{wounds:0,currentStrength:0}: {})};
  s.units.push({id:'leader',name:'Leader',ownerId:'p2',status:leaderStatus,transportId:'transport',metadata:{rosterUnitId:'r-leader'},startingStrength:1,currentStrength:leaderStatus==='destroyed'?0:1,startingWounds:4,wounds:leaderStatus==='destroyed'?0:4,keywords:['INFANTRY','CHARACTER']});
  return s;
}
test('a destroyed attached leader is not revived when surviving bodyguards disembark',()=>{
  const s=attachedBattle('embarked','destroyed');
  const next=resolveEmergencyDisembark(s,input);
  assert.equal(next.units.find(u=>u.id==='leader').status,'destroyed');
  assert.equal(next.units[1].status,'deployed');
});
test('a surviving embarked leader whose bodyguard is destroyed remains pending and can resolve',()=>{
  const s=attachedBattle('destroyed','embarked');
  assert.deepEqual(getPendingEmergencyDisembarks(s).map(u=>u.id),['leader']);
  const next=resolveEmergencyDisembark(s,{...input,unitId:'leader',failedRolls:0,rerollResult:null,actualHazardDamage:0,remainingModels:1,remainingWounds:4});
  assert.equal(next.units.find(u=>u.id==='leader').status,'deployed');
  assert.equal(next.units[1].status,'destroyed');
  assert.equal(getPendingEmergencyDisembarks(next).length,0);
});
const formationInput={...input,failedRolls:2,memberResults:[
  {unitId:'passenger',actualHazardDamage:1,remainingModels:3,remainingWounds:8,position:{x:12,y:10}},
  {unitId:'leader',actualHazardDamage:0,remainingModels:1,remainingWounds:4,position:{x:12,y:11}}
]};
test('intact formation resolves one shared roll and one CP with explicit surviving members',()=>{
  const s=attachedBattle('embarked','embarked'),snapshot=JSON.stringify(s);
  assert.deepEqual(getPendingEmergencyDisembarks(s).map(u=>u.id),['passenger']);
  assert.throws(()=>resolveEmergencyDisembark(s,input),/explicit result/);
  const next=resolveEmergencyDisembark(s,formationInput);
  assert.equal(next.commandPoints.p2,1);
  assert.equal(getPendingEmergencyDisembarks(next).length,0);
  for(const id of ['passenger','leader']){
    const u=next.units.find(x=>x.id===id);
    assert.equal(u.status,'deployed');assert.equal(u.transportId,null);assert.equal(u.battleShocked,true);
    assert.equal(isEmergencyDisembarkChargeRestricted(next,id),true);
  }
  assert.equal(next.history.filter(e=>e.type==='core.command_reroll_used').length,1);
  assert.equal(next.history.filter(e=>e.type==='unit.emergency_disembarked').length,2);
  assert.equal(JSON.stringify(s),snapshot);
});
test('attached formation allocation rejects duplicate, missing or excessive member damage atomically',()=>{
  const s=attachedBattle('embarked','embarked'),snapshot=JSON.stringify(s);
  const [body,leader]=formationInput.memberResults;
  for(const memberResults of [[body],[body,body],[body,{...leader,unitId:'enemy'}]])
    assert.throws(()=>resolveEmergencyDisembark(s,{...formationInput,memberResults}),/explicit result/);
  assert.throws(()=>resolveEmergencyDisembark(s,{...formationInput,memberResults:[body,{...leader,actualHazardDamage:1,remainingWounds:3}]}),/must not exceed/);
  assert.equal(JSON.stringify(s),snapshot);
});
test('bodyguard destruction and surviving leader are committed together with distinct placement',()=>{
  const s=attachedBattle('embarked','embarked');
  const next=resolveEmergencyDisembark(s,{...formationInput,rerollResult:null,memberResults:[
    {unitId:'passenger',actualHazardDamage:2,remainingModels:0,remainingWounds:0,position:null},
    formationInput.memberResults[1]
  ]});
  assert.equal(next.units[1].status,'destroyed');
  assert.equal(next.units[1].position,null);
  assert.equal(next.units.find(u=>u.id==='leader').status,'deployed');
  assert.deepEqual(next.units.find(u=>u.id==='leader').position,{x:12,y:11});
  assert.equal(getPendingEmergencyDisembarks(next).length,0);
  assert.equal(next.commandPoints.p2,2);
});
test('leader destruction or complete formation loss does not restore any passenger',()=>{
  const s=attachedBattle('embarked','embarked');
  const [body,leader]=formationInput.memberResults;
  const lostLeader={...leader,remainingModels:0,remainingWounds:0,position:null};
  const next=resolveEmergencyDisembark(s,{...formationInput,memberResults:[body,lostLeader]});
  assert.equal(next.units[1].status,'deployed');
  assert.equal(next.units.find(u=>u.id==='leader').status,'destroyed');
  const all=resolveEmergencyDisembark(s,{...formationInput,memberResults:[{...body,remainingModels:0,remainingWounds:0,position:null},lostLeader]});
  assert.equal(all.units[1].status,'destroyed');
  assert.equal(all.units.find(u=>u.id==='leader').status,'destroyed');
  assert.equal(getPendingEmergencyDisembarks(all).length,0);
});
test('Battle-shocked embarked leader prevents formation Command Re-roll',()=>{
  const s=attachedBattle('embarked','embarked');
  s.units.find(u=>u.id==='leader').battleShocked=true;
  assert.throws(()=>resolveEmergencyDisembark(s,formationInput),/Battle-shocked/);
});

test('legal engaged Emergency Disembark establishes combat eligibility only after explicit confirmation',()=>{
 const s={...battle(),phase:'fight'};
 const args={...input,rerollResult:null,failedRolls:0,actualHazardDamage:0,remainingWounds:9,engagedEnemyIds:['enemy']};
 assert.throws(()=>resolveEmergencyDisembark(s,args),/Confirm legal engaged/);
 assert.throws(()=>resolveEmergencyDisembark(s,{...args,engagedEnemyIds:['transport'],engagedPlacementConfirmed:true}),/deployed enemy/);
 const next=resolveEmergencyDisembark(s,{...args,engagedPlacementConfirmed:true});
 assert.equal(areUnitsEngaged(next,'passenger','enemy'),true);
 assert.ok(getFightCandidates(next).normal.includes('passenger'));
});
