import test from 'node:test';
import assert from 'node:assert/strict';
import {renderCommandRerollControl} from '../../src/ui/command-reroll-controls.js';
import {recordCommandReroll} from '../../src/engine/command-reroll-transitions.js';
const state={battle:{status:'active',round:1,activePlayerId:'p2'},activePlayer:'p2',phase:'shooting',turn:2,players:[{id:'p1'},{id:'p2'}],units:[{id:'a',name:'Telemon',ownerId:'p1',status:'deployed'},{id:'b',name:'Galatus',ownerId:'p1',status:'deployed'}],history:[],commandPoints:{p1:2,p2:2}};
test('defender control records save roll and shows army-wide lock and immediate undo',()=>{
 const html=renderCommandRerollControl(state,{unitId:'a',rollTypes:['save'],label:'Defender'});
 assert.match(html,/Command Re-roll · 1 CP · Defender/);
 assert.match(html,/value="save"/);
 assert.match(html,/data-command-reroll-confirm/);
 const next=recordCommandReroll(state,{unitId:'a',rollType:'save',timingConfirmed:true,legalRollConfirmed:true,notRerolledConfirmed:true});
 assert.match(renderCommandRerollControl(next,{unitId:'b',rollTypes:['save']}),/Already used/);
 assert.match(renderCommandRerollControl(next,{unitId:'a',rollTypes:['save']}),/Undo Command Re-roll/);
});
