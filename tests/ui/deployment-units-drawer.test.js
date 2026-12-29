import test from 'node:test';
import assert from 'node:assert/strict';
import { createGameState } from '../../src/state/game-state.js';
import { createGameSession } from '../../src/application/game-session.js';
import { createDeployBeginScreen } from '../../src/ui/deploy-begin-screen.js';
import { createDeploymentScreen } from '../../src/ui/deployment-screen.js';
import { createPrototypeWorkspace } from '../../src/ui/prototype-workspace.js';

function fixture() {
  return createGameSession(createGameState({
    phase:'deployment', activePlayer:'p1',
    battle:{id:'battle',status:'deployment',round:0},
    preparation:{mode:'combined',step:'deployment',formations:{a:{kind:'field'},b:{kind:'field'}}},
    players:[{id:'p1',name:'You'},{id:'p2',name:'Opponent'}],
    units:[
      {id:'a',name:'Prosecutors',ownerId:'p1',status:'deployed',position:{x:5,y:5}},
      {id:'b',name:'Terminators',ownerId:'p2',status:'deployed',position:{x:40,y:30}}
    ],
    battlefieldMap:{actualDeployment:{a:{x:5,y:5},b:{x:40,y:30}}}
  }));
}

function fakeRoot() {
  const listeners={};
  return {
    innerHTML:'',listeners,replaceChildren(){this.innerHTML='';},
    querySelector(){return null;},querySelectorAll(){return [];},
    addEventListener(type,fn){listeners[type]=fn;},removeEventListener(type){delete listeners[type];}
  };
}

function click(root,selector,element={}) {
  root.listeners.click({target:{closest:query=>query===selector?element:null}});
}

test('Deploy & Begin keeps a collapsible two-army roster beside the map and retains selection',()=>{
  const root=fakeRoot(),screen=createDeployBeginScreen(root,{session:fixture(),perspectivePlayerId:'p1'});
  try {
    assert.match(root.innerHTML,/data-deploy-units-open="false"/);
    assert.match(root.innerHTML,/id="deployment-units"[^>]*hidden/);
    assert.match(root.innerHTML,/data-phase-army-list="mine"/);
    assert.match(root.innerHTML,/data-phase-army-list="opponent" hidden/);
    assert.match(root.innerHTML,/data-select-phase-unit="a"/);
    assert.match(root.innerHTML,/data-select-phase-unit="b"/);
    click(root,'[data-deploy-units-toggle]');
    assert.match(root.innerHTML,/data-deploy-units-open="true"/);
    assert.doesNotMatch(root.innerHTML,/id="deployment-units"[^>]*hidden/);
    click(root,'[data-phase-army-view]',{getAttribute:()=> 'opponent'});
    click(root,'[data-select-phase-unit]',{value:'b'});
    assert.match(root.innerHTML,/data-deploy-units-open="true"/);
    assert.match(root.innerHTML,/data-select-phase-unit="b" value="b" aria-pressed="true"/);
    click(root,'[data-deploy-units-toggle]');
    assert.match(root.innerHTML,/data-deploy-units-open="false"/);
  }finally{screen.destroy();}
});

test('combined deployment map gives its Units button an accessible expanded state',()=>{
  const root=fakeRoot(),session=fixture();
  const closed=createDeploymentScreen(root,{session,mapOnly:true,showUnitToggle:true});
  assert.match(root.innerHTML,/<button type="button" data-deploy-units-toggle aria-controls="deployment-units" aria-expanded="false">Units<\/button>/);
  closed.destroy();
  const open=createDeploymentScreen(root,{session,mapOnly:true,showUnitToggle:true,unitsOpen:true});
  assert.match(root.innerHTML,/data-deploy-units-toggle aria-controls="deployment-units" aria-expanded="true"/);
  open.destroy();
});

test('deployment roster selection does not open the later live phase controls',()=>{
  const attrs={},listeners={};let phase='deployment',combat=false;
  const shell={setAttribute(key,value){attrs[key]=value;}};
  const root={
    querySelector(selector){
      if(selector==='.battle-shell')return shell;
      if(selector==='.shoot-screen--tabletop, .combat-workspace')return combat?{}:null;
      return null;
    },
    querySelectorAll(){return [];},
    addEventListener(type,fn){listeners[type]=fn;},removeEventListener(type){delete listeners[type];}
  };
  const workspace=createPrototypeWorkspace(root,{session:{getState:()=>({phase,activePlayer:'p1',players:[{id:'p1'},{id:'p2'}]})}});
  try {
    workspace.refresh();
    listeners.click({target:{closest:selector=>selector.includes('[data-select-phase-unit]')?{}:null}});
    phase='shooting';combat=true;workspace.refresh();
    assert.equal(attrs['data-controls-collapsed'],'true');
  }finally{workspace.destroy();}
});
