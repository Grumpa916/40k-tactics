import test from 'node:test';
import assert from 'node:assert/strict';
import { recordNecronReanimation } from '../../src/engine/necron-reanimation-transitions.js';
import { getNecronReanimationOpportunities } from '../../src/rules/necron-reanimation.js';
import { renderNecronReanimationControls } from '../../src/ui/necron-reanimation-controls.js';
import { getEquippedWeaponReferences } from '../../src/rules/saved-roster-combat-profile.js';

function battle({mixed=false}={}) {
 const gear=mixed?[{name:'Gauss flayer',quantity:5},{name:'Gauss reaper',quantity:5}]:[{name:'Gauss flayer',quantity:10}];
 return {phase:'command',turn:2,activePlayer:'p1',battle:{status:'active',round:1,activePlayerId:'p1'},
  players:[{id:'p1'},{id:'p2'}],history:[],armyRosters:{p1:{faction:'Necrons',units:[
   {id:'r1',datasheetId:'necrons:necron-warriors',modelCount:10,equippedWargear:[...gear,{name:'Close combat weapon',quantity:10}],
    equippedWeapons:[...gear,{name:'Close combat weapon',quantity:10}]},
   {id:'r2',datasheetId:'necrons:canoptek-reanimator',modelCount:1},
   {id:'r3',datasheetId:'necrons:canoptek-macrocytes',modelCount:5,equippedWargear:[{name:'Atomiser beam and nanoscarab projector',quantity:1}]}
  ]},p2:{faction:'Space Marines',units:[]}},units:[
   {id:'warriors',name:'Necron Warriors',ownerId:'p1',status:'deployed',metadata:{rosterUnitId:'r1',datasheetId:'necrons:necron-warriors'},currentStrength:8,wounds:8,
    liveWargear:{activeSelections:mixed?{'gauss flayer':4,'gauss reaper':4,'close combat weapon':8}:{'gauss flayer':8,'close combat weapon':8},modelsRemaining:8}},
   {id:'reanimator',name:'Canoptek Reanimator',ownerId:'p1',status:'deployed',metadata:{rosterUnitId:'r2',datasheetId:'necrons:canoptek-reanimator'}},
   {id:'macrocytes',name:'Canoptek Macrocytes',ownerId:'p1',status:'deployed',metadata:{rosterUnitId:'r3',datasheetId:'necrons:canoptek-macrocytes'}}
  ]};
}
test('Command reanimation restores confirmed homogeneous models, weapons, and wounds once',()=>{
 const state=battle(),before=getNecronReanimationOpportunities(state,'p1');
 assert.equal(before.find(item=>item.unitId==='warriors').missing,2);
 const next=recordNecronReanimation(state,{playerId:'p1',unitId:'warriors',roll:3,rerolled:true,placementConfirmed:true});
 const unit=next.units[0];
 assert.equal(unit.wounds,10);assert.equal(unit.currentStrength,10);
 assert.equal(unit.liveWargear.activeSelections['gauss flayer'],10);
 assert.equal(unit.liveWargear.activeSelections['close combat weapon'],10);
 assert.equal(next.history.at(-1).payload.roll,3);
 assert.equal(getEquippedWeaponReferences(next,unit).find(x=>x.weapon.name==='Gauss flayer').activeQuantity,10);
 assert.throws(()=>recordNecronReanimation(next,{playerId:'p1',unitId:'warriors',roll:1}),/not reanimated/);
});
test('Reanimator and equipped projector require separate dice, confirmed range, and once-per-round projector use',()=>{
 const state=battle();
 const payload={playerId:'p1',unitId:'warriors',roll:1,reanimatorUnitId:'reanimator',reanimatorRoll:2,projectorUnitId:'macrocytes',placementConfirmed:true};
 assert.throws(()=>recordNecronReanimation(state,payload),/3″ range/);
 const next=recordNecronReanimation(state,{...payload,rangeConfirmed:true});
 assert.equal(next.history.at(-1).payload.healing,4);
 assert.equal(next.units[0].wounds,10);
 const other={...state,units:[...state.units,{id:'other',name:'Necron Warriors',ownerId:'p1',status:'deployed',metadata:{rosterUnitId:'r1',datasheetId:'necrons:necron-warriors'},currentStrength:9,wounds:9}]};
 assert.throws(()=>recordNecronReanimation({...other,history:next.history},{...payload,unitId:'other',rangeConfirmed:true}),/already been used/);
});
test('mixed weapons and wrong phase cannot silently return a model',()=>{
 const state=battle({mixed:true});
 assert.match(renderNecronReanimationControls(state,{playerId:'p1',selectedUnitId:'warriors'}),/Mixed or unreviewed surviving equipment/);
 assert.throws(()=>recordNecronReanimation(state,{playerId:'p1',unitId:'warriors',roll:2,placementConfirmed:true}),/mixed or unreviewed/);
 assert.throws(()=>recordNecronReanimation({...state,phase:'movement'},{playerId:'p1',unitId:'warriors',roll:1}),/own Command phase/);
 assert.throws(()=>recordNecronReanimation({...state,activePlayer:'p2'},{playerId:'p1',unitId:'warriors',roll:1}),/own Command phase/);
});
test('an attached wounded Leader does not receive a second Reanimation activation',()=>{
 const state=battle();
 state.armyRosters.p1.units[0].attachedLeaderIds=['r4'];
 state.armyRosters.p1.units.push({id:'r4',datasheetId:'necrons:overlord',modelCount:1,attachedToBodyguardId:'r1'});
 state.units.push({id:'leader',name:'Overlord',ownerId:'p1',status:'deployed',metadata:{rosterUnitId:'r4',datasheetId:'necrons:overlord'},wounds:3});
 const options=getNecronReanimationOpportunities(state,'p1');
 assert.ok(!options.some(item=>item.unitId==='leader'));
 assert.equal(options.find(item=>item.unitId==='warriors').manualOnly,true);
 assert.throws(()=>recordNecronReanimation(state,{playerId:'p1',unitId:'warriors',roll:2,placementConfirmed:true}),/attached model/);
});
test('single-model healing does not invent casualties or allow a Warrior-only reroll',()=>{
 const state=battle();
 state.armyRosters.p1.units.push({id:'r5',datasheetId:'necrons:technomancer',modelCount:1});
 state.units.push({id:'tech',name:'Technomancer',ownerId:'p1',status:'deployed',metadata:{rosterUnitId:'r5',datasheetId:'necrons:technomancer'},wounds:2});
 assert.throws(()=>recordNecronReanimation(state,{playerId:'p1',unitId:'tech',roll:2,rerolled:true}),/Only Necron Warriors/);
 const next=recordNecronReanimation(state,{playerId:'p1',unitId:'tech',roll:3});
 const healed=next.units.find(item=>item.id==='tech');
 assert.equal(healed.wounds,4);
 assert.equal(healed.currentStrength,undefined);
 assert.throws(()=>recordNecronReanimation(state,{playerId:'p1',unitId:'warriors',roll:1}),/placement/);
});
test('returning a model collapses stale expanded map markers for tabletop repositioning',()=>{
 const state=battle();
 state.units[0].models=Array.from({length:8},(_,index)=>({id:'w'+index,position:{x:12+index,y:8}}));
 const next=recordNecronReanimation(state,{playerId:'p1',unitId:'warriors',roll:2,placementConfirmed:true});
 assert.deepEqual(next.units[0].models,[]);
 assert.deepEqual(next.units[0].position,{x:12,y:8});
 assert.equal(next.history.at(-1).payload.mapModelsCollapsed,true);
});
