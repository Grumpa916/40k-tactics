import test from 'node:test';
import assert from 'node:assert/strict';
import {findArmyUnitCandidates} from '../../src/data/army-unit-catalog.js';
import {createArmyRoster} from '../../src/state/army-roster-library.js';
import {createGameState} from '../../src/state/game-state.js';
import {applyArmyRosterToBattle} from '../../src/engine/army-roster-transitions.js';
import {setMoritoiUpgrade,validateRosterUnitUpgrades} from '../../src/rules/custodes-unit-upgrades.js';
import {buildManualWargearLoadout} from '../../src/rules/wargear-loadout-validation.js';
import {hydrateReviewedFixedCustodesLoadout} from '../../src/rules/custodes-fixed-wargear.js';
import {getDatasheetWeaponOptions,getEquippedWeaponReferences,getProbabilisticUnitProfile} from '../../src/rules/saved-roster-combat-profile.js';
import {getExpectedDamage} from '../../src/rules/expected-damage.js';
import {getDamageOutcomeDistribution} from '../../src/rules/damage-outcome-distribution.js';
import {getAttackDamageForecast} from '../../src/rules/attack-damage-forecast.js';
import {getCustodesMoritoiContext} from '../../src/rules/custodes-tactical-advisor.js';
import {buildAttackProfile} from '../../src/rules/combat-profile.js';
import {getContextualWeaponProfile} from '../../src/rules/contextual-weapon-abilities.js';

const clone=s=>JSON.parse(JSON.stringify(s));
const near=(a,b)=>assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<1e-8,`${a} != ${b}`);
function make(id,key){
  const c=findArmyUnitCandidates({faction:'Adeptus Custodes'}).find(x=>x.id==='adeptus-custodes:'+key);
  assert.ok(c,key);
  const raw={id,name:c.name,datasheetId:c.id,datasheet:structuredClone(c.datasheet),pointsOptions:c.pointsOptions,modelCount:1,points:c.defaultPoints};
  if(key==='telemon-heavy-dreadnought'){
    const selections=[{name:'Spiculus Bolt Launcher',quantity:1},{name:'Caestus Fist',quantity:1},{name:'Twin Neutronium Cascade Projectors',quantity:1},{name:'Iliastus Accelerator Culverin',quantity:1}];
    return {...raw,...buildManualWargearLoadout(raw,selections)};
  }
  return hydrateReviewedFixedCustodesLoadout(raw);
}
function army(upgraded=true,detachments=['Might of the Moritoi']){
  let r=createArmyRoster({id:'moritoi-test',name:'Moritoi regression',faction:'Adeptus Custodes',pointsLimit:2000,detachments,units:[make('galatus','contemptor-galatus-dreadnought'),make('telemon','telemon-heavy-dreadnought'),make('other','contemptor-galatus-dreadnought')]});
  if(upgraded){r=setMoritoiUpgrade(r,'telemon','Augury Uplink');r=setMoritoiUpgrade(r,'galatus','Memento Moritoi');}
  return r;
}
function battle(upgraded=true,phase='shooting',detachments){
  const r=army(upgraded,detachments);
  const initial=createGameState({phase:'setup',battle:{id:'b',status:'setup',round:0},players:[{id:'p1'},{id:'p2'}]});
  const s=applyArmyRosterToBattle(initial,{roster:r,playerId:'p1',snapshotId:'moritoi-test'});
  Object.assign(s,{phase,turn:1,activePlayer:'p1'});
  Object.assign(s.battle,{status:'active',round:1,firstPlayerId:'p1',activePlayerId:'p1'});
  for(const u of s.units){u.status='deployed';u.position={x:20,y:20};}
  s.units.push({id:'enemy',name:'Enemy vehicle',ownerId:'p2',status:'deployed',position:{x:36,y:20},wounds:12,startingWounds:12,keywords:['Vehicle'],profile:{characteristics:{toughness:10,save:3,ballisticSkill:3,weaponSkill:3}}});
  return s;
}
const live=(s,id)=>s.units.find(u=>u.metadata?.rosterUnitId===id||u.id===id);
const profile=(s,id)=>getProbabilisticUnitProfile(s,live(s,id));
const weapons=(s,id,type)=>getDatasheetWeaponOptions(s,live(s,id),{type});
const blade=s=>weapons(s,'galatus','melee').find(w=>w.name==='Warblade');
const weapon=(type='ranged',damage=3)=>({id:'incoming',name:'Controlled incoming attack',type,characteristics:{attacks:4,skill:3,strength:12,ap:-2,damage,range:24}});
const args=(s,attacker,target,w)=>({attacker:profile(s,attacker),target:profile(s,target),weapon:w});
const contextual=a=>getContextualWeaponProfile({...a,profile:buildAttackProfile(a)});
const mean=a=>getDamageOutcomeDistribution(a).expectedDamage;

test('Augury and Memento persist independently and neither changes the other Dreadnought',()=>{
  const r=army(),s=battle(),base=battle(false),saved=clone(s);
  assert.deepEqual(validateRosterUnitUpgrades(r),[]);
  assert.equal(r.units.find(u=>u.id==='telemon').points,330);
  assert.equal(r.units.find(u=>u.id==='galatus').points,260);
  assert.equal(profile(saved,'telemon').characteristics.damagePrevention,5);
  assert.notEqual(profile(saved,'galatus').characteristics.damagePrevention,5);
  assert.notEqual(profile(saved,'other').characteristics.damagePrevention,5);
  assert.deepEqual(weapons(saved,'other','melee'),weapons(base,'other','melee'));
  assert.deepEqual(weapons(saved,'telemon','melee'),weapons(base,'telemon','melee'));
});

test('Memento modifies Warblade A/S/D exactly once in reference, live weapon and forecast, never ranged',()=>{
  const s=battle(true,'fight'),base=battle(false,'fight'),w=blade(s),b=blade(base);
  assert.ok(w&&b);
  for(const key of ['attacks','strength','damage']) assert.equal(Number(w.characteristics[key]),Number(b.characteristics[key])+1,key);
  const ref=getEquippedWeaponReferences(s,live(s,'galatus')).find(x=>x.weapon.name==='Warblade');
  assert.ok(ref);
  for(const key of ['attacks','strength','damage']) assert.equal(Number(ref.weapon[key]),Number(w.characteristics[key]),key);
  assert.deepEqual(weapons(s,'galatus','ranged'),weapons(base,'galatus','ranged'));
  const a=args(s,'galatus','enemy',w),normal=args(base,'galatus','enemy',b);
  near(getExpectedDamage(a).expectedDamage,mean(a));
  assert.ok(mean(a)>mean(normal));
  const before=JSON.stringify(s),f=getAttackDamageForecast(s,{attackerId:live(s,'galatus').id,targetId:'enemy',weapon:w});
  assert.ok(f);near(f.expectedDamage,mean(a));assert.equal(JSON.stringify(s),before);
  near(mean(args(clone(s),'galatus','enemy',blade(clone(s)))),mean(a));
});

test('Augury stacks after Guardian Eternal reduction for each rolled damage value, including minimum one',()=>{
  for(const damage of [1,2,3,'D6','D6+2']){
    const s=battle(),base=battle(false),w=weapon('ranged',damage);
    const a=args(s,'enemy','telemon',w),normal=args(base,'enemy','telemon',w),c=contextual(a);
    assert.equal(c.damageReduction,1);assert.equal(c.damagePrevention,5);
    assert.ok(mean(normal)>0);
    near(mean(a),mean(normal)*2/3);
    near(getExpectedDamage(a).expectedDamage,mean(a));
    near(getDamageOutcomeDistribution(a).totalProbability,1);
    const f=getAttackDamageForecast(s,{attackerId:'enemy',targetId:live(s,'telemon').id,weapon:w});
    assert.ok(f);near(f.expectedDamage,mean(a));
  }
});

test('Augury protects melee too; Guardian Eternal does not reduce melee damage',()=>{
  const s=battle(true,'fight'),base=battle(false,'fight'),w=weapon('melee',3);
  const a=args(s,'enemy','telemon',w),normal=args(base,'enemy','telemon',w);
  assert.equal(contextual(a).damageReduction,0);
  assert.equal(contextual(a).damagePrevention,5);
  near(mean(a),mean(normal)*2/3);
  near(getExpectedDamage(a).expectedDamage,mean(a));
  near(mean(args(s,'enemy','galatus',w)),mean(args(base,'enemy','galatus',w)));
});

test('Augury never weakens stronger Feel No Pain or adds a second prevention roll',()=>{
  const s=battle(),w=weapon(),u=live(s,'telemon');
  u.characteristics={...u.characteristics,damagePrevention:4};
  const a=args(s,'enemy','telemon',w);
  assert.equal(contextual(a).damagePrevention,4);
  const baseline=battle(false);
  near(mean(a),mean(args(baseline,'enemy','telemon',w))*1/2);
  near(getExpectedDamage(a).expectedDamage,mean(a));
});

test('Memento does not change Galatus Unyielding Ancient or grant Augury protection',()=>{
  const s=battle(),base=battle(false),w=weapon('ranged',3);
  const a=args(s,'enemy','galatus',w),normal=args(base,'enemy','galatus',w);
  assert.ok(contextual(a).appliedRules.some(rule=>rule.includes('Unyielding Ancient')));
  assert.equal(contextual(a).woundModifier,contextual(normal).woundModifier);
  assert.notEqual(contextual(a).damagePrevention,5);
  near(mean(a),mean(normal));
});

test('Moritoi Ancients wound thresholds are strict and independent of either upgrade',()=>{
  for(const upgraded of [true,false])for(const id of ['galatus','telemon']){
    const s=battle(upgraded),u=live(s,id);
    // Single-model units use wounds, even while both model counts stay 1.
    Object.assign(u,{startingStrength:1,currentStrength:1,startingWounds:12});
    for(const [wounds,oc,hit,wound] of [[12,2,'none','none'],[11,0,'ones','none'],[6,0,'ones','none'],[5,0,'ones','ones']]){
      u.wounds=wounds;
      const c=getCustodesMoritoiContext(s,{playerId:'p1',unitId:u.id});
      assert.equal(c.objectiveControlBonus,oc);assert.equal(c.hitReroll,hit);assert.equal(c.woundReroll,wound);
    }
  }
});

test('Moritoi Ancients rerolls combine with Memento in the shared live combat calculation',()=>{
  const s=battle(true,'fight'),u=live(s,'galatus');
  Object.assign(u,{startingStrength:1,currentStrength:1,startingWounds:12,wounds:5});
  const w=blade(s),a=args(s,'galatus','enemy',w);
  const c=contextual(a);
  // Diagnostic: the advisor already knows the thresholds. The actual combat
  // profile should receive them without manually adding rerolls to the weapon.
  assert.equal(c.hitReroll,'ones');assert.equal(c.woundReroll,'ones');
  near(getExpectedDamage(a).expectedDamage,mean(a));
  const f=getAttackDamageForecast(s,{attackerId:u.id,targetId:'enemy',weapon:w});
  assert.ok(f);near(f.expectedDamage,mean(a));
});

test('Damaged Augury Telemon retains prevention and gains Moritoi rerolls in shooting, without losing stronger weapon rerolls',()=>{
  const s=battle(),u=live(s,'telemon');
  Object.assign(u,{startingStrength:1,currentStrength:1,startingWounds:12,wounds:5});
  const w=weapon('ranged'),a=args(s,'telemon','enemy',w);
  assert.equal(profile(s,'telemon').characteristics.damagePrevention,5);
  assert.equal(contextual(a).hitReroll,'ones');assert.equal(contextual(a).woundReroll,'ones');
  const strong={...w,characteristics:{...w.characteristics,hitReroll:'failed',woundReroll:'failed'}};
  const c=contextual(args(s,'telemon','enemy',strong));
  assert.equal(c.hitReroll,'failed');assert.equal(c.woundReroll,'failed');
});

test('Moritoi shared forecast follows all wound thresholds, restoration and detachment eligibility',()=>{
  const s=battle(true,'fight'),u=live(s,'galatus');
  Object.assign(u,{startingStrength:1,currentStrength:1,startingWounds:12});
  const w=blade(s);
  for(const [wounds,hit,wound] of [[12,'none','none'],[11,'ones','none'],[6,'ones','none'],[5,'ones','ones'],[12,'none','none']]){
    u.wounds=wounds;
    const a=args(s,'galatus','enemy',w),c=contextual(a);
    assert.equal(c.hitReroll,hit);assert.equal(c.woundReroll,wound);
    near(getExpectedDamage(a).expectedDamage,mean(a));
    const forecast=getAttackDamageForecast(s,{attackerId:u.id,targetId:'enemy',weapon:w});
    assert.ok(forecast);near(forecast.expectedDamage,mean(a));
    assert.equal(forecast.appliedRules.some(rule=>rule.includes('Moritoi Ancients: re-roll Hit')),hit==='ones');
  }
  u.wounds=5;
  const unrelated=clone(s);unrelated.armyRosters.p1.detachments=["Emperor's Chosen"];unrelated.armyRosters.p1.detachment="Emperor's Chosen";
  const without=contextual(args(unrelated,'galatus','enemy',w));
  assert.equal(without.hitReroll,'none');assert.equal(without.woundReroll,'none');
  const invalid=clone(s);live(invalid,'galatus').wounds=null;
  const unknown=contextual(args(invalid,'galatus','enemy',w));
  assert.equal(unknown.hitReroll,'none');assert.equal(unknown.woundReroll,'none');
});

test('Moritoi preserves Magna Imperator markers, existing rerolls, Lethal Hits and Twin-linked without chaining',()=>{
  const s=battle(true,'fight',["Emperor's Chosen","Might of the Moritoi"]),u=live(s,'galatus');
  Object.assign(u,{startingStrength:1,currentStrength:1,startingWounds:12,wounds:5});
  const w=blade(s),a=args(s,'galatus','enemy',w),c=contextual(a);
  assert.equal(c.singleHitReroll,true);assert.equal(c.singleWoundReroll,true);
  assert.equal(c.hitReroll,'ones');assert.equal(c.woundReroll,'ones');
  const duplicate={...w,characteristics:{...w.characteristics,hitReroll:'ones',woundReroll:'ones'}};
  near(mean(a),mean(args(s,'galatus','enemy',duplicate)));
  const stronger={...w,characteristics:{...w.characteristics,hitReroll:'failed',twinLinked:true,lethalHits:true}};
  const strong=args(s,'galatus','enemy',stronger),r=contextual(strong);
  assert.equal(r.hitReroll,'failed');assert.equal(r.lethalHits,true);
  assert.equal(getDamageOutcomeDistribution(strong).contextualAbilities.woundReroll,'failed');
  assert.equal(getExpectedDamage(strong).woundReroll,'failed');
});
