import test from 'node:test';
import {getGameToolsUndoOptions} from '../../src/ui/game-tools-undo.js';
import assert from 'node:assert/strict';
import {renderCommandRerollControl,commandRerollAttackTypes,bindCommandRerollControls,commandRerollControlCommand} from '../../src/ui/command-reroll-controls.js';
import {recordCommandReroll} from '../../src/engine/command-reroll-transitions.js';
const state={battle:{status:'active',round:1,activePlayerId:'p2'},activePlayer:'p2',phase:'shooting',turn:2,players:[{id:'p1'},{id:'p2'}],units:[{id:'a',name:'Telemon',ownerId:'p1',status:'deployed'},{id:'b',name:'Galatus',ownerId:'p1',status:'deployed'}],history:[],commandPoints:{p1:2,p2:2}};
test('defender control records save roll and shows army-wide lock and makes Undo available centrally',()=>{
 const html=renderCommandRerollControl(state,{unitId:'a',rollTypes:['save'],label:'Defender'});
 assert.match(html,/Command Re-roll · 1 CP · Defender/);
 assert.match(html,/value="save"/);
 assert.match(html,/data-command-reroll-confirm/);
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
test('use control requires physical confirmation, charges defender once and can undo',()=>{
  let current=structuredClone(state), confirmed=false, error='';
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
