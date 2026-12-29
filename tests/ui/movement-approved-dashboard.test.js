import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { renderCombatWorkspace } from '../../src/ui/combat-workspace.js';
import { createMovementScreen } from '../../src/ui/movement-screen.js';
import { renderMovementRosterRail, renderMovementSelectedUnitCard } from '../../src/ui/movement-dashboard-view.js';

const state = {
  battle:{status:'active',round:1,activePlayerId:'p1'},
  activePlayer:'p1', turn:1, phase:'movement', history:[], objectives:[],
  players:[{id:'p1',name:'You'},{id:'p2',name:'Opponent'}],
  units:[
    {id:'u1',ownerId:'p1',name:'Shield Captain',status:'deployed',wounds:6,startingWounds:6,profile:{characteristics:{movement:'6"',toughness:6,save:'2+',wounds:6,objectiveControl:1}}},
    {id:'u2',ownerId:'p1',name:'Custodian Guard',status:'reserves'},
    {id:'e1',ownerId:'p2',name:'Enemy Unit',status:'deployed'}
  ]
};

test('combat workspace supports the approved left roster rail without changing other phases', () => {
  const html = renderCombatWorkspace({state,phase:'movement',perspectivePlayerId:'p1',selectedUnitId:'u1',leftRail:'<div data-test-rail>rail</div>',controls:'controls'});
  assert.match(html, /combat-workspace has-left-rail/);
  assert.match(html, /combat-workspace__rail/);
  assert.ok(html.indexOf('combat-workspace__rail') < html.indexOf('combat-workspace__map'));
  assert.ok(html.indexOf('combat-workspace__map') < html.indexOf('combat-workspace__panel'));
  assert.ok(html.indexOf('Selected unit') < html.indexOf('controls'));
  assert.doesNotMatch(html,/data-selected-formation-oc/);
});

test('left unit rails show the army list without Secondary Missions', () => {
  const leftRail = renderMovementRosterRail(state, {playerId:'p1',perspectivePlayerId:'p1'});
  const html = renderCombatWorkspace({state,phase:'movement',perspectivePlayerId:'p1',selectedUnitId:'u1',leftRail,controls:'controls'});
  assert.doesNotMatch(html, /<h3>Secondary Missions<\/h3>/);
  assert.match(html, /data-move-roster-unit="u1"/);
  const defaultRail = renderCombatWorkspace({state,phase:'charge',perspectivePlayerId:'p1',selectedUnitId:'u1',controls:'controls'});
  assert.doesNotMatch(defaultRail, /<h3>Secondary Missions<\/h3>/);
  assert.match(defaultRail, /data-phase-army-view="mine"/);
});

test('tabletop Movement shows the unit list without the secondary reference block', () => {
  const root={innerHTML:'',replaceChildren(){this.innerHTML='';},querySelector(){return null;},querySelectorAll(){return [];},addEventListener(){},removeEventListener(){}};
  const session={getState:()=>state,subscribe:()=>()=>{},dispatch(){}};
  const screen=createMovementScreen(root,{session,perspectivePlayerId:'p1'});
  try {
    assert.match(root.innerHTML,/id="movement-units"/);
    assert.match(root.innerHTML,/data-movement-roster-view="mine"/);
    assert.doesNotMatch(root.innerHTML,/<h3>Secondary Missions<\/h3>/);
  }finally{screen.destroy();}
});

test('Movement roster rail provides My Army and Opponent views with compact unit tokens', () => {
  const html = renderMovementRosterRail(state,{playerId:'p1',perspectivePlayerId:'p1',selectedUnitId:'u1'});
  assert.match(html, /data-movement-roster-view="mine"/);
  assert.match(html, /data-movement-roster-view="opponent"/);
  assert.match(html, /data-move-roster-unit="u1"/);
  assert.match(html, /Custodian Guard/);
  assert.match(html, /RESERVES/);
  assert.match(html, /movement-roster__token/);
  assert.match(html, /data-roster-adjust-toggle="u1" aria-controls="roster-unit-editor-u1" aria-expanded="false"/);
  assert.match(html, /data-move-roster-unit="u1"/);
  assert.doesNotMatch(html, /roster-unit-editor-u1"[^>]* open/);
  assert.doesNotMatch(html, /Adjust W \/ BS<\/summary>/);
  assert.match(html, /data-toggle-live-battle-shock data-unit-id="u1"/);
  assert.match(html, /data-adjust-unit-wounds="-1" data-unit-id="u1"/);
  const opponent = renderMovementRosterRail(state,{playerId:'p1',perspectivePlayerId:'p1',rosterView:'opponent'});
  assert.match(opponent, /data-toggle-live-battle-shock data-unit-id="e1"/);
  assert.match(opponent, /data-roster-adjust-toggle="e1"/);
  assert.match(opponent, /data-open-unit-details="e1"/);
});

test('selected-unit Movement card colors its token by army perspective and shows the approved M T SV W OC strip', () => {
  const html = renderMovementSelectedUnitCard(state,state.units[0],{perspectivePlayerId:'p1'});
  const enemyHtml = renderMovementSelectedUnitCard(state,state.units[2],{perspectivePlayerId:'p1'});
  assert.match(html,/movement-selected-unit__token is-friendly/);
  assert.match(enemyHtml,/movement-selected-unit__token is-opponent/);
  for (const key of ['M','T','SV','W','OC']) assert.match(html,new RegExp(`<small>${key}<\\/small>`));
  assert.match(html,/Shield Captain/);
  assert.match(html,/data-movement-battle-shock="u1"/);
  assert.doesNotMatch(html,/Unit reference tabs|movement-selected-unit__tabs/);
});

test('Movement screen makes selected-unit controls primary and advisor expandable', () => {
  const source = fs.readFileSync(new URL('../../src/ui/movement-screen.js', import.meta.url),'utf8');
  assert.match(source,/renderMovementRosterRail/);
  assert.match(source,/renderMovementSelectedUnitCard/);
  assert.match(source,/leftRail,leadControls,controls,footer:''/);
  assert.match(source,/const leadControls = `<div class="movement-screen movement-screen--dashboard">\$\{selectedCard\}\$\{scoringWatch\}\$\{editor\}/);
  assert.match(source,/class="movement-advisor-drawer"><summary>Tactical Advisor<\/summary>/);
  assert.doesNotMatch(source,/controls:`[^`]*\$\{advisor\}\$\{editor\}<details><summary>Units/);
});

test('Movement dashboard CSS keeps reserves compact and puts the roster outside the map grid', () => {
  const css = fs.readFileSync(new URL('../../src/ui/styles/movement-dashboard.css', import.meta.url),'utf8');
  assert.match(css,/#movement-units\s*\{\s*position:absolute/);
  assert.match(css,/grid-template-columns:minmax\(0,1fr\) minmax\(255px,285px\)/);
  assert.match(css,/map-reserve-tray small\{display:none\}/);
  assert.match(css,/movement-selected-unit__stats/);
  assert.match(css,/movement-selected-unit__token\.is-opponent\{background:#602e34;border-color:#ff8585\}/);
});

test('End Movement opens Fire Overwatch below Calistus with an out-of-flow map-pick overlay', () => {
  const source = fs.readFileSync(new URL('../../src/ui/movement-screen.js', import.meta.url),'utf8');
  const css = fs.readFileSync(new URL('../../src/ui/styles/overwatch-interrupt.css', import.meta.url),'utf8');
  // The right-panel map picker remains below the selected-unit controls, but only
  // opens after the player requests the end of Movement for this trigger.
  assert.ok(source.includes("${selectedCard}${scoringWatch}${editor}${overwatchReviewKey===getOverwatchOffer(state)?.triggerKey ? renderOverwatchInterrupt(state,{selectedUnitId,mapPick:true,reviewOpen:true}) : ''}"));
  assert.match(source,/let overwatchReviewKey = null;/);
  const phaseEnd = source.slice(source.indexOf('requestPhaseEnd() {'), source.indexOf('    destroy() {'));
  assert.match(phaseEnd,/const offer=getOverwatchOffer\(state\);\s*if \(offer\?\.cpAvailable\) \{/);
  assert.match(phaseEnd,/overwatchReviewKey=offer\.triggerKey;[^\n]*render\(\);/);
  assert.match(phaseEnd,/if \(menu\) \{ menu\.open=true;[^\n]*\}\s*return;/);
  assert.match(css,/\.combat-workspace__panel \.overwatch-interrupt \{\s*position: static/);
  assert.match(css,/\.combat-workspace__panel \.overwatch-interrupt-panel \{\s*position: fixed/);
  assert.match(css,/\[data-overwatch-pick\] \.overwatch-interrupt-panel \{ display: none; \}/);
  assert.ok(source.includes('addEventListener("pointerdown", stopOverwatchMapDrag, true)'));
  assert.ok(source.includes('addEventListener("click", handleOverwatchMapClick, true)'));
});
test('Map picking accepts only candidates in the chosen Overwatch field', async () => {
  const { applyOverwatchMapPick } = await import('../../src/ui/overwatch-interrupt-controls.js');
  let role = 'unit';
  const firing = { options: [{value:'friendly'}], value:'' };
  const target = { options: [{value:'enemy'}], value:'' };
  const root = {
    getAttribute: () => role,
    removeAttribute: () => { role = null; },
    querySelector: selector => selector === '[data-overwatch-unit]' ? firing : selector === '[data-overwatch-target]' ? target : null
  };
  assert.equal(applyOverwatchMapPick(root,['enemy']),false);
  assert.equal(role,'unit');
  assert.equal(applyOverwatchMapPick(root,['friendly']),true);
  assert.equal(firing.value,'friendly');
  assert.equal(target.value,'');
  role='target';
  assert.equal(applyOverwatchMapPick(root,['member','enemy']),true);
  assert.equal(target.value,'enemy');
  assert.equal(firing.value,'friendly');
});

test('Right-hand guidance disclosures share Tactical Advisor formatting', () => {
  const css = fs.readFileSync(new URL('../../src/ui/styles/combat-workspace.css', import.meta.url),'utf8');
  const source = fs.readFileSync(new URL('../../src/ui/combat-workspace.js', import.meta.url),'utf8');
  const html = fs.readFileSync(new URL('../../battle.html', import.meta.url),'utf8');
  const shared = css.slice(css.indexOf('/* Match Tactical Advisor'));
  for (const key of ['detachment-stratagem-windows','early-turn-plan','unit-rules-reminders','movement-advisor-drawer']) assert.ok(shared.includes(key), key);
  assert.match(shared,/border-top: 1px solid #40545c/);
  assert.match(shared,/background: transparent/);
  assert.match(shared,/display: list-item !important/);
  assert.match(shared,/font-weight: 850/);
  assert.match(shared,/min-height: 44px !important/);
  assert.ok(shared.includes('.shoot-tabletop__control-scroll'));
  assert.ok(source.includes('combat-workspace.css?v=incoming-outlook-1'));
  assert.ok(html.includes('combat-workspace.css?v=incoming-outlook-1'));
});

test('Open Overwatch automatically fills the correct field from eligible map candidates', async () => {
  const { applyOverwatchMapPick, isOverwatchMapPicking } = await import('../../src/ui/overwatch-interrupt-controls.js');
  let explicit = null;
  const menu = {open:true}, picker = {}, confirmation = {checked:true};
  const firing = {options:[{value:'reacting-a'},{value:'reacting-b'}],value:'reacting-a'};
  const target = {options:[{value:'moving-a'},{value:'moving-b'}],value:'moving-a'};
  const selectors = {'[data-overwatch-menu]':menu,'[data-overwatch-pick-role]':picker,'[data-overwatch-unit]':firing,'[data-overwatch-target]':target,'[data-overwatch-defender-reroll]':confirmation};
  const root = {
    getAttribute: () => explicit,
    hasAttribute: () => explicit !== null,
    removeAttribute: () => { explicit = null; },
    querySelector: selector => selectors[selector] ?? null
  };
  assert.equal(isOverwatchMapPicking(root),true);
  assert.equal(applyOverwatchMapPick(root,['reacting-b']),true);
  assert.equal(firing.value,'reacting-b');
  assert.equal(target.value,'moving-a');
  assert.equal(confirmation.checked,false);
  assert.equal(applyOverwatchMapPick(root,['moving-b']),true);
  assert.equal(target.value,'moving-b');
  assert.equal(firing.value,'reacting-b');
  assert.equal(applyOverwatchMapPick(root,['ineligible']),false);
  explicit='target';
  assert.equal(applyOverwatchMapPick(root,['reacting-a']),false);
  assert.equal(explicit,'target');
  assert.equal(applyOverwatchMapPick(root,['moving-a']),true);
  menu.open=false;
  assert.equal(isOverwatchMapPicking(root),false);
  assert.equal(applyOverwatchMapPick(root,['reacting-a']),false);
  assert.equal(firing.value,'reacting-b');
});

test('Movement puts consolidated estimate caveats after the existing right panel controls', () => {
  const workspace = fs.readFileSync(new URL('../../src/ui/combat-workspace.js', import.meta.url),'utf8');
  const movement = fs.readFileSync(new URL('../../src/ui/movement-screen.js', import.meta.url),'utf8');
  const plan = fs.readFileSync(new URL('../../src/ui/early-turn-plan-panel.js', import.meta.url),'utf8');
  assert.ok(workspace.includes("includeLimitations:phase !== 'movement'"));
  assert.ok(workspace.includes('${afterRuleReminders}${phase ==='));
  assert.ok(workspace.includes('renderMovementEstimateLimitations(state, perspectivePlayerId, renderEarlyTurnPlanLimitations'));
  assert.ok(movement.includes("includeLimitations:layoutMode !== 'tabletop'"));
  assert.ok(plan.includes('includeLimitations=true'));
  assert.ok(plan.includes('renderPlanningCaveats(plan,movementPreview)'));
});
