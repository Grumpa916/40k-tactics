import test from 'node:test';
import assert from 'node:assert/strict';
import {movementThreats,renderThreatList} from '../../src/ui/movement-threats.js';

test('enemy reach uses equipped profiles, excludes reserves and keeps passenger scenarios separate',()=>{
  const state={battle:{status:'active',round:2},turn:3,phase:'movement',activePlayer:'a',
    players:[{id:'a'},{id:'b'}],history:[],units:[],armyRosters:{b:{units:[]}}};
  function add(id,movement,range,abilities='',status='deployed'){
    state.units.push({id,name:id,ownerId:'b',status,movement,metadata:{rosterUnitId:id,modelCount:1}});
    state.armyRosters.b.units.push({id,name:id,modelCount:1,equippedWeapons:[{name:'Gun',quantity:1}],
      datasheet:{weapons:[{name:'Gun',range,abilities,attacks:1},{name:'Optional missile',range:80}]}});
  }
  add('Scout',6,48);
  add('Speeder',14,48,'Assault');
  add('Inceptors',10,18,'','reserves');
  add('Unknown',null,24);
  add('Carrier',12,24);
  state.armyRosters.b.units.at(-1).datasheet.abilities=['Firing Deck 2'];
  add('Passenger',5,18,'Melta 2','embarked');
  state.units.at(-1).transportId='Carrier';
  const before=structuredClone(state);
  const rows=movementThreats(state,'a');
  assert.equal(rows[0].longest,62);
  assert.equal(rows[0].guns[0].advance,68);
  assert.equal(rows[1].longest,54);
  assert.equal(rows[1].guns[0].advance,null);
  assert.equal(rows.find(r=>r.id==='Unknown').longest,null);
  const html=renderThreatList(state,'a','Carrier');
  assert.match(html,/Rapid disembark \+ fire 33″.*Rapid melta 24″/);
  assert.match(html,/Firing Deck 2 stationary 18″ \/ moved 30″/);
  assert.match(html,/In reserve/);
  assert.doesNotMatch(html,/Optional missile/);
  assert.deepEqual(state,before);
});

import { ARMY_UNIT_CATALOG } from '../../src/data/army-unit-catalog.js';

function scenario() {
  const state={battle:{status:'active',round:2},turn:3,phase:'movement',activePlayer:'a',
    players:[{id:'a'},{id:'b'}],history:[],units:[],armyRosters:{
      a:{faction:'Adeptus Custodes',units:[]},b:{faction:'Space Marines',units:[]}}};
  function add(id,slug,names=[],models=1,transportId=null) {
    const record=ARMY_UNIT_CATALOG.find(u=>u.id.endsWith(':'+slug));
    const ownerId=record.faction==='Space Marines'?'b':'a';
    const equippedWeapons=names.map(name=>({name,quantity:name.startsWith('Melta Rifle')?2:1}));
    const wounds=Number(record.datasheet.characteristics.Wounds)*models;
    state.units.push({id,name:id,ownerId,status:transportId?'embarked':'deployed',transportId,wounds,
      startingWounds:wounds,metadata:{rosterUnitId:id,modelCount:models,datasheetId:record.id}});
    state.armyRosters[ownerId].units.push({id,name:id,datasheetId:record.id,modelCount:models,
      equippedWeapons,datasheet:record.datasheet});
  }
  add('Telemon','telemon-heavy-dreadnought');
  add('Achillus','contemptor-achillus-dreadnought');
  add('Galatus','contemptor-galatus-dreadnought');
  add('Speeder','land-speeder',['Stormfury Missile Launcher','Multi-melta']);
  add('Scouts','scout-squad',['Missile Launcher - Frag','Missile Launcher - Krak'],5);
  add('Guilliman','roboute-guilliman',['Hand of Dominion - Ranged']);
  add('Deathwatch','deathwatch-terminator-squad',['Cyclone Missile Launcher - Frag','Cyclone Missile Launcher - Krak'],5);
  for (const id of ['A','B']) {
    add(id,'impulsor',id==='A'?['Bellicatus Missile Array - Krak']:['Storm Bolters']);
    add('Eradicators '+id,'eradicator-squad-with-melta-rifles',
      ['Melta Rifle','Melta Rifle - Hunter','Multi-melta','Multi-melta - Hunter'],3,id);
  }
  return state;
}

test('rank by confirmed reach, distinguish doctrine options and preserve friendly target',()=>{
  const state=scenario();
  const before=structuredClone(state);
  const rows=movementThreats(state,'a','Telemon');
  assert.deepEqual(rows.slice(0,5).map(r=>r.longest),[62,60,54,44,41]);
  assert.deepEqual(rows.slice(0,5).map(r=>Math.max(...r.guns.map(g=>g.advance))),[68,66,60,50,47]);
  assert.equal(rows.at(-1).longest,36);
  assert.deepEqual(rows[4].damage.modes,['Cyclone Missile Launcher - Krak']);
  assert.ok(rows[0].damage.far<rows[0].damage.all && rows[0].damage.all<rows[0].damage.close);
  const html=renderThreatList(state,'a','B','Telemon');
  assert.match(html,/Against Telemon/);
  assert.match(html,/Advance \+ shock disembark 39″ \/ melta 30″/);
  assert.match(html,/with Devastator Doctrine/);
  assert.deepEqual(state,before);
});

test('both Eradicator packages use four Hunter attacks, one mode per gun, and separate deck from disembarkation',()=>{
  const state=scenario();
  // Hit 2+, then wound on 3+ vs Telemon or 4+ vs Unyielding Ancient.
  // Guardian Eternal reduces D3+2 to D3+1. Re-rolling a 1 adds 1/3.
  for(const [id,wound,saveFail,damage] of [['Telemon',2/3,1/2,3],['Galatus',1/2,1/2,4],['Achillus',1/2,2/3,4]]) {
    const packages=movementThreats(state,'a',id).flatMap(r=>r.passengers);
    assert.equal(packages.length,2);
    for(const p of packages) {
      const unsaved=4*(5/6)*wound*saveFail;
      assert.deepEqual(p.damage.modes,['Melta Rifle - Hunter','Multi-melta - Hunter']);
      assert.ok(Math.abs(p.damage.all-unsaved*(damage+1/3))<1e-9);
      assert.ok(Math.abs(p.damage.close-unsaved*(damage+1/3+2.5))<1e-9);
      assert.ok(Math.abs(p.deckDamage.all-unsaved*damage)<1e-9);
      assert.equal(p.deckDamage.rerolled,false);
    }
  }
});

test('an expired doctrine does not grant next-turn Assault and reserve targets get no damage',()=>{
  const state=scenario();
  state.history.push({type:'space_marines.doctrine_selected',payload:{playerId:'b',turn:2,scope:'army',doctrine:'devastator'}});
  state.units[0].status='reserves';
  const rows=movementThreats(state,'a','Telemon');
  assert.equal(rows[0].guns.find(g=>g.range===48).advance,null);
  assert.equal(rows.find(r=>r.id==='Guilliman').guns[0].advance,50);
  assert.ok(rows.every(r=>!r.damage));
});

import { createMovementScreen } from '../../src/ui/movement-screen.js';
import { createGameState } from '../../src/state/game-state.js';

test('enemy marker previews the friendly mover without dispatch and redraw keeps the list populated',()=>{
  const state=createGameState(scenario());
  const list={scrollTop:0};
  const panel={open:false,querySelector:()=>list};
  let click, redraw;
  const root={replaceChildren(){},querySelectorAll(){return [];},
    querySelector(selector){
      if(selector==='.movement-threats')return panel;
      if(selector==='[data-threat-list]'|| (panel.open&&selector.includes('[open]')))return list;
      return null;
    },
    addEventListener(type,handler,capture){if(type==='click'&&!capture) click=handler;},
    removeEventListener(){}};
  const session={getState:()=>state,dispatch(){assert.fail('Unexpected command');},
    subscribe(fn){redraw=fn;return ()=>{};}};
  const screen=createMovementScreen(root,{session,perspectivePlayerId:'a',
    unitSelection:{get:()=> 'Telemon',select(){assert.fail('Friendly selection changed');}}});
  try {
    assert.match(root.innerHTML,/Enemy threat ranges/);
    const marker={getAttribute:()=> 'Speeder',closest:()=>true};
    click({target:{closest:s=>s==='[data-map-unit-id]'?marker:null}});
    assert.equal(panel.open,true);
    assert.match(list.innerHTML,/Against Telemon/);
    assert.match(list.innerHTML,/data-view-key="threat-Speeder" open/);
    list.innerHTML='';
    redraw();
    assert.match(list.innerHTML,/Against Telemon/);
  } finally {screen.destroy();}
});

test('missing longest profile damage never borrows the short-range estimate',()=>{
  const state=scenario();
  const speeder=state.armyRosters.b.units.find(u=>u.id==='Speeder');
  speeder.datasheet=structuredClone(speeder.datasheet);
  speeder.datasheet.weapons.find(w=>w.name==='Stormfury Missile Launcher').damage='?';
  const row=movementThreats(state,'a','Telemon').find(r=>r.id==='Speeder');
  assert.equal(row.longest,62);
  assert.equal(row.damage,null);
});
