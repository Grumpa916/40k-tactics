import test from 'node:test';
import assert from 'node:assert/strict';
import {getUniformAllocationDistribution,getMixedShieldAllocationBounds,getDamageOutcomeDistribution} from '../../src/rules/damage-outcome-distribution.js';
import {getExpectedDamage} from '../../src/rules/expected-damage.js';
import {getUniformWeaponSequenceDistribution} from '../../src/rules/uniform-weapon-sequence.js';
import {getAttachedAllocationForecast} from '../../src/rules/attached-allocation-forecast.js';
import {getAttachedWeaponSequenceDistribution} from '../../src/rules/attached-weapon-sequence.js';
import {getFormationAttackDistribution} from '../../src/rules/formation-attack-distribution.js';
const near=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<1e-8,a+' != '+b);
const p=5/6;
const attacker={characteristics:{ballisticSkill:2}};
const target={id:'t',wounds:6,modelCount:2,keywords:['Infantry'],characteristics:{toughness:4,save:2}};
const weapon=(extra={})=>({id:'w',name:'Fixture',type:'ranged',characteristics:{attacks:1,strength:8,ap:0,damage:6,torrent:true,...extra}});
const dev=weapon({devastatingWounds:true,anti:[{keyword:'infantry',threshold:2}]});
function uniform(w,t=target,extra={}){
 const r=getUniformAllocationDistribution({attacker,target:t,weapon:w,woundsPerModel:3,modelCount:2,...extra});
 assert.equal(r.available,true,r.reason);near(r.totalProbability,1);return r;
}
test('one Devastating Wound bypasses every save but cannot destroy two 3W models',()=>{
 const r=uniform(dev);
 near(r.expectedDamage,3*p);near(r.destructionProbability,0);
 assert.ok(r.outcomes.every(o=>o.damage<=3));
 const aegis=uniform(dev,{...target,combatRules:{effects:['aegis-of-the-emperor']}});
 assert.ok(aegis.expectedDamage<r.expectedDamage);
});
test('normal damage precedes individual mortal packets with separate Feel No Pain',()=>{
 const t={...target,characteristics:{toughness:4,save:7},combatRules:{effects:['aegis-of-the-emperor']}};
 const w=weapon({attacks:3,damage:2,devastatingWounds:true});
 const r=uniform(w,t);
 // Independent multinomial enumeration of wound classes and individual FNP
 // outcomes. This preserves the required normal-then-mortal ordering.
 let expected=0;
 const cap=(hp,d)=>hp?hp-Math.min((hp-1)%3+1,d):0;
 function mortal(hp,n,weight){if(!n){expected+=(6-hp)*weight;return;}for(const [d,q] of [[0,1/9],[1,4/9],[2,4/9]])mortal(cap(hp,d),n-1,weight*q);}
 function enumerate(i,n,m,weight){
  if(i===3){let hp=6;for(let j=0;j<n;j++)hp=cap(hp,2);mortal(hp,m,weight);return;}
  enumerate(i+1,n,m,weight/6);enumerate(i+1,n+1,m,weight*4/6);enumerate(i+1,n,m+1,weight/6);
 }
 enumerate(0,0,0,1);near(r.expectedDamage,expected);
});
test('mixed shield Devastating Wounds have conservative casualty bounds',()=>{
 const r=getMixedShieldAllocationBounds({attacker,target:{...target,wounds:7},weapon:dev,modelCount:2,shieldCount:1});
 assert.equal(r.available,true,r.reason);near(r.totalProbability,1);
 near(r.expectedDamageRange.min,3*p);near(r.expectedDamageRange.max,4*p);
 near(r.destructionProbabilityRange.max,0);
});
test('one explicit save reroll is not refreshed per wound or per weapon pool',()=>{
 const t={...target,characteristics:{...target.characteristics,save:3,saveReroll:'failed',saveRerollCount:1}};
 const w=weapon({damage:1,attacks:2}),args={attacker,target:t,weapon:w};
 const r=uniform(w,t,{trackLimitedRerolls:true}),f=1/3,eligible=p*f;
 const expected=2*eligible-(1-(1-eligible)**2)*(1-f);
 near(r.expectedDamage,expected);
 near(r.budgetOutcomes.reduce((s,o)=>s+o.probability,0),1);
 near(r.budgetOutcomes.filter(o=>o.saveSpent===1).reduce((s,o)=>s+o.probability,0),1-(1-eligible)**2);
 near(getDamageOutcomeDistribution(args).expectedDamage,expected);near(getExpectedDamage(args).expectedDamage,expected);
 const batch={attacker,weapon:weapon({damage:1})};
 const seq=getUniformWeaponSequenceDistribution({target:t,woundsPerModel:3,batches:[batch,batch]});
 assert.equal(seq.available,true,seq.reason);near(seq.expectedDamage,expected);near(seq.expectedSaveRerollsUsed,1-(1-eligible)**2);
 const aggregate=getFormationAttackDistribution([{...batch,target:t},{...batch,target:t}]);
 near(aggregate.expectedDamage,expected);near(aggregate.expectedSaveRerollsUsed,seq.expectedSaveRerollsUsed);
 const exhausted=uniform(w,{...t,characteristics:{...t.characteristics,saveRerollCount:0}});
 near(exhausted.expectedDamage,2*eligible);
});
test('attached Devastating Wounds respect conditional Precision and no spillover',()=>{
 const b={...target,wounds:3,modelCount:1},l={...target,wounds:4,modelCount:1,keywords:['Character'],characteristics:{toughness:8,save:2,invulnerableSave:2}};
 const args={attacker,bodyguard:b,leader:l,weapon:weapon({...dev.characteristics,precision:true}),bodyguardWoundsPerModel:3,bodyguardModels:1};
 const r=getAttachedAllocationForecast(args);
 assert.equal(r.available,true,r.reason);near(r.normal.totalProbability,1);near(r.precision.totalProbability,1);
 near(r.normal.bodyguardDestructionProbability,p);near(r.normal.leaderDestructionProbability,0);
 near(r.precision.leaderDestructionProbability,p);near(r.precision.bodyguardDestructionProbability,0);
});
test('common-threshold attached limited saves use one shared budget, unequal thresholds remain explicit',()=>{
 const b={...target,wounds:1,modelCount:1,characteristics:{toughness:4,save:3,saveReroll:'failed',saveRerollCount:1}};
 const l={...b,keywords:['Character']};
 const w=weapon({damage:1,attacks:2});
 const r=getAttachedAllocationForecast({attacker,bodyguard:b,leader:l,weapon:w,bodyguardWoundsPerModel:1,bodyguardModels:1});
 assert.equal(r.available,true,r.reason);
 near(r.normal.destructionProbability,(p/3)**2/3);
 const single=weapon({damage:1});
 const seq=getAttachedWeaponSequenceDistribution({bodyguard:b,leader:l,bodyguardWoundsPerModel:1,batches:[{attacker,weapon:single},{attacker,weapon:single}]});
 assert.equal(seq.available,true,seq.reason);near(seq.destructionProbability,r.normal.destructionProbability);
 const unknown=getAttachedAllocationForecast({attacker,bodyguard:b,leader:{...l,characteristics:{...l.characteristics,save:4}},weapon:w,bodyguardWoundsPerModel:1,bodyguardModels:1});
 assert.equal(unknown.available,false);assert.match(unknown.reason,/sorted-save/);
});
