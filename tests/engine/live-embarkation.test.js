import { createMovementScreen } from '../../src/ui/movement-screen.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGameState } from '../../src/state/game-state.js';
import { createGameSession } from '../../src/application/game-session.js';
import { embarkUnit } from '../../src/engine/embarkation-transitions.js';
import { transferMapReserve } from '../../src/engine/map-reserve-transitions.js';
import { resolveNormalMove, undoMovementAction } from '../../src/engine/movement-transitions.js';
import { assessLiveEmbarkation } from '../../src/rules/live-embarkation.js';
import { getDisembarkMode } from '../../src/rules/disembark-modes.js';
import { getEmbarkedPassengers } from '../../src/rules/firing-deck.js';
import { getShootingCandidates } from '../../src/rules/shooting-candidates.js';
import { renderEmbarkationControls } from '../../src/ui/embarkation-controls.js';
import { registerCoreCommandHandlers } from '../../src/engine/register-core-commands.js';
import { clearCommandHandlers } from '../../src/engine/command-engine.js';
import { COMMAND_TYPES } from '../../src/commands/game-commands.js';

function fixture(faction='Adeptus Custodes',carrier='adeptus-custodes:anathema-psykana-rhino') {
  const infantry=faction==='Adeptus Custodes'?['INFANTRY','ANATHEMA PSYKANA']:['INFANTRY','ADEPTUS ASTARTES'];
  return createGameState({phase:'movement',turn:1,activePlayer:'p1',
    battle:{id:'b',status:'active',round:1,activePlayerId:'p1'},players:[{id:'p1'},{id:'p2'}],
    units:[{id:'p',name:'Passengers',ownerId:'p1',status:'deployed',startingStrength:4,currentStrength:4,wounds:4,
      position:{x:11,y:10},metadata:{rosterUnitId:'rp'}},
      {id:'t',name:'Carrier',ownerId:'p1',status:'deployed',wounds:10,startingStrength:1,currentStrength:1,
        position:{x:10,y:10},metadata:{rosterUnitId:'rt',datasheetId:carrier}}],
    armyRosters:{p1:{faction,units:[{id:'rp',name:'Passengers',modelCount:4,datasheet:{keywords:infantry,characteristics:{Wounds:1,Move:'6"'}}},
      {id:'rt',name:'Carrier',datasheetId:carrier,modelCount:1,datasheet:{keywords:['VEHICLE','TRANSPORT'],characteristics:{Wounds:10,Move:'12"'}}}]}}});
}
const move=(s,type='unit.normal_move_resolved')=>({...s,history:[...s.history,{type,payload:{unitId:'p',round:s.battle.round,turn:s.turn,phase:'movement'}}]});
const board=s=>embarkUnit(s,{unitId:'p',transportId:'t',rangeConfirmed:true});
const nextOwn=s=>({...s,turn:s.turn+2,battle:{...s.battle,round:s.battle.round+1}});

test('passengers can disembark, re-embark in a later Movement phase, reload, and disembark later again',()=>{
  let s=fixture();s.units[0]={...s.units[0],status:'embarked',transportId:'t',position:null};
  s=transferMapReserve(s,{unitId:'p',destination:'battlefield',position:{x:11,y:10}});
  s=resolveNormalMove(s,{unitId:'p',moves:[{modelId:'p',position:{x:12,y:10}}]});
  assert.throws(()=>board(s),/set up or disembarked this turn/);
  s=nextOwn(s);
  s=resolveNormalMove(s,{unitId:'p',moves:[{modelId:'p',position:{x:11,y:10}}]});
  const before=JSON.stringify(s),n=JSON.parse(JSON.stringify(board(s)));
  assert.equal(JSON.stringify(s),before);
  assert.equal(n.units[0].status,'embarked');assert.equal(n.units[0].transportId,'t');assert.equal(n.units[0].position,null);
  assert.equal(n.preparation.formations.p.kind,'embarked');
  assert.equal(getEmbarkedPassengers(n,n.units[1]).length,1);
  assert.ok(!getShootingCandidates({...n,phase:'shooting'}).available.includes('p'));
  assert.match(getDisembarkMode(n,n.units[0]).block,/embarked in this phase/);
  const later=transferMapReserve(nextOwn(n),{unitId:'p',destination:'battlefield',position:{x:11,y:10}});
  assert.equal(later.units[0].status,'deployed');assert.equal(later.units[0].transportId,null);
});
test('Normal, Advance and Fall Back permit boarding, but Stationary and unrecorded movement do not',()=>{
  for(const type of ['unit.normal_move_resolved','unit.advanced','unit.fell_back'])assert.equal(board(move(fixture(),type)).units[0].status,'embarked');
  for(const s of [fixture(),move(fixture(),'unit.stationary_recorded')])assert.throws(()=>board(s),/Normal Move, Advance or Fall Back/);
  const special=move(fixture());special.history.push({type:'unit.movement_refined',payload:{unitId:'p',round:1,turn:1,movementRefinement:true,movementType:'special'}});
  assert.throws(()=>board(special),/Normal Move/);
});
test('boarding requires own Movement, an eligible deployed friendly carrier and tabletop range confirmation',()=>{
  const s=move(fixture());
  assert.throws(()=>embarkUnit(s,{unitId:'p',transportId:'t'}),/within 3/);
  assert.throws(()=>board({...s,phase:'shooting'}),/Movement phase/);
  assert.throws(()=>board({...s,activePlayer:'p2'}),/active army/);
  for(const status of ['destroyed','reserves','embarked'])assert.throws(()=>board({...s,units:s.units.map(u=>u.id==='t'?{...u,status}:u)}),/transport on the battlefield/);
  assert.throws(()=>board({...s,units:s.units.map(u=>u.id==='t'?{...u,ownerId:'p2'}:u)}),/friendly/);
  const illegal=structuredClone(s);illegal.armyRosters.p1.units[0].datasheet.keywords=['INFANTRY','ADEPTUS CUSTODES'];
  assert.throws(()=>board(illegal),/ANATHEMA PSYKANA/);
  const pod=move(fixture('Space Marines','space-marines:drop-pod'));
  assert.throws(()=>board(pod),/Drop Pod/);
});
test('reserve arrivals and all disembark modes prevent boarding in that turn and expire later',()=>{
  for(const type of ['unit.arrived_from_reserves','unit.disembarked','unit.combat_disembarked','unit.emergency_disembarked']) {
    const s=move(fixture());s.history.unshift({type,payload:{unitId:'p',round:1,turn:1,phase:'movement'}});
    assert.throws(()=>board(s),/set up or disembarked/);
    assert.doesNotThrow(()=>board(move(nextOwn(s))));
  }
});
test('live capacity uses current passengers and surviving model counts instead of starting roster counts',()=>{
  const s=move(fixture());s.armyRosters.p1.units[0].modelCount=20;s.units[0].startingStrength=20;s.units[0].currentStrength=4;
  s.units.push({id:'other',ownerId:'p1',name:'Other passengers',status:'embarked',transportId:'t',currentStrength:8,startingStrength:8,wounds:8,metadata:{rosterUnitId:'ro'}});
  s.armyRosters.p1.units.push({id:'ro',modelCount:8,datasheet:{keywords:['INFANTRY','ANATHEMA PSYKANA'],characteristics:{Wounds:1}}});
  assert.equal(assessLiveEmbarkation(s,s.units[0],s.units[1]).used,8);
  assert.doesNotThrow(()=>board(s));
  s.units[2].currentStrength=9;s.units[2].startingStrength=9;s.units[2].wounds=9;s.armyRosters.p1.units[2].modelCount=9;
  assert.throws(()=>board(s),/3 spaces remaining.*needs 4/);
});
test('Bodyguard, Leader and Support embark atomically and all weighted models consume capacity',()=>{
  const s=move(fixture('Space Marines','space-marines:repulsor'));
  s.units[0].startingStrength=5;s.units[0].currentStrength=4;s.armyRosters.p1.units[0].modelCount=5;
  s.armyRosters.p1.units[0].datasheet.keywords.push('GRAVIS');
  for(const id of ['l','support']) {
    s.armyRosters.p1.units.push({id:'r'+id,modelCount:1,attachedToBodyguardId:'rp',datasheet:{keywords:['INFANTRY','ADEPTUS ASTARTES','GRAVIS','CHARACTER'],characteristics:{Wounds:5}}});
    s.units.push({id,ownerId:'p1',name:id,status:'deployed',currentStrength:1,startingStrength:1,wounds:5,position:{x:11,y:10},metadata:{rosterUnitId:'r'+id}});
  }
  s.units.push({id:'other',ownerId:'p1',status:'embarked',transportId:'t',startingStrength:2,currentStrength:2,wounds:2,metadata:{rosterUnitId:'ro'}});
  s.armyRosters.p1.units.push({id:'ro',modelCount:2,datasheet:{keywords:['INFANTRY','ADEPTUS ASTARTES'],characteristics:{Wounds:1}}});
  const a=assessLiveEmbarkation(s,s.units[0],s.units[1]);assert.equal(a.spaces,12);assert.equal(a.used,2);assert.equal(a.capacity,14);
  assert.throws(()=>embarkUnit(s,{unitId:'l',transportId:'t',rangeConfirmed:true}),/Bodyguard/);
  const n=board(s);
  for(const id of ['p','l','support']){const u=n.units.find(u=>u.id===id);assert.equal(u.status,'embarked');assert.equal(u.transportId,'t');assert.equal(u.position,null);}
  assert.equal(n.history.filter(e=>e.type==='unit.embarked').length,3);
  assert.equal(getEmbarkedPassengers(n,n.units[1]).length,4);
  const later=transferMapReserve(nextOwn(n),{unitId:'p',destination:'battlefield',position:{x:11,y:10}});
  for(const id of ['p','l','support'])assert.equal(later.units.find(u=>u.id===id).status,'deployed');
});
test('embarkation can be undone atomically through the normal session correction',()=>{
  clearCommandHandlers();registerCoreCommandHandlers();const s=move(fixture()),session=createGameSession(s);
  session.dispatch({type:COMMAND_TYPES.EMBARK_UNIT,payload:{unitId:'p',transportId:'t',rangeConfirmed:true}});
  assert.equal(session.getState().units[0].status,'embarked');
  assert.throws(()=>undoMovementAction(session.getState(),{unitId:'p'}),/Undo embarkation/);
  assert.equal(session.getLastCorrection().label,'embarkation');
  session.undoLastAction();assert.deepEqual(session.getState(),s);
});
test('the transport control explains unavailable timing and shows remaining capacity',()=>{
  const s=fixture();assert.match(renderEmbarkationControls(s,s.units[0]),/Record a Normal Move/);
  const n=move(s),html=renderEmbarkationControls(n,n.units[0]);
  assert.match(html,/data-embark-transport="t"/);assert.match(html,/4 spaces needed · 12 available/);
  assert.match(html,/Every surviving model ended its move within 3/);
});

test('both Movement layouts expose and dispatch the embark control, requiring the range confirmation',()=>{
  for(const layoutMode of ['tabletop','classic']) {
    clearCommandHandlers();registerCoreCommandHandlers();
    const session=createGameSession(move(fixture())),listeners={};let rangeConfirmed=false;
    const root={innerHTML:'',replaceChildren(){this.innerHTML='';},contains:()=>true,
      querySelector:key=>key==='[data-embark-range]'?{checked:rangeConfirmed}:null,
      querySelectorAll:()=>[],addEventListener(type,fn,capture){if(!capture)listeners[type]=fn;},removeEventListener(){}};
    const screen=createMovementScreen(root,{session,perspectivePlayerId:'p1',layoutMode});
    const button={getAttribute:key=>key==='data-embark-unit'?'p':'t'};
    const tap=()=>listeners.click({target:{closest:key=>key==='[data-embark-unit]'?button:null}});
    try {
      assert.match(root.innerHTML,/Embark \/ Re-embark/);
      tap();assert.equal(session.getState().units[0].status,'deployed');assert.match(root.innerHTML,/Confirm every surviving model/);
      rangeConfirmed=true;tap();assert.equal(session.getState().units[0].status,'embarked');
      assert.ok(session.getState().history.some(e=>e.type==='unit.embarked'));
      assert.match(root.innerHTML,/Disembark/);
    } finally {screen.destroy();}
  }
});
test('a surviving Character whose Bodyguard was destroyed can embark independently',()=>{
  const s=fixture('Space Marines','space-marines:rhino');s.units[0].status='destroyed';
  s.armyRosters.p1.units.push({id:'rl',modelCount:1,attachedToBodyguardId:'rp',datasheet:{keywords:['INFANTRY','ADEPTUS ASTARTES','CHARACTER'],characteristics:{Wounds:5}}});
  s.units.push({id:'l',ownerId:'p1',name:'Survivor',status:'deployed',startingStrength:1,currentStrength:1,wounds:5,position:{x:11,y:10},metadata:{rosterUnitId:'rl'}});
  s.history.push({type:'unit.normal_move_resolved',payload:{unitId:'l',turn:1,round:1,phase:'movement'}});
  const n=embarkUnit(s,{unitId:'l',transportId:'t',rangeConfirmed:true});
  assert.equal(n.units.find(u=>u.id==='l').status,'embarked');assert.equal(n.units[0].status,'destroyed');
  const later=transferMapReserve(nextOwn(n),{unitId:'l',destination:'battlefield',position:{x:11,y:10}});
  assert.equal(later.units.find(u=>u.id==='l').status,'deployed');
  assert.equal(later.units.find(u=>u.id==='l').transportId,null);
});
