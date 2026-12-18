import test from 'node:test';
import assert from 'node:assert/strict';
import {getDamageOutcomeDistribution,getUniformAllocationDistribution} from '../../src/rules/damage-outcome-distribution.js';
import {getUniformWeaponSequenceDistribution} from '../../src/rules/uniform-weapon-sequence.js';
import {getFormationAttackDistribution} from '../../src/rules/formation-attack-distribution.js';
import {getExpectedDamage} from '../../src/rules/expected-damage.js';
import {getAttachedAllocationForecast} from '../../src/rules/attached-allocation-forecast.js';
const near=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<1e-8,a+' != '+b);
const p=5/6;
const target={wounds:6,modelCount:2,characteristics:{toughness:4,save:7}};
const attacker={id:'a',characteristics:{ballisticSkill:2},combatRules:{formationRootId:'a',effects:['magna-imperator']}};
const weapon={name:'Fixture',type:'ranged',characteristics:{attacks:1,strength:8,damage:1,ap:0,torrent:true}};
function seq(batches,extra={}){const r=getUniformWeaponSequenceDistribution({target,woundsPerModel:3,batches,...extra});assert.equal(r.available,true,r.reason);near(r.totalProbability,1);return r;}
const prob=(r,n)=>r.outcomes.find(o=>o.damage===n)?.probability??0;
test('two Torrent pools share exactly one Wound reroll; even failed reroll spends it',()=>{
 const batches=[{attacker,weapon},{attacker,weapon}];
 const r=seq(batches);
 near(r.expectedDamage,2*p+(1-p*p)*p);
 near(r.woundRerollUsedProbability,1-p*p);near(r.hitRerollUsedProbability,0);
 near(prob(r,0),(1-p)**3);near(prob(r,2),p*p+2*p*(1-p)*p);
 const one=getUniformAllocationDistribution({attacker,target,weapon,woundsPerModel:3,modelCount:2,trackLimitedRerolls:true});
 near(one.budgetOutcomes.reduce((s,o)=>s+o.probability,0),1);
 near(one.budgetOutcomes.filter(o=>o.woundSpent&&o.remainingWounds===6).reduce((s,o)=>s+o.probability,0),(1-p)**2);
});
test('shared Hit reroll is not replenished between pools; explicit exhausted budgets remain exhausted',()=>{
 const a={...attacker,combatRules:{...attacker.combatRules,magnaImperatorBudget:{hit:true,wound:false}}};
 const gun={...weapon,characteristics:{...weapon.characteristics,torrent:false,skill:2}};
 const r=seq([{attacker:a,weapon:gun},{attacker:a,weapon:gun}]);
 near(r.expectedDamage,(2*p+(1-p*p)*p)*p);near(r.hitRerollUsedProbability,1-p*p);near(r.woundRerollUsedProbability,0);
 const spent={...a,combatRules:{...a.combatRules,magnaImperatorBudget:{hit:false,wound:false}}};
 const baseline=seq([{attacker:spent,weapon:gun},{attacker:spent,weapon:gun}]);
 near(baseline.expectedDamage,2*p*p);
 near(baseline.hitRerollUsedProbability,0);near(baseline.woundRerollUsedProbability,0);
 const aggregate=getFormationAttackDistribution([{attacker:spent,target,weapon:gun},{attacker:spent,target,weapon:gun}]);
 near(aggregate.expectedDamage,baseline.expectedDamage);near(aggregate.hitRerollUsedProbability,0);near(aggregate.woundRerollUsedProbability,0);
});
test('full rerolls never spend limited rerolls on already rerolled dice',()=>{
 const gun={...weapon,characteristics:{...weapon.characteristics,torrent:false,skill:2,hitReroll:'failed',twinLinked:true}};
 const r=seq([{attacker,weapon:gun},{attacker,weapon:gun}]);
 near(r.hitRerollUsedProbability,0);near(r.woundRerollUsedProbability,0);
 near(r.expectedDamage,2*(1-(1-p)**2)**2);
});
const baseAttacker={characteristics:{ballisticSkill:3,weaponSkill:3}};
const gun={name:'Gun',type:'ranged',characteristics:{attacks:4,strength:8,damage:2,ap:-2}};
const defender={wounds:10,modelCount:1,characteristics:{toughness:4,save:2,invulnerableSave:4}};
function evaluate({a=baseAttacker,t=defender,w=gun}={}){
 const args={attacker:a,target:t,weapon:w},raw=getDamageOutcomeDistribution(args),mean=getExpectedDamage(args),allocated=getUniformAllocationDistribution({...args,woundsPerModel:10,modelCount:1});
 near(raw.totalProbability,1);near(raw.expectedDamage,mean.expectedDamage);assert.equal(allocated.available,true,allocated.reason);
 return {raw,mean,allocated};
}
test('11e cover worsens BS rather than save, stacks independently with hit-roll penalty, respects Torrent/Ignores Cover/Psychic/Salvus',()=>{
 const t={...defender,characteristics:{...defender.characteristics,cover:true}};
 const bare=evaluate(),cover=evaluate({t});
 near(bare.mean.hitProbability,4/6);near(cover.mean.hitProbability,3/6);
 near(cover.mean.saveFailureProbability,bare.mean.saveFailureProbability);
 const penalty={...gun,characteristics:{...gun.characteristics,hitModifier:1}};
 near(evaluate({t,w:penalty}).mean.hitProbability,2/6);
 for(const ability of ['ignoresCover','psychic']){
  const w={...gun,characteristics:{...gun.characteristics,[ability]:true}};
  near(evaluate({t,w}).raw.expectedDamage,bare.raw.expectedDamage);
 }
 const torrent={...gun,characteristics:{...gun.characteristics,torrent:true}};
 near(evaluate({t,w:torrent}).raw.expectedDamage,evaluate({w:torrent}).raw.expectedDamage);
 const melee={...gun,type:'melee'};
 near(evaluate({t,w:melee}).raw.expectedDamage,evaluate({w:melee}).raw.expectedDamage);
 const salvus={...baseAttacker,combatRules:{effects:['katah-salvus']}};
 near(evaluate({a:salvus,t,w:penalty}).raw.expectedDamage,bare.raw.expectedDamage);
});
test('December v1.7: Ignores Cover cannot bypass confirmed Stealth, even when terrain Exposed',()=>{
 const cover={...defender,characteristics:{...defender.characteristics,cover:true}};
 const stealth={...defender,characteristics:{...defender.characteristics,stealth:true,cover:false}};
 const stealthInCover={...defender,characteristics:{...defender.characteristics,stealth:true,cover:true}};
 const ignoring={...gun,characteristics:{...gun.characteristics,ignoresCover:true}};
 const exposed=evaluate();
 const standardCover=evaluate({t:cover});
 const ignoresNormalCover=evaluate({t:cover,w:ignoring});
 const stealthCover=evaluate({t:stealth});
 const stealthIgnores=evaluate({t:stealth,w:ignoring});
 const doubleStealth=evaluate({t:stealthInCover,w:ignoring});
 near(ignoresNormalCover.mean.hitProbability,exposed.mean.hitProbability);
 near(stealthIgnores.mean.hitProbability,standardCover.mean.hitProbability);
 near(stealthIgnores.raw.expectedDamage,stealthCover.raw.expectedDamage);
 near(doubleStealth.raw.expectedDamage,stealthCover.raw.expectedDamage);
});

test('numeric string modifiers match numeric modifiers; prevention and damage reduction cannot increase damage',()=>{
 const withDefenses=extra=>({...defender,characteristics:{...defender.characteristics,...extra}});
 const n=evaluate({t:withDefenses({damageReduction:1,damagePrevention:5,hitModifier:1,woundModifier:1,saveModifier:-1})});
 const s=evaluate({t:withDefenses({damageReduction:'1',damagePrevention:'5+',hitModifier:'1',woundModifier:'1',saveModifier:'-1'})});
 near(n.raw.expectedDamage,s.raw.expectedDamage);near(n.allocated.expectedDamage,s.allocated.expectedDamage);
 const values=[{}, {damageReduction:1},{damageReduction:1,damagePrevention:5},{damageReduction:1,damagePrevention:4}].map(extra=>evaluate({t:withDefenses(extra)}).allocated.expectedDamage);
 assert.ok(values.every((v,i)=>i===0||v<=values[i-1]));
 const nested={...defender,characteristics:undefined,profile:{characteristics:{...defender.characteristics,saveModifier:1}}};
 near(evaluate({t:nested}).raw.expectedDamage,evaluate({t:withDefenses({saveModifier:1})}).raw.expectedDamage);
});
test('covered attached formation shares BS penalty but retains individual saves',()=>{
 const bodyguard={name:'Bodyguard',modelCount:2,wounds:6,characteristics:{toughness:4,save:3,cover:true}};
 const leader={name:'Leader',modelCount:1,wounds:4,characteristics:{toughness:4,save:2,invulnerableSave:4},keywords:['Character']};
 const a={attacker:baseAttacker,bodyguard,leader,weapon:gun,bodyguardWoundsPerModel:3,bodyguardModels:2};
 const covered=getAttachedAllocationForecast(a),open=getAttachedAllocationForecast({...a,bodyguard:{...bodyguard,characteristics:{...bodyguard.characteristics,cover:false}}});
 assert.equal(covered.available,true,covered.reason);assert.equal(open.available,true,open.reason);
 assert.ok(covered.normal.expectedDamage<open.normal.expectedDamage);
});
