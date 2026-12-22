import test from 'node:test';
import assert from 'node:assert/strict';
import { ARMY_UNIT_CATALOG } from '../../src/data/army-unit-catalog.js';
import { createGameSession } from '../../src/application/game-session.js';
import { registerCoreCommandHandlers } from '../../src/engine/register-core-commands.js';
import { resolveUnitAttack } from '../../src/engine/combat-transitions.js';
import { recordUnitCasualty } from '../../src/engine/unit-casualty-transitions.js';
import { getLiveUnitVitals } from '../../src/rules/live-unit-vitals.js';
import { getDatasheetWeaponOptions } from '../../src/rules/saved-roster-combat-profile.js';
import { getFormationObjectiveContribution } from '../../src/rules/tactical-objective-swing.js';
import { getIncomingDamageComparison } from '../../src/rules/incoming-damage-comparison.js';
import { getOverwatchOffer, recordOverwatchUse } from '../../src/rules/overwatch-interrupt.js';

registerCoreCommandHandlers();
const weapon = { id:'spear', name:'Guardian Spear', type:'melee',
  characteristics:{ attacks:6, skill:2, strength:8, ap:-2, damage:2 } };
const attack = { attackerId:'ac', targetId:'hor', weapon, actualDamage:3 };
function battle(phase='fight') {
  const roster = (id, datasheetId, modelCount) => ({ id, datasheetId, modelCount,
    datasheet:ARMY_UNIT_CATALOG.find(u=>u.id===datasheetId).datasheet });
  const ac=roster('ac','adeptus-custodes:allarus-custodians',2);
  const hor=roster('hor','tyranids:hormagaunts',10);
  hor.equippedWeapons=[{name:'Hormagaunt talons',quantity:10}];
  const live=(id,models,wounds)=>({id,name:id,ownerId:id,status:'deployed',metadata:{rosterUnitId:id},
    startingStrength:models,currentStrength:models,startingWounds:wounds,wounds});
  return { phase,turn:1,activePlayer:'ac',battle:{status:'active',round:1,activePlayerId:'ac'},
    players:[{id:'ac'},{id:'hor'}],objectives:[],armyRosters:{
      ac:{faction:'Adeptus Custodes',detachments:["Emperor's Chosen"],units:[ac]},
      hor:{faction:'Tyranids',units:[hor]}},
    units:[live('ac',2,12),live('hor',10,10)],
    history:[{type:phase+'.unit_activated',payload:{unitId:'ac',round:1,turn:1}}] };
}
function checkSurvivors(state) {
  const target=state.units[1], vitals=getLiveUnitVitals(state,target);
  assert.deepEqual([vitals.wounds,vitals.models],[7,7]);
  assert.equal(getFormationObjectiveContribution(state,target).effectiveOc,14);
  assert.equal(getDatasheetWeaponOptions(state,target)[0].characteristics.attacks,21);
}

test('Spear casualties update the next axe forecast, OC and attacks in one undoable action',()=>{
  const state=battle(), session=createGameSession(state);
  const before=structuredClone(state);
  session.dispatch({type:'combat.resolve_attack',payload:attack});
  const saved=JSON.parse(JSON.stringify(session.getState()));
  checkSurvivors(saved);
  assert.equal(saved.history.length,2);
  const axe={id:'axe',name:'Castellan Axe',type:'melee',characteristics:{...weapon.characteristics,attacks:3,strength:10,damage:4}};
  const {allocation}=getIncomingDamageComparison(saved,{...attack,weapon:axe}).forecast;
  assert.ok(allocation.available);
  assert.equal(allocation.destructionProbability,0);
  assert.equal(session.undoLastAction(),true);
  assert.deepEqual(session.getState().units,before.units);
  assert.deepEqual(session.getState().history,before.history);
});

test('Combined shooting damage scales already tracked equipment without a second casualty undo',()=>{
  const state=battle('shooting');
  state.units[1].startingStrength=20;
  state.units[1].startingWounds=20;
  state.units[1].liveWargear={modelsRemaining:10,activeSelections:{'hormagaunt talons':10},undoSnapshot:{}};
  const next=resolveUnitAttack(state,{...attack,weapon:null,combinedResult:true});
  checkSurvivors(next);
  assert.equal(next.units[1].liveWargear.modelsRemaining,7);
  assert.equal(next.units[1].liveWargear.undoSnapshot,null);
  assert.equal(state.units[1].liveWargear.modelsRemaining,10);
});

test('Multi-wound models only fall when the last wound is removed',()=>{
  const state=battle();
  state.armyRosters.hor.units[0].datasheet={characteristics:{Wounds:3}};
  Object.assign(state.units[1],{wounds:30,startingWounds:30});
  const first=resolveUnitAttack(state,{...attack,actualDamage:2});
  assert.equal(first.units[1].currentStrength,10);
  const second=resolveUnitAttack(first,{...attack,actualDamage:1});
  assert.equal(second.units[1].currentStrength,9);
  assert.equal(second.units[1].wounds,27);
  const last=resolveUnitAttack(second,{...attack,actualDamage:27});
  assert.equal(getLiveUnitVitals(last,last.units[1]).models,0);
  assert.equal(last.units[1].status,'destroyed');
});

test('Mixed equipment, tracked identities and mixed profiles stay manual',()=>{
  for(const configure of [
    s=>s.armyRosters.hor.units[0].equippedWeapons=[{name:'A',quantity:9},{name:'B',quantity:1}],
    s=>s.units[1].models=Array.from({length:10},(_,id)=>({id})),
    s=>s.armyRosters.hor.units[0].datasheet={characteristics:{Wounds:1},modelProfiles:[{Wounds:1},{Wounds:2}]}
  ]) {
    const state=battle();
    configure(state);
    const target=resolveUnitAttack(state,attack).units[1];
    assert.deepEqual(target,{...state.units[1],wounds:7});
  }
});

test('Overwatch uses the same casualty boundaries',()=>{
  const state=battle('movement');
  Object.assign(state,{activePlayer:'hor',commandPoints:{ac:2,hor:1},history:[]});
  const next=recordOverwatchUse(state,{triggerKey:getOverwatchOffer(state).triggerKey,
    firingUnitId:'ac',targetUnitId:'hor',actualDamage:3,timingConfirmed:true,
    inRangeConfirmed:true,visibilityConfirmed:true,unengagedConfirmed:true});
  checkSurvivors(next);
});

test('Roster without an initial count stays synchronized through reload, another attack and manual removal',()=>{
  const state=battle();
  delete state.units[1].currentStrength;
  const first=JSON.parse(JSON.stringify(resolveUnitAttack(state,attack)));
  checkSurvivors(first);
  const next=resolveUnitAttack(first,{...attack,actualDamage:2});
  assert.equal(next.units[1].currentStrength,5);
  const manual=recordUnitCasualty(next,{unitId:'hor'});
  assert.equal(manual.units[1].liveWargear.activeSelections['hormagaunt talons'],4);
  assert.equal(manual.units[1].wounds,4);
  assert.equal(getFormationObjectiveContribution(manual,'hor').effectiveOc,8);
});
