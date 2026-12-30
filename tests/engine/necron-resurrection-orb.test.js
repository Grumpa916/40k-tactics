import test from 'node:test';
import assert from 'node:assert/strict';
import { getResurrectionOrbOpportunities } from '../../src/rules/necron-resurrection-orb.js';
import { recordResurrectionOrb } from '../../src/engine/necron-resurrection-orb-transitions.js';
import { recordNecronReanimation } from '../../src/engine/necron-reanimation-transitions.js';
import { renderResurrectionOrbControls } from '../../src/ui/necron-resurrection-orb-controls.js';

function battle() {
 const gear=[{name:'Gauss flayer',quantity:10},{name:'Close combat weapon',quantity:10}];
 return {phase:'shooting',turn:2,activePlayer:'p2',battle:{status:'active',round:1,activePlayerId:'p2'},history:[],players:[{id:'p1'},{id:'p2'}],
  armyRosters:{p1:{faction:'Necrons',units:[
   {id:'r1',datasheetId:'necrons:necron-warriors',modelCount:10,equippedWargear:gear,equippedWeapons:gear,attachedLeaderIds:['r2']},
   {id:'r2',datasheetId:'necrons:overlord',modelCount:1,attachedToBodyguardId:'r1',equippedWargear:[{name:'Resurrection orb',quantity:1}]},
   {id:'r3',datasheetId:'necrons:catacomb-command-barge',modelCount:1},
   {id:'r4',datasheetId:'necrons:canoptek-reanimator',modelCount:1},
   {id:'r5',datasheetId:'necrons:canoptek-macrocytes',modelCount:5,equippedWargear:[{name:'Atomiser beam and nanoscarab projector',quantity:1}]}
  ]},p2:{faction:'Space Marines',units:[]}},units:[
   {id:'warriors',name:'Warriors',ownerId:'p1',status:'deployed',metadata:{rosterUnitId:'r1'},currentStrength:8,wounds:8,
    liveWargear:{activeSelections:{'gauss flayer':8,'close combat weapon':8},modelsRemaining:8}},
   {id:'overlord',name:'Overlord',ownerId:'p1',status:'deployed',metadata:{rosterUnitId:'r2'},wounds:6},
   {id:'barge',name:'Command Barge',ownerId:'p1',status:'deployed',metadata:{rosterUnitId:'r3'},wounds:9},
   {id:'reanimator',name:'Reanimator',ownerId:'p1',status:'deployed',metadata:{rosterUnitId:'r4'}},
   {id:'macrocytes',name:'Macrocytes',ownerId:'p1',status:'deployed',metadata:{rosterUnitId:'r5'}}
  ]};
}
test('Orb can activate at the end of opponent Shooting and restores models safely',()=>{
 const state=battle();
 const options=getResurrectionOrbOpportunities(state,'p1');
 assert.equal(options.length,2);
 assert.match(renderResurrectionOrbControls(state,{playerId:'p1'}),/end of any phase/);
 const payload={playerId:'p1',sourceId:'barge',targetId:'warriors',roll:4,phaseEndConfirmed:true,rangeConfirmed:true,placementConfirmed:true};
 assert.throws(()=>recordResurrectionOrb(state,{...payload,phaseEndConfirmed:false}),/end of the current phase/);
 assert.throws(()=>recordResurrectionOrb(state,{...payload,rangeConfirmed:false}),/within 6″/);
 const next=recordResurrectionOrb(state,payload);
 assert.equal(next.units[0].currentStrength,10);assert.equal(next.units[0].wounds,10);
 assert.equal(next.units[0].liveWargear.activeSelections['gauss flayer'],10);
 assert.equal(next.history.at(-1).payload.healing,4);
 assert.throws(()=>recordResurrectionOrb(next,{...payload,sourceId:'overlord'}),/one unit may resurrect per turn/);
 assert.throws(()=>recordResurrectionOrb({...next,turn:3,units:next.units.map(unit=>unit.id==='warriors'?{...unit,wounds:9}:unit)},payload),/each bearer/);
});
test('a second equipped Orb can heal the same unit in a later turn; un-equipped Lords cannot use one',()=>{
 const state=battle(),payload={playerId:'p1',sourceId:'barge',targetId:'warriors',roll:1,phaseEndConfirmed:true,rangeConfirmed:true,placementConfirmed:true};
 const first=recordResurrectionOrb(state,payload);
 const later={...first,turn:3,units:first.units.map(unit=>unit.id==='warriors'?{...unit,wounds:7,currentStrength:7,liveWargear:{...unit.liveWargear,modelsRemaining:7,activeSelections:{'gauss flayer':7,'close combat weapon':7}}}:unit)};
 const second=recordResurrectionOrb(later,{playerId:'p1',sourceId:'overlord',targetId:'warriors',roll:2,phaseEndConfirmed:true,placementConfirmed:true});
 assert.equal(second.history.at(-1).payload.sourceId,'overlord');
 assert.equal(second.units[0].currentStrength,9);
 const noOrb=battle();noOrb.armyRosters.p1.units[1].equippedWargear=[];
 assert.deepEqual(getResurrectionOrbOpportunities(noOrb,'p1').map(entry=>entry.sourceId),['barge']);
});
test('Orb bonuses validate separate dice and cannot reuse a projector in same round',()=>{
 const state=battle();
 const payload={playerId:'p1',sourceId:'overlord',targetId:'warriors',roll:1,rerolled:true,
  reanimatorUnitId:'reanimator',reanimatorRoll:1,projectorUnitId:'macrocytes',bonusRangeConfirmed:true,
  phaseEndConfirmed:true,placementConfirmed:true};
 const next=recordResurrectionOrb(state,payload);
 assert.equal(next.history.at(-1).payload.healing,3);
 const command={...next,phase:'command',activePlayer:'p1',battle:{...next.battle,activePlayerId:'p1'},turn:3,
  units:next.units.map(unit=>unit.id==='warriors'?{...unit,wounds:8,currentStrength:8,liveWargear:{...unit.liveWargear,modelsRemaining:8,activeSelections:{'gauss flayer':8,'close combat weapon':8}}}:unit)};
 assert.throws(()=>recordNecronReanimation(command,{playerId:'p1',unitId:'warriors',roll:1,projectorUnitId:'macrocytes',rangeConfirmed:true,placementConfirmed:true}),/already been used/);
});
