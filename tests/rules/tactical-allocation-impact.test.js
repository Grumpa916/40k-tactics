import test from 'node:test';
import assert from 'node:assert/strict';
import {getShootingTargetPriorities} from '../../src/rules/tactical-shooting-targets.js';
import {getFightOpportunityRecommendations} from '../../src/rules/tactical-fight-opportunities.js';
import {getProbabilisticFightRetaliation} from '../../src/rules/probabilistic-fight-retaliation.js';
import {getTacticalAllocationImpact} from '../../src/rules/tactical-allocation-impact.js';
import {getProbabilisticUnitProfile} from '../../src/rules/saved-roster-combat-profile.js';
import {recordUnitCasualty} from '../../src/engine/unit-casualty-transitions.js';
import {confirmUnitVitals} from '../../src/engine/unit-vitals-transitions.js';
const near=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<1e-8,a+' != '+b);
const p=5/6;
const weapon={id:'hammer',name:'Hammer',type:'melee',characteristics:{attacks:1,skill:2,strength:8,ap:0,damage:6,torrent:true,range:24}};
function setup(phase='fight'){
 const make=(id,ownerId,wounds,models,per,x)=>({id,name:id,ownerId,wounds,startingWounds:models*per,startingStrength:models,currentStrength:models,status:'deployed',position:{x,y:5},metadata:{rosterUnitId:'r-'+id},characteristics:{toughness:4,save:7,wounds:per,weaponSkill:2,ballisticSkill:2}});
 return {phase,turn:1,activePlayer:'p1',battle:{status:'active',round:1,activePlayerId:'p1'},players:[{id:'p1'},{id:'p2'}],objectives:[],history:phase==='fight'?[{type:'charge.outcome_recorded',payload:{unitId:'a',outcome:'successful',targetIds:['b'],turn:1,round:1}}]:[],
 units:[make('a','p1',10,1,10,5),make('b','p2',6,2,3,6)],
 armyRosters:{p2:{units:[{id:'r-b',modelCount:2,equippedWeapons:[{name:'Blade',quantity:2}],datasheet:{characteristics:{Toughness:4,Save:7,Wounds:3},weapons:[{name:'Blade',range:'Melee',attacks:1,skill:'2+',strength:8,ap:0,damage:1}]}}]}}};
}
test('shooting rank uses actual capped model loss and retains the raw diagnostic',()=>{
 const s=setup('shooting'),w={...weapon,type:'ranged'};
 const before=JSON.stringify(s);
 const item=getShootingTargetPriorities(s,{playerId:'p1',attackerId:'a',weapon:w}).priorities.find(x=>x.targetUnitId==='b');
 assert.ok(item);
 near(item.expectedDamage,3*p);near(item.rawExpectedDamage,6*p);near(item.destructionProbability,0);
 assert.equal(item.damageModel,'uniform-no-spillover');
 assert.ok(item.allocationDistribution.outcomes.every(o=>o.remainingModels>=1));
 assert.equal(JSON.stringify(s),before);
});
test('unknown current models withhold kill and wound impact; raw data remains diagnostic',()=>{
 const s=setup('shooting');delete s.units[1].currentStrength;
 s.history.push({type:'combat.attack_resolved',payload:{targetId:'b',actualDamage:1}});
 const item=getShootingTargetPriorities(s,{playerId:'p1',attackerId:'a',weapon:{...weapon,type:'ranged'}}).priorities[0];
 assert.equal(item.damageModel,'allocation-unknown');assert.equal(item.expectedDamage,null);
 assert.equal(item.destructionProbability,null);assert.ok(item.rawExpectedDamage>0);
});
test('fight retaliation preserves a surviving model and scales verified per-model weapons',()=>{
 const s=setup(),before=JSON.stringify(s),r=getProbabilisticFightRetaliation(s,{playerId:'p1',attackerId:'a',targetId:'b',weapon});
 near(r.destructionProbability,0);near(r.survivalProbability,1);
 near(r.expectedRetaliationDamage,p*p*(2-p));
 assert.ok(r.outcomes.some(o=>o.remainingModels===1&&o.retaliation?.expectedDamage>0));
 assert.equal(JSON.stringify(s),before);
 const advice=getFightOpportunityRecommendations(s,{playerId:'p1',options:[{unitId:'a',targetUnitId:'b',weapon}]})[0];
 near(advice.expectedDamage,3*p);near(advice.targetDestructionProbability,0);
 near(advice.retaliationExpectedDamage,r.expectedRetaliationDamage);
});
test('unknown surviving weapon identity is not treated as zero risk',()=>{
 const s=setup();s.armyRosters.p2.units[0].equippedWeapons[0].quantity=1;
 const r=getProbabilisticFightRetaliation(s,{playerId:'p1',attackerId:'a',targetId:'b',weapon});
 assert.equal(r.expectedRetaliationDamage,null);assert.match(r.reason,/unconfirmed/);
 const advice=getFightOpportunityRecommendations(s,{playerId:'p1',options:[{unitId:'a',targetUnitId:'b',weapon}]})[0];
 assert.equal(advice.retaliationEstimateAvailable,false);assert.equal(advice.risk,'unknown');
});
test('mixed shield rank uses a bound, not fabricated distribution',()=>{
 const s=setup('shooting'),b=s.units[1];b.wounds=7;b.startingWounds=7;
 const roster=s.armyRosters.p2.units[0];roster.datasheetId='space-marines:deathwatch-terminator-squad';
 roster.equippedWargear=[{name:'thunder hammer and storm shield',quantity:1}];
 const args={attacker:getProbabilisticUnitProfile(s,s.units[0]),target:getProbabilisticUnitProfile(s,b),weapon:{...weapon,type:'ranged'}};
 const impact=getTacticalAllocationImpact(s,b,args);
 assert.equal(impact.model,'mixed-shield-bounds');
 near(impact.expectedDamage,impact.allocation.expectedDamageRange.min);
 near(impact.destructionProbability,0);assert.equal(impact.distribution,null);
});

test('reusing the model-aware offensive allocation preserves exact baseline and Kaptaris return outcomes',()=>{
 const s=setup(),before=JSON.stringify(s);
 const allocationImpact=getTacticalAllocationImpact(s,s.units[1],{
  attacker:getProbabilisticUnitProfile(s,s.units[0]),target:getProbabilisticUnitProfile(s,s.units[1]),weapon});
 assert.equal(allocationImpact.model,'uniform-no-spillover');
 for(const targetHitModifier of [0,1]){
   const options={playerId:'p1',attackerId:'a',targetId:'b',weapon,targetHitModifier};
   assert.deepEqual(getProbabilisticFightRetaliation(s,{...options,allocationImpact}),getProbabilisticFightRetaliation(s,options));
 }
 assert.equal(JSON.stringify(s),before);
});

test('P0-2C3: Blast 2 against nine of ten uniform Prosecutors uses six attacks',()=>{
 const state=setup('shooting');
 const shooter=state.units[0],target=state.units[1];
 target.name='Prosecutor Squad';
 target.position={x:17,y:5};
 target.wounds=9;target.startingWounds=10;target.startingStrength=10;target.currentStrength=9;
 target.characteristics={toughness:3,save:3,wounds:1,weaponSkill:3,ballisticSkill:3};
 state.armyRosters.p2.units[0].modelCount=10;
 state.armyRosters.p2.units[0].datasheet.characteristics={Toughness:3,Save:'3+',Wounds:1};
 const cannon={id:'stranglethorn',name:'Stranglethorn cannon',type:'ranged',
   characteristics:{range:36,attacks:4,skill:3,strength:8,ap:-2,damage:2,blast:2}};
 const before=JSON.stringify(state);
 const item=getShootingTargetPriorities(state,{playerId:'p1',attackerId:shooter.id,weapon:cannon}).priorities
   .find(x=>x.targetUnitId===target.id);
 assert.ok(item,'the target should be considered eligible');
 assert.equal(item.damageModel,'uniform-no-spillover',item.allocationReason);
 assert.equal(item.damageDistribution.contextualAbilities.blastBonus,2);
 near(item.expectedDamage,6*(4/6)*(5/6)*(4/6));
 assert.ok(Number.isFinite(item.destructionProbability));
 assert.equal(JSON.stringify(state),before);
});

test('P0-2C3: inconsistent raw wounds and known nine models report why forecast is withheld',()=>{
 const state=setup('shooting');
 const target=state.units[1];target.position={x:17,y:5};
 target.name='Prosecutor Squad';target.wounds=10;target.startingWounds=10;
 target.startingStrength=10;target.currentStrength=9;
 target.characteristics={toughness:3,save:3,wounds:1};
 state.armyRosters.p2.units[0].modelCount=10;
 const cannon={id:'stranglethorn',name:'Stranglethorn cannon',type:'ranged',
   characteristics:{range:36,attacks:4,skill:3,strength:8,ap:-2,damage:2,blast:2}};
 const item=getShootingTargetPriorities(state,{playerId:'p1',attackerId:'a',weapon:cannon}).priorities
   .find(x=>x.targetUnitId==='b');
 assert.ok(item);
 assert.equal(item.damageDistribution.contextualAbilities.blastBonus,2);
 assert.equal(item.damageModel,'allocation-unknown');
 assert.equal(item.expectedDamage,null);
 assert.match(item.allocationReason,/Saved 10 wounds exceed the 9 wounds available on 9 surviving models/);
 assert.match(item.allocationReason,/Correct target status/);
});

test('P0-2C3: invalid weapon math emits a readable failure reason instead of a silent dash',()=>{
 const state=setup('shooting');state.units[1].position={x:17,y:5};
 const cannon={id:'bad',name:'Broken cannon',type:'ranged',
   characteristics:{range:36,attacks:'?',skill:3,strength:8,ap:-2,damage:2,blast:2}};
 const item=getShootingTargetPriorities(state,{playerId:'p1',attackerId:'a',weapon:cannon}).priorities
   .find(x=>x.targetUnitId==='b');
 assert.ok(item);
 assert.equal(item.expectedDamage,null);
 assert.match(item.allocationReason,/Forecast unavailable/);
});

test('P0-2C3: real casualty/confirmation paths unlock Blast 2 model-aware forecast',()=>{
  const state=setup('shooting'),target=state.units[1];
  target.name='Prosecutor Squad';
  Object.assign(target,{startingStrength:10,currentStrength:10,startingWounds:10,wounds:10,
    characteristics:{toughness:3,save:3,wounds:1,weaponSkill:3,ballisticSkill:3}});
  const saved=state.armyRosters.p2.units[0];
  saved.modelCount=10;saved.equippedWeapons=[{name:'Blade',quantity:10}];
  saved.datasheet.characteristics={Toughness:3,Save:3,Wounds:1};
  const blast={id:'stranglethorn',name:'Stranglethorn cannon',type:'ranged',
    characteristics:{range:36,attacks:4,skill:3,strength:8,ap:-2,damage:2,blast:2}};
  const pick=s=>getShootingTargetPriorities(s,{playerId:'p1',attackerId:'a',weapon:blast}).priorities
    .find(x=>x.targetUnitId==='b');
  const initial=JSON.stringify(state);
  const after=recordUnitCasualty(state,{unitId:'b'});
  const result=pick(after);
  assert.ok(result,'target must remain eligible after one casualty');
  assert.equal(result.damageDistribution.contextualAbilities.blastBonus,2);
  assert.equal(result.damageModel,'uniform-no-spillover',result.allocationReason);
  near(result.expectedDamage,6*(4/6)*(5/6)*(4/6));
  assert.ok(Number.isFinite(result.destructionProbability));
  assert.equal(JSON.stringify(state),initial);
  // Legacy battle: casualty count changed while the old ten-wound raw field survived.
  const legacy={...after,units:after.units.map(u=>u.id==='b'?{...u,wounds:10}:u)};
  assert.equal(pick(legacy).expectedDamage,null);
  assert.match(pick(legacy).allocationReason,/Correct target status/);
  const fixed=confirmUnitVitals(legacy,{unitId:'b',wounds:9,models:9});
  assert.equal(fixed.units.find(u=>u.id==='b').wounds,9);
  const repaired=pick(fixed);
  assert.equal(repaired.damageModel,'uniform-no-spillover',repaired.allocationReason);
  near(repaired.expectedDamage,6*(4/6)*(5/6)*(4/6));
});
