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

function ipadBattle() {
  const state={battle:{status:'active',round:1},turn:1,phase:'movement',activePlayer:'a',
    players:[{id:'a'},{id:'b'}],history:[],units:[],armyRosters:{
      a:{faction:'Tyranids',units:[]},b:{faction:'Adeptus Custodes',units:[]}}};
  function add(ownerId,slug,n,weapons=[]) {
    const record=ARMY_UNIT_CATALOG.find(u=>u.id.endsWith(':'+slug));
    const wounds=Number(record.datasheet.characteristics.Wounds)*n;
    state.units.push({id:slug,name:record.name,ownerId,status:'deployed',currentStrength:n,wounds,
      startingWounds:wounds,metadata:{rosterUnitId:slug,modelCount:n,datasheetId:record.id}});
    state.armyRosters[ownerId].units.push({id:slug,name:record.name,datasheetId:record.id,modelCount:n,
      equippedWeapons:weapons.map(name=>({name,quantity:1})),datasheet:record.datasheet});
  }
  add('a','hormagaunts',20);
  add('b','telemon-heavy-dreadnought',1,['Spiculus Bolt Launcher','Twin Neutronium Cascade Projectors']);
  state.armyRosters.b.units.at(-1).equippedWeapons[1].quantity=2;
  add('b','caladius-annihilator-grav-tank',1,['Arachnus Blaze Carronade','Twin Lastrum Bolt Cannon']);
  add('b','contemptor-galatus-dreadnought',1,['Warblade (ranged)']);
  return state;
}

test('Caladius against 20 Hormagaunts separates damage waste at 58 and 46 inches',()=>{
  const state=ipadBattle(),before=structuredClone(state);
  const {damage:d}=movementThreats(state,'a','hormagaunts')[0];
  assert.equal(d.far.toFixed(1),'15.3');
  assert.equal(d.all.toFixed(1),'21.1');
  // Four 2+/2+ shots, then three sustained 2+ shots wounding on 2+ with Twin-linked.
  const carronade=4*5/6*5/6;
  assert.ok(Math.abs(d.outcomes.far.kills-carronade)<1e-8);
  assert.ok(Math.abs(d.outcomes.all.wounds-carronade-3*35/36)<1e-8);
  const html=renderThreatList(state,'a','caladius-annihilator-grav-tank','hormagaunts');
  assert.match(html,/2\.8 wounds · 2\.8 kills.*15\.3 raw/);
  assert.match(html,/5\.7 wounds · 5\.7 kills.*21\.1 raw/);
  for (const name of ['Warblade (ranged)','Arachnus Blaze Carronade','Twin Lastrum Bolt Cannon'])
    assert.equal(html.split(name).length,2);
  assert.deepEqual(state,before);
});

test('Telemon separates longest reach from the combined volley against Hormagaunts',()=>{
  const row=movementThreats(ipadBattle(),'a','hormagaunts').find(r=>r.id==='telemon-heavy-dreadnought');
  assert.equal(row.longest,46);
  assert.equal(row.damage.far.toFixed(1),'6.5');
  assert.equal(row.damage.all.toFixed(1),'20.1');
  assert.equal(row.damage.outcomes.all.wounds.toFixed(1),'19.3');
  assert.equal(row.damage.outcomes.all.wounds,row.damage.outcomes.all.kills);
});

test('combined kills cannot exceed survivors and inconsistent counts retain raw only',()=>{
  const state=ipadBattle();
  const unit=state.units[0];
  unit.wounds=unit.currentStrength=1;
  const d=movementThreats(state,'a',unit.id)[0].damage;
  assert.ok(d.outcomes.all.kills<=1 && d.outcomes.all.kills>d.outcomes.far.kills);
  assert.equal(d.outcomes.all.kills,d.outcomes.all.wounds);
  unit.currentStrength=20;
  const unknown=movementThreats(state,'a',unit.id)[0].damage;
  assert.equal(unknown.outcomes.all,null);
  assert.equal(unknown.all.toFixed(1),'21.1');
  assert.match(renderThreatList(state,'a',null,unit.id),/Allocation unavailable/);
});

test('selected enemy stays in the ordered five or below them without duplication',()=>{
  const state=scenario();
  for(const selected of ['A','B']){
    const html=renderThreatList(state,'a',selected,'Telemon');
    const [top,other]=html.split('<strong>Other units</strong>');
    assert.deepEqual([...top.matchAll(/data-view-key="threat-([^"]+)"/g)].map(m=>m[1]),
      ['Speeder','A','Scouts','Guilliman','Deathwatch']);
    assert.match(other,/data-view-key="threat-B"/);
    assert.equal(html.split('data-view-key="threat-'+selected+'" open').length,2);
  }
});

test('multi-wound targets can lose wounds without a kill and deck shots preserve mitigation',()=>{
  const state=scenario();
  const row=movementThreats(state,'a','Telemon').find(r=>r.id==='A');
  assert.equal(row.damage.outcomes.far.kills,0);
  assert.ok(row.damage.outcomes.far.wounds>0);
  const passenger=row.passengers[0];
  assert.ok(passenger.damage.outcomes.all.wounds>passenger.deckDamage.outcomes.all.wounds);
  assert.ok(passenger.damage.outcomes.close.wounds>passenger.damage.outcomes.all.wounds);
});
