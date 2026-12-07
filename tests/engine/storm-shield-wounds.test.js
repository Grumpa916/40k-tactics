import test from 'node:test';
import assert from 'node:assert/strict';
import {importWarhammerAppRoster} from '../../src/state/warhammer-app-roster-import.js';
import {applyArmyRosterToBattle} from '../../src/engine/army-roster-transitions.js';
import {createGameState} from '../../src/state/game-state.js';
import {getLiveUnitVitals} from '../../src/rules/live-unit-vitals.js';
import {getProbabilisticUnitProfile,getDatasheetWeaponOptions} from '../../src/rules/saved-roster-combat-profile.js';
import {recordUnitCasualty,undoUnitCasualty} from '../../src/engine/unit-casualty-transitions.js';
import {adjustUnitWounds} from '../../src/engine/unit-vitals-transitions.js';

const shield='Thunder Hammer and Storm Shield';
function battle({count=10,shields=count,deathwatch=false}={}){
 const name=deathwatch?'Deathwatch Terminator Squad':'Terminator Assault Squad';
 const other=deathwatch?'Storm Bolter and Power Fist':'Twin Lightning Claws';
 const text='Space Marines\nOTHER DATASHEETS\n'+count+'x '+name+' ('+((deathwatch?190:count===10?340:170)+5*shields)+' Points)\n'+(shields?'  • '+shields+'x '+shield+'\n':'')+(count>shields?'  • '+(count-shields)+'x '+other:'');
 const {roster}=importWarhammerAppRoster({text,faction:'Space Marines',name:'Shield regression',id:'shield-test',pointsLimit:2000});
 const setup=createGameState({phase:'setup',battle:{id:'b',status:'setup',round:0},players:[{id:'p1'},{id:'p2'}]});
 const assigned=applyArmyRosterToBattle(setup,{playerId:'p2',roster});
 return {...assigned,phase:'fight',turn:1,battle:{...assigned.battle,status:'active',round:1,activePlayerId:'p1'},units:assigned.units.map(u=>({...u,status:'deployed'}))};
}
const vitals=s=>getLiveUnitVitals(s,s.units[0]);
const casualty=(s,selection)=>recordUnitCasualty(s,{unitId:s.units[0].id,slotSelections:{'model-melee-loadout':selection,'model-loadout':selection}});
test('real ten-shield Assault Terminator import initializes forty wounds and forecasts use them',()=>{
 const s=battle();assert.equal(s.units[0].startingWounds,40);assert.equal(s.units[0].wounds,40);
 assert.equal(vitals(s).woundCap,40);assert.equal(getProbabilisticUnitProfile(s,s.units[0]).wounds,40);
 const lost=casualty(s);assert.equal(vitals(lost).wounds,36);assert.equal(lost.units[0].wounds,36);
 assert.equal(getDatasheetWeaponOptions(lost,lost.units[0],{type:'melee'}).find(w=>w.name==='Thunder Hammer').activeQuantity,9);
 const undone=undoUnitCasualty(JSON.parse(JSON.stringify(lost)),{unitId:s.units[0].id});
 assert.equal(vitals(undone).wounds,40);assert.equal(vitals(undone).models,10);
});
test('mixed Assault Terminators distinguish shield and claw casualties without double removing entered damage',()=>{
 const s=battle({count:5,shields:2});assert.equal(vitals(s).wounds,17);
 assert.throws(()=>casualty(s),/Choose which/);
 const hurt=adjustUnitWounds(s,{unitId:s.units[0].id,amount:-4});
 const lost=casualty(hurt,shield);assert.equal(vitals(lost).woundCap,13);assert.equal(vitals(lost).wounds,13);
 const claw=casualty(s,'Twin Lightning Claws');assert.equal(vitals(claw).woundCap,14);assert.equal(vitals(claw).wounds,14);
 assert.throws(()=>adjustUnitWounds(claw,{unitId:s.units[0].id,amount:1}),/Undo the recorded Terminator casualty/);
 const restored=undoUnitCasualty(claw,{unitId:s.units[0].id});assert.equal(vitals(restored).wounds,17);
});
test('Deathwatch shield count follows the selected surviving loadout',()=>{
 const s=battle({count:5,shields:2,deathwatch:true});assert.equal(vitals(s).wounds,17);
 const lost=casualty(s,shield);assert.equal(vitals(lost).woundCap,13);
 const standard=casualty(lost,'Storm Bolter and Power Fist');assert.equal(vitals(standard).woundCap,10);
 assert.equal(getDatasheetWeaponOptions(standard,standard.units[0]).find(w=>w.name==='Thunder Hammer').activeQuantity,1);
});
test('old recorded wound totals stay untouched, and unshielded models remain at three wounds',()=>{
 const old=battle();old.units[0].startingWounds=30;old.units[0].wounds=24;old.units[0].currentStrength=6;
 assert.equal(vitals(old).startingWounds,40);assert.equal(vitals(old).woundCap,24);assert.equal(vitals(old).wounds,24);assert.equal(old.units[0].startingWounds,30);
 const bare=battle({count:5,shields:0});assert.equal(vitals(bare).startingWounds,15);assert.equal(vitals(bare).woundCap,15);
});
test('mixed saved survivors without equipment identity do not fabricate a precise remaining cap',()=>{
 const s=battle({count:5,shields:2});s.units[0].currentStrength=3;s.units[0].wounds=10;
 assert.equal(vitals(s).woundCap,null);assert.equal(vitals(s).wounds,10);
 assert.throws(()=>casualty(s,shield),/Surviving Terminator shield loadout is unknown/);
 assert.throws(()=>adjustUnitWounds(s,{unitId:s.units[0].id,amount:1}),/confirm the surviving shield loadout/);
});
