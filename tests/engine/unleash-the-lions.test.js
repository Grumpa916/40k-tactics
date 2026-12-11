import test from 'node:test';
import assert from 'node:assert/strict';
import { ADEPTUS_CUSTODES_DATASHEET_DETAILS } from '../../src/data/adeptus-custodes-datasheet-details.js';
import { recordCustodesDetachmentStratagemUse } from '../../src/engine/custodes-detachment-stratagem-transitions.js';
import { getUnleashTheLionsOpportunities } from '../../src/rules/custodes-detachment-stratagem-opportunities.js';
import { getLiveUnitVitals } from '../../src/rules/live-unit-vitals.js';
import { getCombatFormationMembers, getCombatFormationRoot } from '../../src/rules/battle-unit-reference.js';
import { getDatasheetWeaponOptions } from '../../src/rules/saved-roster-combat-profile.js';
import { renderCustodesDetachmentStratagemControls } from '../../src/ui/custodes-detachment-stratagem-controls.js';
import { renderPhaseArmyRoster } from '../../src/ui/phase-army-roster.js';
import { renderBattlefieldMap } from '../../src/ui/battlefield-map.js';
import { getReminderUse } from '../../src/rules/battle-rules-reminders.js';
import { getRecordedCombatRules } from '../../src/rules/recorded-combat-rules.js';
import { getActiveGuardiansEffects } from '../../src/rules/stratagem-use-state.js';
import { rulesContextKey } from '../../src/rules/rules-phase-window.js';
import { expandLiveSquadModels } from '../../src/engine/battlefield-map-transitions.js';
import { recordSecondaryMissionCardChoice, getActiveBurdenTrustAssignments } from '../../src/rules/secondary-mission-lifecycle.js';
import { getBeaconMissionState, getBeaconScoringEvidence } from '../../src/rules/beacon-mission-state.js';
import { getBurdenOfTrustScoringEvidence } from '../../src/rules/burden-of-trust-state.js';
import { getConsecrationUnitIds } from '../../src/rules/consecrate-state.js';
import { getActivePunishmentCondemnation, getPunishmentCondemnedUnitsLeftThisTurn } from '../../src/rules/punishment-condemnation.js';
import { SECONDARY_MISSION_CATALOG } from '../../src/data/secondary-mission-catalog.js';
import { recordPunishmentCondemnation } from '../../src/engine/punishment-transitions.js';

function battle({sheet='allarus-custodians',detachment='Lions of the Emperor',status='deployed',phase='command',weapons=null}={}) {
  const datasheetId='adeptus-custodes:'+sheet;
  const equippedWeapons=weapons??[
    {name:sheet==='allarus-custodians'?'Balistus Grenade Launcher':'Adrathic Combi-destructor',quantity:3},
    {name:sheet==='allarus-custodians'?'Guardian Spear':'Solarite Power Gauntlet',quantity:3}
  ];
  return {
    phase,activePlayer:'p1',turn:1,battle:{id:'b',status:'active',round:1,activePlayerId:'p1'},
    players:[{id:'p1'},{id:'p2'}],history:[],commandPoints:{p1:2,p2:2},
    armyRosters:{p1:{faction:'Adeptus Custodes',detachment,units:[{
      id:'r1',name:'Allarus Custodians',datasheetId,modelCount:3,points:270,
      datasheet:ADEPTUS_CUSTODES_DATASHEET_DETAILS[datasheetId],
      equippedWeapons,equippedWargear:equippedWeapons.map(item=>({...item})),
      loadoutValidation:{status:'source-reviewed'}
    }]}},
    units:[{id:'p1:u1',ownerId:'p1',name:'Allarus Custodians',status,
      position:{x:20,y:20},metadata:{rosterUnitId:'r1',datasheetId,modelCount:3},
      wounds:18,startingWounds:18}]
  };
}
const command={playerId:'p1',unitId:'p1:u1',stratagemId:'unleash-the-lions',
  timingConfirmed:true,unitLimitConfirmed:true,woundsByModel:[6,4,6]};

test('Command split creates separate model units, CP spend, roster equipment, map markers and wounds',()=>{
  const start=battle();
  const next=recordCustodesDetachmentStratagemUse(start,command);
  assert.equal(next.commandPoints.p1,1);
  assert.equal(start.units.length,1);
  assert.equal(next.units.length,3);
  assert.deepEqual(next.units.map(unit=>unit.wounds),[6,4,6]);
  assert.ok(next.units.every(unit=>unit.startingStrength===1&&unit.currentStrength===1));
  assert.equal(new Set(next.units.map(unit=>unit.id)).size,3);
  assert.equal(next.armyRosters.p1.units.reduce((sum,unit)=>sum+unit.points,0),270);
  assert.equal(next.armyRosters.p1.units[1].equippedWeapons[0].quantity,1);
  assert.equal(getLiveUnitVitals(next,next.units[1]).startingWounds,6);
  assert.equal(getDatasheetWeaponOptions(next,next.units[1],{type:'melee'}).find(item=>item.name==='Guardian Spear')?.activeQuantity,1);
  const rail=renderPhaseArmyRoster(next,'p1');
  assert.match(rail,/Allarus Custodians 1/);
  assert.match(rail,/Allarus Custodians 2/);
  assert.match(rail,/Allarus Custodians 3/);
  const board=renderBattlefieldMap(next,{mode:'live',perspectivePlayerId:'p1'});
  assert.equal((board.match(/data-map-unit-id="p1:u1(?::lions:[^"]*)?"/g)??[]).length,3);
  assert.equal(next.history.at(-1).type,'custodes.terminators_split');
  assert.deepEqual(next.history.at(-1).payload.unitIds,next.units.map(unit=>unit.id));
  assert.equal(getUnleashTheLionsOpportunities(next,{playerId:'p1'}).some(item=>item.available),false);
});

test('only deployed Allarus and Aquilon in Lions detachment and own Command phase can split',()=>{
  assert.equal(getUnleashTheLionsOpportunities(battle(),{playerId:'p1'})[0].available,true);
  assert.equal(getUnleashTheLionsOpportunities(battle({sheet:'aquilon-terminators-with-solarite-power-gauntlets'}),{playerId:'p1'})[0].available,true);
  assert.deepEqual(getUnleashTheLionsOpportunities(battle({detachment:'Guardians of the Throne'}),{playerId:'p1'}),[]);
  assert.deepEqual(getUnleashTheLionsOpportunities(battle({status:'reserves'}),{playerId:'p1'}),[]);
  assert.deepEqual(getUnleashTheLionsOpportunities(battle({phase:'movement'}),{playerId:'p1'}),[]);
});

test('invalid wound allocation and mixed equipment never spend CP or duplicate units',()=>{
  const start=battle({weapons:[{name:'Guardian Spear',quantity:2},{name:'Castellan Axe',quantity:1}]});
  assert.throws(()=>recordCustodesDetachmentStratagemUse(start,command),/Mixed or uncertain wargear/);
  assert.throws(()=>recordCustodesDetachmentStratagemUse(battle(),{...command,woundsByModel:[6,7,6]}),/current wounds/);
  assert.equal(start.commandPoints.p1,2);
  assert.equal(start.units.length,1);
});

test('Command phase shows the split form and wound allocation field',()=>{
  const html=renderCustodesDetachmentStratagemControls(battle(),{playerId:'p1',stratagemId:'unleash-the-lions'});
  assert.match(html,/Remaining wounds per model/);
  assert.match(html,/data-custodes-detachment-stratagem-form/);
  assert.match(html,/Spend 1 CP/);
});

function withTrajannAttached(state=battle()) {
  const sheet='adeptus-custodes:trajann-valoris';
  const bodyguard=state.armyRosters.p1.units[0];
  bodyguard.attachedLeaderIds=['r-trajann'];
  state.armyRosters.p1.units.push({
    id:'r-trajann',name:'Trajann Valoris',datasheetId:sheet,modelCount:1,
    attachedToBodyguardId:bodyguard.id,points:265,isWarlord:true,
    datasheet:ADEPTUS_CUSTODES_DATASHEET_DETAILS[sheet],
    equippedWeapons:[{name:'Eagle’s Scream',quantity:1},{name:'Watcher’s Axe',quantity:1}],
    equippedWargear:[],loadoutValidation:{status:'source-reviewed'}
  });
  state.units.push({
    id:'p1:trajann',ownerId:'p1',name:'Trajann Valoris',status:'deployed',
    position:{x:20,y:20},metadata:{rosterUnitId:'r-trajann',datasheetId:sheet,modelCount:1},
    wounds:9,startingWounds:10
  });
  return state;
}

test('attached Trajann plus three Allarus becomes four separate model-accurate units',()=>{
  const start=withTrajannAttached();
  const before=JSON.stringify(start);
  const entry=getUnleashTheLionsOpportunities(start,{playerId:'p1'})[0];
  assert.equal(entry.available,true);
  assert.equal(entry.modelCount,4);
  const form=renderCustodesDetachmentStratagemControls(start,{playerId:'p1',stratagemId:'unleash-the-lions'});
  assert.match(form,/6, 6, 6, 10/);
  assert.match(form,/Trajann Valoris/);
  const next=recordCustodesDetachmentStratagemUse(start,{
    ...command,woundsByModel:[6,4,6,9]
  });
  assert.equal(JSON.stringify(start),before,'never change the original state');
  assert.equal(next.commandPoints.p1,1);
  assert.equal(next.units.length,4);
  assert.equal(new Set(next.units.map(unit=>unit.id)).size,4);
  assert.deepEqual(next.units.map(unit=>unit.wounds),[6,4,6,9]);
  assert.ok(next.units.every(unit=>unit.startingStrength===1&&unit.currentStrength===1));
  assert.deepEqual(next.units.map(unit=>unit.startingWounds),[6,6,6,10]);
  const trajann=next.units.find(unit=>unit.id==='p1:u1');
  assert.equal(trajann.metadata.splitRole,'original');
  assert.equal(trajann.metadata.splitFormerLeaderId,'p1:trajann');
  assert.ok(next.units.slice(0,3).every(u=>u.metadata.splitRole==='new'&&u.id!=='p1:u1'));
  assert.equal(next.units.some(u=>u.id==='p1:trajann'),false);
  assert.equal(trajann.metadata.datasheetId,'adeptus-custodes:trajann-valoris');
  assert.notDeepEqual(trajann.position,next.units[0].position);
  assert.equal(getCombatFormationRoot(next,trajann).id,trajann.id);
  assert.equal(getCombatFormationMembers(next,next.units[0]).length,1);
  assert.equal(getCombatFormationMembers(next,trajann).length,1);
  assert.equal(next.armyRosters.p1.units.length,4);
  assert.equal(next.armyRosters.p1.units.reduce((sum,unit)=>sum+unit.points,0),535);
  assert.equal(next.armyRosters.p1.units[3].attachedToBodyguardId,null);
  assert.equal(next.armyRosters.p1.units[3].isWarlord,true);
  assert.equal(next.armyRosters.p1.units[3].equippedWeapons[1].name,'Watcher’s Axe');
  assert.ok(next.armyRosters.p1.units.slice(0,3).every(unit=>unit.attachedLeaderIds.length===0));
  const roster=renderPhaseArmyRoster(next,'p1');
  assert.match(roster,/Trajann Valoris/);
  assert.doesNotMatch(roster,/Attached unit/);
  const map=renderBattlefieldMap(next,{mode:'live',perspectivePlayerId:'p1'});
  assert.equal((map.match(/data-map-unit-id="p1:u1:lions:[^"]*"/g)??[]).length,3);
  assert.match(map,/data-map-unit-id="p1:u1"/);
  assert.deepEqual(next.history.at(-1).payload.unitIds,next.units.map(unit=>unit.id));
  assert.deepEqual(next.history.at(-1).payload.leaderUnitIds,['p1:u1']);
  assert.equal(next.history.at(-1).payload.originalModels,4);
});

test('attached Leader wound maximum is independent, with no CP spent for invalid input',()=>{
  const start=withTrajannAttached();
  assert.throws(()=>recordCustodesDetachmentStratagemUse(start,{
    ...command,woundsByModel:[6,6,6,11]
  }),/current wounds/);
  assert.throws(()=>recordCustodesDetachmentStratagemUse(start,{
    ...command,woundsByModel:[6,6,6]
  }),/current wounds/);
  assert.equal(start.commandPoints.p1,2);
  assert.equal(start.units.length,2);
  assert.deepEqual(start.armyRosters.p1.units[0].attachedLeaderIds,['r-trajann']);
  assert.equal(start.armyRosters.p1.units[1].attachedToBodyguardId,'r1');
});

test('two surviving models including the attached Leader are sufficient to split',()=>{
  const start=withTrajannAttached(battle({weapons:[
    {name:'Balistus Grenade Launcher',quantity:1},{name:'Guardian Spear',quantity:1}
  ]}));
  start.units[0].currentStrength=1;
  start.units[0].metadata.currentModelCount=1;
  start.armyRosters.p1.units[0].modelCount=1;
  const opportunity=getUnleashTheLionsOpportunities(start,{playerId:'p1'})[0];
  assert.equal(opportunity.modelCount,2);
  assert.equal(opportunity.available,true);
  const next=recordCustodesDetachmentStratagemUse(start,{...command,woundsByModel:[5,9]});
  assert.equal(next.units.length,2);
  assert.equal(next.commandPoints.p1,1);
  assert.deepEqual(next.units.map(unit=>unit.wounds),[5,9]);
});

test('Trajann plus prepositioned three Allarus split into four preserved tabletop positions with a chosen Vexilla bearer',()=>{
  const initial=withTrajannAttached();
  initial.armyRosters.p1.units[0].equippedWargear=[
    {name:'Guardian Spear',quantity:3},
    {name:'Balistus Grenade Launcher',quantity:3},
    {name:'Vexilla',quantity:1}
  ];
  const form=renderCustodesDetachmentStratagemControls(initial,{playerId:'p1',stratagemId:'unleash-the-lions'});
  assert.match(form,/Which Terminator has the Vexilla/);
  assert.match(form,/name="vexillaModelIndex"/);
  const expanded=expandLiveSquadModels(initial,{unitId:'p1:u1',playerId:'p1'});
  const positions=expanded.units[0].models.map(m=>({...m.position}));
  const withLeaderPosition={...expanded,units:expanded.units.map(u=>
    u.id==='p1:trajann'?{...u,position:{x:23.5,y:22.5}}:u)};
  assert.throws(()=>recordCustodesDetachmentStratagemUse(withLeaderPosition,{
    ...command,woundsByModel:[6,4,6,9]
  }),/Choose which surviving Terminator model carries the Vexilla/);
  const start=JSON.stringify(withLeaderPosition);
  const next=recordCustodesDetachmentStratagemUse(withLeaderPosition,{
    ...command,woundsByModel:[6,4,6,9],vexillaModelIndex:2
  });
  assert.equal(JSON.stringify(withLeaderPosition),start,'input battle remains unchanged');
  assert.equal(next.units.length,4);
  assert.equal(next.commandPoints.p1,1);
  assert.deepEqual(next.units.slice(0,3).map(u=>u.position),positions);
  assert.deepEqual(next.units[3].position,{x:23.5,y:22.5});
  assert.deepEqual(next.units.slice(0,3).map(u=>u.models[0].position),positions);
  assert.deepEqual(next.units.map(u=>u.wounds),[6,4,6,9]);
  assert.deepEqual(next.armyRosters.p1.units.slice(0,3).map(u=>
    u.equippedWargear.some(item=>item.name==='Vexilla')),[false,true,false]);
  assert.deepEqual(next.units.slice(0,3).map(u=>u.liveWargear.activeSelections.vexilla ?? 0),[0,1,0]);
  assert.equal(next.armyRosters.p1.units.find(u=>u.isWarlord)?.name,'Trajann Valoris');
  assert.equal(getCombatFormationMembers(next,next.units[0]).length,1);
  assert.equal(next.history.at(-1).payload.vexillaModelIndex,2);
  const map=renderBattlefieldMap(next,{mode:'live',perspectivePlayerId:'p1'});
  for(const id of next.units.map(u=>u.id))assert.ok(map.includes('data-map-unit-id="'+id+'"'));
});


test('Allarus-only squad of two surviving models splits into two independent units with no Leader',()=>{
  // Battle began with three; one model was removed earlier, leaving two and a
  // single Vexilla carried by one survivor. Live model positions are known.
  const start=battle();
  const bodyguard=start.units[0];
  bodyguard.currentStrength=2;
  bodyguard.metadata.currentModelCount=2;
  bodyguard.wounds=11;
  bodyguard.models=[
    {id:'all-1',position:{x:18.2,y:20.1}},
    {id:'all-3',position:{x:20.7,y:19.5}}
  ];
  bodyguard.liveWargear={
    source:'tabletop-casualty-tracking',modelsRemaining:2,
    activeSelections:{
      'balistus grenade launcher':2,
      'guardian spear':2,
      vexilla:1
    }
  };
  start.armyRosters.p1.units[0].equippedWargear.push({name:'Vexilla',quantity:1});

  const candidate=getUnleashTheLionsOpportunities(start,{playerId:'p1'})[0];
  assert.equal(candidate.available,true);
  assert.equal(candidate.modelCount,2);
  const form=renderCustodesDetachmentStratagemControls(start,{playerId:'p1',stratagemId:'unleash-the-lions'});
  assert.match(form,/Allarus Custodians · 2 models/);
  assert.match(form,/Which Terminator has the Vexilla/);
  assert.doesNotMatch(form,/Enter Terminator models first, then/,'no Leader allocation requested');

  const previous=JSON.stringify(start);
  const result=recordCustodesDetachmentStratagemUse(start,{
    ...command,woundsByModel:[5,6],vexillaModelIndex:2
  });
  assert.equal(JSON.stringify(start),previous);
  assert.equal(result.commandPoints.p1,1);
  assert.equal(result.units.length,2);
  assert.equal(result.armyRosters.p1.units.length,2);
  assert.deepEqual(result.units.map(unit=>unit.wounds),[5,6]);
  assert.deepEqual(result.units.map(unit=>unit.startingWounds),[6,6]);
  assert.ok(result.units.every(unit=>unit.currentStrength===1&&unit.startingStrength===1));
  assert.ok(result.units.every(unit=>getCombatFormationMembers(result,unit).length===1));
  assert.deepEqual(result.units.map(unit=>unit.position),[
    {x:18.2,y:20.1},{x:20.7,y:19.5}
  ]);
  assert.deepEqual(result.units.map(unit=>unit.models[0].id),['all-1','all-3']);
  assert.deepEqual(result.armyRosters.p1.units.map(unit=>unit.equippedWargear
    .some(item=>item.name==='Vexilla')),[false,true]);
  assert.deepEqual(result.units.map(unit=>unit.liveWargear.activeSelections.vexilla??0),[0,1]);
  assert.ok(result.armyRosters.p1.units.every(unit=>unit.attachedLeaderIds.length===0));
  assert.equal(result.armyRosters.p1.units.reduce((total,unit)=>total+(unit.points??0),0),270);
  assert.deepEqual(result.history.at(-1).payload.unitIds,result.units.map(unit=>unit.id));
  assert.deepEqual(result.history.at(-1).payload.leaderUnitIds,[]);
  assert.equal(result.history.at(-1).payload.originalModels,2);
  const rail=renderPhaseArmyRoster(result,'p1');
  assert.match(rail,/Allarus Custodians 1/);
  assert.match(rail,/Allarus Custodians 2/);
  const map=renderBattlefieldMap(result,{mode:'live',perspectivePlayerId:'p1'});
  assert.equal((map.match(/data-map-unit-id="p1:u1(?::lions:[^"]*)?"/g)??[]).length,2);
  assert.equal(getUnleashTheLionsOpportunities(result,{playerId:'p1'}).some(entry=>entry.available),false);
});

test('original two-model Allarus-only squad splits without a casualty record or Leader',()=>{
  const start=battle({weapons:[
    {name:'Balistus Grenade Launcher',quantity:2},
    {name:'Guardian Spear',quantity:2}
  ]});
  start.units[0].metadata.modelCount=2;
  start.units[0].currentStrength=2;
  start.units[0].startingStrength=2;
  start.units[0].wounds=12;
  start.units[0].startingWounds=12;
  start.armyRosters.p1.units[0].modelCount=2;
  const opportunity=getUnleashTheLionsOpportunities(start,{playerId:'p1'})[0];
  assert.equal(opportunity.modelCount,2);
  assert.equal(opportunity.available,true);
  const result=recordCustodesDetachmentStratagemUse(start,{
    ...command,woundsByModel:[6,4]
  });
  assert.deepEqual(result.units.map(unit=>unit.wounds),[6,4]);
  assert.equal(result.units.length,2);
  assert.equal(result.commandPoints.p1,1);
  assert.ok(result.units.every(unit=>unit.metadata.splitOriginId==='p1:u1'));
});

test('single remaining Allarus without a Leader cannot use Unleash the Lions',()=>{
  const start=battle();
  start.units[0].currentStrength=1;
  start.units[0].metadata.currentModelCount=1;
  const [opportunity]=getUnleashTheLionsOpportunities(start,{playerId:'p1'});
  assert.equal(opportunity.available,false);
  assert.match(opportunity.blockedReason,/at least two surviving models/);
  assert.throws(()=>recordCustodesDetachmentStratagemUse(start,{
    ...command,woundsByModel:[6]
  }),/at least two surviving models/);
  assert.equal(start.commandPoints.p1,2);
});

test('December split retains formation-targeted persisting effects only on the original Character and preserves pre-split bearer history',()=>{
 const start=withTrajannAttached();
 // A deliberately synthetic persisting effect exercises the generic recorded
 // use mechanism independently of an actual detachment timing window.
 start.history.push({type:'custodes.guardians_stratagem_used',payload:{playerId:'p1',unitId:'p1:u1',stratagemId:'unlimited-endurance',round:1,turn:1,contextKey:'earlier-phase'}});
 start.history.push({type:'rules.reminder_used',payload:{playerId:'p1',unitId:'p1:trajann',ruleId:'moment-shackle',choice:'save',round:1,turn:1,contextKey:rulesContextKey(start)}});
 const before=JSON.stringify(start.history);
 const next=recordCustodesDetachmentStratagemUse(start,{...command,woundsByModel:[6,4,6,9]});
 const original=next.units.find(u=>u.id==='p1:u1');
 assert.equal(original.name,'Trajann Valoris');
 assert.equal(getRecordedCombatRules(next,original).temporaryInvulnerableSave,3);
 assert.ok(getActiveGuardiansEffects(next,original.id).some(use=>use.stratagemId==='unlimited-endurance'));
 for(const unit of next.units.filter(u=>u.id!==original.id)){
   assert.equal(getRecordedCombatRules(next,unit).temporaryInvulnerableSave,null);
   assert.equal(getActiveGuardiansEffects(next,unit.id).length,0);
 }
 assert.equal(JSON.stringify(next.history.slice(0,start.history.length)),before);
 assert.equal(next.history.at(-1).payload.originalUnitId,original.id);
 assert.equal(next.history.at(-1).payload.newUnitIds.length,3);
 const restored=JSON.parse(JSON.stringify(next));
 assert.equal(getRecordedCombatRules(restored,restored.units.find(u=>u.id===original.id)).temporaryInvulnerableSave,3);
});
test('pre-split once-per-battle usage is inherited, but post-split usage remains independent',()=>{
 const start=withTrajannAttached();
 // Generic recorded once-per-unit ability ledger, not a claim that this
 // example rule is present on an Allarus datasheet.
 start.history.push({type:'rules.reminder_used',payload:{playerId:'p1',unitId:'p1:u1',ruleId:'example-spent',round:1,turn:1}});
 const next=recordCustodesDetachmentStratagemUse(start,{...command,woundsByModel:[6,4,6,9]});
 const entry={playerId:'p1',ruleId:'example-spent',limit:'battle-unit'};
 for(const u of next.units)assert.ok(getReminderUse(next,{...entry,unitId:u.id}));
 const child=next.units[0];
 next.history.push({type:'rules.reminder_used',payload:{playerId:'p1',unitId:child.id,ruleId:'example-later',round:1,turn:1}});
 for(const u of next.units)assert.equal(Boolean(getReminderUse(next,{...entry,ruleId:'example-later',unitId:u.id})),u.id===child.id);
});
test('split rejects restored wounds, including a Character or tracked individual model, without spending CP',()=>{
 const start=withTrajannAttached();
 start.units[0].wounds=16;
 assert.throws(()=>recordCustodesDetachmentStratagemUse(start,{...command,woundsByModel:[6,6,6,9]}),/cannot restore lost wounds/);
 assert.throws(()=>recordCustodesDetachmentStratagemUse(start,{...command,woundsByModel:[6,4,6,10]}),/cannot restore lost wounds/);
 start.units[0].models=[{id:'a',wounds:4,position:{x:20,y:20}},{id:'b',wounds:6,position:{x:21,y:20}},{id:'c',wounds:6,position:{x:22,y:20}}];
 assert.throws(()=>recordCustodesDetachmentStratagemUse(start,{...command,woundsByModel:[6,4,6,9]}),/tracked model cannot regain/);
 assert.equal(start.commandPoints.p1,2);
 assert.equal(start.units.length,2);
 const next=recordCustodesDetachmentStratagemUse(start,{...command,woundsByModel:[4,6,6,9]});
 assert.equal(next.units[0].wounds,4);
 assert.equal(next.units[0].models[0].wounds,4);
});
test('Character enhancements and Warlord stay on their model, never on new Terminators',()=>{
 const start=withTrajannAttached();
 const leader=start.armyRosters.p1.units[1];
 leader.unitUpgrades=[{name:'Example recorded enhancement',points:20}];
 leader.points=285;
 const next=recordCustodesDetachmentStratagemUse(start,{...command,woundsByModel:[6,4,6,9]});
 const original=next.units.find(u=>u.id==='p1:u1');
 const saved=next.armyRosters.p1.units.find(u=>u.id===original.metadata.rosterUnitId);
 assert.equal(saved.isWarlord,true);
 assert.deepEqual(saved.unitUpgrades,leader.unitUpgrades);
 assert.equal(saved.points,285);
 assert.ok(next.armyRosters.p1.units.filter(u=>u.id!==saved.id).every(u=>!u.isWarlord&&!u.unitUpgrades?.length));
 assert.equal(next.armyRosters.p1.units.reduce((sum,u)=>sum+u.points,0),555);
});

test('separate split controls cannot show the attached squad’s wound and Vexilla fields for another squad',()=>{
 const start=withTrajannAttached();
 const r=start.armyRosters.p1.units[0];
 r.equippedWargear.push({name:'Vexilla',quantity:1});
 start.armyRosters.p1.units.push({...r,id:'r2',modelCount:2,name:'Separate Allarus',attachedLeaderIds:[],equippedWargear:[{name:'Guardian Spear',quantity:2},{name:'Balistus Grenade Launcher',quantity:2}],equippedWeapons:[{name:'Guardian Spear',quantity:2},{name:'Balistus Grenade Launcher',quantity:2}]});
 start.units.push({...start.units[0],id:'p1:u2',name:'Separate Allarus',wounds:12,metadata:{...start.units[0].metadata,rosterUnitId:'r2',modelCount:2}});
 const html=renderCustodesDetachmentStratagemControls(start,{playerId:'p1',stratagemId:'unleash-the-lions'});
 const forms=html.split('<form data-custodes-detachment-stratagem-form').slice(1);
 assert.equal(forms.length,2);
 assert.match(forms[0],/value="p1:u1"/);assert.match(forms[0],/6, 6, 6, 10/);assert.match(forms[0],/name="vexillaModelIndex"/);
 assert.match(forms[1],/value="p1:u2"/);assert.match(forms[1],/e.g. 6, 6"/);assert.doesNotMatch(forms[1],/name="vexillaModelIndex"/);
});

function missionFixture(){
  const s=withTrajannAttached();
  s.turn=3;s.battle.round=2;
  s.preGameSetup={attackerPlayerId:'p1',defenderPlayerId:'p2'};
  s.battlefieldMap={missionSetup:{myDisposition:'Purge the Foe',opponentDisposition:'Reconnaissance',layout:'A'}};
  s.objectives=[{id:'event-companion:Central 1',layoutObjective:'Central 1',name:'Central 1',position:{x:20,y:20},control:{controlState:'controlled',controllerId:'p1',contestingPlayerIds:[]}}];
  s.scoring={secondaryMissionModeByPlayer:{p1:'tactical'},secondaryMissions:['beacon','burden-of-trust'].map(slug=>{
    const definitionId='secondary-'+slug;
    return {instanceId:slug,definitionId,definition:SECONDARY_MISSION_CATALOG.find(c=>c.id===definitionId),playerId:'p1',status:'active',drawnRound:2,drawnTurn:3,cardState:{},scoringHistory:[]};
  })};
  return s;
}
const splitAttached=s=>recordCustodesDetachmentStratagemUse(s,{...command,woundsByModel:[6,4,6,9]});

for(const selected of ['p1:u1','p1:trajann']){
 test('December mission identity: Beacon and guard selected via '+selected+' stay on original only',()=>{
  let s=missionFixture();
  s=recordSecondaryMissionCardChoice(s,{playerId:'p1',instanceId:'beacon',choiceType:'beacon',unitId:selected});
  s=recordSecondaryMissionCardChoice(s,{playerId:'p1',instanceId:'burden-of-trust',choiceType:'burden-trust',guardAssignments:[{unitId:selected,objectiveId:s.objectives[0].id}]});
  const before=JSON.stringify(s),oldGuard=s.scoring.secondaryMissions[1].cardState;
  const next=JSON.parse(JSON.stringify(splitAttached(s)));
  const [beacon,guard]=next.scoring.secondaryMissions;
  assert.equal(JSON.stringify(s),before);
  assert.equal(beacon.cardState.beaconUnitId,'p1:u1');
  assert.equal(beacon.cardState.beaconSelectedTurn,3);
  assert.deepEqual(guard.cardState.burdenTrustHistory,oldGuard.burdenTrustHistory);
  assert.deepEqual(guard.cardState.burdenTrustAssignments,[{...oldGuard.burdenTrustAssignments[0],unitId:'p1:u1'}]);
  assert.deepEqual(next.history.slice(0,s.history.length),s.history);
  assert.equal(next.history.at(-1).payload.missionIdentityTransfers?.length??0,selected==='p1:trajann'?2:0);
  assert.equal(getBeaconMissionState(next,{playerId:'p1'}).unitName,'Trajann Valoris');
  assert.equal(getBeaconMissionState(next,{playerId:'p1'}).onBattlefield,true);
  assert.equal(getBurdenOfTrustScoringEvidence(next,'p1').assignments[0].unitId,'p1:u1');
  assert.equal(getActiveBurdenTrustAssignments(next,guard,{turn:5}).length,0);
  const child=next.units.find(u=>u.metadata?.splitRole==='new');
  assert.throws(()=>recordSecondaryMissionCardChoice(next,{playerId:'p1',instanceId:'beacon',choiceType:'beacon',unitId:child.id}),/cannot be replaced/);
  child.status='destroyed';child.wounds=0;
  assert.equal(getBeaconMissionState(next,{playerId:'p1'}).onBattlefield,true);
  const original=next.units.find(u=>u.id==='p1:u1');original.status='destroyed';original.wounds=0;
  assert.equal(getBeaconScoringEvidence(next,'p1','beacon-outside-territory').count,0);
 });
}

test('December mission identity: expired guard and completed Beacon stay historical',()=>{
 const s=missionFixture();
 s.scoring.secondaryMissions[0].status='scored';
 s.scoring.secondaryMissions[0].cardState={beaconUnitId:'p1:trajann'};
 s.scoring.secondaryMissions[1].cardState={burdenTrustAssignments:[{unitId:'p1:trajann',objectiveId:s.objectives[0].id,expiresAtTurn:3}]};
 const next=splitAttached(s);
 assert.deepEqual(next.scoring,s.scoring);
 assert.equal(next.history.at(-1).payload.missionIdentityTransfers,undefined);
});

test('December mission identity: previous Consecrate kill credit stays with retained formation only',()=>{
 const s=missionFixture();
 s.units.push({id:'enemy',ownerId:'p2',name:'Enemy',status:'destroyed',wounds:0});
 s.history.push({type:'combat.attack_resolved',payload:{attackerId:'p1:u1',sourceAttackerId:'p1:trajann',targetId:'enemy',turn:1,phase:'fight',stateDelta:{target:{unitId:'enemy',statusBefore:'deployed',statusAfter:'destroyed'}}}});
 assert.deepEqual(getConsecrationUnitIds(s,'p1'),['p1:u1']);
 const next=splitAttached(s);
 assert.deepEqual(getConsecrationUnitIds(next,'p1'),['p1:u1']);
 next.history.push({type:'primary.objective_consecrated',payload:{playerId:'p1',unitId:'p1:u1',objectiveId:s.objectives[0].id}});
 assert.deepEqual(getConsecrationUnitIds(next,'p1'),[]);
});

test('December mission identity: enemy Punishment condemnation persists on original; split and new-unit losses do not score it',()=>{
 let s=missionFixture();
 // p2 (opponent perspective) receives Punishment with Purge the Foe against Disruption.
 s.battlefieldMap.missionSetup={myDisposition:'Disruption',opponentDisposition:'Purge the Foe',layout:'A'};
 s.phase='start_turn';s.turn=2;s.activePlayer='p2';s.battle.activePlayerId='p2';
 s=recordPunishmentCondemnation(s,{playerId:'p2',unitIds:['p1:u1'],tabletopEligibilityConfirmed:true});
 s={...s,phase:'command',turn:3,activePlayer:'p1',battle:{...s.battle,activePlayerId:'p1'}};
 const next=splitAttached(s);
 assert.deepEqual(getActivePunishmentCondemnation(next,'p2').unitIds,['p1:u1']);
 assert.deepEqual(getPunishmentCondemnedUnitsLeftThisTurn(next,'p2'),[]);
 const child=next.units.find(u=>u.metadata?.splitRole==='new');
 next.history.push({type:'unit.destroyed',payload:{unitId:child.id,turn:3}});
 assert.deepEqual(getPunishmentCondemnedUnitsLeftThisTurn(next,'p2'),[]);
 next.history.push({type:'unit.destroyed',payload:{unitId:'p1:u1',turn:3}});
 assert.deepEqual(getPunishmentCondemnedUnitsLeftThisTurn(next,'p2'),['p1:u1']);
});
