import {adjustLiveMapPosition} from '../../src/engine/battlefield-map-transitions.js';
import {recordObjectiveControl,changePhase} from '../../src/engine/state-transitions.js';
import {adjustUnitWounds} from '../../src/engine/unit-vitals-transitions.js';
import {recordVictoryPointsAward} from '../../src/engine/victory-points-ledger.js';
import {getEndgameContext} from '../../src/rules/endgame-context.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGameState} from '../../src/state/game-state.js';
import {createBattleRecordExport} from '../../src/ui/battle-record-export.js';

test('portable record preserves complete saved state, unknowns and zeros without mutations',()=>{
  const state=createGameState({
    phase:'complete',turn:7,battle:{id:'jared/dec06',round:4,status:'complete'},
    players:[{id:'p1',name:'Custodes'},{id:'p2',name:'Space Marines'}],
    units:[{id:'a',position:{x:0,y:12},status:'destroyed',wounds:0},{id:'b',position:null,wounds:null}],
    armyRosters:{p1:{units:[{id:'a',name:'Allarus'}]}},
    objectives:[{id:'o',controlledBy:null}],commandPoints:{p1:0,p2:1},
    victoryPoints:{p1:26,p2:49},history:[
      {type:'combat.attack_resolved',payload:{actualDamage:0,expectedDamage:null,attackerId:'a',targetId:'b'}},
      {type:'custodes.detachment_stratagem_used',payload:{cpSpent:1,unitId:'a'}}
    ],timers:{turnClock:{running:false}},notes:'No screenshot available'
  });
  const before=JSON.stringify(state);
  const file=createBattleRecordExport(state,Date.UTC(2026,11,6));
  const record=JSON.parse(file.json);
  assert.equal(record.format,'40k-tactics-battle-record');
  assert.equal(record.schemaVersion,1);
  assert.equal(record.stateVersion,state.version);
  assert.equal(record.exportedAt,'2026-12-06T00:00:00.000Z');
  assert.equal(file.filename,'40k-tactics-jared-dec06-2026-12-06.json');
  assert.deepEqual(record.state,JSON.parse(before));
  assert.equal(JSON.stringify(state),before);
  state.units[0].wounds=2;
  assert.equal(JSON.parse(file.json).state.units[0].wounds,0);
});
test('rejects empty setup rather than presenting it as a saved battle',()=>{
  assert.throws(()=>createBattleRecordExport(createGameState()),/Open a saved or active battle/);
});


test('live phase checkpoints, map corrections, scoring and losses survive successive exports',()=>{
  const unit=(id,ownerId,x)=>({id,name:id,ownerId,status:'deployed',wounds:6,
    startingWounds:6,startingStrength:1,currentStrength:1,position:{x,y:10}});
  const start=createGameState({phase:'movement',turn:3,activePlayer:'p1',
    battle:{id:'phase-evidence',status:'active',round:2,activePlayerId:'p1'},
    players:[{id:'p1',name:'Custodes'},{id:'p2',name:'Marines'}],
    units:[unit('a','p1',10),unit('b','p2',20)],
    battlefieldMap:{actualDeployment:{a:{x:10,y:10},b:{x:20,y:10}}},
    armyRosters:{},objectives:[{id:'o',position:{x:15,y:10},control:{controlState:'uncontrolled'}}],
    commandPoints:{p1:2,p2:3},victoryPoints:{p1:0,p2:0}});
  const moved=adjustLiveMapPosition(start,{unitId:'a',playerId:'p1',moves:[{modelId:'a',position:{x:14,y:10}}]});
  const controlled=recordObjectiveControl(moved,{objectiveId:'o',controllerId:'p1',controlState:'controlled'});
  const shooting=changePhase(controlled,{phase:'shooting'});
  const checkpoint=createBattleRecordExport(shooting,Date.UTC(2026,11,13,18));
  const damaged=adjustUnitWounds(shooting,{unitId:'b',amount:-6});
  const scored=recordVictoryPointsAward(damaged,{playerId:'p1',amount:5,category:'primary',reason:'Verified'});
  const final=adjustLiveMapPosition(scored,{unitId:'a',playerId:'p1',moves:[{modelId:'a',position:{x:16,y:10}}]});
  const serialized=JSON.parse(createBattleRecordExport(final,Date.UTC(2026,11,13,19)).json).state;
  assert.deepEqual(serialized,JSON.parse(JSON.stringify(final)));
  assert.deepEqual(serialized.battlefieldMap.actualDeployment,start.battlefieldMap.actualDeployment);
  const phase=serialized.history.find(e=>e.type==='turn.phase_changed').payload;
  assert.equal(phase.previousPhase,'movement');
  assert.equal(phase.reviewSnapshot.phase,'movement');
  assert.deepEqual(phase.reviewSnapshot.units.find(u=>u.id==='a').position,{x:14,y:10});
  assert.equal(phase.reviewSnapshot.units.find(u=>u.id==='b').wounds,6);
  assert.equal(phase.reviewSnapshot.objectives[0].control.controllerId,'p1');
  assert.equal(serialized.units.find(u=>u.id==='b').status,'destroyed');
  assert.equal(serialized.victoryPoints.p1,5);
  assert.deepEqual(serialized.commandPoints,start.commandPoints);
  assert.deepEqual(serialized.units.find(u=>u.id==='a').position,{x:16,y:10});
  assert.deepEqual(JSON.parse(checkpoint.json).state.units.find(u=>u.id==='a').position,{x:14,y:10});
  assert.equal(JSON.parse(checkpoint.json).state.units.find(u=>u.id==='b').wounds,6);
  assert.deepEqual(getEndgameContext(serialized),getEndgameContext(final));
});
