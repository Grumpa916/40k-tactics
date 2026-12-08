import test from 'node:test';
import assert from 'node:assert/strict';
import {getUniformWeaponSequenceDistribution} from '../../src/rules/uniform-weapon-sequence.js';
import {getUniformAllocationDistribution} from '../../src/rules/damage-outcome-distribution.js';
const near=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<1e-8,a+' != '+b);
const p=5/6;
const attacker={characteristics:{ballisticSkill:2}};
const target={wounds:6,modelCount:2,characteristics:{toughness:4,save:7}};
function batch(damage,attacks=1,extra={}){return {attacker,weapon:{name:'Fixture',type:'ranged',characteristics:{attacks,damage,strength:8,ap:0,torrent:true,...extra}}};}
function run(batches,extra={}){const r=getUniformWeaponSequenceDistribution({target,woundsPerModel:3,batches,...extra});assert.equal(r.available,true,r.reason);near(r.totalProbability,1);return r;}
const prob=(r,n)=>r.outcomes.find(o=>o.damage===n)?.probability??0;
test('sequence preserves damage waste and actual surviving wounded model; order matters',()=>{
 const lowFirst=run([batch(2),batch(4)]),highFirst=run([batch(4),batch(2)]);
 near(prob(lowFirst,3),p);near(prob(highFirst,5),p*p);
 near(lowFirst.destructionProbability,0);near(highFirst.destructionProbability,0);
 assert.ok(highFirst.expectedDamage>lowFirst.expectedDamage);
});
test('single pool agrees with uniform calculation; destroyed target absorbs no excess damage',()=>{
 const b=batch('D6','D3'),one=run([b]),direct=getUniformAllocationDistribution({...b,target,woundsPerModel:3,modelCount:2});
 for(const o of direct.outcomes)near(prob(one,o.damage),o.probability);
 const two=run([batch(6),batch(6),batch(6)]);
 near(two.destructionProbability,3*p*p*(1-p)+p**3);
 assert.ok(two.outcomes.every(o=>o.damage<=6&&o.remainingModels===Math.ceil(o.remainingWounds/3)));
});
test('Blast retains model count from target selection across weapon pools',()=>{
 const t={...target,wounds:5,modelCount:5};
 const result=run([batch(1),batch(1,1,{blast:1})],{target:t,woundsPerModel:1});
 near(prob(result,3),p**3);
});
test('unknown composition, conflicting shared rerolls, unsupported attack pools and mixed phases are explicit',()=>{
 const inputs={target,woundsPerModel:3,batches:[batch(2),batch(4)]};
 const magna={...batch(3),attacker:{...attacker,combatRules:{effects:['magna-imperator']}}};
 const conflicting={...magna,attacker:{...magna.attacker,combatRules:{...magna.attacker.combatRules,magnaImperatorBudget:{hit:false}}}};
 assert.match(getUniformWeaponSequenceDistribution({...inputs,batches:[magna,conflicting]}).reason,/Conflicting initial shared reroll budgets/);
 for(const x of [{...inputs,target:{...target,modelCount:null}},{...inputs,batches:[batch(3),batch(3,1,{devastatingWounds:true})]},
  {...inputs,batches:[batch(3),{...batch(4),weapon:{...batch(4).weapon,type:'melee'}}]},
  {...inputs,batches:[batch(3,100)]}])assert.equal(getUniformWeaponSequenceDistribution(x).available,false);
});
