import test from 'node:test';
import assert from 'node:assert/strict';
import {getAttachedAllocationForecast} from '../../src/rules/attached-allocation-forecast.js';
import {getAttackDamageForecast} from '../../src/rules/attack-damage-forecast.js';
import {renderAllocationOutlook} from '../../src/ui/advisor-allocation-outlook.js';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' != '+b);
function args({attacks=2,damage=1,bw=1,lw=1,per=1,models=1,precision=false,shackle=false,extra={}}={}){
 const bodyguard={name:'Bodyguard',wounds:bw,modelCount:models,keywords:['Infantry'],characteristics:{toughness:4,save:2}};
 const leader={name:'Character',wounds:lw,modelCount:1,keywords:['Infantry','Character'],characteristics:{toughness:8,save:4},combatRules:{temporaryInvulnerableSave:shackle?3:null}};
 const weapon={name:'Test',type:'ranged',characteristics:{attacks,damage,strength:8,ap:0,torrent:true,precision,...extra}};
 return {attacker:{characteristics:{ballisticSkill:2}},bodyguard,leader,weapon,bodyguardWoundsPerModel:per,bodyguardModels:models};
}
function evaluate(a){const r=getAttachedAllocationForecast(a);assert.equal(r.available,true,r.reason);near(r.normal.totalProbability,1);if(r.precision)near(r.precision.totalProbability,1);return r;}
test('sorted saves are shared by bodyguard and leader, not freshly rerolled after casualty',()=>{
 const r=evaluate(args());
 // Both wounds succeed; the lower save is 1 and the other is at most 3.
 near(r.normal.destructionProbability,(5/6)**2*5/36);
 assert.ok(r.normal.leaderDestructionProbability<=r.normal.bodyguardDestructionProbability);
});
test('Precision offers conditional character-first, using bodyguard Toughness and bearer save',()=>{
 const a=args({attacks:1,damage:6,bw:3,per:3,lw:4,precision:true});
 const r=evaluate(a);
 near(r.normal.leaderDestructionProbability,0);near(r.normal.bodyguardDestructionProbability,5/36);
 near(r.precision.leaderDestructionProbability,5/12);near(r.precision.bodyguardDestructionProbability,0);
 near(r.precision.destructionProbability,0);
 const shackle=evaluate(args({attacks:1,damage:6,bw:3,per:3,lw:4,precision:true,shackle:true}));
 near(shackle.precision.leaderDestructionProbability,5/18);
 near(shackle.normal.expectedDamage,r.normal.expectedDamage);
 assert.match(renderAllocationOutlook({allocation:r}),/Precision: character first \(if visible and selected\)/);
});
test('excess normal damage never transfers from one bodyguard or from character into the next group',()=>{
 const r=evaluate(args({attacks:2,damage:6,bw:6,per:3,models:2,lw:4,precision:true}));
 assert.ok(r.normal.outcomes.every(o=>o.leaderWounds===4));
 assert.ok(r.precision.outcomes.every(o=>o.leaderWounds===0||o.bodyguardWounds===6));
});
test('inconsistent wounds or unsupported rules withhold estimates',()=>{
 for(const a of [args({bw:3,per:2}),args({extra:{devastatingWounds:true}}),args({extra:{saveReroll:'ones'}})]){
   assert.equal(getAttachedAllocationForecast(a).available,false);
 }
});
test('live attached bodyguard and standalone leader after recorded destruction',()=>{
 const s={battle:{status:'active',round:1},phase:'fight',turn:1,activePlayer:'p1',players:[{id:'p1'},{id:'p2'}],history:[],
 armyRosters:{p2:{faction:'Space Marines',units:[{id:'rb',name:'Fixture bodyguard',modelCount:2,attachedLeaderIds:['rl']},{id:'rl',name:'Fixture leader',modelCount:1,attachedToBodyguardId:'rb'}]}},
 units:[{id:'a',ownerId:'p1',name:'Fixture attacker',status:'deployed',wounds:6,startingStrength:1,currentStrength:1,startingWounds:6,profile:{characteristics:{toughness:4,save:2,wounds:6,weaponSkill:2}}},
 {id:'b',ownerId:'p2',name:'Fixture bodyguard',status:'deployed',wounds:6,startingStrength:2,currentStrength:2,startingWounds:6,metadata:{rosterUnitId:'rb'},keywords:['Infantry'],profile:{characteristics:{toughness:4,save:2,wounds:3}}},
 {id:'l',ownerId:'p2',name:'Fixture leader',status:'deployed',wounds:4,startingStrength:1,currentStrength:1,startingWounds:4,metadata:{rosterUnitId:'rl'},keywords:['Infantry','Character'],profile:{characteristics:{toughness:8,save:4,wounds:4}}}]};
 const weapon={name:'Fixture melee',type:'melee',characteristics:{attacks:2,skill:2,strength:8,ap:0,damage:4,precision:true}};
 const before=JSON.stringify(s),f=getAttackDamageForecast(s,{attackerId:'a',targetId:'b',weapon,includeAllocation:true});
 assert.ok(f);assert.equal(f.allocation.available,true,f.allocation.reason);assert.equal(f.allocation.model,'attached-ordered-saves');
 assert.equal(JSON.stringify(s),before);
 s.units[1].status='destroyed';s.units[1].wounds=0;s.units[1].currentStrength=0;
 const solo=getAttackDamageForecast(s,{attackerId:'a',targetId:'l',weapon,includeAllocation:true});
 assert.equal(solo.allocation.model,'uniform-no-spillover');
});
