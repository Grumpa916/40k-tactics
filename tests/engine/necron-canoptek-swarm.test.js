import test from 'node:test';
import assert from 'node:assert/strict';
import { getCanoptekSwarmOpportunities } from '../../src/rules/necron-command-abilities.js';
import { recordCanoptekSwarm } from '../../src/engine/necron-command-ability-transitions.js';
import { renderNecronCommandAbilities } from '../../src/ui/necron-command-ability-controls.js';
import { getEquippedWeaponReferences } from '../../src/rules/saved-roster-combat-profile.js';

function battle() {
 return {phase:'command',turn:2,activePlayer:'p1',battle:{status:'active',round:1,activePlayerId:'p1'},history:[],players:[{id:'p1'},{id:'p2'}],
  armyRosters:{p1:{faction:'Necrons',units:[{id:'spyders',datasheetId:'necrons:canoptek-spyders',modelCount:2},
    {id:'scarabs',datasheetId:'necrons:canoptek-scarab-swarms',modelCount:6,equippedWargear:[{name:'Feeder mandibles',quantity:6}],equippedWeapons:[{name:'Feeder mandibles',quantity:6}]}]},p2:{faction:'Space Marines',units:[]}},
  units:[{id:'spyder',name:'Spyders',ownerId:'p1',status:'deployed',metadata:{rosterUnitId:'spyders'},currentStrength:2,wounds:12},
   {id:'swarm',name:'Scarabs',ownerId:'p1',status:'deployed',metadata:{rosterUnitId:'scarabs'},currentStrength:4,wounds:15,
    liveWargear:{activeSelections:{'feeder mandibles':4},modelsRemaining:4}}]};
}
test('Canoptek Swarm returns full-wound Scarabs and active weapons once per Spyder Command phase',()=>{
 const state=battle();
 assert.match(renderNecronCommandAbilities(state,{playerId:'p1'}),/2 missing/);
 const payload={playerId:'p1',spyderId:'spyder',targetId:'swarm',rangeConfirmed:true,placementConfirmed:true};
 assert.throws(()=>recordCanoptekSwarm(state,{...payload,rangeConfirmed:false}),/6″/);
 const next=recordCanoptekSwarm(state,payload);
 const unit=next.units[1];
 assert.equal(unit.currentStrength,6);assert.equal(unit.wounds,23);
 assert.equal(unit.liveWargear.activeSelections['feeder mandibles'],6);
 assert.equal(getEquippedWeaponReferences(next,unit).find(item=>item.weapon.name==='Feeder mandibles').activeQuantity,6);
 assert.equal(next.history.at(-1).payload.modelsReturned,2);
 assert.throws(()=>recordCanoptekSwarm(next,payload),/has not used/);
});
test('Canoptek Swarm rejects wrong target, wrong phase and keeps map model count consistent',()=>{
 const state=battle();
 assert.throws(()=>recordCanoptekSwarm(state,{playerId:'p1',spyderId:'spyder',targetId:'spyder'}),/Scarab/);
 assert.deepEqual(getCanoptekSwarmOpportunities({...state,phase:'movement'},'p1'),[]);
 state.units[1].models=Array.from({length:4},(_,i)=>({id:'scarab'+i,position:{x:4+i,y:8}}));
 const next=recordCanoptekSwarm(state,{playerId:'p1',spyderId:'spyder',targetId:'swarm',rangeConfirmed:true,placementConfirmed:true});
 assert.deepEqual(next.units[1].models,[]);assert.deepEqual(next.units[1].position,{x:4,y:8});
});
