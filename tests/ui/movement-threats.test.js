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
