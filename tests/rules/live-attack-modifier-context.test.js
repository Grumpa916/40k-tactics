import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveAttackContext} from '../../src/rules/resolved-attack-context.js';
import {inspectBattleAttackContext} from '../../src/rules/battle-attack-context.js';
const attacker={wounds:5,position:{x:0,y:0},characteristics:{ballisticSkill:2,weaponSkill:2,woundBrackets:[{maxWoundsRemaining:5,hitRollModifier:-1}]}};
const target={wounds:10,modelCount:5,position:{x:3,y:0},characteristics:{toughness:4,save:2,cover:true}};
const weapon={name:'Fixture',type:'ranged',characteristics:{attacks:3,skill:2,strength:8,ap:-2,damage:2,range:24,blast:1,rapidFire:2,melta:2}};
test('attribute weapon bonuses and defensive cover to changed fields, leaving roll penalty separate',()=>{
 const r=resolveAttackContext({attacker,target,weapon});
 assert.equal(r.baseProfile.attacks,3);
 assert.equal(r.profile.attacks,6);
 assert.equal(r.profile.damage,4);
 assert.equal(r.profile.hitTarget,3);
 assert.equal(r.rolls.hit,4);
 assert.deepEqual(r.modifierChanges.filter(c=>c.field==='attacks').map(c=>[c.before,c.after]),[[3,4],[4,6]]);
 assert.ok(r.modifierChanges.some(c=>c.field==='hitTarget'&&c.source.includes('Cover')));
 assert.ok(r.modifierChanges.some(c=>c.field==='hitModifier'&&c.source.includes('Damaged')));
 assert.ok(r.modifierChanges.some(c=>c.field==='damage'&&c.source.includes('Melta')));
});
test('attribute characteristic changes separately from wound or hit roll effects',()=>{
 const a={...attacker,combatRules:{effects:['marine-master-forged-firearms']}};
 const r=resolveAttackContext({attacker:a,target,weapon});
 const changes=r.modifierChanges.filter(c=>c.source.includes('Master-forged'));
 assert.deepEqual(changes.map(c=>c.field).sort(),['ap','attacks','damage','strength']);
 assert.equal(r.profile.strength,9);
 assert.equal(r.profile.ap,-3);
});
test('do not report ignored damaged hit penalty as applied during Salvus',()=>{
 const a={...attacker,combatRules:{effects:['katah-salvus']}};
 const r=resolveAttackContext({attacker:a,target,weapon});
 assert.equal(r.rolls.hit,2);
 assert.equal(r.bracketHitModifier,0);
 assert.ok(!r.modifierChanges.some(c=>c.source.includes('Damaged profile')));
});
test('battle adapter returns an explicit missing-selection result',()=>{
 assert.deepEqual(inspectBattleAttackContext({},{}),{context:null,reason:'Select attacker, target and weapon.'});
});
