import test from 'node:test';
import assert from 'node:assert/strict';
import { getGrandIllusionOpportunity } from '../../src/rules/necron-grand-illusion.js';
import { recordGrandIllusion } from '../../src/engine/necron-grand-illusion-transitions.js';
import { renderGrandIllusionControls } from '../../src/ui/necron-grand-illusion-controls.js';

function deployment(mode='combined') {
  const units=['deceiver','warriors','immortals','scouts'].map(id=>({id,name:id,ownerId:'p1',status:'deployed',metadata:{rosterUnitId:id}}));
  units.push({id:'enemy',name:'Enemy',ownerId:'p2',status:'deployed',metadata:{rosterUnitId:'enemy'}});
  return {battle:{status:'deployment'},phase:'deployment',players:[{id:'p1',name:'Necrons'},{id:'p2',name:'Opponent'}],history:[],
    armyRosters:{p1:{faction:'Necrons',units:[{id:'deceiver',datasheetId:'necrons:ctan-shard-of-the-deceiver'},
      ...['warriors','immortals','scouts'].map(id=>({id,datasheetId:'necrons:'+id}))]},p2:{faction:'Space Marines',units:[{id:'enemy'}]}},units,
    preparation:{mode,step:mode==='combined'?'deployment':'redeployment',formations:Object.fromEntries(units.map(unit=>[unit.id,{kind:'field'}]))},
    battlefieldMap:{actualDeployment:Object.fromEntries(units.map(unit=>[unit.id,{x:10,y:10}])),declaredReserves:{}}};
}

test('Deceiver redeploy records up to three chosen formations once, including reserve transfers',()=>{
  const state=deployment();
  state.preparation.formations.warriors={kind:'reserve'};
  state.battlefieldMap.declaredReserves.warriors=true;
  delete state.battlefieldMap.actualDeployment.warriors;
  assert.match(renderGrandIllusionControls(state),/Strategic Reserves/);
  assert.throws(()=>recordGrandIllusion(state,{playerId:'p1',unitIds:['warriors']}),/Confirm/);
  const next=recordGrandIllusion(state,{playerId:'p1',unitIds:['warriors','immortals'],placementsConfirmed:true});
  assert.deepEqual(next.history.at(-1).payload.locations,[{unitId:'warriors',location:'Strategic Reserves'},{unitId:'immortals',location:'battlefield'}]);
  assert.equal(getGrandIllusionOpportunity(next).used.unitIds.length,2);
  assert.throws(()=>recordGrandIllusion(next,{playerId:'p1',unitIds:[]}),/not available/);
});

test('Grand Illusion validates owner, selection limit, setup timing and all armies placed',()=>{
  const state=deployment();
  assert.throws(()=>recordGrandIllusion(state,{playerId:'p2',unitIds:[]}),/not available/);
  assert.throws(()=>recordGrandIllusion(state,{playerId:'p1',unitIds:['enemy'],placementsConfirmed:true}),/eligible/);
  assert.throws(()=>recordGrandIllusion(state,{playerId:'p1',unitIds:['warriors','warriors'],placementsConfirmed:true}),/distinct/);
  assert.throws(()=>recordGrandIllusion(state,{playerId:'p1',unitIds:['deceiver','warriors','immortals','scouts'],placementsConfirmed:true}),/three/);
  delete state.battlefieldMap.actualDeployment.enemy;
  assert.throws(()=>recordGrandIllusion(state,{playerId:'p1',unitIds:[]}),/both armies/);
  assert.equal(getGrandIllusionOpportunity({...state,battle:{status:'active'}}),null);
});

test('guided redeployment exposes ability only at redeployment and allows decline',()=>{
  const state=deployment('guided');
  assert.equal(getGrandIllusionOpportunity({...state,preparation:{...state.preparation,step:'deployment'}}),null);
  const next=recordGrandIllusion(state,{playerId:'p1',unitIds:[]});
  assert.equal(next.history.at(-1).payload.declined,true);
  assert.match(renderGrandIllusionControls(next),/Declined/);
});
