import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {importWarhammerAppRoster} from '../../src/state/warhammer-app-roster-import.js';
import {ARMY_UNIT_CATALOG} from '../../src/data/army-unit-catalog.js';
import {getCombatFormationWeaponOptions,getProbabilisticUnitProfile} from '../../src/rules/saved-roster-combat-profile.js';
import {getRecordedCombatRules} from '../../src/rules/recorded-combat-rules.js';
import {getExpectedDamage} from '../../src/rules/expected-damage.js';
import {getAttackDamageForecast} from '../../src/rules/attack-damage-forecast.js';
import {renderCombatAttackReference} from '../../src/ui/combat-attack-reference.js';

const fixture=readFileSync(new URL('../fixtures/jared-funfex-dec20.txt',import.meta.url),'utf8');
const effect='tyranid-synapse-melee-strength';
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,String(a)+' != '+String(b));
function setup(){
  const roster=importWarhammerAppRoster({text:fixture,faction:'Tyranids',name:'Funfex',pointsLimit:2000,id:'funfex'}).roster;
  const body=roster.units.find(u=>u.name==='Tyrant Guard');
  const leader=roster.units.find(u=>u.name==='Hive Tyrant');
  const custodes=ARMY_UNIT_CATALOG.find(u=>u.id==='adeptus-custodes:allarus-custodians');
  assert.ok(body&&leader&&custodes?.datasheet);
  assert.equal(leader.attachedToBodyguardId,body.id);
  assert.equal(body.equippedWargear.find(w=>w.name==='Crushing claws and rending claws')?.quantity,3);
  const live=(id,ownerId,name,rosterId,models,per,x)=>({
    id,ownerId,name,status:'deployed',position:{x,y:5},
    metadata:{rosterUnitId:rosterId,modelCount:models},
    startingStrength:models,currentStrength:models,startingWounds:models*per,wounds:models*per
  });
  const state={phase:'fight',turn:1,activePlayer:'p1',
    battle:{status:'active',round:1,activePlayerId:'p1'},
    players:[{id:'p1'},{id:'p2'}],history:[],objectives:[],
    armyRosters:{p1:roster,p2:{faction:'Adeptus Custodes',units:[
      {id:'r-allarus',datasheetId:custodes.id,datasheet:custodes.datasheet,modelCount:3}]}},
    units:[live('guard','p1','Tyrant Guard',body.id,3,4,4),
      live('tyrant','p1','Hive Tyrant',leader.id,1,10,4),
      live('allarus','p2','Allarus Custodians','r-allarus',3,6,6)]};
  const weapon=getCombatFormationWeaponOptions(state,state.units[0],{type:'melee'})
    .find(w=>w.sourceUnitId==='guard'&&w.profileName==='Crushing claws and rending claws');
  assert.ok(weapon);
  assert.equal(weapon.characteristics.attacks,6);
  assert.equal(weapon.characteristics.strength,8);
  assert.equal(weapon.characteristics.twinLinked,true);
  return {state,weapon};
}
const profile=(s,id)=>getProbabilisticUnitProfile(s,s.units.find(u=>u.id===id));
const damage=(s,weapon)=>getExpectedDamage({attacker:profile(s,'guard'),target:profile(s,'allarus'),weapon});

test('C-08C: living attached Hive Tyrant grants +1 Strength to Tyrant Guard crushing claws',()=>{
  const {state:s,weapon}=setup(),before=JSON.stringify(s);
  assert.ok(getRecordedCombatRules(s,s.units[0]).effects.includes(effect));
  assert.ok(getRecordedCombatRules(s,s.units[1]).effects.includes(effect));
  const result=damage(s,weapon);
  close(result.expectedDamage,8/3);
  assert.equal(result.woundReroll,'failed');
  assert.ok(result.contextualAbilities.appliedRules.some(x=>x.startsWith('Synapse:')));
  const forecast=getAttackDamageForecast(s,{attackerId:'guard',targetId:'allarus',weapon,includeAllocation:true});
  assert.ok(forecast);
  assert.equal(forecast.allocation.available,true,forecast.allocation.reason);
  close(forecast.allocation.expectedDamage,8/3);
  assert.ok(forecast.appliedRules.some(x=>x.startsWith('Synapse:')));
  const html=renderCombatAttackReference(s,{phase:'fight',attackerId:'guard',targetId:'allarus',
    weapons:getCombatFormationWeaponOptions(s,s.units[0],{type:'melee'}),selectedWeaponId:weapon.id,selectableWeapons:true});
  assert.match(html,/Synapse active/);
  assert.equal(JSON.stringify(s),before,'preview must not mutate battle');
});

test('C-08C: destroyed, zero-wound, or detached Hive Tyrant removes the Synapse bonus',()=>{
  const cases=[
    ['destroyed',s=>{s.units[1].status='destroyed';s.units[1].wounds=0;}],
    ['zero wounds',s=>{s.units[1].wounds=0;}],
    ['detached',s=>{
      const b=s.armyRosters.p1.units.find(u=>u.name==='Tyrant Guard');
      const l=s.armyRosters.p1.units.find(u=>u.name==='Hive Tyrant');
      b.attachedLeaderIds=[];l.attachedToBodyguardId=null;
    }],
    ['stale reverse attachment',s=>{
      s.armyRosters.p1.units.find(u=>u.name==='Hive Tyrant').attachedToBodyguardId=null;
    }]
  ];
  for(const [label,change] of cases){
    const {state:s,weapon}=setup();change(s);
    assert.ok(!getRecordedCombatRules(s,s.units[0]).effects.includes(effect),label);
    const result=damage(s,weapon);
    close(result.expectedDamage,9/4);
    assert.equal(result.woundReroll,'failed',label);
    assert.ok(!result.contextualAbilities.appliedRules.some(x=>x.startsWith('Synapse:')),label);
  }
});

test('C-08C: no ranged Strength increase and no inferred external Synapse from center pins',()=>{
  const {state:s,weapon}=setup();
  const ranged={id:'gun',type:'ranged',name:'Test gun',characteristics:{
    attacks:6,skill:4,strength:8,ap:-2,damage:2,twinLinked:true,range:24}};
  const rangedResult=getExpectedDamage({attacker:profile(s,'guard'),target:profile(s,'allarus'),weapon:ranged});
  close(rangedResult.expectedDamage,9/4);
  assert.ok(!rangedResult.contextualAbilities.appliedRules.some(x=>x.startsWith('Synapse:')));
  const b=s.armyRosters.p1.units.find(u=>u.name==='Tyrant Guard');
  const l=s.armyRosters.p1.units.find(u=>u.name==='Hive Tyrant');
  b.attachedLeaderIds=[];l.attachedToBodyguardId=null;
  s.units[1].position={x:4.2,y:5};
  assert.ok(!getRecordedCombatRules(s,s.units[0]).effects.includes(effect));
  close(damage(s,weapon).expectedDamage,9/4);
});

test('C-08C: living native Synapse leader retains own melee Strength after bodyguard loss',()=>{
  const {state:s}=setup();
  s.units[0].status='destroyed';s.units[0].wounds=0;s.units[0].currentStrength=0;
  assert.ok(getRecordedCombatRules(s,s.units[1]).effects.includes(effect));
  const weapon=getCombatFormationWeaponOptions(s,s.units[1],{type:'melee'})
    .find(w=>w.profileName==='Monstrous bonesword and lash whip');
  assert.ok(weapon);
  const result=getExpectedDamage({attacker:profile(s,'tyrant'),target:profile(s,'allarus'),weapon});
  assert.ok(result.contextualAbilities.appliedRules.some(x=>x.startsWith('Synapse:')));
});
