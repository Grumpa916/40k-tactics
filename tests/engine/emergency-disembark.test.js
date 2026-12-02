import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveEmergencyDisembark } from '../../src/engine/emergency-disembark-transitions.js';
import { getPendingEmergencyDisembarks,isEmergencyDisembarkChargeRestricted } from '../../src/rules/emergency-disembark.js';
import { getCommandRerollBlock } from '../../src/engine/command-reroll-transitions.js';
import { recordChargeOutcome } from '../../src/engine/charge-transitions.js';

const battle=()=>({battle:{status:'active',round:1},turn:1,phase:'shooting',activePlayer:'p1',
  players:[{id:'p1'},{id:'p2'}],commandPoints:{p1:3,p2:2},history:[],
  units:[{id:'transport',ownerId:'p2',status:'destroyed',position:{x:10,y:10}},
    {id:'passenger',ownerId:'p2',name:'Test infantry',status:'embarked',transportId:'transport',startingStrength:3,currentStrength:3,startingWounds:9,wounds:9,keywords:['INFANTRY']},
    {id:'enemy',ownerId:'p1',status:'deployed'}]});
const input={unitId:'passenger',failedRolls:2,rerollResult:4,rerollConfirmed:true,timingConfirmed:true,
  actualHazardDamage:1,remainingModels:3,remainingWounds:8,position:{x:12,y:10},placementConfirmed:true};

test('pending passengers survive reload; re-roll spends owner CP before placement and Battle-shock',()=>{
  const original=battle();
  assert.equal(getPendingEmergencyDisembarks(JSON.parse(JSON.stringify(original)))[0].id,'passenger');
  const next=resolveEmergencyDisembark(original,input), passenger=next.units.find(u=>u.id==='passenger');
  assert.deepEqual(next.commandPoints,{p1:3,p2:1});
  assert.equal(original.units[1].status,'embarked');
  assert.equal(passenger.status,'deployed'); assert.equal(passenger.transportId,null);
  assert.equal(passenger.wounds,8); assert.equal(passenger.battleShocked,true);
  assert.deepEqual(passenger.position,{x:12,y:10});
  assert.equal(getPendingEmergencyDisembarks(next).length,0);
  assert.equal(next.history.at(-1).payload.mortalWoundsGenerated,1);
  assert.ok(next.history.findIndex(e=>e.type==='core.command_reroll_used')<next.history.findIndex(e=>e.type==='battle_shock.status_changed'));
  assert.equal(isEmergencyDisembarkChargeRestricted(next,'passenger'),true);
  assert.equal(isEmergencyDisembarkChargeRestricted({...next,turn:2},'passenger'),false);
  assert.throws(()=>recordChargeOutcome({...next,phase:'charge',activePlayer:'p2'},{unitId:'passenger',succeeded:true,targetIds:['enemy'],measuredDistances:{enemy:4}}),/Emergency Disembark/);
  assert.throws(()=>resolveEmergencyDisembark(next,input),/destroyed transport/);
});

test('invalid or unavailable re-roll is atomic; ordinary embarked re-roll remains blocked',()=>{
  const s=battle();
  assert.match(getCommandRerollBlock(s,{unitId:'passenger',rollType:'save'}),/deployed/);
  assert.throws(()=>resolveEmergencyDisembark({...s,commandPoints:{p1:3,p2:0}},input),/Not enough/);
  assert.throws(()=>resolveEmergencyDisembark({...s,units:s.units.map(u=>u.id==='passenger'?{...u,battleShocked:true}:u)},input),/Battle-shocked/);
  assert.throws(()=>resolveEmergencyDisembark(s,{...input,actualHazardDamage:2}),/must not exceed/);
  assert.throws(()=>resolveEmergencyDisembark(s,{...input,timingConfirmed:false}),/Confirm/);
  assert.throws(()=>resolveEmergencyDisembark({...s,units:s.units.map(u=>u.id==='transport'?{...u,status:'deployed'}:u)},input),/destroyed transport/);
  assert.equal(s.commandPoints.p2,2); assert.equal(s.history.length,0);
});

test('no re-roll records damage and no CP; complete loss does not deploy a marker',()=>{
  const s=battle();
  const next=resolveEmergencyDisembark(s,{...input,rerollResult:null,actualHazardDamage:2,remainingModels:3,remainingWounds:7});
  assert.equal(next.commandPoints.p2,2);
  const lost=resolveEmergencyDisembark(s,{...input,rerollResult:null,actualHazardDamage:2,remainingModels:0,remainingWounds:0,position:null});
  assert.equal(lost.units[1].status,'destroyed'); assert.equal(lost.units[1].position,null);
  assert.equal(lost.units[1].transportId,null);
});
