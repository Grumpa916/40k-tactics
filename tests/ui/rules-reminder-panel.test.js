import test from 'node:test';
import assert from 'node:assert/strict';
import { custodesReminderState } from '../helpers/custodes-reminder-state.js';
import { fakeDom } from '../helpers/combat-dom.js';
import { createGameSession } from '../../src/application/game-session.js';
import { clearCommandHandlers } from '../../src/engine/command-engine.js';
import { registerCoreCommandHandlers } from '../../src/engine/register-core-commands.js';
import { createShootingScreen } from '../../src/ui/shooting-screen.js';
import { createCommandScreen } from '../../src/ui/command-screen.js';
import { createFightTabletopScreen } from '../../src/ui/fight-tabletop-screen.js';
import { renderTargetDefenseReminders, renderRulesReminderDialog, renderUnitRulesReminders, renderContextualUnitPrompts, createRulesReminderController } from '../../src/ui/rules-reminder-panel.js';
import { ADEPTUS_CUSTODES_DATASHEET_DETAILS as sheets } from '../../src/data/adeptus-custodes-datasheet-details.js';
import { setUnitBattleNote, recordRulesReminderUse } from '../../src/engine/rules-reminder-transitions.js';

test('Aquila Commander is the first Command reminder when its CP decision is available',()=>{
  const state=custodesReminderState({phase:'command',activePlayer:'p1'});
  state.battle.firstPlayerId='p1';
  const html=renderUnitRulesReminders(state,{perspectivePlayerId:'p1'});
  assert.ok(html.indexOf('Aquila Commander') < html.indexOf('Ka’tah readiness'));
});

test('Command shows a recordable Aquila gain only for an eligible Warlord and does not grant CP on render',()=>{
  clearCommandHandlers();registerCoreCommandHandlers();
  const state=custodesReminderState({phase:'command',activePlayer:'p1'});
  state.battle.firstPlayerId='p1';
  const session=createGameSession(state);
  const listeners=new Map();
  const root={innerHTML:'',replaceChildren(){},contains(){return true;},addEventListener(name,fn){listeners.set(name,fn);},removeEventListener(name){listeners.delete(name);},
    querySelector(){return null;},querySelectorAll(){return [];}};
  const screen=createCommandScreen(root,{session,perspectivePlayerId:'p1',layoutMode:'classic'});
  assert.match(root.innerHTML,/data-aquila-gain="trajann"/);
  assert.equal(session.getState().commandPoints.p1,3);
  const button={hasAttribute(name){return name==='data-aquila-gain';},
    getAttribute(name){return {'data-aquila-gain':'trajann','data-aquila-player':'p1'}[name]??null;}};
  listeners.get('click')({target:{closest(){return button;}}});
  assert.equal(session.getState().commandPoints.p1,4);
  assert.doesNotMatch(root.innerHTML,/data-aquila-gain/);
  screen.destroy();
  const marines=custodesReminderState({phase:'command',activePlayer:'p2'});
  marines.battle.firstPlayerId='p2';
  const opponentFirst=createCommandScreen(root,{session:{getState:()=>marines,subscribe:()=>()=>{}},
    perspectivePlayerId:'p1',layoutMode:'classic'});
  assert.match(root.innerHTML,/data-aquila-player="p1"/,'Aquila is due even when the opponent plays first');
  opponentFirst.destroy();
  marines.armyRosters.p1.faction='Space Marines';
  const other=createCommandScreen(root,{session:{getState:()=>marines,subscribe:()=>()=>{}},
    perspectivePlayerId:'p2',layoutMode:'classic'});
  assert.doesNotMatch(root.innerHTML,/aquila-reminder|data-aquila-gain/);
  other.destroy();
});

test('an opponent shooter selecting Wardens displays their incoming AP reminder after target tile selection',async()=>{
  clearCommandHandlers();registerCoreCommandHandlers();
  const session=createGameSession(custodesReminderState()),root=fakeDom();
  const gameData={weapons:[{id:'bolter',name:'Bolter',type:'ranged',characteristics:{range:24,attacks:2,skill:3,strength:8,ap:-2,damage:2}}]};
  const screen=createShootingScreen(root,{session,gameData,perspectivePlayerId:'p1'});
  root.click('[data-select-phase-unit]','marine');root.click('[data-choice-shoot]');root.click('[data-shoot-target-choice]','wardens');
  await new Promise(resolve=>setTimeout(()=>setTimeout(resolve,0),0));
  assert.match(root.innerHTML,/Target defenses · wardens/);assert.match(root.innerHTML,/AP −2 becomes AP −1/);
  root.click('[data-shoot-target-choice]','telemon');await new Promise(resolve=>setTimeout(()=>setTimeout(resolve,0),0));assert.match(root.innerHTML,/Target defenses · telemon/);assert.match(root.innerHTML,/Reduce incoming ranged Damage by 1/);
  assert.doesNotMatch(root.innerHTML,/Target defenses · wardens/);
  screen.destroy();
});

test('personal notes are escaped and appear beside the selected target and in the editor',()=>{
  const state=setUnitBattleNote(custodesReminderState(),{playerId:'p1',unitId:'wardens',note:'<img src=x onerror=alert(1)> & remember'});
  const target=renderTargetDefenseReminders(state,{targetUnitId:'wardens'});
  assert.match(target,/&lt;img/);assert.doesNotMatch(target,/<img/);
  assert.match(renderRulesReminderDialog(state,{playerId:'p1',unitId:'wardens'}),/Save unit notes/);
  assert.match(renderUnitRulesReminders(state,{perspectivePlayerId:'p1',selectedUnitId:'wardens'}),/My notes/);
});

test('limited resources show used state without carrying the expired buff into later phases',()=>{
  let state=recordRulesReminderUse(custodesReminderState(),{playerId:'p1',unitId:'trajann',ruleId:'moment-shackle',choice:'save'});
  state.phase='fight';state.history.push({type:'turn.phase_changed',payload:{phase:'fight'}});
  const html=renderRulesReminderDialog(state,{playerId:'p1',unitId:'trajann'});
  assert.match(html,/This limited ability has already been used/);
  assert.doesNotMatch(renderTargetDefenseReminders(state,{targetUnitId:'wardens',allocationTargetId:'trajann'}),/Moment Shackle active/);
});

test('changing note units preserves separate unsaved drafts and controller teardown removes listeners',()=>{
  const state=custodesReminderState(),events=new Map();let html='',field=null;
  const host={get innerHTML(){return html;},set innerHTML(value){html=value;field=value?{value:value.match(/<textarea[^>]*>([\s\S]*?)<\/textarea>/)?.[1]??''}:null;}};
  const root={querySelector(selector){return selector==='[data-rules-reminder-host]'?host:selector==='[data-unit-rules-note]'?field:null;},querySelectorAll(){return [];},addEventListener(name,fn){events.set(name,fn);},removeEventListener(name){events.delete(name);}};
  const controller=createRulesReminderController(root,{session:{getState:()=>state},perspectivePlayerId:'p1'});
  events.get('click')({target:{closest:s=>s==='[data-toggle-rules-reminders]'?{}:null},preventDefault(){}});
  field.value='draft for Wardens';events.get('change')({target:{hasAttribute:()=>true,value:'sentinel'}});
  assert.equal(field.value,'');field.value='draft for Sentinels';
  events.get('change')({target:{hasAttribute:()=>true,value:'wardens'}});
  assert.equal(field.value,'draft for Wardens');controller.destroy();assert.equal(events.size,0);
});

test('opponent Fight target selection also displays the Warden defensive reminder',()=>{
  clearCommandHandlers();registerCoreCommandHandlers();
  const state=custodesReminderState({phase:'fight'});state.units.find(unit=>unit.id==='marine').profile.weaponIds=['sword'];
  state.history.push({type:'charge.outcome_recorded',payload:{unitId:'marine',targetIds:['wardens'],outcome:'successful',round:1,turn:1}});
  const session=createGameSession(state),root=fakeDom();
  const screen=createFightTabletopScreen(root,{session,perspectivePlayerId:'p1',gameData:{weapons:[{id:'sword',name:'Sword',type:'melee',characteristics:{attacks:2,skill:3,strength:8,ap:-2,damage:2}}]}});
  root.click('[data-select-phase-unit]','marine');root.change('[data-fight-target]','wardens');
  // Fight renders the selected attack's defense beside its model profile.
  const inline=root.innerHTML.match(/<ul[^>]*aria-label="Target defense reminders for wardens"[^>]*>([\s\S]*?)<\/ul>/)?.[1];
  assert.ok(inline,'Warden defense remains visible in the attack reference');
  assert.match(inline,/Living Fortress/);
  assert.match(inline,/AP -2 → -1/);
  assert.doesNotMatch(root.innerHTML,/Target defenses · wardens/,'omit the redundant separate card when no unique entries remain');
  assert.ok(root.innerHTML.indexOf('data-fight-target') < root.innerHTML.indexOf('data-fight-weapon-choice'), 'target precedes weapon');
  assert.doesNotMatch(root.innerHTML,/data-fight-engagement-advisory/);
  root.change('[data-fight-target]','telemon');
  assert.doesNotMatch(root.innerHTML,/data-fight-engagement-advisory|Check Engagement Range/);
  assert.doesNotMatch(root.innerHTML,/Confirm Engagement/);
  assert.ok(root.querySelector('[data-fight-target]'),'unrecorded engagement does not block target selection');
  assert.ok(root.querySelector('[data-fight-attack]'),'combat recording remains available');
  screen.destroy();
});

test('a tracked reminder use and its CP transaction can be undone together',()=>{
  clearCommandHandlers();registerCoreCommandHandlers();const session=createGameSession(custodesReminderState({phase:'command'}));
  session.dispatch({type:'rules.record_reminder_use',payload:{playerId:'p1',unitId:'trajann',ruleId:'aquila-commander'}});
  assert.equal(session.getState().commandPoints.p1,4);assert.equal(session.getLastCorrection().label,'rule reminder use');
  assert.equal(session.undoLastAction(),true);assert.equal(session.getState().commandPoints.p1,3);assert.equal(session.getState().history.length,0);
});

test('live conditional cards appear only at recorded attack and selection windows',()=>{
  const state=custodesReminderState({phase:'shooting',activePlayer:'p1'});
  const add=(id,sheet,ownerId='p1')=>{
    state.armyRosters[ownerId].units.push({id:'r-'+id,name:id,modelCount:1,datasheet:structuredClone(sheets['adeptus-custodes:'+sheet])});
    state.units.push({id,name:id,ownerId,status:'deployed',position:{x:20,y:20},metadata:{rosterUnitId:'r-'+id}});
  };
  add('tank','caladius-annihilator-grav-tank');
  add('enemy-tank','caladius-annihilator-grav-tank','p2');
  assert.equal(renderContextualUnitPrompts(state,{playerId:'p1',window:'before-attack',unitId:'tank'}),'');
  assert.match(renderContextualUnitPrompts(state,{playerId:'p1',window:'before-attack',unitId:'tank',targetId:'enemy-tank'}),/Advanced Firepower/);
  assert.doesNotMatch(renderUnitRulesReminders(state,{perspectivePlayerId:'p1',selectedUnitId:'tank',livePanel:true}),/Advanced Firepower/);
  add('witch','witchseeker-squad');
  const history=(type,payload)=>state.history.push({type,payload:{round:state.battle.round,turn:state.turn,phase:'shooting',...payload}});
  history('combat.attack_resolved',{attackerId:'witch',targetId:'marine',actualDamage:0});
  assert.equal(renderContextualUnitPrompts(state,{playerId:'p1',window:'after-shooting',unitId:'witch'}),'');
  history('combat.activation_finished',{unitId:'witch'});
  assert.match(renderContextualUnitPrompts(state,{playerId:'p1',window:'after-shooting',unitId:'witch'}),/Sanctified Flames/);
});
