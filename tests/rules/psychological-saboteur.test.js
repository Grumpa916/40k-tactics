import {resolveAttackContext} from '../../src/rules/resolved-attack-context.js';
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
  const neuro=roster.units.find(u=>u.name==='Neurolictor');
  const custodes=ARMY_UNIT_CATALOG.find(u=>u.id==='adeptus-custodes:allarus-custodians');
  const live=(id,ownerId,name,rosterUnitId,models,wounds)=>({
    id,ownerId,name,status:'deployed',position:{x:5,y:5},metadata:{rosterUnitId,modelCount:models},
    startingStrength:models,currentStrength:models,startingWounds:wounds,wounds
  });
  const state={phase:'fight',turn:1,activePlayer:'p1',battle:{status:'active',round:1,activePlayerId:'p1'},
    players:[{id:'p1'},{id:'p2'}],history:[],objectives:[],
    armyRosters:{p1:roster,p2:{faction:'Adeptus Custodes',units:[
      {id:'ac',datasheetId:custodes.id,datasheet:custodes.datasheet,modelCount:3}]}},
    units:[live('neu','p1',neuro.name,neuro.id,1,7),live('target','p2','Allarus Custodians','ac',3,18)]};
  const weapons=getCombatFormationWeaponOptions(state,state.units[0],{type:'melee'});
  const weapon=weapons.find(w=>w.profileName==='Piercing claws and talons');
  assert.ok(weapon);
  const [source,ac]=state.units;
  ac.position.x=17;
  ac.battleShocked=true;
  const profile=u=>getProbabilisticUnitProfile(state,u);
  const forecast=()=>getAttackDamageForecast(state,{attackerId:source.id,targetId:ac.id,weapon,includeAllocation:true});
  const render=(a,t,w)=>renderCombatAttackReference(state,{phase:state.phase,attackerId:a.id,targetId:t.id,
    weapons:[w],selectedWeaponId:w.id,selectableWeapons:true});
  const gunner=roster.units.find(u=>u.name==='Exocrine');
  const ex=live('ex','p1',gunner.name,gunner.id,1,14);
  ex.position.x=40;
  state.units.push(ex);
  return {state,source,ac,weapon,profile,forecast,render,ex};
}

test('Neurolictor vs Allarus at 12 inches: shock toggles the forecast and reminder',()=>{
  const {source,ac,weapon,forecast,render}=setup();
  close(forecast().allocation.expectedDamage,1.25);
  assert.match(render(source,ac,weapon),/Psychological Saboteur/);
  ac.battleShocked=false;
  close(forecast().allocation.expectedDamage,5/6);
  assert.doesNotMatch(render(source,ac,weapon),/Psychological Saboteur/);
  ac.battleShock={status:'battle-shocked'};
  ac.position.x=17.01;
  close(forecast().allocation.expectedDamage,5/6);
  ac.models=[{position:{x:16,y:5}},{position:{x:20,y:5}}];
  close(forecast().allocation.expectedDamage,1.25);
  ac.models[0].destroyed=true;
  close(forecast().allocation.expectedDamage,5/6);
});

test('A distant friendly Exocrine benefits once, only from living deployed sources',()=>{
  const {state,source,ac,ex,profile,render}=setup();
  state.phase='shooting';
  const gun=getCombatFormationWeaponOptions(state,ex,{type:'ranged'})[0];
  assert.ok(gun);
  const benefit=()=>getExpectedDamage({attacker:profile(ex),target:profile(ac),weapon:gun}).contextualAbilities.appliedRules.filter(x=>x.startsWith('Psychological'));
  assert.equal(benefit().length,1);
  assert.match(render(ex,ac,gun),/Psychological Saboteur/);
  const second={...source,id:'neu2'};
  state.units.push(second);
  assert.equal(benefit().length,1);
  second.status='reserves';
  source.wounds=0;
  assert.equal(benefit().length,0);
  source.wounds=7;
  source.position=null;
  assert.equal(benefit().length,0);
  source.position={x:5,y:5};
  source.ownerId=ac.ownerId;
  assert.equal(benefit().length,0);
});

test('Shocked Allarus attacking a different unit: both phases, caps, Torrent and Salvus',()=>{
  const {state,ac,profile,ex,render}=setup();
  const attacker=profile(ac),target=profile(ex);
  for(const type of ['melee','ranged']){
    state.phase=type==='melee'?'fight':'shooting';
    const weapon={type,id:'test',name:'Test',characteristics:{skill:3,attacks:2,strength:8,damage:1,ap:-1}};
    const hit=(extra={},unit=attacker)=>resolveAttackContext({attacker:unit,target,weapon:{...weapon,characteristics:{...weapon.characteristics,...extra}}}).rolls.hit;
    assert.equal(hit(),4);
    assert.equal(hit({hitModifier:1}),4);
    assert.equal(hit({hitModifier:-1}),3);
    assert.match(render(ac,ex,weapon),/Psychological Saboteur/);
    if(type==='ranged'){
      assert.equal(hit({torrent:true}),null);
      assert.equal(hit({}, {...attacker,combatRules:{...attacker.combatRules,effects:['katah-salvus']}}),3);
    }
    ac.battleShocked=false;
    assert.equal(hit({},profile(ac)),3);
    ac.battleShocked=true;
  }
});
