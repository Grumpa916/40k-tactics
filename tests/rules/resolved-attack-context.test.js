import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveAttackContext, resolveSaveTargets, saveFailureProbability } from '../../src/rules/resolved-attack-context.js';
import { getExpectedDamage } from '../../src/rules/expected-damage.js';
import { getDamageOutcomeDistribution, getUniformAllocationDistribution } from '../../src/rules/damage-outcome-distribution.js';

const attacker={wounds:5,characteristics:{ballisticSkill:2,weaponSkill:2,woundBrackets:[{maxWoundsRemaining:5,hitRollModifier:-1}]}};
const target={wounds:10,modelCount:1,characteristics:{toughness:4,save:2,invulnerableSave:4}};
const weapon={name:'Fixture',type:'ranged',characteristics:{attacks:3,skill:2,strength:8,ap:-3,damage:2}};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' != '+b);

test('resolved context distinguishes skill, wound bracket and actual roll threshold',()=>{
 const r=resolveAttackContext({attacker,target,weapon});
 assert.equal(r.baseProfile.hitTarget,2);
 assert.equal(r.profile.hitTarget,2);
 assert.equal(r.bracketHitModifier,1);
 assert.equal(r.rolls.hit,3);
 assert.equal(r.rolls.wound,2);
 assert.deepEqual(r.rolls.save,{armour:5,invulnerable:4,best:4});
 assert.equal(resolveAttackContext({attacker,target,weapon,attackerRemainingWounds:6}).rolls.hit,2);
});
test('cover changes skill independently of capped hit penalty; Salvus ignores both',()=>{
 const covered={...target,characteristics:{...target.characteristics,cover:true}};
 const r=resolveAttackContext({attacker,target:covered,weapon});
 assert.equal(r.profile.hitTarget,3);
 assert.equal(r.rolls.hit,4);
 const salvus={...attacker,combatRules:{effects:['katah-salvus']}};
 const s=resolveAttackContext({attacker:salvus,target:covered,weapon});
 assert.equal(s.rolls.hit,2);
 assert.equal(s.bracketHitModifier,0);
});
test('scalar, distribution and allocation agree with shared resolved thresholds',()=>{
 const args={attacker,target,weapon};
 const r=resolveAttackContext(args);
 const mean=getExpectedDamage(args);
 const raw=getDamageOutcomeDistribution(args);
 const allocated=getUniformAllocationDistribution({...args,woundsPerModel:10,modelCount:1});
 near(mean.hitProbability,(7-r.rolls.hit)/6);
 near(mean.woundProbability,(7-r.rolls.wound)/6);
 near(mean.saveFailureProbability,saveFailureProbability(r.profile));
 near(mean.expectedDamage,raw.expectedDamage);
 assert.equal(allocated.available,true,allocated.reason);
 near(mean.expectedDamage,allocated.expectedDamage);
});
test('Torrent is automatic; impossible saves and invulnerable selection stay explicit',()=>{
 const r=resolveAttackContext({attacker,target,weapon:{...weapon,characteristics:{...weapon.characteristics,torrent:true}}});
 assert.equal(r.rolls.hit,null);
 const p={save:6,ap:-3,invulnerableSave:null,saveReroll:'failed',saveRerollCount:null};
 assert.equal(resolveSaveTargets(p).best,7);
 assert.equal(saveFailureProbability(p),1);
});
