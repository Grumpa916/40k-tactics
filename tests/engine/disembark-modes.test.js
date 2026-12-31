import test from 'node:test';
import assert from 'node:assert/strict';
import { getDisembarkMode, getRecordedDisembarkMode, isDisembarkMovementRestricted, isOrdinaryDisembarkChargeRestricted } from '../../src/rules/disembark-modes.js';
import { transferMapReserve } from '../../src/engine/map-reserve-transitions.js';
import { resolveCombatDisembark } from '../../src/engine/emergency-disembark-transitions.js';
import { resolveNormalMove, resolveAdvance, recordStationary } from '../../src/engine/movement-transitions.js';
import { recordChargeOutcome } from '../../src/engine/charge-transitions.js';
const battle=()=>({battle:{status:'active',round:2},turn:3,phase:'movement',activePlayer:'p1',players:[{id:'p1'},{id:'p2'}],commandPoints:{p1:2,p2:2},history:[],units:[
  {id:'transport',name:'Test carrier',ownerId:'p1',status:'deployed',position:{x:20,y:20}},
  {id:'passenger',name:'Test passengers',ownerId:'p1',status:'embarked',transportId:'transport',keywords:['INFANTRY'],startingStrength:3,currentStrength:3,startingWounds:9,wounds:9},
  {id:'enemy',ownerId:'p2',status:'deployed',position:{x:28,y:20}}
]});
const placement={unitId:'passenger',destination:'battlefield',position:{x:22,y:20}};
const move=(s,type)=>({...s,history:[...s.history,{type,payload:{unitId:'transport',round:2,turn:3,phase:'movement'}}]});
const charge={unitId:'passenger',succeeded:true,targetIds:['enemy'],measuredDistances:{enemy:6}};
const normal={unitId:'passenger',moves:[{modelId:'passenger',position:{x:23,y:20}}]};
test('Tactical disembark permits another Normal move and ordinary charge',()=>{
 const s=transferMapReserve(battle(),placement);
 assert.equal(getRecordedDisembarkMode(s,'passenger').disembarkMode,'tactical');
 assert.equal(isDisembarkMovementRestricted(s,'passenger'),false);
 assert.equal(isOrdinaryDisembarkChargeRestricted(s,'passenger'),false);
 assert.equal(resolveNormalMove(s,normal).units[1].position.x,23);
 assert.doesNotThrow(()=>recordChargeOutcome({...s,phase:'charge'},charge));
});
test('Rapid disembark after Normal move records no further move or charge',()=>{
 const s=transferMapReserve(move(battle(),'unit.normal_move_resolved'),placement);
 assert.equal(getRecordedDisembarkMode(s,'passenger').disembarkMode,'rapid');
 assert.throws(()=>resolveNormalMove(s,normal),/disembark mode/);
 assert.throws(()=>resolveAdvance(s,{...normal,advanceRoll:4}),/disembark mode/);
 assert.throws(()=>recordStationary(s,{unitId:'passenger'}),/disembark mode/);
 assert.throws(()=>recordChargeOutcome({...s,phase:'charge'},charge),/disembark mode/);
 assert.equal(isOrdinaryDisembarkChargeRestricted({...s,turn:4},'passenger'),false);
});
test('Advance requires confirmed Shock permission, Fall Back remains blocked',()=>{
 const s=move(battle(),'unit.advanced');
 assert.throws(()=>transferMapReserve(s,placement),/Shock Disembark permission/);
 const next=transferMapReserve(s,{...placement,disembarkOptions:{shockPermissionConfirmed:true}});
 assert.equal(getRecordedDisembarkMode(next,'passenger').disembarkMode,'shock');
 assert.equal(isOrdinaryDisembarkChargeRestricted(next,'passenger'),true);
 assert.throws(()=>transferMapReserve(move(battle(),'unit.fell_back'),{...placement,disembarkOptions:{shockPermissionConfirmed:true}}),/Fall Back/);
});
test('Assault Vehicle datasheet permits Shock Disembark after an Advance',()=>{
 const s=move(battle(),'unit.advanced');
 s.units[0].metadata={datasheetId:'adeptus-custodes:anathema-psykana-rhino'};
 const next=transferMapReserve(s,placement);
 assert.equal(getRecordedDisembarkMode(next,'passenger').disembarkMode,'shock');
 assert.equal(isOrdinaryDisembarkChargeRestricted(next,'passenger'),true);
});
test('Assault permission following a Normal move allows charge, but not another move',()=>{
 const s=transferMapReserve(move(battle(),'unit.normal_move_resolved'),{...placement,disembarkOptions:{assaultPermissionConfirmed:true}});
 assert.equal(getRecordedDisembarkMode(s,'passenger').disembarkMode,'assault');
 assert.throws(()=>resolveNormalMove(s,normal),/disembark mode/);
 assert.doesNotThrow(()=>recordChargeOutcome({...s,phase:'charge'},charge));
});
test('Rapid after ingress requires explicit confirmation of ingress restrictions',()=>{
 const s=move(battle(),'unit.arrived_from_reserves');
 assert.throws(()=>transferMapReserve(s,placement),/Ingress placement/);
 const next=transferMapReserve(s,{...placement,disembarkOptions:{ingressRestrictionsConfirmed:true,assaultPermissionConfirmed:true}});
 assert.equal(getRecordedDisembarkMode(next,'passenger').disembarkMode,'rapid');
});
test('same-phase embarkation prevents ordinary disembark',()=>{
 const s=battle();s.history=[{type:'unit.embarked',payload:{unitId:'passenger',transportId:'transport',round:2,turn:3,phase:'movement'}}];
 assert.throws(()=>transferMapReserve(s,placement),/embarked in this phase/);
});
test('Combat disembark requires confirmed impossibility and hazards, records Battle-shock, prevents movement and charging',()=>{
 const s=battle();
 const result={unitId:'passenger',failedRolls:2,rerollResult:4,rerollConfirmed:true,timingConfirmed:true,placementConfirmed:true,actualHazardDamage:1,remainingModels:3,remainingWounds:8,position:{x:24,y:20}};
 assert.throws(()=>resolveCombatDisembark(s,result),/Tactical placement/);
 assert.throws(()=>transferMapReserve(s,{...placement,disembarkOptions:{tacticalPlacementImpossible:true}}),/hazard and casualty/);
 assert.throws(()=>resolveCombatDisembark(move(s,'unit.normal_move_resolved'),{...result,tacticalPlacementImpossible:true}),/Rapid or Assault/);
 const next=resolveCombatDisembark(s,{...result,tacticalPlacementImpossible:true});
 assert.equal(next.commandPoints.p1,1);
 assert.equal(next.units[1].wounds,8);
 assert.equal(next.units[1].battleShocked,true);
 assert.equal(next.units[0].status,'deployed');
 assert.equal(getRecordedDisembarkMode(next,'passenger').disembarkMode,'combat');
 assert.equal(isOrdinaryDisembarkChargeRestricted(next,'passenger'),true);
 assert.throws(()=>resolveNormalMove(next,normal),/disembark mode/);
});
