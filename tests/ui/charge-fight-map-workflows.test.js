import test from 'node:test';
import assert from 'node:assert/strict';
import { createGameState } from '../../src/state/game-state.js';
import { createGameSession } from '../../src/application/game-session.js';
import { registerCoreCommandHandlers } from '../../src/engine/register-core-commands.js';
import { clearCommandHandlers } from '../../src/engine/command-engine.js';
import { createChargeScreen } from '../../src/ui/charge-screen.js';
import { createFightScreen } from '../../src/ui/fight-screen.js';
import { getChargeViewModel } from '../../src/application/charge-workflow.js';
import { getFightAttackOptions } from '../../src/application/fight-workflow.js';
import { getFightAdvisorContext } from '../../src/application/fight-advisor-context.js';
import { getFightOpportunityRecommendations } from '../../src/rules/tactical-fight-opportunities.js';
import { fakeDom } from '../helpers/combat-dom.js';

const blade = { id:'blade', name:'Blade', type:'melee', characteristics:{ attacks:4, weaponSkill:3, strength:5, ap:-1, damage:2 } };
const claws = { ...blade, id:'claws', name:'Claws', characteristics:{ ...blade.characteristics, attacks:2, damage:1 } };
const gameData = { weapons:[blade, claws] };
function state(phase = 'charge', activePlayer = 'p1') {
  const unit = (id, ownerId, x, y) => ({ id, name:id, ownerId, status:'deployed', wounds:20, maxWounds:20, position:{x,y}, profile:{ weaponIds:['blade','claws'], characteristics:{ weaponSkill:3, toughness:5, save:3 } } });
  return createGameState({ phase, turn:1, activePlayer, battle:{ id:'b', status:'active', round:1, firstPlayerId:'p1', activePlayerId:activePlayer }, players:[{id:'p1',name:'You'},{id:'p2',name:'Opponent'}], units:[unit('fighter','p1',20,20),unit('enemy','p2',25,20),unit('enemy2','p2',26,21)] });
}
function setup(phase = 'charge', initial = state(phase)) {
  clearCommandHandlers(); registerCoreCommandHandlers();
  const session = createGameSession(initial), root = fakeDom();
  const screen = (phase === 'charge' ? createChargeScreen : createFightScreen)(root, { session, perspectivePlayerId:'p1', gameData });
  return { session, root, screen };
}
const click = (x, attr, value = null) => x.root.click('['+attr+']', value);
function measured(x, target, distance) {
  const button = x.root.querySelectorAll('[data-charge-distance-value]').find(n => n.getAttribute('data-charge-distance') === target && n.getAttribute('data-charge-distance-value') === String(distance));
  assert.ok(button); button.events.click({ target:button });
}
function engage(initial, targets = ['enemy','enemy2']) {
  initial.history.push({ type:'charge.outcome_recorded', payload:{ unitId:'fighter', playerId:'p1', outcome:'successful', targetIds:targets, measuredDistances:Object.fromEntries(targets.map(id => [id,5])), turn:1, round:1 } });
  return initial;
}

test('Charge map selects multiple declared targets and records fresh preset distances once', () => {
  const x = setup();
  try {
    click(x,'data-map-unit-id','fighter');
    click(x,'data-map-unit-id','enemy');
    click(x,'data-map-unit-id','enemy2');
    measured(x,'enemy',5);
    assert.equal(x.root.node('[data-charge-success]').disabled,true);
    measured(x,'enemy2',6);
    assert.equal(x.root.node('[data-charge-success]').disabled,false);
    click(x,'data-charge-success');
    const outcome = x.session.getState().history.find(e => e.type === 'charge.outcome_recorded');
    assert.deepEqual(outcome.payload.targetIds,['enemy','enemy2']);
    assert.deepEqual(outcome.payload.measuredDistances,{enemy:5,enemy2:6});
    assert.equal(getChargeViewModel(x.session.getState()).candidates.length,0);
    assert.match(x.root.innerHTML,/Charge history · 1/);
    click(x,'data-charge-complete');
    assert.equal(x.session.getState().phase,'fight');
  } finally { x.screen.destroy(); }
});

test('Charge recording precedes tactical guidance and a recorded result can be undone', () => {
  const x=setup();
  try {
    click(x,'data-select-phase-unit','fighter');
    const html=x.root.innerHTML;
    const fixedStart=html.indexOf('class="combat-workspace__unit-identity"');
    const scrollStart=html.indexOf('class="combat-workspace__scroll"');
    const footerStart=html.indexOf('<footer>',scrollStart);
    assert.ok(fixedStart>=0&&scrollStart>fixedStart&&footerStart>scrollStart);
    const scroll=html.slice(scrollStart,footerStart);
    const footer=html.slice(footerStart,html.indexOf('</footer>',footerStart));
    assert.match(scroll,/Record Charge[\s\S]*data-charge-success[\s\S]*data-charge-failed[\s\S]*data-charge-decline[\s\S]*data-charge-target-toggle/);
    assert.ok(scroll.indexOf('Record Charge') < scroll.indexOf('Charge Priorities'));
    assert.doesNotMatch(footer,/data-charge-success|data-charge-failed|data-charge-decline/);
    assert.match(footer,/data-charge-complete/);
    assert.equal(x.root.node('[data-charge-success]').disabled,true);
    click(x,'data-map-unit-id','enemy');
    measured(x,'enemy',6);
    assert.equal(x.root.node('[data-charge-success]').disabled,false);
    click(x,'data-charge-success');
    assert.equal(x.session.getState().history.filter(event=>event.type==='charge.outcome_recorded').length,1);
    assert.doesNotMatch(x.root.innerHTML,/data-live-undo|live-action-receipt/);
    assert.equal(x.session.getLastCorrection().label,'charge result');
    assert.equal(x.session.undoLastAction(),true);
    assert.equal(getChargeViewModel(x.session.getState()).candidates.length,1);
  } finally { x.screen.destroy(); }
});

test('Charge target removal clears its measurement; failed opponent charge uses active army', () => {
  const x = setup('charge',state('charge','p2'));
  try {
    click(x,'data-map-unit-id','enemy'); click(x,'data-map-unit-id','fighter'); measured(x,'fighter',5);
    click(x,'data-map-unit-id','fighter'); click(x,'data-map-unit-id','fighter');
    assert.equal(x.root.node('[data-charge-failed]').disabled,true);
    measured(x,'fighter',6); click(x,'data-charge-failed');
    const event = x.session.getState().history.find(e => e.type === 'charge.outcome_recorded');
    assert.equal(event.payload.playerId,'p2'); assert.equal(event.payload.outcome,'failed');
    assert.deepEqual(event.payload.measuredDistances,{fighter:6});
  } finally { x.screen.destroy(); }
});

test('Fight panel omits routine copy while retaining active combat controls', () => {
  const x=setup('fight',engage(state('fight'),['enemy']));
  try {
    click(x,'data-map-unit-id','fighter');
    const html=x.root.innerHTML;
    assert.doesNotMatch(html,/Other deployed formations: tap their map marker/);
    assert.doesNotMatch(html,/Choose weapon and target\. The first recorded attack/);
    assert.doesNotMatch(html,/Confirm Fight legality from the tabletop now/);
    assert.match(html,/Melee weapon/);
    assert.equal(x.root.querySelectorAll('[data-fight-weapon-choice]').length,2);
    assert.ok(x.root.querySelector('[data-fight-target]'));
    assert.ok(x.root.querySelector('[data-fight-attack]'));
    assert.ok(x.root.querySelector('[data-fight-complete]'));
  } finally { x.screen.destroy(); }
});

test('Fight keeps target and weapon profiles ahead of optional advice, with compact controls and no premature damage entry',()=>{
  const x=setup('fight',engage(state('fight'),['enemy']));
  click(x,'data-map-unit-id','fighter');
  let html=x.root.innerHTML;
  assert.match(html,/class="fight-quick-target"/);
  assert.match(html,/class="fight-quick-attack"/);
  assert.match(html,/class="fight-quick-navigation"/);
  assert.ok(html.indexOf('data-fight-target')<html.indexOf('data-fight-weapon-choice'));
  assert.ok(html.indexOf('data-fight-map-target')<html.indexOf('data-fight-target'));
  assert.ok(html.indexOf('data-fight-target')<html.indexOf('data-fight-change-fighter'),'change fighter is to the right of manual target');
  assert.ok(html.indexOf('data-fight-weapon-choice')<html.indexOf('Fight Tactical Advisor'));
  assert.equal(x.root.querySelector('[data-fight-damage-plus]'),null);
  assert.equal(x.root.querySelector('[data-fight-attack]').disabled,true);
  click(x,'data-fight-map-target');click(x,'data-map-unit-id','enemy');
  assert.ok(x.root.querySelector('[data-fight-damage-plus]'));
  assert.equal(x.root.querySelector('[data-fight-attack]').disabled,false);
  assert.ok(x.root.querySelector('[data-fight-skip]'));
  assert.ok(x.root.querySelector('[data-workspace-panel-close]'));
  assert.ok(x.root.querySelector('[data-fight-complete]'));
  assert.equal(x.session.getState().history.filter(e=>e.type==='fight.unit_activated').length,0);
});

test('Fight weapon choices are visible once and require only one tap without changing combat state', () => {
  const x = setup('fight',engage(state('fight'),['enemy']));
  try {
    click(x,'data-map-unit-id','fighter');
    const html = x.root.innerHTML;
    assert.equal((html.match(/data-fight-weapon-choice="blade"/g) ?? []).length,1);
    assert.equal((html.match(/data-fight-weapon-choice="claws"/g) ?? []).length,1);
    assert.doesNotMatch(html,/<select data-fight-weapon/,'no native iPad popover duplicated over weapon choices');
    assert.equal(x.root.node('[data-fight-weapon-choice]','blade').getAttribute('aria-pressed'),'false');
    const before=JSON.stringify(x.session.getState());
    click(x,'data-fight-weapon-choice','blade');
    assert.equal(x.root.node('[data-fight-weapon-choice]','blade').getAttribute('aria-pressed'),'true');
    assert.equal(x.root.node('[data-fight-weapon-choice]','claws').getAttribute('aria-pressed'),'false');
    click(x,'data-fight-weapon-choice','claws');
    assert.equal(x.root.node('[data-fight-weapon-choice]','claws').getAttribute('aria-pressed'),'true');
    assert.equal(JSON.stringify(x.session.getState()),before,'previews never activate, spend CP or resolve attacks');
  } finally { x.screen.destroy(); }
});

test('Fight map identity follows the actual attacker and target, not a previous selection',()=>{
  const x=setup('fight',engage(state('fight')));
  const identity=()=>x.root.innerHTML.match(/<div class="fight-map-identity"[^>]*>([\s\S]*?)<\/div>/)?.[1]??'';
  try{
    assert.match(identity(),/Choose fighter[\s\S]*Choose target/);
    click(x,'data-map-unit-id','fighter');
    assert.match(identity(),/<small>Attacker<\/small><strong>FIG · fighter<\/strong>[\s\S]*Choose target/);
    click(x,'data-fight-weapon-choice','blade');
    click(x,'data-map-unit-id','enemy');
    assert.match(identity(),/<small>Target<\/small><strong>EN1 · enemy 1<\/strong>/);
    click(x,'data-map-unit-id','enemy2');
    assert.match(identity(),/<small>Target<\/small><strong>EN2 · enemy2 2<\/strong>/);
    assert.doesNotMatch(identity(),/enemy 1/);
    click(x,'data-fight-attack');
    assert.match(identity(),/FIG · fighter[\s\S]*Choose target/);
    assert.doesNotMatch(identity(),/EN2 ·/);
    click(x,'data-fight-change-fighter');
    assert.match(identity(),/Choose fighter[\s\S]*Choose target/);
    click(x,'data-map-unit-id','enemy');
    assert.match(identity(),/<small>Attacker<\/small><strong>EN1 · enemy 1<\/strong>/);
  }finally{x.screen.destroy();}
});

test('Fight recorded weapon indicator comes from actual current fighter attacks, survives reselect, and clears on Undo',()=>{
  const x=setup('fight',engage(state('fight')));
  const recorded=id=>x.root.node('[data-fight-weapon-choice]',id).getAttribute('class').split(' ').includes('is-recorded');
  try{
    click(x,'data-map-unit-id','fighter');
    click(x,'data-fight-weapon-choice','blade');
    click(x,'data-map-unit-id','enemy');
    assert.equal(recorded('blade'),false);
    click(x,'data-fight-attack'); // zero damage is a recorded attack
    assert.equal(recorded('blade'),true);
    assert.equal(recorded('claws'),false);
    assert.match(x.root.innerHTML,/✓ Recorded/);
    click(x,'data-fight-weapon-choice','claws');
    assert.equal(recorded('blade'),true);
    assert.equal(recorded('claws'),false);
    click(x,'data-fight-change-fighter');
    click(x,'data-map-unit-id','enemy');
    assert.equal(recorded('blade'),false,'same catalog weapon on other fighter is separate');
    click(x,'data-fight-change-fighter');
    click(x,'data-map-unit-id','fighter');
    click(x,'data-fight-weapon-choice','blade');
    click(x,'data-map-unit-id','enemy2');
    assert.equal(recorded('blade'),true);
    assert.match(x.root.innerHTML,/Record additional weapon damage/);
    assert.equal(x.root.node('[data-fight-attack]').disabled,false,'split attacks remain available');
    assert.equal(x.session.undoLastAction(),true);
    assert.equal(recorded('blade'),false,'only committed history controls the indicator');
  } finally{x.screen.destroy();}
});

test('Fight recorded indicator is restored from saved history and expires next turn',()=>{
  const initial=engage(state('fight'));
  initial.history.push({type:'combat.attack_resolved',payload:{phase:'fight',round:1,turn:1,attackerId:'fighter',targetId:'enemy',weaponId:'blade',actualDamage:0}});
  for(const [snapshot,expected] of [[initial,true],[{...initial,turn:2},false]]){
    const x=setup('fight',structuredClone(snapshot));
    try{
      click(x,'data-map-unit-id','fighter');
      assert.equal(x.root.node('[data-fight-weapon-choice]','blade').getAttribute('class').includes('is-recorded'),expected);
      assert.equal(x.root.node('[data-fight-weapon-choice]','claws').getAttribute('class').includes('is-recorded'),false);
    }finally{x.screen.destroy();}
  }
});

test('Fight combined damage does not falsely label an individual weapon as recorded',()=>{
  const x=setup('fight',engage(state('fight')));
  try{
    click(x,'data-map-unit-id','fighter');
    click(x,'data-fight-weapon-choice','blade');
    click(x,'data-map-unit-id','enemy');
    click(x,'data-fight-damage-plus');
    click(x,'data-fight-record-total');
    assert.match(x.root.innerHTML,/Combined damage recorded · individual weapons not identified/);
    assert.doesNotMatch(x.root.innerHTML,/combat-attack-reference__weapon[^\"]*is-recorded/);
  }finally{x.screen.destroy();}
});

test('Fight map preview does not activate; first attack and second weapon share one activation', () => {
  const x = setup('fight',engage(state('fight')));
  try {
    click(x,'data-map-unit-id','fighter');
    assert.equal(x.root.querySelector('[data-fight-begin]'),null);
    x.root.click('[data-fight-weapon-choice]','blade');
    click(x,'data-map-unit-id','enemy');
    assert.match(x.root.innerHTML,/value="enemy" selected/);
    assert.doesNotMatch(x.root.innerHTML,/class="fight-advisory__recommendation"/,'full analysis must be explicitly requested');
    assert.ok(x.root.querySelector('[data-fight-full-analysis]'));
    click(x,'data-fight-full-analysis');
    assert.match(x.root.innerHTML,/expected retaliation/);
    assert.match(x.root.innerHTML,/data-view-key="fight-advisor-details"/);
    assert.match(x.root.innerHTML,/<summary>More analysis · survival, destruction &amp; rules<\/summary>/);
    assert.match(x.root.innerHTML,/class="fight-advisory__recommendation"/);
    assert.doesNotMatch(x.root.innerHTML,/<h2>Fight Advisor<\/h2>/, 'avoid duplicate panel headings in tabletop mode');
    click(x,'data-map-unit-id','enemy2');
    assert.match(x.root.innerHTML,/value="enemy2" selected/);
    assert.doesNotMatch(x.root.innerHTML,/class="fight-advisory__recommendation"/,'new target does not reuse a stale analysis');
    assert.equal(x.session.getState().history.filter(e => e.type === 'fight.unit_activated').length,0);
    click(x,'data-fight-damage-plus'); click(x,'data-fight-attack');
    assert.equal(x.session.getState().units.find(u => u.id === 'enemy2').wounds,19);
    assert.equal(x.root.node('[data-fight-target]').disabled,false);
    const receiptMarkup = x.root.innerHTML.split('<footer>')[1];
    assert.doesNotMatch(receiptMarkup,/live-action-receipt|data-live-undo/,'Fight uses the top Game Tools Undo instead of an inline row');
    assert.match(receiptMarkup,/data-fight-finish-entry/);
    assert.equal(x.session.getLastCorrection().label,'attack','the recorded attack remains available to Game Tools Undo');
    x.root.click('[data-fight-weapon-choice]','claws'); click(x,'data-map-unit-id','enemy');
    click(x,'data-fight-damage-plus'); click(x,'data-fight-attack');
    const history=x.session.getState().history;
    assert.equal(history.filter(e => e.type === 'fight.unit_activated').length,1);
    assert.equal(history.find(e => e.type === 'fight.unit_activated').payload.tabletopConfirmed,true);
    const attacks=history.filter(e => e.type === 'combat.attack_resolved');
    assert.deepEqual(attacks.map(e => e.payload.weaponId),['blade','claws']);
    assert.deepEqual(attacks.map(e => e.payload.actualDamage),[1,1]);
    assert.equal(x.session.getState().units.find(u => u.id === 'enemy').wounds,19);
  } finally { x.screen.destroy(); }
});

test('Fight map permits delayed entry despite Fights First reminder; roster switches armies', () => {
  const x = setup('fight',engage(state('fight'),['enemy']));
  try {
    click(x,'data-map-unit-id','enemy');
    assert.match(x.root.innerHTML,/Fights First still pending/);
    x.root.click('[data-fight-weapon-choice]','blade'); click(x,'data-map-unit-id','fighter');
    assert.match(x.root.innerHTML,/Selected unit<\/strong><span>enemy/);
    assert.match(x.root.innerHTML,/<h1>EN1 · enemy 1<\/h1>/);
    click(x,'data-fight-damage-plus'); click(x,'data-fight-attack');
    assert.equal(x.session.getState().history.find(e => e.type === 'fight.unit_activated').payload.unitId,'enemy');
    click(x,'data-fight-finish-entry');
    click(x,'data-select-phase-unit','fighter');
    assert.match(x.root.innerHTML,/<h1>FIG · fighter<\/h1>/);
    x.root.click('[data-fight-weapon-choice]','blade'); click(x,'data-map-unit-id','enemy');
    click(x,'data-fight-attack');
    const activations=x.session.getState().history.filter(e => e.type === 'fight.unit_activated');
    assert.deepEqual(activations.map(e=>e.payload.unitId),['enemy','fighter']);
    assert.equal(activations[1].payload.fightsFirst,true);
  } finally { x.screen.destroy(); }
});

test('Fight change fighter makes cross-army selection explicit without recording a preview', () => {
  const x=setup('fight',engage(state('fight'),['enemy']));
  try {
    const before=JSON.stringify(x.session.getState());
    click(x,'data-map-unit-id','enemy');
    click(x,'data-fight-weapon-choice','blade');
    click(x,'data-fight-change-fighter');
    click(x,'data-map-unit-id','fighter');
    assert.match(x.root.innerHTML,/<h1>FIG · fighter<\/h1>/);
    assert.match(x.root.innerHTML,/Selected unit<\/strong><span>fighter/);
    assert.equal(JSON.stringify(x.session.getState()),before);
  } finally { x.screen.destroy(); }
});

test('Do not fight excludes attack entry, wrong-phase rejection is visible and leaves state unchanged', () => {
  const x = setup('fight',state('fight'));
  try {
    click(x,'data-map-unit-id','fighter'); click(x,'data-fight-skip');
    assert.equal(getFightAttackOptions(x.session.getState(), { attackerId:'fighter', includeCandidates:true }).attackers.some(unit => unit.unitId === 'fighter'),false,
      'skipped formations must not re-enter the tabletop-confirmed Fight picker');
    click(x,'data-map-unit-id','fighter');
    assert.match(x.root.innerHTML,/finished its Fight activation/);
    assert.equal(x.root.querySelector('[data-fight-attack]'),null);
  } finally { x.screen.destroy(); }
  const initial=state('command'), y=setup('fight',initial);
  try {
    click(y,'data-map-unit-id','fighter'); y.root.click('[data-fight-weapon-choice]','blade'); click(y,'data-map-unit-id','enemy'); click(y,'data-fight-attack');
    assert.match(y.root.innerHTML,/Fight activations may only be recorded in the Fight phase/);
    assert.equal(y.session.getState(),initial);
  } finally { y.screen.destroy(); }
});

test('Fight advisor resolves enemy catalog weapons without mutating the live state', () => {
  const initial=engage(state('fight'),['enemy']);
  // Explicit single-model fixtures establish that a surviving bearer retains its catalog weapons.
  for(const unit of initial.units){
    Object.assign(unit,{startingStrength:1,currentStrength:1,startingWounds:20});
    unit.profile.characteristics.wounds=20;
  }
  const before=JSON.stringify(initial), enriched=getFightAdvisorContext(initial,gameData);
  const advice=getFightOpportunityRecommendations(enriched,{playerId:'p1',options:[{unitId:'fighter',targetUnitId:'enemy',weapon:blade}]});
  assert.equal(JSON.stringify(initial),before);
  assert.ok(advice[0].retaliationExpectedDamage>0);
});

test('finishing Fight activation persists across remount and rejects further attacks', () => {
  const x = setup('fight',engage(state('fight'),['enemy']));
  try {
    click(x,'data-map-unit-id','fighter'); x.root.click('[data-fight-weapon-choice]','blade');
    click(x,'data-map-unit-id','enemy'); click(x,'data-fight-damage-plus'); click(x,'data-fight-attack');
    const [scrollContent, footerContent] = x.root.innerHTML.split('<footer>');
    assert.doesNotMatch(scrollContent, /data-fight-finish-entry/, 'Finish unit must not be buried inside the scrollable controls');
    assert.match(footerContent, /data-fight-finish-entry>Finish unit<\/button>/, 'Finish unit stays in the fixed footer');
    assert.equal(x.root.querySelector('[data-fight-complete]'), null, 'do not offer phase completion while recording a unit');
    click(x,'data-fight-finish-entry');
    assert.ok(x.session.getState().history.some(e => e.type === 'combat.activation_finished'));
    assert.ok(x.root.querySelector('[data-fight-complete]'), 'End Fight returns after the activation is finished');
    x.screen.destroy();
    const reloaded=setup('fight',JSON.parse(JSON.stringify(x.session.getState())));
    try {
      click(reloaded,'data-map-unit-id','fighter');
      assert.match(reloaded.root.innerHTML,/finished its Fight activation/);
      assert.equal(reloaded.root.querySelector('[data-fight-attack]'),null);
      assert.throws(() => reloaded.session.dispatch({type:'combat.resolve_attack',payload:{attackerId:'fighter',targetId:'enemy',weapon:blade,actualDamage:1}}), /finished its activation/);
    } finally { reloaded.screen.destroy(); }
  } finally { x.screen.destroy(); }
});

test('End Fight reviews remaining inferred combats and closes open activations before advancing', () => {
  const x=setup('fight',engage(state('fight'),['enemy']));
  try {
    click(x,'data-map-unit-id','fighter'); x.root.click('[data-fight-weapon-choice]','blade'); click(x,'data-map-unit-id','enemy'); click(x,'data-fight-attack');
    x.screen.requestPhaseEnd();
    assert.match(x.root.innerHTML,/remaining inferred combats/);
    assert.equal(x.root.querySelector('[data-fight-complete]'),null,'confirmation replaces, not duplicates, End Fight');
    click(x,'data-fight-cancel-end');
    assert.equal(x.session.getState().phase,'fight');
    click(x,'data-fight-finish-entry');
    click(x,'data-fight-complete'); click(x,'data-fight-confirm-end');
    const result=x.session.getState();
    assert.equal(result.phase,'end_turn');
    assert.ok(result.history.some(e=>e.type==='fight.unit_activated'&&e.payload.unitId==='enemy'&&e.payload.actionType==='not_fight'));
    assert.ok(result.history.some(e=>e.type==='combat.activation_finished'&&e.payload.unitId==='fighter'));
  } finally { x.screen.destroy(); }
});

test('Fight map keeps unit coordinates and selected fighter without zoom controls', () => {
  const initial=engage(state('fight'),['enemy']), positions=JSON.stringify(initial.units.map(u=>u.position));
  const x=setup('fight',initial);
  try {
    click(x,'data-map-unit-id','fighter');
    assert.equal(x.root.querySelector('[data-map-zoom]'),null);
    x.root.click('[data-fight-weapon-choice]','blade');
    assert.equal(JSON.stringify(x.session.getState().units.map(u=>u.position)),positions);
    assert.match(x.root.innerHTML,/<h1>FIG · fighter<\/h1>/);
  } finally { x.screen.destroy(); }
});


test('opponent Charge screen shows incoming threat, not the opponent offensive ranking', () => {
  const x = setup('charge', state('charge', 'p2'));
  try {
    click(x, 'data-map-unit-id', 'enemy');
    assert.match(x.root.innerHTML, /data-incoming-charge-advisor/);
    assert.match(x.root.innerHTML, /Incoming charge · Defensive review/);
    assert.match(x.root.innerHTML, /estimated charge chance|incoming Fight damage|confirm measured distance/);
    assert.doesNotMatch(x.root.innerHTML, /Charge Priorities|Strategic value:/);
    click(x, 'data-map-unit-id', 'fighter');
    measured(x, 'fighter', 6);
    assert.equal(x.root.node('[data-charge-success]').disabled, false);
  } finally { x.screen.destroy(); }
});

 test('Fight reference and actions occupy separate sections and targeting retains fighter selection',()=>{
  const x=setup('fight',engage(state('fight'),['enemy']));
  try {
    click(x,'data-map-unit-id','fighter');
    click(x,'data-fight-weapon-choice','blade'); click(x,'data-map-unit-id','enemy');
    const html=x.root.innerHTML;
    const [reference,actions]=html.split('<footer>');
    assert.match(reference,/combat-workspace__top-controls[\s\S]*<h1>FIG · fighter<\/h1>/);
    assert.match(reference,/Selected unit<\/strong><span>fighter/);
    assert.match(reference,/value="enemy" selected/);
    assert.match(reference,/data-fight-weapon-choice/);
    assert.doesNotMatch(reference,/data-fight-skip|data-fight-damage-plus/);
    assert.match(actions,/data-fight-damage-plus[\s\S]*data-fight-attack[\s\S]*data-fight-skip/);
    assert.doesNotMatch(actions,/data-fight-weapon-choice/);
  } finally { x.screen.destroy(); }
});

test('Heroic Intervention is optional; cancel preserves Charge and ordinary End Charge advances without CP spend',()=>{
  const initial={...state(),commandPoints:{p1:2,p2:2}};
  const x=setup('charge',initial);
  try{
    let html=x.root.innerHTML;
    const top=html.indexOf('class="combat-workspace__top-controls"'),scroll=html.indexOf('class="combat-workspace__scroll"');
    assert.ok(top>=0&&scroll>top);
    assert.match(html.slice(top,scroll),/data-heroic-open>Heroic Intervention · End of Charge · Opponent/);
    assert.doesNotMatch(html,/data-heroic-decline|data-heroic-quick/);
    assert.match(html,/data-charge-complete/);
    click(x,'data-map-unit-id','fighter');
    click(x,'data-map-unit-id','enemy');measured(x,'enemy',5);
    const before=JSON.stringify(x.session.getState());
    click(x,'data-heroic-open');
    html=x.root.innerHTML;
    assert.match(html,/Reacting army · Opponent/);
    assert.match(html,/data-heroic-decline[^>]*>No Heroic Intervention · Fight/);
    assert.ok(html.indexOf('data-heroic-cancel')<html.indexOf('data-heroic-intervention'));
    assert.equal((html.match(/data-heroic-decline\b/g)??[]).length,1);
    assert.doesNotMatch(html,/data-charge-complete/);
    assert.equal(JSON.stringify(x.session.getState()),before);
    click(x,'data-heroic-cancel');
    assert.equal(JSON.stringify(x.session.getState()),before);
    assert.equal(x.root.node('[data-charge-success]').disabled,false);
    assert.match(x.root.innerHTML,/data-heroic-open/);
    assert.doesNotMatch(x.root.innerHTML,/data-heroic-decline/);
    click(x,'data-charge-complete');
    const next=x.session.getState();
    assert.equal(next.phase,'fight');
    assert.deepEqual(next.commandPoints,{p1:2,p2:2});
    assert.ok(!next.history.some(e=>e.type==='fight.heroic_intervention_recorded'));
  }finally{x.screen.destroy();}
});

test('optional Heroic Intervention can be skipped even from its open recorder',()=>{
  const x=setup('charge',{...state(),commandPoints:{p1:2,p2:2}});
  try{
    click(x,'data-heroic-open');click(x,'data-heroic-decline');
    assert.equal(x.session.getState().phase,'fight');
    assert.deepEqual(x.session.getState().commandPoints,{p1:2,p2:2});
    assert.ok(!x.session.getState().history.some(e=>e.type==='fight.heroic_intervention_recorded'));
  }finally{x.screen.destroy();}
});

test('Heroic Intervention is not offered without sufficient reacting army CP',()=>{
  const x=setup('charge',{...state(),commandPoints:{p1:3,p2:0}});
  try{
    assert.doesNotMatch(x.root.innerHTML,/data-heroic-open|data-heroic-quick/);
    click(x,'data-charge-complete');
    assert.equal(x.session.getState().phase,'fight');
  }finally{x.screen.destroy();}
});

test('tabletop Fight records split total damage with no selected melee profile',()=>{
 const x=setup('fight',engage(state('fight')));
 try{
  click(x,'data-map-unit-id','fighter');
  click(x,'data-fight-map-target');click(x,'data-map-unit-id','enemy');
  assert.match(x.root.innerHTML,/Record combined damage/);
  assert.equal(x.root.node('[data-fight-attack]').disabled,false);
  click(x,'data-fight-damage-plus');click(x,'data-fight-attack');
  assert.equal(x.session.getState().units.find(u=>u.id==='enemy').wounds,19);
  click(x,'data-map-unit-id','enemy2');
  click(x,'data-fight-damage-plus');click(x,'data-fight-damage-plus');click(x,'data-fight-attack');
  assert.equal(x.session.getState().units.find(u=>u.id==='enemy2').wounds,18);
  const attacks=x.session.getState().history.filter(e=>e.type==='combat.attack_resolved').map(e=>e.payload);
  assert.deepEqual(attacks.map(p=>[p.attackerId,p.targetId,p.actualDamage,p.recordingMode,p.expectedDamage]),[['fighter','enemy',1,'combined',null],['fighter','enemy2',2,'combined',null]]);
  assert.equal(x.session.getState().history.filter(e=>e.type==='fight.unit_activated').length,1);
  assert.ok(x.root.node('[data-fight-finish-entry]'));
 }finally{x.screen.destroy();}
});

// Exercise Finish unit → optional Fight type → reacting unit → target → damage.
// Nothing is spent merely by rendering the available choice.
test('Counteroffensive is selectable after enemy finishes during opponent turn',()=>{
 const initial=engage(state('fight','p2'),['enemy']);
 initial.commandPoints={p1:3,p2:3};
 const x=setup('fight',initial);
 try{
  click(x,'data-map-unit-id','enemy');click(x,'data-fight-map-target');click(x,'data-map-unit-id','fighter');
  assert.doesNotMatch(x.root.innerHTML,/data-counteroffensive-use=/);
  click(x,'data-fight-damage-plus');click(x,'data-fight-attack');
  assert.doesNotMatch(x.root.innerHTML,/data-counteroffensive-use=/);
  click(x,'data-fight-finish-entry');
  assert.match(x.root.innerHTML,/data-counteroffensive-use="fighter"/);
  assert.match(x.root.innerHTML,/<details class="fight-type" data-view-key="fight-type" data-fight-type>/);
  assert.match(x.root.innerHTML,/Regular Fight/);
  assert.equal(x.session.getState().commandPoints.p1,3);
  assert.ok(x.root.innerHTML.indexOf('data-counteroffensive-key=')<x.root.innerHTML.indexOf('class="combat-workspace__scroll"'));
  click(x,'data-counteroffensive-use','fighter');
  assert.equal(x.session.getState().commandPoints.p1,1);
  assert.match(x.root.innerHTML,/Counteroffensive active/);
  assert.match(x.root.innerHTML,/<h1>FIG · fighter<\/h1>/);
  click(x,'data-map-unit-id','enemy');
  click(x,'data-fight-damage-plus');click(x,'data-fight-attack');
  assert.equal(x.session.getState().units.find(u=>u.id==='enemy').wounds,19);
  click(x,'data-fight-finish-entry');
  assert.doesNotMatch(x.root.innerHTML,/data-counteroffensive-use=/);
  assert.equal(x.session.getState().history.filter(e=>e.type==='fight.counteroffensive_used').length,1);
 }finally{x.screen.destroy()}
});

// Drive the real Charge controls rather than relying on preseeded engagement
// events. Both armies are recorded from the same p1 tabletop perspective.
for(const activePlayer of ['p1','p2']){
 test('optional Counteroffensive works after two recorded charges during '+activePlayer+' turn, preserving the chosen attack',()=>{
  const initial=state('charge',activePlayer);
  initial.commandPoints={p1:3,p2:3};
  initial.units.push({...initial.units[0],id:'fighter2',name:'fighter2',position:{x:21,y:21}});
  const chargers=activePlayer==='p1'?['fighter','fighter2']:['enemy','enemy2'];
  const defenders=activePlayer==='p1'?['enemy','enemy2']:['fighter','fighter2'];
  const reactingPlayer=activePlayer==='p1'?'p2':'p1';
  const c=setup('charge',initial);
  let charged;
  try{
   for(let i=0;i<2;i++){
    click(c,'data-map-unit-id',chargers[i]);click(c,'data-map-unit-id',defenders[i]);
    measured(c,defenders[i],5);click(c,'data-charge-success');
   }
   assert.equal(c.session.getState().history.filter(e=>e.type==='charge.outcome_recorded'&&e.payload.outcome==='successful').length,2);
   click(c,'data-charge-complete');
   charged=c.session.getState();
   assert.equal(charged.phase,'fight');
  }finally{c.screen.destroy()}
  const x=setup('fight',charged);
  try{
   assert.match(x.root.innerHTML,/Regular Fight/);
   assert.doesNotMatch(x.root.innerHTML,/data-counteroffensive-use=/);
   click(x,'data-map-unit-id',chargers[0]);click(x,'data-fight-map-target');click(x,'data-map-unit-id',defenders[0]);
   click(x,'data-fight-damage-plus');click(x,'data-fight-attack');
   assert.match(x.root.innerHTML,/Finish the active player/);
   assert.doesNotMatch(x.root.innerHTML,/data-counteroffensive-use=/);
   click(x,'data-fight-finish-entry');
   assert.match(x.root.innerHTML,/Counter-offensive available/);
   assert.deepEqual(x.session.getState().commandPoints,{p1:3,p2:3});
   // A DIFFERENT defending formation interrupts, not necessarily the target
   // of the previous attack. Choose the fighter, weapon, target and damage.
   click(x,'data-map-unit-id',defenders[1]);
   click(x,'data-fight-weapon-choice','blade');click(x,'data-map-unit-id',chargers[1]);
   click(x,'data-fight-damage-plus');
   assert.match(x.root.innerHTML,/Use for selected fighter/);
   assert.deepEqual(x.session.getState().commandPoints,{p1:3,p2:3});
   click(x,'data-counteroffensive-use',defenders[1]);
   assert.equal(x.session.getState().commandPoints[reactingPlayer],1);
   assert.equal(x.session.getState().commandPoints[activePlayer],3);
   assert.match(x.root.innerHTML,/Counteroffensive active/);
   assert.match(x.root.innerHTML,/data-fight-damage-value>1</);
   click(x,'data-fight-attack');
   const combat=x.session.getState();
   const attack=combat.history.filter(e=>e.type==='combat.attack_resolved').at(-1);
   assert.equal(attack.payload.attackerId,defenders[1]);
   assert.equal(attack.payload.targetId,chargers[1]);
   assert.equal(combat.units.find(u=>u.id===chargers[1]).wounds,19);
   assert.match(x.root.innerHTML,/Counter-offensive recorded/);
   click(x,'data-fight-finish-entry');
   assert.match(x.root.innerHTML,/Regular Fight/);
   assert.doesNotMatch(x.root.innerHTML,/data-counteroffensive-use=/);
   assert.equal(x.session.getState().history.filter(e=>e.type==='fight.counteroffensive_used').length,1);
  }finally{x.screen.destroy()}
 });
}
test('Regular Fight remains the default and never spends CP even with a Counteroffensive offer',()=>{
 const initial=engage(state('fight','p2'),['enemy']);
 initial.commandPoints={p1:3,p2:3};
 const x=setup('fight',initial);
 try{
  click(x,'data-map-unit-id','enemy');click(x,'data-fight-map-target');click(x,'data-map-unit-id','fighter');
  click(x,'data-fight-attack');click(x,'data-fight-finish-entry');
  assert.match(x.root.innerHTML,/Counter-offensive available/);
  click(x,'data-map-unit-id','fighter');click(x,'data-fight-weapon-choice','blade');click(x,'data-map-unit-id','enemy');
  click(x,'data-fight-attack');click(x,'data-fight-finish-entry');
  assert.deepEqual(x.session.getState().commandPoints,{p1:3,p2:3});
  assert.equal(x.session.getState().history.filter(e=>e.type==='fight.counteroffensive_used'||e.type==='fight.counteroffensive_declined').length,0);
  assert.equal(x.session.getState().history.filter(e=>e.type==='combat.attack_resolved').length,2);
 }finally{x.screen.destroy()}
});

test('Counteroffensive pending selection survives reload and keeps its reacting fighter selected',()=>{
 const initial=engage(state('fight','p2'),['enemy']);
 initial.commandPoints={p1:3,p2:3};
 const payload={phase:'fight',round:1,turn:1};
 initial.history.push({type:'fight.unit_activated',payload:{...payload,unitId:'enemy',playerId:'p2',actionType:'fight'}},{type:'combat.activation_finished',payload:{...payload,unitId:'enemy'}});
 const x=setup('fight',initial);
 let restored;
 try{
  click(x,'data-counteroffensive-use','fighter');
  restored=JSON.parse(JSON.stringify(x.session.getState()));
 }finally{x.screen.destroy()}
 const y=setup('fight',restored);
 try{
  assert.match(y.root.innerHTML,/<h1>FIG · fighter<\/h1>/);
  assert.match(y.root.innerHTML,/Counteroffensive active/);
  assert.equal(y.session.getState().commandPoints.p1,1);
 }finally{y.screen.destroy()}
});

test('15.12: Counteroffensive does not appear after an enemy fights during your own turn',()=>{
 const initial=engage(state('fight','p1'),['enemy']);
 initial.commandPoints={p1:3,p2:3};
 const x=setup('fight',initial);
 try{
  click(x,'data-map-unit-id','enemy');click(x,'data-fight-map-target');click(x,'data-map-unit-id','fighter');
  click(x,'data-fight-damage-plus');click(x,'data-fight-attack');click(x,'data-fight-finish-entry');
  assert.doesNotMatch(x.root.innerHTML,/data-counteroffensive-use=/);
  assert.equal(x.session.getState().commandPoints.p1,3);
 }finally{x.screen.destroy()}
});

test('quick Heroic Intervention selects mode and target on the map and records a successful charge without exact measurements',()=>{
 const initial={...state('charge','p2'),commandPoints:{p1:2,p2:2}};
 const x=setup('charge',initial);
 try{
  assert.match(x.root.innerHTML,/data-heroic-open>Heroic Intervention · End of Charge · You/);
  click(x,'data-heroic-open');
  assert.match(x.root.innerHTML,/data-heroic-quick/);
  assert.doesNotMatch(x.root.innerHTML,/data-heroic-nearest/);
  click(x,'data-heroic-quick-unit','fighter');
  click(x,'data-heroic-quick-mode','into-the-fray');
  assert.equal(x.root.node('[data-heroic-quick-success]').disabled,true);
  click(x,'data-map-unit-id','enemy');
  assert.equal(x.root.node('[data-heroic-quick-success]').disabled,false);
  click(x,'data-heroic-quick-success');
  const result=x.session.getState().history.find(e=>e.type==='fight.heroic_intervention_recorded').payload;
  assert.equal(result.unitId,'fighter');assert.deepEqual(result.targetIds,['enemy']);
  assert.equal(result.recordingMode,'tabletop-confirmed');assert.equal(result.modifiedChargeRoll,null);
  assert.equal(x.session.getState().commandPoints.p1,0);
  assert.equal(x.session.getState().phase,'charge');
  assert.match(x.root.innerHTML,/tabletop confirmed/);
  click(x,'data-charge-complete');assert.equal(x.session.getState().phase,'fight');
 }finally{x.screen.destroy()}
});
test('quick Heroic Intervention failure spends CP without creating a successful charge; detailed entry remains optional',()=>{
 const initial={...state('charge','p2'),commandPoints:{p1:2,p2:2}};
 const x=setup('charge',initial);
 try{
  click(x,'data-heroic-open');
  click(x,'data-heroic-quick-unit','fighter');click(x,'data-heroic-quick-mode','into-the-fray');
  click(x,'data-heroic-quick-fail');
  assert.equal(x.session.getState().commandPoints.p1,0);
  assert.equal(x.session.getState().history.find(e=>e.type==='fight.heroic_intervention_recorded').payload.outcome,'failed');
 }finally{x.screen.destroy()}
});

test('Heroic target priorities use mode-specific approximate ranges without hard excluding map overrides',()=>{
 const initial={...state('charge','p2'),commandPoints:{p1:2,p2:2}};
 initial.units.find(u=>u.id==='enemy2').position={x:35,y:20};
 const x=setup('charge',initial);
 try{
  click(x,'data-heroic-open');click(x,'data-heroic-quick-unit','fighter');
  assert.match(x.root.innerHTML,/data-heroic-fray-limit>6″ distance restriction/);
  click(x,'data-heroic-quick-mode','into-the-fray');
  const html=x.root.innerHTML;
  const other=html.indexOf('Other targets — confirm range');
  assert.ok(other>0);
  assert.ok(html.indexOf('data-heroic-quick-target="enemy"')<other);
  assert.ok(html.indexOf('data-heroic-quick-target="enemy2"')>other);
  click(x,'data-map-unit-id','enemy2');
  assert.match(x.root.innerHTML,/Selected · confirm range/);
  assert.equal(x.root.node('[data-heroic-quick-success]').disabled,false);
  click(x,'data-heroic-quick-success');
  const result=x.session.getState().history.find(e=>e.type==='fight.heroic_intervention_recorded').payload;
  assert.deepEqual(result.targetIds,['enemy2']);
  assert.deepEqual(result.measuredDistances,{});
 }finally{x.screen.destroy()}
});

test('opponent can record optional Leap to Defend after a successful active player charge',()=>{
  const x=setup('charge',{...state('charge','p1'),commandPoints:{p1:3,p2:3}});
  try{
    click(x,'data-map-unit-id','fighter');click(x,'data-map-unit-id','enemy');measured(x,'enemy',5);
    click(x,'data-charge-success');
    assert.match(x.root.innerHTML,/data-heroic-open>Heroic Intervention · End of Charge · Opponent/);
    click(x,'data-heroic-open');
    click(x,'data-heroic-quick-unit','enemy2');click(x,'data-heroic-quick-mode','leap-to-defend');
    click(x,'data-map-unit-id','fighter');
    assert.equal(x.root.node('[data-heroic-quick-success]').disabled,false);
    click(x,'data-heroic-quick-success');
    const next=x.session.getState();
    const result=next.history.find(e=>e.type==='fight.heroic_intervention_recorded').payload;
    assert.equal(result.playerId,'p2');assert.equal(result.mode,'leap-to-defend');
    assert.equal(result.unitId,'enemy2');assert.deepEqual(result.targetIds,['fighter']);
    assert.deepEqual(next.commandPoints,{p1:3,p2:2});
    assert.doesNotMatch(x.root.innerHTML,/data-heroic-open|data-heroic-quick/);
    click(x,'data-charge-complete');assert.equal(x.session.getState().phase,'fight');
  }finally{x.screen.destroy();}
});
