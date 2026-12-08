import test from 'node:test';
import assert from 'node:assert/strict';
import {getAttachedWeaponSequenceDistribution} from '../../src/rules/attached-weapon-sequence.js';
import {getProbabilisticFightRetaliation} from '../../src/rules/probabilistic-fight-retaliation.js';
import {getFullAttackAdvice} from '../../src/rules/full-attack-advisor.js';
import {renderFullAttackAdvisor} from '../../src/ui/full-attack-advisor.js';
const near=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<1e-8,a+' != '+b);
const attacker={characteristics:{ballisticSkill:2}};
const bodyguard={id:'b',wounds:3,modelCount:1,keywords:['Infantry'],characteristics:{toughness:4,save:7}};
const leader={id:'l',wounds:4,modelCount:1,keywords:['Infantry','Character'],characteristics:{toughness:8,save:7}};
const gun={name:'Test',id:'gun',type:'ranged',characteristics:{attacks:1,strength:8,ap:0,damage:6,torrent:true,range:24}};
const p=5/6;
function sequence(batches,extra={}){const r=getAttachedWeaponSequenceDistribution({bodyguard,leader,bodyguardWoundsPerModel:3,batches,...extra});assert.equal(r.available,true,r.reason);near(r.totalProbability,1);return r;}
test('second pool uses surviving leader Toughness after bodyguard is destroyed',()=>{
 const r=sequence([{attacker,weapon:gun},{attacker,weapon:gun}]);
 near(r.destructionProbability,p/2);
 near(r.bodyguardDestructionProbability,1-(1-p)**2);
 near(r.leaderDestructionProbability,p/2);
 assert.ok(r.outcomes.every(o=>o.damage<=7));
});
test('conditional Precision can remove the leader first without assuming visibility',()=>{
 const first={...gun,characteristics:{...gun.characteristics,precision:true}};
 const r=sequence([{attacker,weapon:first,precision:true},{attacker,weapon:gun}]);
 near(r.destructionProbability,p*p);
 assert.ok(r.outcomes.some(o=>!o.leaderWounds&&o.bodyguardWounds===3));
});
test('shared Wound reroll is carried through attached then standalone attack pools',()=>{
 const a={...attacker,combatRules:{effects:['magna-imperator'],formationRootId:'a'}};
 const r=sequence([{attacker:a,weapon:gun},{attacker:a,weapon:gun}]);
 // First success without reroll leaves one available for the leader on 4+.
 // First failure rescued by reroll spends it before attacking the leader.
 near(r.destructionProbability,p*(1-(1/2)**2)+(1-p)*p*(1/2));
});
function state(phase='fight'){
 const melee=(name,attacks=1)=>({name,id:name,type:'melee',characteristics:{attacks,skill:2,strength:8,damage:1,ap:0,torrent:true}});
 const unit=(id,ownerId,wounds,model)=>({id,name:id,ownerId,wounds,startingWounds:wounds,startingStrength:1,currentStrength:1,
  status:'deployed',metadata:{rosterUnitId:id},position:{x:id==='a'?5:6,y:5},keywords:id==='l'?['Character']:['Infantry'],
  characteristics:{...model.characteristics,wounds,weaponSkill:2,ballisticSkill:2}});
 const a=unit('a','p1',10,{characteristics:{toughness:4,save:7}});
 const b=unit('b','p2',3,bodyguard),l=unit('l','p2',4,leader);
 b.meleeWeapons=[melee('Bodyguard blade')];l.meleeWeapons=[melee('Leader blade',2)];
 return {phase,turn:1,activePlayer:'p1',battle:{status:'active',round:1,activePlayerId:'p1'},
 players:[{id:'p1'},{id:'p2'}],objectives:[],history:phase==='fight'?[{type:'charge.outcome_recorded',payload:{unitId:'a',targetIds:['b'],outcome:'successful',round:1,turn:1}}]:[],
 units:[a,b,l],armyRosters:{p1:{units:[{id:'a',modelCount:1,datasheet:{characteristics:{Toughness:4,Save:7,Wounds:10},weapons:[{name:'Sword',range:'Melee',attacks:1,skill:2,strength:8,damage:6,ap:0,abilities:'Torrent'}]},equippedWeapons:[{name:'Sword',quantity:1}]}]},
 p2:{units:[{id:'b',modelCount:1,attachedLeaderIds:['l']},{id:'l',modelCount:1,attachedToBodyguardId:'b'}]}}};
}
test('bodyguard destruction keeps a surviving character eligible to retaliate',()=>{
 const s=state(),before=JSON.stringify(s);
 const r=getProbabilisticFightRetaliation(s,{playerId:'p1',attackerId:'a',targetId:'b',weapon:{...gun,type:'melee'}});
 near(r.destructionProbability,0);
 const survivor=r.outcomes.find(o=>!o.bodyguardWounds&&o.leaderWounds===4);
 assert.ok(survivor);assert.equal(survivor.retaliation.unitId,'l');
 near(survivor.retaliationExpectedDamage,2*p);
 near(r.expectedRetaliationDamage,2*p);
 assert.equal(JSON.stringify(s),before);
});
test('Full Attack carries bodyguard and leader independently into a new Fight activation',()=>{
 const s=state('shooting'),before=JSON.stringify(s);
 const options={attackerId:'a',targetId:'b',weapon:gun,measuredDistance:2,
 shooting:{impactClassification:'limited-impact',damageDistribution:{outcomes:[{damage:6,probability:1}]}}};
 const result=getFullAttackAdvice(s,options);
 assert.equal(result.available,true,result.reason);assert.equal(result.modelAwareOnly,true);
 near(result.scenarios[0].destructionProbability,p/2);
 assert.match(renderFullAttackAdvisor(s,options),/formation destruction chance/);
 assert.equal(JSON.stringify(s),before);
});
