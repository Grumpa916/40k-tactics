import test from 'node:test';
import assert from 'node:assert/strict';
import { createMovementScreen } from '../../src/ui/movement-screen.js';

test('selecting a unit on the opponent turn keeps the opponent roster visible', () => {
  const state = {
    battle:{status:'active',round:1,activePlayerId:'p2'},
    activePlayer:'p2',turn:1,phase:'movement',history:[],objectives:[],
    players:[{id:'p1',name:'You'},{id:'p2',name:'Opponent'}],
    units:[
      {id:'mine',ownerId:'p1',name:'Friendly',status:'deployed'},
      {id:'enemy',ownerId:'p2',name:'Eradicators',status:'deployed'}
    ]
  };
  const listeners={};
  const root={innerHTML:'',replaceChildren(){this.innerHTML='';},querySelector(){return null;},
    querySelectorAll(){return [];},addEventListener(type,fn,capture){if(!capture)listeners[type]=fn;},removeEventListener(){}};
  const session={getState:()=>state,subscribe:()=>()=>{},dispatch(){}};
  const screen=createMovementScreen(root,{session,perspectivePlayerId:'p1'});
  const tap=(selector,element)=>listeners.click({target:{closest:key=>key===selector?element:null}});
  try {
    tap('[data-movement-roster-view]',{getAttribute:()=> 'mine'});
    assert.match(root.innerHTML,/data-movement-roster-view="mine" aria-pressed="true"/);
    tap('[data-move-roster-unit]',{getAttribute:()=> 'enemy'});
    assert.match(root.innerHTML,/data-movement-roster-view="opponent" aria-pressed="true"/);
    assert.match(root.innerHTML,/data-move-roster-unit="enemy"/);
  } finally { screen.destroy(); }
});
