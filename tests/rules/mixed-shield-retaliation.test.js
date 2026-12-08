import test from 'node:test';
import assert from 'node:assert/strict';
import {getMixedShieldAllocationBounds} from '../../src/rules/damage-outcome-distribution.js';
import {getProbabilisticFightRetaliation} from '../../src/rules/probabilistic-fight-retaliation.js';
import {getFightOpportunityRecommendations} from '../../src/rules/tactical-fight-opportunities.js';
import {fightAdvisory} from '../../src/ui/fight-advisor.js';
import {STORM_SHIELD_SELECTION} from '../../src/rules/storm-shield-wounds.js';
const near=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<1e-8,a+' != '+b);
const p=5/6,q=p*p;
const weapon={id:'test',name:'Test',type:'melee',characteristics:{attacks:1,strength:10,damage:6,ap:0,torrent:true}};
const attacker={characteristics:{weaponSkill:2}};
const target={wounds:7,modelCount:2,characteristics:{toughness:5,save:7}};
test('mixed terminal bounds distinguish surviving 3W and 4W bearers',()=>{
 const r=getMixedShieldAllocationBounds({attacker,target,weapon,modelCount:2,shieldCount:1,
 terminalValue:({ordinaryCount,shieldCount})=>{const v=Math.max(ordinaryCount*2,shieldCount);return {min:v,max:v};}});
 assert.equal(r.available,true,r.reason);
 near(r.retaliationRange.min,2-p);near(r.retaliationRange.max,2);
 near(r.destructionProbabilityRange.max,0);
 const wounded=getMixedShieldAllocationBounds({attacker,target:{...target,wounds:4},weapon,modelCount:2,shieldCount:1,
 terminalValue:({ordinaryCount,shieldCount})=>{const v=ordinaryCount*2+shieldCount;return {min:v,max:v};}});
 near(wounded.retaliationRange.min,3-p);near(wounded.retaliationRange.max,3-p);
});
function setup(){
 const s={phase:'fight',turn:1,activePlayer:'p1',battle:{status:'active',round:1,activePlayerId:'p1'},players:[{id:'p1'},{id:'p2'}],objectives:[],
 history:[{type:'charge.outcome_recorded',payload:{unitId:'a',outcome:'successful',targetIds:['b'],turn:1,round:1}}],
 units:[
 {id:'a',name:'Fixture attacker',ownerId:'p1',status:'deployed',wounds:10,startingWounds:10,startingStrength:1,currentStrength:1,
 position:{x:5,y:5},characteristics:{toughness:4,save:7,wounds:10,weaponSkill:2}},
 {id:'b',name:'Fixture mixed Terminators',ownerId:'p2',status:'deployed',wounds:7,startingWounds:7,startingStrength:2,currentStrength:2,
 position:{x:6,y:5},metadata:{rosterUnitId:'r-b'},characteristics:{toughness:5,save:7,wounds:3,weaponSkill:2}}
 ],
 armyRosters:{p2:{faction:'Space Marines',units:[{id:'r-b',datasheetId:'space-marines:deathwatch-terminator-squad',modelCount:2,
 equippedWargear:[{name:STORM_SHIELD_SELECTION,quantity:1},{name:'Power Fist and Storm Bolter',quantity:1}],
 equippedWeapons:[{name:'Thunder Hammer',quantity:1,selectionName:STORM_SHIELD_SELECTION},{name:'Power Fist',quantity:1,selectionName:'Power Fist and Storm Bolter'}],
 datasheet:{characteristics:{Toughness:5,Save:7,Wounds:3},weapons:[
 {name:'Thunder Hammer',range:'Melee',attacks:1,skill:2,strength:8,ap:0,damage:1},
 {name:'Power Fist',range:'Melee',attacks:1,skill:2,strength:8,ap:0,damage:2}]}}]}}};
 return s;
}
test('mixed Fight ranking uses conservative surviving-weapon range and does not mutate battle',()=>{
 const s=setup(),before=JSON.stringify(s);
 const r=getProbabilisticFightRetaliation(s,{playerId:'p1',attackerId:'a',targetId:'b',weapon});
 assert.ok(r.retaliationRange,r.reason);
 near(r.retaliationRange.min,q*(2-p));near(r.retaliationRange.max,2*q);
 near(r.expectedRetaliationDamage,r.retaliationRange.max);
 const advice=getFightOpportunityRecommendations(s,{playerId:'p1',options:[{unitId:'a',targetUnitId:'b',weapon}]})[0];
 assert.deepEqual(advice.retaliationRange,r.retaliationRange);
 assert.match(fightAdvisory('a','test','b',s,[weapon],'p1'),/retaliation bounds/);
 assert.equal(JSON.stringify(s),before);
});
test('unconfirmed mixed weapons remain unavailable, not zero retaliation',()=>{
 const s=setup();delete s.armyRosters.p2.units[0].equippedWeapons;
 const r=getProbabilisticFightRetaliation(s,{playerId:'p1',attackerId:'a',targetId:'b',weapon});
 assert.equal(r.expectedRetaliationDamage,null);assert.equal(r.retaliationRange,null);
});
