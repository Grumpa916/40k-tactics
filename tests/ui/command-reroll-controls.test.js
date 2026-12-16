import test from 'node:test';
import {getGameToolsUndoOptions} from '../../src/ui/game-tools-undo.js';
import assert from 'node:assert/strict';
import {renderCommandRerollControl,renderCombatHazardRerollControl,commandRerollAttackTypes,bindCommandRerollControls,commandRerollControlCommand} from '../../src/ui/command-reroll-controls.js';
import {recordCommandReroll} from '../../src/engine/command-reroll-transitions.js';
const state={battle:{status:'active',round:1,activePlayerId:'p2'},activePlayer:'p2',phase:'shooting',turn:2,players:[{id:'p1'},{id:'p2'}],units:[{id:'a',name:'Telemon',ownerId:'p1',status:'deployed'},{id:'b',name:'Galatus',ownerId:'p1',status:'deployed'}],history:[],commandPoints:{p1:2,p2:2}};
test('defender control records save roll and shows army-wide lock and makes Undo available centrally',()=>{
 const html=renderCommandRerollControl(state,{unitId:'a',rollTypes:['save'],label:'Defender'});
 assert.match(html,/Command Re-roll · 1 CP · Defender/);
 assert.match(html,/data-command-reroll-direct="save"/);
 assert.doesNotMatch(html,/<select|data-command-reroll-confirm|<details/);
 const next=recordCommandReroll(state,{unitId:'a',rollType:'save',timingConfirmed:true,legalRollConfirmed:true,notRerolledConfirmed:true});
 assert.match(renderCommandRerollControl(next,{unitId:'b',rollTypes:['save']}),/Already used/);
 assert.doesNotMatch(renderCommandRerollControl(next,{unitId:'a',rollTypes:['save']}),/data-command-reroll-undo/);
 assert.ok(getGameToolsUndoOptions({getState:()=>next}).some(o=>o.id==='reroll'));
});

test('only rolled characteristics offer re-rolls; Torrent has no hit roll',()=>{
  assert.deepEqual(commandRerollAttackTypes({characteristics:{attacks:4,damage:'2'}}),['hit','wound']);
  assert.deepEqual(commandRerollAttackTypes({characteristics:{attacks:'D6+2',damage:'D3',torrent:true,hazardous:true}}),['wound','damage','attacks','hazard']);
  assert.deepEqual(commandRerollAttackTypes({characteristics:{attacks:1,damage:2},keywords:['Hazardous']}),['hit','wound','hazard']);
});
test('Fight use control retains physical confirmation, charges defender once and can undo',()=>{
  let current={...structuredClone(state),phase:'fight'}, confirmed=false, error='';
  const root={getAttribute:()=> 'a',querySelector:selector=>selector==='[data-command-reroll-confirm]'?{checked:confirmed}:{value:'save'}};
  let undo=false, handler;
  const button={closest:()=>root,hasAttribute:attr=>undo&&attr==='data-command-reroll-undo',addEventListener:(_event,fn)=>{handler=fn;}};
  const event={target:{closest:()=>button}};
  bindCommandRerollControls({querySelectorAll:()=>[button]}, {dispatch:cmd=>{
    if(undo) throw Error('undo checked separately');
    current=recordCommandReroll(current,cmd.payload);
  }}, message=>{error=message;});
  handler(event);
  assert.match(error,/Confirm/);
  assert.equal(current.commandPoints.p1,2);
  confirmed=true;
  handler(event);
  assert.equal(current.commandPoints.p1,1);
  assert.equal(current.commandPoints.p2,2);
  assert.deepEqual(current.units,state.units);
  assert.equal(current.history.at(-1).payload.rollType,'save');
  assert.deepEqual(getGameToolsUndoOptions({getState:()=>current}).find(o=>o.id==='reroll').command.payload,{unitId:'a'});
});

test('Movement hazard control explicitly identifies Desperate Escape timing and context',()=>{
 const moving={...state,phase:'movement',activePlayer:'p1'};
 const html=renderCommandRerollControl(moving,{unitId:'a',rollTypes:['hazard'],hazardContext:'desperate-escape'});
 assert.match(html,/data-hazard-context="desperate-escape"/);
 assert.match(html,/before moving/);
 assert.match(html,/value="hazard"/);
 const root={hasAttribute:key=>key==='data-hazard-context',getAttribute:key=>key==='data-unit-id'?'a':'desperate-escape',querySelector:key=>key==='[data-command-reroll-confirm]'?{checked:true}:{value:'hazard'}};
 const button={closest:()=>root,hasAttribute:()=>false};
 assert.equal(commandRerollControlCommand({target:{closest:()=>button}}).payload.hazardContext,'desperate-escape');
});

test('Charge Command Re-roll is one checkbox, immediately records both dice and preserves CP/phase locks',()=>{
  const initial={...structuredClone(state),phase:'charge',activePlayer:'p1',battle:{...state.battle,activePlayerId:'p1'}};
  let current=initial,error='';
  const html=renderCommandRerollControl(current,{unitId:'a',rollTypes:['charge']});
  assert.match(html,/<input type="checkbox" data-command-reroll-charge data-command-reroll-use>/);
  assert.doesNotMatch(html,/<select|data-command-reroll-confirm|<details|Spend 1 CP/);
  const root={getAttribute:()=> 'a'};
  let handler;
  const checkbox={checked:false,disabled:false,hasAttribute:key=>key==='data-command-reroll-charge',closest:()=>root,addEventListener:(_name,fn)=>{handler=fn;}};
  bindCommandRerollControls({querySelectorAll:()=>[checkbox]}, {dispatch:cmd=>{current=recordCommandReroll(current,cmd.payload);}}, message=>{error=message;});
  handler({target:{closest:()=>checkbox}});
  assert.equal(current.commandPoints.p1,2);
  checkbox.checked=true;
  handler({target:{closest:()=>checkbox}});
  assert.equal(error,'');
  assert.deepEqual(current.commandPoints,{p1:1,p2:2});
  assert.equal(current.history.at(-1).payload.rollType,'charge');
  assert.equal(current.history.filter(event=>event.type==='core.command_reroll_used').length,1);
  assert.match(renderCommandRerollControl(current,{unitId:'a',rollTypes:['charge']}),/data-command-reroll-use checked disabled/);
  assert.match(renderCommandRerollControl(current,{unitId:'b',rollTypes:['charge']}),/Already used/);
  assert.ok(getGameToolsUndoOptions({getState:()=>current}).some(option=>option.id==='reroll'));
  checkbox.disabled=true;
  handler({target:{closest:()=>checkbox}});
  assert.equal(current.commandPoints.p1,1);
});


test('one-tap Shooting buttons record each army independently, retain eligibility and never guess the shooter die',()=>{
  const source={...state,units:[...state.units,{id:'c',name:'Carnifex',ownerId:'p2',status:'deployed'}],
    history:[{type:'shooting.unit_activated',payload:{unitId:'c',round:1,turn:2,phase:'shooting',actionType:'shoot'}}]};
  let current=structuredClone(source),error='';
  const renderShooter=()=>renderCommandRerollControl(current,{unitId:'c',rollTypes:['hit','wound','damage','attacks'],label:'Shooter'});
  const renderDefender=()=>renderCommandRerollControl(current,{unitId:'a',rollTypes:['save'],label:'Defender'});
  for(const html of [renderShooter(),renderDefender()]) {
    assert.equal((html.match(/data-command-reroll-use/g)??[]).length,1);
    assert.doesNotMatch(html,/<select|<details|data-command-reroll-confirm|type="checkbox"/);
    assert.doesNotMatch(html,/disabled/);
  }
  const click=(unitId,rollType,disabled=false)=>{
    const root={getAttribute:key=>key==='data-unit-id'?unitId:null};
    const button={disabled,closest:()=>root,getAttribute:key=>key==='data-command-reroll-direct'?rollType:null};
    const event={target:{closest:()=>button}};
    const command=commandRerollControlCommand(event);
    if(command)try{current=recordCommandReroll(current,command.payload);}catch(e){error=e.message;}
    return command;
  };
  click('c','shooting-attack');
  assert.deepEqual(current.commandPoints,{p1:2,p2:1});
  assert.equal(current.history.at(-1).payload.rollType,'shooting-attack');
  assert.match(renderShooter(),/disabled/);
  assert.match(renderShooter(),/Command Re-roll used/);
  assert.doesNotMatch(renderDefender(),/disabled/);
  click('a','save');
  assert.deepEqual(current.commandPoints,{p1:1,p2:1});
  assert.equal(current.history.at(-1).payload.rollType,'save');
  assert.match(renderDefender(),/disabled/);
  assert.equal(click('a','save',true),null);
  click('a','save');
  assert.match(error,/Already used/);
  assert.deepEqual(current.commandPoints,{p1:1,p2:1});
  assert.deepEqual(current.units,source.units);
  assert.ok(getGameToolsUndoOptions({getState:()=>current}).some(o=>o.id==='reroll'));
  const shocked={...source,units:source.units.map(u=>u.id==='a'?{...u,battleShocked:true}:u)};
  assert.match(renderCommandRerollControl(shocked,{unitId:'a',rollTypes:['save']}),/disabled.*Battle-shocked/);
  assert.match(renderCommandRerollControl({...source,commandPoints:{p1:0,p2:2}},{unitId:'a',rollTypes:['save']}),/disabled.*Not enough CP/);
});

test('Hazardous Shooting control is a direct action only in the existing post-attack window',()=>{
  const shooting={...state,units:[...state.units,{id:'c',name:'Carnifex',ownerId:'p2',status:'deployed'}]};
  assert.equal(renderCombatHazardRerollControl(shooting,'c'),'');
  const ready={...shooting,history:[{type:'combat.attack_resolved',payload:{attackerId:'c',phase:'shooting',round:1,turn:2,hazardousWeapon:true}}]};
  const html=renderCombatHazardRerollControl(ready,'c');
  assert.match(html,/data-command-reroll-direct="hazard"/);
  assert.match(html,/After all attacks/);
  assert.doesNotMatch(html,/<select|data-command-reroll-confirm/);
  const root={getAttribute:()=> 'c'};
  const button={closest:()=>root,getAttribute:()=> 'hazard'};
  const command=commandRerollControlCommand({target:{closest:()=>button}});
  assert.equal(command.payload.hazardWindowConfirmed,true);
  assert.equal(recordCommandReroll(ready,command.payload).commandPoints.p2,1);
});
