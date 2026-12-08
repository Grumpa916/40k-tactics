import test from 'node:test';
import assert from 'node:assert/strict';
import {getMixedShieldAllocationBounds,getUniformAllocationDistribution} from '../../src/rules/damage-outcome-distribution.js';
import {getAttackDamageForecast} from '../../src/rules/attack-damage-forecast.js';
import {renderAllocationOutlook} from '../../src/ui/advisor-allocation-outlook.js';
import {getLiveUnitVitals} from '../../src/rules/live-unit-vitals.js';
import {STORM_SHIELD_SELECTION} from '../../src/rules/storm-shield-wounds.js';

const near=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<1e-8,a+' != '+b);
const p=5/6;
function args(attacks,damage,{models=2,shields=1,wounds=3*models+shields,extra={}}={}){
  return {attacker:{characteristics:{ballisticSkill:2}},target:{wounds,modelCount:models,characteristics:{toughness:4,save:7}},
    weapon:{name:'Fixture',type:'ranged',characteristics:{attacks,damage,strength:8,ap:0,torrent:true,...extra}},
    modelCount:models,shieldCount:shields};
}
function evaluate(a){const r=getMixedShieldAllocationBounds(a);assert.equal(r.available,true,r.reason);near(r.totalProbability,1);return r;}
test('two D3 attacks yield different wounds removed and casualties by allocation order',()=>{
  const r=evaluate(args(2,3));
  near(r.expectedDamageRange.min,6*p*(1-p)+4*p*p);
  near(r.expectedDamageRange.max,6*p*(1-p)+6*p*p);
  near(r.expectedModelsDestroyedRange.min,p*p);
  near(r.expectedModelsDestroyedRange.max,1-(1-p)**2);
  near(r.destructionProbabilityRange.min,0);near(r.destructionProbabilityRange.max,0);
  assert.match(renderAllocationOutlook({allocation:r}),/1 standard \(3W\), 1 shielded \(4W\)/);
  assert.match(renderAllocationOutlook({allocation:r}),/Conservative allocation bounds/);
});
test('D4 kills either full model, two successes destroy both, no excess transfer',()=>{
  const r=evaluate(args(2,4));
  near(r.expectedDamageRange.min,6*p*(1-p)+7*p*p);
  near(r.expectedDamageRange.max,8*p*(1-p)+7*p*p);
  near(r.expectedModelsDestroyedRange.min,2*p);
  near(r.expectedModelsDestroyedRange.max,2*p);
  near(r.destructionProbabilityRange.min,p*p);near(r.destructionProbabilityRange.max,p*p);
});
test('wounded identity is uncertain when two wounds are missing, forced shield when three are missing',()=>{
  const ambiguous=evaluate(args(1,6,{wounds:5}));
  near(ambiguous.expectedDamageRange.min,p);near(ambiguous.expectedDamageRange.max,2*p);
  const forced=evaluate(args(1,6,{wounds:4}));
  near(forced.expectedDamageRange.min,p);near(forced.expectedDamageRange.max,p);
  near(forced.expectedModelsDestroyedRange.min,p);near(forced.expectedModelsDestroyedRange.max,p);
});
test('D1 total wound loss and kill bounds are independent of allocation order',()=>{
  const a=args('D6',1,{models:5,shields:2,extra:{torrent:false,skill:3,lethalHits:true,sustainedHits:1,hitReroll:'ones',woundReroll:'failed'}});
  const r=evaluate(a);
  near(r.expectedDamageRange.min,r.expectedDamageRange.max);
  near(r.destructionProbabilityRange.min,r.destructionProbabilityRange.max);
  assert.ok(r.expectedModelsDestroyedRange.min<=r.expectedModelsDestroyedRange.max);
});
test('mixed ten-model squad is bounded, invalid or unsupported cases remain unavailable',()=>{
  const r=evaluate(args(30,'D3',{models:10,shields:5,extra:{torrent:false,skill:2,sustainedHits:1}}));
  assert.ok(r.expectedDamageRange.min>=0&&r.expectedDamageRange.max<=35);
  assert.ok(r.expectedModelsDestroyedRange.min>=0&&r.expectedModelsDestroyedRange.max<=10);
  for(const a of [args(2,3,{wounds:3}),args(2,3,{wounds:8}),args(2,3,{shields:0}),args(2,3,{models:11}),args(2,3,{extra:{devastatingWounds:true}})])
    assert.equal(getMixedShieldAllocationBounds(a).available,false);
});
function state(datasheetId='space-marines:deathwatch-terminator-squad'){
  return {battle:{status:'active',round:1},phase:'fight',turn:1,activePlayer:'p1',players:[{id:'p1'},{id:'p2'}],history:[],
    armyRosters:{p2:{faction:'Space Marines',units:[{id:'r-b',name:'Fixture Terminators',datasheetId,modelCount:5,
      equippedWargear:[{name:STORM_SHIELD_SELECTION,quantity:2}]}]}},
    units:[{id:'a',name:'Fixture attacker',ownerId:'p1',status:'deployed',wounds:5,startingStrength:1,currentStrength:1,startingWounds:5,profile:{characteristics:{toughness:4,save:3,wounds:5,weaponSkill:2}}},
    {id:'b',name:'Fixture Terminators',ownerId:'p2',status:'deployed',wounds:17,startingStrength:5,currentStrength:5,startingWounds:17,metadata:{rosterUnitId:'r-b'},profile:{characteristics:{toughness:5,save:2,invulnerableSave:4,wounds:3}}}]};
}
const weapon={name:'Fixture melee',type:'melee',characteristics:{attacks:2,skill:2,strength:10,ap:-3,damage:3}};
const forecast=s=>getAttackDamageForecast(s,{attackerId:'a',targetId:'b',weapon,includeAllocation:true});
test('reviewed Deathwatch and Assault Terminator live shield counts feed forecasts without mutation',()=>{
  for(const id of ['space-marines:deathwatch-terminator-squad','space-marines:terminator-assault-squad']){
    const s=state(id),b=s.units[1],before=JSON.stringify(s);
    assert.equal(getLiveUnitVitals(s,b).stormShields.activeShields,2);
    let r=forecast(s);assert.ok(r);assert.equal(r.allocation.available,true,r.allocation.reason);
    assert.equal(r.allocation.model,'mixed-shield-bounds');assert.equal(r.allocation.shieldCount,2);
    assert.equal(JSON.stringify(s),before);
    b.currentStrength=3;b.wounds=11;
    r=forecast(s);assert.equal(r.allocation.available,false);assert.match(r.allocation.reason,/identities are unknown/);
    b.liveWargear={modelsRemaining:3,activeSelections:{[STORM_SHIELD_SELECTION]:2}};
    r=forecast(s);assert.equal(r.allocation.available,true,r.allocation.reason);assert.equal(r.allocation.ordinaryCount,1);
    b.currentStrength=2;b.wounds=8;b.liveWargear.modelsRemaining=2;
    r=forecast(s);assert.equal(r.allocation.available,true,r.allocation.reason);assert.equal(r.allocation.model,'uniform-no-spillover');
    b.currentStrength=3;b.wounds=9;b.liveWargear={modelsRemaining:3,activeSelections:{[STORM_SHIELD_SELECTION]:0}};
    r=forecast(s);assert.equal(r.allocation.available,true,r.allocation.reason);assert.equal(r.allocation.model,'uniform-no-spillover');
  }
});
