import test from 'node:test';
import assert from 'node:assert/strict';
import {findArmyUnitCandidates} from '../../src/data/army-unit-catalog.js';
import {getDatasheetWeaponOptions,getProbabilisticUnitProfile} from '../../src/rules/saved-roster-combat-profile.js';
import {getExpectedDamage} from '../../src/rules/expected-damage.js';
import {getDamageOutcomeDistribution} from '../../src/rules/damage-outcome-distribution.js';
import {getAttackDamageForecast} from '../../src/rules/attack-damage-forecast.js';

// Representative matchups, not a complete or officially certified roster.
// Explicit equipment prevents optional weapons from being silently counted.
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
function side(faction,id,ownerId,modelCount,gear,x){
  const c=findArmyUnitCandidates({faction}).find(u=>u.id===id);
  assert.ok(c,id);
  const roster={...c,id:ownerId+'-roster',datasheetId:id,modelCount,
    equippedWeapons:gear.map(([name,quantity])=>({name,quantity}))};
  const unit={id:ownerId+'-unit',name:c.name,ownerId,status:'deployed',
    startingStrength:modelCount,currentStrength:modelCount,modelCount,
    wounds:modelCount*Number(c.datasheet.characteristics.Wounds),position:{x,y:0},
    metadata:{rosterUnitId:roster.id,datasheetId:id,modelCount}};
  return {roster,unit};
}
function match(c,m,phase='shooting',distance=16){
  const a=side('Adeptus Custodes', 'adeptus-custodes:'+c[0],'p1',c[1],c[2],0);
  const b=side('Space Marines','space-marines:'+m[0],'p2',m[1],m[2],distance);
  return {phase,turn:1,activePlayer:'p1',battle:{status:'active',round:1,activePlayerId:'p1',firstPlayerId:'p1'},
    units:[a.unit,b.unit],armyRosters:{p1:{faction:'Adeptus Custodes',units:[a.roster]},
      p2:{faction:'Space Marines',units:[b.roster]}},history:[],objectives:[]};
}
function option(s,index,name,type){
  const w=getDatasheetWeaponOptions(s,s.units[index],{type}).find(w=>w.name===name);
  assert.ok(w,name);
  return w;
}
function damage(s,index,w){
  const args={attacker:getProbabilisticUnitProfile(s,s.units[index]),
    target:getProbabilisticUnitProfile(s,s.units[1-index]),weapon:w};
  const result=getExpectedDamage(args);
  const distribution=getDamageOutcomeDistribution(args);
  close(distribution.totalProbability,1);
  assert.ok(Number.isFinite(result.expectedDamage)&&result.expectedDamage>=0);
  assert.ok(Number.isFinite(distribution.expectedDamage)&&distribution.expectedDamage>=0);
  return {result,distribution};
}
const erad=['eradicator-squad-with-melta-rifles',3,[['Melta Rifle',2],['Melta Rifle - Hunter',2],['Multi-melta',1],['Multi-melta - Hunter',1]]];
const impulsor=['impulsor',1,[]];

test('Sunday matchup: Caladius carronade uses its equipped profile and vehicle-only Lethal Hits against Impulsor',()=>{
  const s=match(['caladius-annihilator-grav-tank',1,[['Arachnus Blaze Carronade',1],['Twin Lastrum Bolt Cannon',1]]],impulsor);
  const w=option(s,0,'Arachnus Blaze Carronade','ranged');
  assert.equal(w.characteristics.attacks,4);
  assert.equal(w.characteristics.strength,12);
  assert.equal(w.characteristics.damage,'D6+2');
  const {result}=damage(s,0,w);
  assert.ok(result.lethalWounds>0);
  const before=JSON.stringify(s);
  const forecast=getAttackDamageForecast(s,{attackerId:s.units[0].id,targetId:s.units[1].id,weapon:w});
  assert.ok(forecast);
  assert.equal(JSON.stringify(s),before,'forecast must not mutate battle state');
  const reloaded=JSON.parse(before);
  close(getAttackDamageForecast(reloaded,{attackerId:s.units[0].id,targetId:s.units[1].id,weapon:w}).expectedDamage,forecast.expectedDamage);
});

test('Sunday matchup: Eradicator melta profiles apply Guardian Eternal against Telemon',()=>{
  const s=match(['telemon-heavy-dreadnought',1,[['Caestus Fist',1],['Iliastus Accelerator Culverin',1],['Spiculus Bolt Launcher',1],['Twin Neutronium Cascade Projectors',1]]],erad);
  for(const [name,attacks] of [['Melta Rifle',2],['Melta Rifle - Hunter',2],['Multi-melta',2],['Multi-melta - Hunter',2]]){
    const w=option(s,1,name,'ranged');
    assert.match(String(w.characteristics.attacks), /^\d+$/);
    assert.equal(Number(w.characteristics.attacks),attacks);
    const {result,distribution}=damage(s,1,w);
    assert.equal(result.contextualAbilities.damageReduction,1);
    close(result.damagePerUnsavedWound,3);
    close(result.expectedDamage,distribution.expectedDamage);
  }
});

test('Sunday matchup: Galatus cancels the Hunter strength wound advantage at equal effective wound threshold',()=>{
  const s=match(['contemptor-galatus-dreadnought',1,[['Warblade',1],['Warblade (ranged)',1]]],erad);
  const normal=damage(s,1,option(s,1,'Melta Rifle','ranged')).result;
  const hunter=damage(s,1,option(s,1,'Melta Rifle - Hunter','ranged')).result;
  close(normal.woundProbability,1/2);
  close(hunter.woundProbability,1/2);
  assert.ok(hunter.contextualAbilities.appliedRules.some(rule=>rule.includes('Unyielding Ancient')));
  assert.ok(!normal.contextualAbilities.appliedRules.some(rule=>rule.includes('Unyielding Ancient')));
  assert.ok(hunter.expectedDamage>normal.expectedDamage,'Hunter retains its better hit roll');
});

test('Sunday matchup: three axe Allarus scale to nine melee attacks and retain Slayer of Tyrants against a tougher Impulsor',()=>{
  const s=match(['allarus-custodians',3,[['Castellan Axe',3],['Castellan Axe (ranged)',3],['Balistus Grenade Launcher',3]]],impulsor,'fight',1);
  const w=option(s,0,'Castellan Axe','melee');
  assert.equal(w.characteristics.attacks,9);
  assert.equal(w.characteristics.damage,4);
  assert.ok(!getDatasheetWeaponOptions(s,s.units[0],{type:'melee'}).some(w=>w.name==='Guardian Spear'));
  const {result,distribution}=damage(s,0,w);
  const target=getProbabilisticUnitProfile(s,s.units[1]);
  assert.ok(target.characteristics.toughness>8);
  assert.ok(result.contextualAbilities.appliedRules.some(rule=>rule.includes('Slayer of Tyrants')));
  close(result.expectedDamage,distribution.expectedDamage);
});

test('Sunday matchup: three plasma Inceptors scale both alternative modes against five Prosecutors',()=>{
  const standard='Plasma Exterminators - Standard',supercharge='Plasma Exterminators - Supercharge';
  const s=match(['prosecutor-squad',5,[['Boltgun',5],['Gun Stock',5]]],
    ['inceptor-squad',3,[[standard,3],[supercharge,3]]]);
  const a=option(s,1,standard,'ranged'),b=option(s,1,supercharge,'ranged');
  assert.equal(a.characteristics.attacks,6);
  assert.equal(b.characteristics.attacks,6);
  const base=damage(s,1,a),boosted=damage(s,1,b);
  close(base.result.expectedDamage,base.distribution.expectedDamage);
  close(boosted.result.expectedDamage,boosted.distribution.expectedDamage);
  assert.ok(boosted.result.expectedDamage>base.result.expectedDamage);
});
