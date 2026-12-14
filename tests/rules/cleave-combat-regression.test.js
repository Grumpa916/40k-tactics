import test from 'node:test';
import assert from 'node:assert/strict';
import {weaponAbilityCharacteristics} from '../../src/rules/weapon-ability-characteristics.js';
import {getExpectedDamage} from '../../src/rules/expected-damage.js';
import {getDamageOutcomeDistribution} from '../../src/rules/damage-outcome-distribution.js';
import {resolveAttackContext} from '../../src/rules/resolved-attack-context.js';
import {getProbabilisticUnitProfile,getDatasheetWeaponOptions} from '../../src/rules/saved-roster-combat-profile.js';
import {ARMY_UNIT_CATALOG} from '../../src/data/army-unit-catalog.js';
import {getUniformWeaponSequenceDistribution} from '../../src/rules/uniform-weapon-sequence.js';
import {getAttachedWeaponSequenceDistribution} from '../../src/rules/attached-weapon-sequence.js';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' != '+b);
const attacker={id:'a',characteristics:{weaponSkill:2}};
const target=n=>({id:'t',modelCount:n,keywords:['Infantry'],characteristics:{toughness:4,save:5}});
const weapon={id:'w',type:'melee',characteristics:{attacks:8,skill:2,strength:10,ap:-2,damage:3,...weaponAbilityCharacteristics('Cleave 1, Sustained Hits 1 vs non-Monster/Vehicle')}};
const solve=(n,w=weapon,a=attacker,t=target(n))=>resolveAttackContext({attacker:a,target:t,weapon:w}).profile;
test('Cleave whole tokens use highest value, not cumulative; conditional sustained remains separate',()=>{
 assert.equal(weaponAbilityCharacteristics('Cleave 1, Cleave 2').cleave,2);
 assert.equal(weaponAbilityCharacteristics('Cleave 2 vs Monster/Vehicle').cleave,undefined);
 assert.equal(weapon.characteristics.sustainedHits,undefined);
});
test('Galatus Cleave thresholds and conditional Sustained Hits agree in scalar and distribution',()=>{
 for(const n of [1,4,5,9,10,11,19,20]){
  const args={attacker,target:target(n),weapon};
  const mean=getExpectedDamage(args),dist=getDamageOutcomeDistribution(args);
  assert.equal(mean.attacks,8+Math.floor(n/5));
  assert.equal(mean.contextualAbilities.cleaveBonus,Math.floor(n/5));
  assert.equal(dist.contextualAbilities.cleaveBonus,Math.floor(n/5));
  near(mean.expectedDamage,dist.expectedDamage);near(dist.totalProbability,1);
 }
 assert.equal(solve(20).sustainedHits,1);
 assert.equal(solve(10,weapon,attacker,{...target(10),keywords:['Monster']}).sustainedHits,0);
 assert.equal(solve(10,weapon,attacker,{...target(10),keywords:['Monster']}).attacks,10);
});
test('split, unknown, invalid counts and ranged profiles withhold Cleave; multiple weapons scale the bonus',()=>{
 for(const w of [{...weapon,cleaveSingleTarget:false},{...weapon,cleaveSingleTarget:null},{...weapon,quantityUncertain:true},{...weapon,type:'ranged'}])
   assert.equal(solve(20,w).cleaveBonus,0);
 for(const n of [null,undefined,-1,3.5])assert.equal(solve(n).cleaveBonus,0);
 assert.equal(solve(20,{...weapon,activeQuantity:2,characteristics:{...weapon.characteristics,attacks:16}}).attacks,24);
 assert.equal(solve(20,{...weapon,activeQuantity:2,weaponModeQuantity:1}).attacks,12);
 assert.equal(solve(20,{...weapon,characteristics:{...weapon.characteristics,attacks:'2D6+1',cleave:2}}).attacks,'2D6+9');
});
test('selection count survives prior losses and explicit sequence snapshot takes precedence',()=>{
 const a={...attacker,cleaveSelectionCounts:{t:11}};
 assert.equal(solve(4,weapon,a).attacks,10);
 assert.equal(solve(4,weapon,a,{...target(4),cleaveSelectionModelCount:5}).attacks,9);
 assert.equal(solve(20,weapon,a,{...target(20),cleaveSelectionModelCount:null}).attacks,8);
});
test('catalog Galatus with Memento and live attached target includes Leader at selection',()=>{
 const c=ARMY_UNIT_CATALOG.find(x=>x.id==='adeptus-custodes:contemptor-galatus-dreadnought');
 const saved={id:'r',name:c.name,datasheetId:c.id,datasheet:c.datasheet,modelCount:1,unitUpgrades:[{name:'Memento Moritoi'}]};
 const u={id:'a',ownerId:'p1',name:c.name,status:'deployed',currentStrength:1,metadata:{rosterUnitId:'r',modelCount:1}};
 const b={id:'t',ownerId:'p2',status:'deployed',currentStrength:4,characteristics:{toughness:4,save:5},keywords:['Infantry'],metadata:{rosterUnitId:'b'}};
 const l={id:'l',ownerId:'p2',status:'deployed',currentStrength:1,metadata:{rosterUnitId:'l'}};
 const s={phase:'fight',turn:1,battle:{round:1},units:[u,b,l],history:[],armyRosters:{p1:{units:[saved]},p2:{units:[{id:'b',attachedLeaderIds:['l'],modelCount:4},{id:'l',attachedToBodyguardId:'b',modelCount:1}]}}};
 const w=getDatasheetWeaponOptions(s,u,{type:'melee'}).find(w=>w.name==='Warblade');
 const a=getProbabilisticUnitProfile(s,u),t=getProbabilisticUnitProfile(s,b);
 assert.equal(t.modelCount,4);assert.equal(t.cleaveFormationModelCount,5);
 assert.equal(w.characteristics.attacks,9);assert.equal(w.characteristics.strength,11);assert.equal(w.characteristics.damage,4);
 assert.equal(resolveAttackContext({attacker:a,target:t,weapon:w}).profile.attacks,10);
 s.history.push({type:'combat.attack_resolved',payload:{attackerId:'a',targetId:'t',phase:'fight',round:1,turn:1,targetSelectionModels:11}});
 b.currentStrength=3;
 assert.equal(resolveAttackContext({attacker:getProbabilisticUnitProfile(s,u),target:getProbabilisticUnitProfile(s,b),weapon:w}).profile.attacks,11);
 assert.equal(resolveAttackContext({attacker:getProbabilisticUnitProfile({...s,turn:2},u),target:getProbabilisticUnitProfile(s,b),weapon:w}).profile.attacks,9);
});

test('ordered uniform and attached pools preserve target selection counts after casualties',()=>{
 const first={type:'melee',characteristics:{attacks:3,skill:2,strength:10,ap:-2,damage:1}};
 const second={...weapon,characteristics:{...weapon.characteristics,attacks:3,damage:1}};
 const explicit={...second,characteristics:{...second.characteristics,attacks:5,cleave:0}};
 const batches=w=>[{attacker,weapon:first},{attacker,weapon:w}];
 const t={...target(10),wounds:10};
 const a=getUniformWeaponSequenceDistribution({target:t,woundsPerModel:1,batches:batches(second)});
 const b=getUniformWeaponSequenceDistribution({target:t,woundsPerModel:1,batches:batches(explicit)});
 assert.equal(a.available,true,a.reason);assert.equal(b.available,true,b.reason);
 near(a.expectedDamage,b.expectedDamage);near(a.destructionProbability,b.destructionProbability);
 const bg={...target(9),wounds:9}, leader={...target(1),id:'leader',wounds:2,keywords:['Infantry','Character']};
 const c=getAttachedWeaponSequenceDistribution({bodyguard:bg,leader,bodyguardWoundsPerModel:1,batches:batches(second)});
 const d=getAttachedWeaponSequenceDistribution({bodyguard:bg,leader,bodyguardWoundsPerModel:1,batches:batches(explicit)});
 assert.equal(c.available,true,c.reason);assert.equal(d.available,true,d.reason);
 near(c.expectedDamage,d.expectedDamage);near(c.destructionProbability,d.destructionProbability);
});
