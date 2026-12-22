import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {importWarhammerAppRoster} from '../../src/state/warhammer-app-roster-import.js';
import {ARMY_UNIT_CATALOG} from '../../src/data/army-unit-catalog.js';
import {getCombatFormationWeaponOptions,getProbabilisticUnitProfile} from '../../src/rules/saved-roster-combat-profile.js';
import {getExpectedDamage} from '../../src/rules/expected-damage.js';
import {getAttackDamageForecast} from '../../src/rules/attack-damage-forecast.js';
import {renderCombatAttackReference} from '../../src/ui/combat-attack-reference.js';

const fixture=readFileSync(new URL('../fixtures/jared-funfex-dec20.txt',import.meta.url),'utf8');
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,String(a)+' != '+String(b));
function setup() {
  const roster=importWarhammerAppRoster({text:fixture,faction:'Tyranids',name:'Funfex',pointsLimit:2000,id:'funfex'}).roster;
  const terror=roster.units.find(u=>u.name==='The Red Terror');
  const custodes=ARMY_UNIT_CATALOG.find(u=>u.id==='adeptus-custodes:allarus-custodians');
  const live=(id,ownerId,name,rosterUnitId,models,wounds)=>({
    id,ownerId,name,status:'deployed',position:{x:5,y:5},metadata:{rosterUnitId,modelCount:models},
    startingStrength:models,currentStrength:models,startingWounds:wounds,wounds
  });
  const state={phase:'fight',turn:1,activePlayer:'p1',battle:{status:'active',round:1,activePlayerId:'p1'},
    players:[{id:'p1'},{id:'p2'}],history:[],objectives:[],
    armyRosters:{p1:roster,p2:{faction:'Adeptus Custodes',units:[
      {id:'ac',datasheetId:custodes.id,datasheet:custodes.datasheet,modelCount:3}]}},
    units:[live('trt','p1',terror.name,terror.id,1,9),live('target','p2','Allarus Custodians','ac',3,18)]};
  const weapons=getCombatFormationWeaponOptions(state,state.units[0],{type:'melee'});
  const weapon=weapons.find(w=>w.profileName==='Gaping maw');
  assert.ok(weapon);
  const [attacker,target]=state.units.map(u=>getProbabilisticUnitProfile(state,u));
  const render=w=>renderCombatAttackReference(state,{phase:'fight',attackerId:'trt',targetId:'target',weapons,selectedWeaponId:w.id,selectableWeapons:true});
  return {state,attacker,target,weapon,render,talons:weapons.find(w=>w.profileName==='Scything talons')};
}

test('Gaping maw vs full Allarus: both 5 and 6 bypass saves, Aegis still applies',()=>{
  const {state,attacker,target,weapon,render,talons}=setup();
  const forecast=getAttackDamageForecast(state,{attackerId:'trt',targetId:'target',weapon,includeAllocation:true});
  close(forecast.allocation.expectedDamage,20/27);
  close(getExpectedDamage({attacker,target,weapon}).expectedDamage,20/27);
  assert.ok(forecast.appliedRules.some(x=>x.startsWith('Swallow Whole')));
  assert.ok(forecast.appliedRules.some(x=>x.startsWith('Aegis')));
  assert.match(render(weapon),/Swallow Whole active/);
  assert.doesNotMatch(render(talons),/Swallow Whole active/);
  close(getExpectedDamage({attacker,target,weapon:talons}).expectedDamage,10/3);
});

test('Swallow Whole requires an eligible target and The Red Terror',()=>{
  const {attacker,target,weapon}=setup();
  const damage=(keyword,source=attacker)=>getExpectedDamage({attacker:source,target:{...target,keywords:[keyword]},weapon});
  for(const key of ['Infantry','Mounted','Beasts']) close(damage(key).criticalWoundProbability,1/3);
  for(const key of ['Vehicle','Monster','']) close(damage(key).criticalWoundProbability,1/6);
  close(damage('Infantry',{...attacker,keywords:[]}).criticalWoundProbability,1/6);
});

test('A wound bonus does not promote a modified success to a critical wound',()=>{
  const {attacker,target,weapon}=setup();
  const boosted={...weapon,characteristics:{...weapon.characteristics,woundModifier:-1}};
  const result=getExpectedDamage({attacker,target,weapon:boosted});
  close(result.criticalWoundProbability,1/3);
  close(result.expectedDamage,20/27 + (5/6)*(1/6)*(1/6)*4);
});
