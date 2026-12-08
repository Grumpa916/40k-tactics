import test from 'node:test';
import assert from 'node:assert/strict';
import {getDamageOutcomeDistribution,getUniformAllocationDistribution} from '../../src/rules/damage-outcome-distribution.js';
import {getAttackDamageForecast} from '../../src/rules/attack-damage-forecast.js';
import {renderAllocationOutlook} from '../../src/ui/advisor-allocation-outlook.js';

const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,actual+' != '+expected);
function args(attacks,damage,{models=2,per=3,wounds=models*per,extra={},targetExtra={}}={}){
  return {attacker:{characteristics:{ballisticSkill:2}},target:{wounds,modelCount:models,characteristics:{toughness:4,save:7,...targetExtra}},
    weapon:{name:'Fixture',type:'ranged',characteristics:{attacks,damage,strength:8,ap:0,torrent:true,...extra}},
    modelCount:models,woundsPerModel:per};
}
function evaluate(a){const r=getUniformAllocationDistribution(a);assert.equal(r.available,true,r.reason);near(r.totalProbability,1);return r;}
const probability=(r,n)=>r.outcomes.find(o=>o.damage===n)?.probability??0;
test('one unsaved D6 or fixed D6 maximum cannot destroy two 3W models',()=>{
  const a=args(1,'D6'),r=evaluate(a);
  near(r.expectedDamage,25/12);near(r.destructionProbability,0);
  assert.ok(r.outcomes.every(o=>o.damage<=3&&o.remainingModels>=1));
  const raw=getDamageOutcomeDistribution(a);
  assert.ok(raw.outcomes.some(o=>o.damage===6&&o.probability>0));
  near(probability(evaluate(args(1,6)),3),5/6);
});
test('three unsaved D2 attacks against two 3W models remove at most 5 wounds; two D4 can kill both',()=>{
  const r=evaluate(args(3,2));
  near(probability(r,5),(5/6)**3);near(r.destructionProbability,0);
  const d=evaluate(args(2,4));
  near(d.destructionProbability,(5/6)**2);
  assert.equal(d.outcomes.find(o=>o.damage===6).remainingModels,0);
});
test('one wounded model is exhausted before damage moves to a new model',()=>{
  const r=evaluate(args(1,4,{wounds:4}));
  near(probability(r,1),5/6);near(r.expectedDamage,5/6);
  assert.ok(r.outcomes.every(o=>o.remainingModels>=1));
});
test('uniform four wound Storm Shield equivalent has no spillover',()=>{
  const r=evaluate(args(2,3,{per:4}));
  near(probability(r,4),(5/6)**2);near(r.destructionProbability,0);
});
test('single-model allocation equals raw distribution capped at current wounds including random attack counts and FNP',()=>{
  for(const a of [args('D3','D6',{models:1,per:10,wounds:7,targetExtra:{damagePrevention:5,damageReduction:1}}),
    args(5,3,{models:1,per:10,extra:{torrent:false,skill:3,sustainedHits:1,lethalHits:true,hitReroll:'ones',woundReroll:'failed'}})]){
    const r=evaluate(a),raw=getDamageOutcomeDistribution(a);
    const capped=new Map();
    for(const o of raw.outcomes){const key=Math.min(a.target.wounds,o.damage);capped.set(key,(capped.get(key)??0)+o.probability);}
    for(const [n,p] of capped)near(probability(r,n),p);
  }
});
test('D1 has no overflow between uniform models; full reroll and sustained-hit probability remains normalized',()=>{
  const a=args(5,1,{extra:{torrent:false,skill:3,sustainedHits:1,lethalHits:true,hitReroll:'failed',woundReroll:'ones'}});
  const r=evaluate(a),raw=getDamageOutcomeDistribution(a);
  const capped=new Map();
  for(const o of raw.outcomes){const key=Math.min(a.target.wounds,o.damage);capped.set(key,(capped.get(key)??0)+o.probability);}
  for(const [n,p] of capped)near(probability(r,n),p);
});
test('unknown, inconsistent and unsupported allocation is explicit rather than guessed',()=>{
  for(const a of [args(2,3,{wounds:3}),args(2,3,{wounds:7}),{...args(2,3),modelCount:null},args(2,3,{extra:{devastatingWounds:true}}),args(100,1)]){
    const r=getUniformAllocationDistribution(a);assert.equal(r.available,false);assert.ok(r.reason);
  }
  assert.match(renderAllocationOutlook({allocation:{available:false,reason:'Mixed shields'}}),/Mixed shields/);
  assert.match(renderAllocationOutlook({allocation:evaluate(args(2,4))}),/wounds removed[\s\S]*models lost[\s\S]*unit destruction/);
});
test('live forecast opt-in preserves raw result and refuses unknown model count',()=>{
  const state={battle:{status:'active',round:1},phase:'fight',turn:1,activePlayer:'p1',players:[{id:'p1'},{id:'p2'}],history:[],units:[
    {id:'a',name:'Fixture attacker',ownerId:'p1',status:'deployed',wounds:5,startingStrength:1,currentStrength:1,startingWounds:5,profile:{characteristics:{toughness:4,save:3,wounds:5,weaponSkill:2}}},
    {id:'b',name:'Fixture target',ownerId:'p2',status:'deployed',wounds:6,startingStrength:2,currentStrength:2,startingWounds:6,profile:{characteristics:{toughness:4,save:7,wounds:3}}}
  ]};
  const weapon={name:'Fixture melee',type:'melee',characteristics:{attacks:1,skill:2,strength:8,ap:0,damage:6}};
  const options={attackerId:'a',targetId:'b',weapon};
  const before=JSON.stringify(state),plain=getAttackDamageForecast(state,options),rich=getAttackDamageForecast(state,{...options,includeAllocation:true});
  assert.ok(plain);assert.ok(rich);assert.equal(rich.allocation.available,true,rich.allocation.reason);
  near(rich.expectedDamage,plain.expectedDamage);near(rich.allocation.destructionProbability,0);
  assert.equal(JSON.stringify(state),before);
  state.units[1].wounds=4;state.units[1].currentStrength=undefined;
  state.history.push({type:'combat.attack_resolved',payload:{targetId:'b',actualDamage:2}});
  const unknown=getAttackDamageForecast(state,{...options,includeAllocation:true});
  assert.equal(unknown.allocation.available,false);
});
