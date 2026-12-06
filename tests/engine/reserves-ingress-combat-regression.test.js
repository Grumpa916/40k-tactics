import test from 'node:test';
import assert from 'node:assert/strict';
import {custodesReminderState} from '../helpers/custodes-reminder-state.js';
import {ADEPTUS_CUSTODES_DATASHEET_DETAILS as sheets} from '../../src/data/adeptus-custodes-datasheet-details.js';
import {transferMapReserve} from '../../src/engine/map-reserve-transitions.js';
import {recordVenatariAbilityUse} from '../../src/engine/venatari-ability-transitions.js';
import {getPendingVenatariIngress,arrivedFromReservesThisTurn} from '../../src/rules/venatari-abilities.js';
import {getProbabilisticUnitProfile,getDatasheetWeaponOptions} from '../../src/rules/saved-roster-combat-profile.js';
import {getExpectedDamage} from '../../src/rules/expected-damage.js';
import {getDamageOutcomeDistribution} from '../../src/rules/damage-outcome-distribution.js';
import {getAttackDamageForecast} from '../../src/rules/attack-damage-forecast.js';
import {changePhase} from '../../src/engine/state-transitions.js';
const clone=s=>JSON.parse(JSON.stringify(s));
const u=(s,id)=>s.units.find(x=>x.id===id);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
const place=(s,id='venatari')=>transferMapReserve(s,{unitId:id,destination:'battlefield',position:{x:12,y:10}});
const reserve=(s,id='venatari')=>transferMapReserve(s,{unitId:id,destination:'reserves'});
function state(kinetic=true,player='p1'){
  const s=custodesReminderState({phase:'movement',activePlayer:player});
  s.battle.round=2;s.turn=3;
  s.armyRosters.p1.detachment=null;s.armyRosters.p1.detachments=[];
  u(s,'trajann').status='destroyed';
  if(kinetic) s.armyRosters.p1.units.find(r=>r.id==='r-venatari').datasheet=clone(sheets['adeptus-custodes:venatari-with-kinetic-destroyers']);
  u(s,'venatari').status='reserves';u(s,'venatari').position=null;
  u(s,'marine').position={x:15,y:10};
  return s;
}
const ranged=s=>getDatasheetWeaponOptions(s,u(s,'venatari'),{type:'ranged'})[0];
const args=(s,w,attacker='venatari')=>({attacker:getProbabilisticUnitProfile(s,u(s,attacker)),target:getProbabilisticUnitProfile(s,u(s,'marine')),weapon:w});
const shooting=s=>({...s,phase:'shooting'});
test('Kinetic Destroyer ingress grants full ranged Hit rerolls in both calculators and forecast; expires next turn',()=>{
  const s=state(),arrived=clone(shooting(place(s))),w=ranged(arrived);
  assert.ok(w);assert.equal(arrivedFromReservesThisTurn(arrived,'venatari'),true);
  const a=args(arrived,w),e=getExpectedDamage(a),d=getDamageOutcomeDistribution(a);
  assert.equal(e.hitReroll,'failed');assert.equal(d.contextualAbilities.hitReroll,'failed');near(e.expectedDamage,d.expectedDamage);
  const base=clone(arrived);base.history=[];
  assert.ok(e.expectedDamage>getExpectedDamage(args(base,w)).expectedDamage);
  const f=getAttackDamageForecast(arrived,{attackerId:'venatari',targetId:'marine',weapon:w});
  assert.ok(f);assert.ok(f.appliedRules.some(r=>r.includes('Strike from the Skies')));near(f.expectedDamage,d.expectedDamage);
  const next={...arrived,turn:arrived.turn+1};assert.notEqual(getExpectedDamage(args(next,w)).hitReroll,'failed');
  const melee={...w,type:'melee'};
  near(getExpectedDamage(args(arrived,melee)).expectedDamage,getExpectedDamage(args(base,melee)).expectedDamage);
  near(getExpectedDamage(args(arrived,w,'venatari2')).expectedDamage,getExpectedDamage(args(base,w,'venatari2')).expectedDamage);
});
test('Lance Venatari and old reviewed-ability wording receive no Kinetic Destroyer ingress reroll',()=>{
  const l=shooting(place(state(false))),w={type:'ranged',name:'Test',characteristics:{attacks:3,skill:3,strength:5,ap:-1,damage:2}};
  assert.notEqual(getExpectedDamage(args(l,w)).hitReroll,'failed');
  const s=shooting(place(state()));
  const ds=s.armyRosters.p1.units.find(r=>r.id==='r-venatari').datasheet;
  ds.abilities.find(a=>a.name==='Strike from the Skies').description='obsolete wording';
  assert.notEqual(getExpectedDamage(args(s,ranged(s))).hitReroll,'failed');
});
test('Swift Ruin authorization survives reload and is consumed after its first placement; manual correction remains available',()=>{
  const s=state(false,'p2'),declared=clone(recordVenatariAbilityUse(s,{playerId:'p1',unitId:'venatari',ruleId:'swift-ruin',phaseEndConfirmed:true,ingressConfirmed:true,cpSpent:0}));
  assert.deepEqual(getPendingVenatariIngress(declared).map(x=>x.id),['venatari']);
  assert.throws(()=>changePhase(declared,{phase:'shooting'}),/Swift Ruin arrival/);
  const arrived=place(declared);
  assert.equal(arrived.history.at(-1).payload.reason,'Swift Ruin');
  const corrected=clone(reserve(arrived));
  assert.deepEqual(getPendingVenatariIngress(corrected),[]);
  const again=place(corrected);
  assert.equal(again.history.at(-1).payload.reason,'Manual live-state correction');
  assert.deepEqual(again.commandPoints,s.commandPoints);
  assert.equal(again.history.filter(e=>e.type==='rules.reminder_used'&&e.payload.ruleId==='swift-ruin').length,1);
});
test('attached Allarus and Trajann reserve transfer is atomic and preserves wound and model data after reload',()=>{
  const s=state();
  const roster=s.armyRosters.p1.units;
  roster.find(r=>r.id==='r-trajann').attachedToBodyguardId='r-allarus';
  roster.find(r=>r.id==='r-wardens').attachedLeaderIds=[];
  roster.find(r=>r.id==='r-allarus').attachedLeaderIds=['r-trajann'];
  Object.assign(u(s,'trajann'),{status:'deployed',wounds:7});
  Object.assign(u(s,'allarus'),{wounds:8,currentStrength:3,models:[{id:'a1',position:{x:20,y:20}},{id:'a2',position:{x:21,y:20}},{id:'a3',position:{x:22,y:20}}]});
  const before=JSON.stringify(s),stored=clone(reserve(s,'allarus'));
  for(const id of ['allarus','trajann']){assert.equal(u(stored,id).status,'reserves');assert.equal(u(stored,id).position,null);}
  assert.throws(()=>place(stored,'trajann'),/bodyguard/);
  const returned=clone(place(stored,'allarus'));
  for(const id of ['allarus','trajann']){
    assert.equal(u(returned,id).status,'deployed');assert.equal(u(returned,id).wounds,u(s,id).wounds);
    assert.deepEqual(u(returned,id).position,{x:12,y:10});
    assert.equal(returned.battlefieldMap.declaredReserves[id],undefined);
    assert.equal(returned.history.filter(e=>e.type==='unit.arrived_from_reserves'&&e.payload.unitId===id).length,1);
  }
  assert.deepEqual(u(returned,'allarus').models.map(m=>m.id),['a1','a2','a3']);
  assert.equal(JSON.stringify(s),before);
});
