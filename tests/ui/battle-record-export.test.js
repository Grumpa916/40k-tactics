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
