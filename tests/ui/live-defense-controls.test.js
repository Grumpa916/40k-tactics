import test from 'node:test';
import assert from 'node:assert/strict';
import {custodesReminderState} from '../helpers/custodes-reminder-state.js';
import {renderLiveDefenseControls,liveDefenseCommand} from '../../src/ui/live-defense-controls.js';
import {recordGuardiansStratagemUse} from '../../src/engine/guardians-stratagem-transitions.js';
import {getActiveGuardiansEffects} from '../../src/rules/stratagem-use-state.js';
import {createFightScreen} from '../../src/ui/fight-screen.js';
import {createGameSession} from '../../src/application/game-session.js';
import {clearCommandHandlers} from '../../src/engine/command-engine.js';
import {registerCoreCommandHandlers} from '../../src/engine/register-core-commands.js';
import {fakeDom} from '../helpers/combat-dom.js';
const context=(phase,targetId='sentinel')=>({phase,attackerId:'marine',targetId,viewingPlayerId:'p1'});
const event=(state,type,extra)=>({type,payload:{phase:state.phase,round:state.battle.round,turn:state.turn,...extra}});
const apply=(s,c,id='in-auramite-clad')=>recordGuardiansStratagemUse(s,liveDefenseCommand(s,c,id).payload);
test('both Fight turns offer defense before enemy activation is recorded; confirmed action is target-scoped',()=>{
 for(const activePlayer of ['p1','p2']){
  const s=custodesReminderState({phase:'fight',activePlayer});
  const c=context('fight'),before=JSON.stringify(s);
  assert.match(renderLiveDefenseControls(s,c),/data-live-defense-use="in-auramite-clad"/);
  const next=apply(s,c);assert.equal(next.commandPoints.p1,2);
  assert.match(renderLiveDefenseControls(next,c),/In Auramite Clad active/);
  assert.doesNotMatch(renderLiveDefenseControls(next,c),/data-live-defense-use/);
  assert.equal(JSON.stringify(s),before);
  assert.throws(()=>apply(next,c));
  next.history.push(event(next,'combat.activation_finished',{unitId:'marine'}));
  assert.equal(renderLiveDefenseControls(next,c),'');
 }
});
test('Shooting requires activation, then quick defense works without choosing a weapon; late attacks and illegal targets excluded',()=>{
 const s=custodesReminderState(),c=context('shooting');
 s.history=s.history.filter(e=>e.type!=='shooting.unit_activated');
 assert.equal(renderLiveDefenseControls(s,c),'');
 s.history.push(event(s,'shooting.unit_activated',{unitId:'marine',actionType:'shoot'}));
 assert.match(renderLiveDefenseControls(s,c),/Spend 1 CP/);
 for(const id of ['wardens','prosecutors','marine'])assert.equal(renderLiveDefenseControls(s,context('shooting',id)),'');
 const noCp={...s,commandPoints:{...s.commandPoints,p1:0}};
 assert.equal(renderLiveDefenseControls(noCp,c),'');
 const shocked={...s,units:s.units.map(u=>u.id==='sentinel'?{...u,battleShocked:true}:u)};
 assert.equal(renderLiveDefenseControls(shocked,c),'');
 s.history.push(event(s,'combat.attack_resolved',{attackerId:'marine',targetId:'sentinel',recordingMode:'combined'}));
 assert.equal(renderLiveDefenseControls(s,c),'');assert.throws(()=>apply(s,c));
});
test('Vigil Unending uses the same declared target window with existing phase and unit limits',()=>{
 const s=custodesReminderState({phase:'fight',activePlayer:'p1'});
 s.armyRosters.p1.detachment=undefined;
 s.armyRosters.p1.detachments=["Emperor's Chosen","Lions of the Emperor"];
 const c=context('fight','allarus');
 assert.match(renderLiveDefenseControls(s,c),/Spend 2 CP · Vigil Unending/);
 const next=apply(s,c,'vigil-unending');assert.equal(next.commandPoints.p1,1);
 assert.throws(()=>apply(next,c));
 assert.equal(getActiveGuardiansEffects(next,'allarus')[0].stratagemId,'vigil-unending');
 assert.match(renderLiveDefenseControls(next,c),/Vigil Unending active/);
 assert.doesNotMatch(renderLiveDefenseControls(next,c),/data-live-defense-use/);
});
test('actual Fight panel exposes defense before recording damage in own Fight turn and supports undo',()=>{
 clearCommandHandlers();registerCoreCommandHandlers();
 const s=custodesReminderState({phase:'fight',activePlayer:'p1'});
 const session=createGameSession(s),root=fakeDom(),screen=createFightScreen(root,{session,perspectivePlayerId:'p1'});
 try{
  root.click('[data-select-phase-unit]','marine');root.click('[data-fight-map-target]');root.click('[data-map-unit-id]','sentinel');
  assert.match(root.innerHTML,/data-live-defense-use="in-auramite-clad"/);
  assert.ok(root.innerHTML.indexOf('data-live-defense-window')<root.innerHTML.indexOf('class="combat-workspace__scroll"'));
  assert.equal(session.getState().history.some(e=>e.type==='fight.unit_activated'),false);
  root.click('[data-live-defense-use]','in-auramite-clad');
  assert.equal(session.getState().commandPoints.p1,2);
  assert.match(root.innerHTML,/In Auramite Clad active/);
  assert.equal(session.undoLastAction(),true);assert.equal(session.getState().commandPoints.p1,3);
  assert.match(root.innerHTML,/data-live-defense-use="in-auramite-clad"/);
 }finally{screen.destroy()}
});
