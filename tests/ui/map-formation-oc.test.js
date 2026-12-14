import test from 'node:test';
import assert from 'node:assert/strict';
import { custodesReminderState } from '../helpers/custodes-reminder-state.js';
import { getMapFormationOcPresentation } from '../../src/ui/map-formation-oc.js';
import { getFormationObjectiveContribution } from '../../src/rules/tactical-objective-swing.js';
import { renderBattlefieldMap } from '../../src/ui/battlefield-map.js';
import { createLiveMapView } from '../../src/ui/live-map-view.js';
import { renderSelectedUnitStatePanel } from '../../src/ui/selected-unit-state-panel.js';

test('map OC reflects current models and battle-shock for either army', () => {
  const state = custodesReminderState({phase:'shooting',activePlayer:'p1'});
  const unit = state.units.find(unit => unit.id === 'allarus');
  unit.currentStrength = 3;
  assert.equal(getMapFormationOcPresentation(state, unit).label, 'OC 6');
  unit.currentStrength = 1;
  assert.equal(getMapFormationOcPresentation(state, unit).label, 'OC 2');
  const enemy = state.units.find(unit => unit.id === 'marine');
  enemy.characteristics = {...enemy.characteristics, objectiveControl:2};
  enemy.currentStrength = 5;
  assert.equal(getMapFormationOcPresentation(state, enemy).label, 'OC 10');
  enemy.currentStrength = 2;
  assert.equal(getMapFormationOcPresentation(state, enemy).label, 'OC 4');
  enemy.battleShocked = true;
  assert.equal(getMapFormationOcPresentation(state, enemy).label, 'OC 0');
  assert.match(renderBattlefieldMap(state,{showFormationOc:true}), /data-map-unit-oc/);
  assert.doesNotMatch(renderBattlefieldMap(state), /data-map-unit-oc/);
});

test('map displays a single formation total for an attached leader', () => {
  const state = custodesReminderState();
  const root = state.units.find(unit => unit.id === 'wardens');
  const leader = state.units.find(unit => unit.id === 'trajann');
  root.currentStrength=3;
  leader.currentStrength=1;
  assert.equal(getMapFormationOcPresentation(state, root).label,'OC 8');
  assert.equal(getMapFormationOcPresentation(state, leader).label,'OC 8');
});

test('Vexilla applies to all known survivors, including an attached Leader, but stays conditional after an unidentified casualty', () => {
  const state = custodesReminderState();
  const wardens = state.units.find(unit => unit.id === 'wardens');
  const roster = state.armyRosters.p1.units.find(unit => unit.id === 'r-wardens');
  roster.equippedWargear = [{name:'Vexilla',quantity:1}];
  wardens.currentStrength = 3;
  state.units.find(unit => unit.id === 'trajann').currentStrength = 1;
  assert.equal(getMapFormationOcPresentation(state, wardens).label, 'OC 12');
  assert.match(renderSelectedUnitStatePanel(state, wardens.id, {perspectivePlayerId:'p1'}), /Formation OC: 12/);
  wardens.currentStrength = 2;
  assert.equal(getMapFormationOcPresentation(state, wardens).label, 'OC ~6');
  assert.match(renderSelectedUnitStatePanel(state, wardens.id, {perspectivePlayerId:'p1'}), /Formation OC: ~6/);
  wardens.liveWargear = {activeSelections:{Vexilla:1}};
  assert.equal(getMapFormationOcPresentation(state, wardens).label, 'OC 9');
  wardens.liveWargear.activeSelections.Vexilla = 0;
  assert.equal(getMapFormationOcPresentation(state, wardens).label, 'OC 6');
});

test('Moritoi Dreadnought OC on map follows remaining wounds and Battle-shock', () => {
  const state = custodesReminderState();
  state.armyRosters.p1.detachments = ['Might of the Moritoi'];
  const telemon = state.units.find(unit => unit.id === 'telemon');
  telemon.startingStrength = 1;
  telemon.currentStrength = 1;
  telemon.startingWounds = 14;
  telemon.maxWounds = 14;
  telemon.wounds = 14;
  assert.equal(getMapFormationOcPresentation(state, telemon).label, 'OC 6');
  assert.match(renderSelectedUnitStatePanel(state, telemon.id, {perspectivePlayerId:'p1'}), /Formation OC: 6/);
  telemon.wounds = 13;
  assert.equal(getMapFormationOcPresentation(state, telemon).label, 'OC 4');
  assert.match(renderSelectedUnitStatePanel(state, telemon.id, {perspectivePlayerId:'p1'}), /Formation OC: 4/);
  telemon.battleShocked = true;
  assert.equal(getMapFormationOcPresentation(state, telemon).label, 'OC 0');
});

test('missing enemy OC is not displayed as zero and toggle is available across phases', () => {
  const state = custodesReminderState();
  const enemy = state.units.find(unit => unit.id === 'marine');
  assert.equal(getMapFormationOcPresentation(state, enemy).label,'OC ?');
  assert.match(renderSelectedUnitStatePanel(state, enemy.id), /Formation OC: \?/);
  const view = createLiveMapView();
  for (const phase of ['command','movement','shooting','charge','fight']) {
    state.phase=phase;
    const html=view.render(state,{perspectivePlayerId:'p1'});
    assert.match(html,/data-live-map-oc-toggle/);
    assert.match(html,/data-map-unit-oc/, 'symbol replacement preserves OC labels');
    assert.match(html,/data-show-formation-oc="(?:true|false)"/);
  }
});

test('shared OC includes a known Vexilla exactly once and exposes source and uncertainty for combat display',()=>{
 const state=custodesReminderState();
 const wardens=state.units.find(unit=>unit.id==='wardens');
 const leader=state.units.find(unit=>unit.id==='trajann');
 const roster=state.armyRosters.p1.units.find(unit=>unit.id==='r-wardens');
 roster.equippedWargear=[{name:'Vexilla',quantity:1}];
 wardens.currentStrength=3;leader.currentStrength=1;
 const read=()=>getFormationObjectiveContribution(state,wardens);
 let result=read();
 assert.equal(result.totalOc,12);
 assert.equal(result.effectiveOc,12);
 assert.equal(result.vexillaStatus,'active');
 assert.equal(getFormationObjectiveContribution(state,leader).effectiveOc,12);
 assert.ok(result.members.every(m=>m.basePerModel===2&&m.perModel===3&&m.modifierSources.some(s=>s.source==='Vexilla'&&s.amount===1)));
 wardens.currentStrength=2;
 result=read();
 assert.equal(result.totalOc,6);
 assert.equal(result.vexillaStatus,'conditional');
 assert.equal(result.confidence,'low');
 assert.equal(getMapFormationOcPresentation(state,wardens).label,'OC ~6');
 wardens.liveWargear={activeSelections:{Vexilla:1}};
 result=read();
 assert.equal(result.effectiveOc,9);
 leader.battleShocked=true;
 result=read();
 assert.equal(result.totalOc,9);
 assert.equal(result.effectiveOc,0);
 assert.ok(result.members.every(m=>m.effectivePerModel===0&&m.effectiveTotal===0));
 assert.equal(getMapFormationOcPresentation(state,wardens).label,'OC 0');
 leader.battleShocked=false;
 wardens.liveWargear.activeSelections.Vexilla=0;
 assert.equal(read().effectiveOc,6);
 assert.equal(read().vexillaStatus,'inactive');
});
test('shared OC exposes Moritoi wound-dependent source and does not modify saved state',()=>{
 const state=custodesReminderState();
 state.armyRosters.p1.detachments=['Might of the Moritoi'];
 const unit=state.units.find(u=>u.id==='telemon');
 Object.assign(unit,{startingStrength:1,currentStrength:1,startingWounds:14,maxWounds:14,wounds:14});
 const before=JSON.stringify(state);
 const full=getFormationObjectiveContribution(state,unit);
 assert.equal(full.effectiveOc,6);
 assert.ok(full.members[0].modifierSources.some(s=>s.source==='Might of the Moritoi'&&s.amount===2));
 assert.equal(JSON.stringify(state),before);
 unit.wounds=13;
 assert.equal(getFormationObjectiveContribution(state,unit).effectiveOc,4);
});
