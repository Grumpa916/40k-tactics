import test from 'node:test';
import assert from 'node:assert/strict';
import { getLordOfStormWindow } from '../../src/rules/necron-lord-of-storm.js';
import { startLordOfStorm, resolveLordOfStormTarget } from '../../src/engine/necron-lord-of-storm-transitions.js';
import { renderLordOfStormControls } from '../../src/ui/necron-lord-of-storm-controls.js';
import { getCommandPhaseExitBlocker } from '../../src/rules/command-phase-readiness.js';

function battle() {
 const gear=[{name:'Gauss flayer',quantity:10},{name:'Close combat weapon',quantity:10}];
 return {phase:'command',turn:2,activePlayer:'p1',battle:{status:'active',round:1,activePlayerId:'p1'},history:[],players:[{id:'p1'},{id:'p2'}],
  armyRosters:{p1:{faction:'Necrons',units:[{id:'imotekh',datasheetId:'necrons:imotekh-the-stormlord',modelCount:1}]},
   p2:{faction:'Necrons',units:[{id:'warriors',datasheetId:'necrons:necron-warriors',modelCount:10,equippedWargear:gear,equippedWeapons:gear},
    {id:'c_tan',datasheetId:'necrons:ctan-shard-of-the-deceiver',modelCount:1}]}},
  units:[{id:'stormlord',name:'Imotekh',ownerId:'p1',status:'deployed',metadata:{rosterUnitId:'imotekh'},wounds:5},
   {id:'foe1',name:'Warriors',ownerId:'p2',status:'deployed',metadata:{rosterUnitId:'warriors'},currentStrength:10,wounds:10},
   {id:'foe2',name:'Deceiver',ownerId:'p2',status:'deployed',metadata:{rosterUnitId:'c_tan'},wounds:4}]};
}
test('Lord of the Storm records every confirmed target and resolves dice, wounds and homogeneous casualties',()=>{
 const state=battle();
 assert.match(renderLordOfStormControls(state,{playerId:'p1'}),/end of Command/);
 assert.throws(()=>startLordOfStorm(state,{playerId:'p1',sourceId:'stormlord',targetIds:['foe1']}),/Confirm 12″/);
 const started=startLordOfStorm(state,{playerId:'p1',sourceId:'stormlord',targetIds:['foe1','foe2'],rangeConfirmed:true,phaseEndConfirmed:true});
 assert.deepEqual(getLordOfStormWindow(started,'p1').started.targetIds,['foe1','foe2']);
 assert.match(getCommandPhaseExitBlocker(started),/Lord of the Storm/);
 assert.throws(()=>startLordOfStorm(started,{playerId:'p1',sourceId:'stormlord',targetIds:['foe1'],rangeConfirmed:true,phaseEndConfirmed:true}),/not available/);
 assert.throws(()=>resolveLordOfStormTarget(started,{playerId:'p1',sourceId:'stormlord',targetId:'foe1',roll:6,damageRoll:3,actualWounds:7,modelsAfter:3,modelsConfirmed:true}),/generated mortal/);
 const one=resolveLordOfStormTarget(started,{playerId:'p1',sourceId:'stormlord',targetId:'foe1',roll:6,damageRoll:3,actualWounds:6,modelsAfter:4,modelsConfirmed:true});
 assert.equal(one.units[1].wounds,4);assert.equal(one.units[1].currentStrength,4);
 assert.equal(one.units[1].liveWargear.activeSelections['gauss flayer'],4);
 assert.equal(one.history.at(-1).payload.generated,6);
 const two=resolveLordOfStormTarget(one,{playerId:'p1',sourceId:'stormlord',targetId:'foe2',roll:2,damageRoll:2,actualWounds:1,modelsAfter:1,modelsConfirmed:true});
 assert.equal(two.units[2].wounds,3);assert.equal(getLordOfStormWindow(two,'p1').resolvedIds.size,2);
 assert.equal(getCommandPhaseExitBlocker(two),null);
 assert.throws(()=>resolveLordOfStormTarget(two,{playerId:'p1',sourceId:'stormlord',targetId:'foe2',roll:1,actualWounds:0,modelsAfter:1,modelsConfirmed:true}),/unresolved/);
});
test('failed die deals nothing; invalid model totals and wrong phase are rejected',()=>{
 const state=battle(),started=startLordOfStorm(state,{playerId:'p1',sourceId:'stormlord',targetIds:['foe1'],rangeConfirmed:true,phaseEndConfirmed:true});
 assert.throws(()=>resolveLordOfStormTarget(started,{playerId:'p1',sourceId:'stormlord',targetId:'foe1',roll:1,damageRoll:1,modelsAfter:10,modelsConfirmed:true}),/does not generate/);
 assert.throws(()=>resolveLordOfStormTarget(started,{playerId:'p1',sourceId:'stormlord',targetId:'foe1',roll:3,damageRoll:2,actualWounds:2,modelsAfter:10,modelsConfirmed:true}),/surviving model count/);
 const next=resolveLordOfStormTarget(started,{playerId:'p1',sourceId:'stormlord',targetId:'foe1',roll:1,actualWounds:0,modelsAfter:10,modelsConfirmed:true});
 assert.equal(next.units[1].wounds,10);
 assert.equal(getLordOfStormWindow({...state,phase:'movement'},'p1'),null);
});
