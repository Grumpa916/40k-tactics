import test from 'node:test';
import assert from 'node:assert/strict';
import { findArmyUnitCandidates } from '../../src/data/army-unit-catalog.js';
import { getBattleUnitDatasheet } from '../../src/rules/battle-unit-reference.js';
import { getLiveUnitVitals } from '../../src/rules/live-unit-vitals.js';
import { getProbabilisticUnitProfile } from '../../src/rules/saved-roster-combat-profile.js';
import { renderCombatAttackReference } from '../../src/ui/combat-attack-reference.js';

function fixture(name,{saved,live={},modelCount=1}={}) {
 const candidate=findArmyUnitCandidates({faction:'Space Marines',query:name}).find(u=>u.name===name);
 assert.ok(candidate?.datasheet?.characteristics);
 const rosterUnit={id:'target-roster',name,datasheetId:candidate.id,modelCount,datasheet:saved??candidate.datasheet};
 const target={id:'target',name,ownerId:'p2',status:'deployed',position:{x:20,y:20},wounds:null,models:[],
   metadata:{rosterUnitId:rosterUnit.id,datasheetId:candidate.id,modelCount},...live};
 const state={phase:'shooting',turn:1,battle:{id:'legacy-test',status:'active',round:1},
   players:[{id:'p1'},{id:'p2'}],armyRosters:{p2:{faction:'Space Marines',units:[rosterUnit]}},
   units:[{id:'shooter',name:'Shooter',ownerId:'p1',status:'deployed',position:{x:10,y:10}},target],history:[]};
 return {state,target,rosterUnit};
}
const reference=(state)=>renderCombatAttackReference(state,{phase:'shooting',attackerId:'shooter',targetId:'target',
  weapons:[{id:'gun',name:'Gun',type:'ranged',characteristics:{range:24,attacks:2,skill:3,strength:5,ap:0,damage:1}}],selectedWeaponId:'gun',selectableWeapons:true,allowTargetCorrection:true});

for(const [name,toughness,wounds] of [['Roboute Guilliman',10,16],['Kaius Konorius',5,5]]) {
 test(name+' recovers core characteristics from exact reviewed ID without replacing saved equipment or mutating the battle',()=>{
   const {state,target,rosterUnit}=fixture(name,{saved:{characteristics:{Save:'2+',Wounds:null},weapons:[]},
     live:{profile:{characteristics:{toughness:'Unknown',wounds:'Unknown',save:''}}}});
   const before=JSON.stringify(state);
   const sheet=getBattleUnitDatasheet(state,target);
   assert.equal(Number(sheet.characteristics.Toughness),toughness);
   assert.equal(Number(sheet.characteristics.Wounds),wounds);
   assert.deepEqual(sheet.weapons,[]);
   assert.deepEqual(rosterUnit.datasheet.characteristics,{Save:'2+',Wounds:null});
   const p=getProbabilisticUnitProfile(state,target);
   assert.equal(p.characteristics.toughness,toughness);
   assert.equal(p.characteristics.save,2);
   assert.equal(p.wounds,wounds);
   const html=reference(state);
   assert.match(html,new RegExp('<dt>T</dt><dd>'+toughness+'</dd>'));
   assert.match(html,new RegExp('<dt>W</dt><dd>'+wounds+'</dd>'));
   assert.match(html,new RegExp('Wounds left</small><strong>'+wounds+' / '+wounds+'</strong>'));
   assert.equal(JSON.stringify(state),before);
 });
}

test('complete or explicitly entered saved characteristics remain authoritative',()=>{
 const {state,target,rosterUnit}=fixture('Roboute Guilliman',{saved:{characteristics:{Toughness:'9',Save:'3+',Wounds:'12'},weapons:[]}});
 assert.equal(getBattleUnitDatasheet(state,target),rosterUnit.datasheet);
 assert.equal(getLiveUnitVitals(state,target).wounds,12);
 rosterUnit.datasheet={characteristics:{Toughness:'9'}};
 rosterUnit.dataSource={status:'manual-entry'};
 assert.deepEqual(getBattleUnitDatasheet(state,target).characteristics,{Toughness:'9'});
});

test('legacy Terminator squad recovers confirmed count aliases and tracked models, but never guesses from damage alone',()=>{
 const {state,target}=fixture('Terminator Squad',{modelCount:5,live:{wounds:12,remainingStrength:4}});
 state.history.push({type:'combat.attack_resolved',payload:{targetId:'target',actualDamage:3}});
 assert.equal(getLiveUnitVitals(state,target).models,4);
 assert.match(reference(state),/Models left<\/small><strong>4 \/ 5<\/strong>/);
 delete target.remainingStrength;
 target.strength={remaining:4};
 assert.equal(getLiveUnitVitals(state,target).models,4);
 delete target.strength;
 target.liveWargear={modelsRemaining:4};
 assert.equal(getLiveUnitVitals(state,target).models,4);
 delete target.liveWargear;
 target.models=Array.from({length:5},(_,i)=>({id:'m'+i,isAlive:i!==0}));
 assert.equal(getLiveUnitVitals(state,target).models,4);
 target.models=Array.from({length:5},(_,i)=>({id:'m'+i,position:{x:i,y:i}}));
 assert.equal(getLiveUnitVitals(state,target).models,null);
 assert.match(reference(state),/Surviving models not confirmed/);
 assert.match(reference(state),/data-confirm-target-models/);
 target.currentStrength=3;
 assert.equal(getLiveUnitVitals(state,target).models,3);
});

test('recorded precision allocation does not subtract damage from the bodyguard when reconstructing missing wounds',()=>{
 const {state,target}=fixture('Roboute Guilliman');
 state.history.push({type:'combat.attack_resolved',payload:{targetId:'target',allocationTargetId:'other-member',actualDamage:3}});
 assert.equal(getLiveUnitVitals(state,target).wounds,16);
 state.history.push({type:'combat.attack_resolved',payload:{targetId:'bodyguard',allocationTargetId:'target',actualDamage:2}});
 assert.equal(getLiveUnitVitals(state,target).wounds,14);
 target.wounds=11;
 assert.equal(getLiveUnitVitals(state,target).wounds,11);
 target.status='destroyed';
 assert.equal(getLiveUnitVitals(state,target).wounds,0);
 assert.equal(getLiveUnitVitals(state,target).models,0);
});


test('unrelated incomplete Space Marine snapshots do not acquire unsaved defence values',()=>{
 const {state,target,rosterUnit}=fixture('Terminator Squad',{modelCount:5,saved:{characteristics:{'Invulnerable save':'4+'}}});
 assert.deepEqual(getBattleUnitDatasheet(state,target).characteristics,rosterUnit.datasheet.characteristics);
 assert.equal(getProbabilisticUnitProfile(state,target).characteristics.save,undefined);
 assert.equal(getLiveUnitVitals(state,target).wounds,null);
});
