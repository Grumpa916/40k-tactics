import test from 'node:test';
import assert from 'node:assert/strict';
import { recordTunnellingHorrors } from '../../src/engine/necron-tunnelling-horrors-transitions.js';
import { transferMapReserve } from '../../src/engine/map-reserve-transitions.js';
import { changePhase } from '../../src/engine/state-transitions.js';
import { getTunnellingHorrorsWindow, getPendingTunnellingHorrorsIngress,
  getRequiredTunnellingHorrorsIngress } from '../../src/rules/necron-tunnelling-horrors.js';
import { getPhaseProgressionAction } from '../../src/ui/phase-progression-panel.js';
import { renderEndTurnContent } from '../../src/ui/end-turn-screen.js';
import { renderMapReserveTray } from '../../src/ui/map-reserve-tray.js';

function battle() {
  return { phase:'end_turn', turn:1, activePlayer:'p2',
    battle:{status:'active',round:1,firstPlayerId:'p2',activePlayerId:'p2'},
    players:[{id:'p1',name:'Necrons'},{id:'p2',name:'Opponent'}], history:[], battlefieldMap:{}, objectives:[],
    armyRosters:{p1:{faction:'Necrons',units:[{id:'ophydians',datasheetId:'necrons:ophydian-destroyers'}]},
      p2:{faction:'Space Marines',units:[]}},
    units:[{id:'oph1',name:'Ophydian Destroyers',ownerId:'p1',status:'deployed',
      metadata:{rosterUnitId:'ophydians'},position:{x:15,y:18}},
      {id:'enemy',name:'Enemy',ownerId:'p2',status:'deployed',position:{x:28,y:22}}]};
}
const choice={playerId:'p1',unitId:'oph1',unengagedConfirmed:true,phaseEndConfirmed:true};

test('Tunnelling Horrors enters Strategic Reserves at opponent end turn and must ingress on first own turn',()=>{
 const state=battle();
 assert.equal(getTunnellingHorrorsWindow(state,'p1').units[0].id,'oph1');
 assert.match(renderEndTurnContent(state,{perspectivePlayerId:'p1'}),/Send to Strategic Reserves/);
 assert.throws(()=>recordTunnellingHorrors(state,{...choice,unengagedConfirmed:false}),/Confirm the unit/);
 const removed=recordTunnellingHorrors(state,choice);
 assert.equal(removed.units[0].status,'reserves');
 assert.deepEqual(removed.history.map(event=>event.type),['unit.entered_reserves','necrons.tunnelling_horrors_recorded']);
 assert.deepEqual(getPendingTunnellingHorrorsIngress(removed,'p1').map(unit=>unit.id),['oph1']);
 assert.throws(()=>recordTunnellingHorrors(removed,choice),/deployed Ophydian/);
 const movement={...removed,phase:'movement',activePlayer:'p1',turn:2,
  battle:{...removed.battle,activePlayerId:'p1'}};
 assert.equal(movement.battle.round,1);
 assert.equal(getRequiredTunnellingHorrorsIngress(movement,'p1').length,1);
 assert.match(renderMapReserveTray(movement,{playerId:'p1',selectedUnitId:'oph1'}),/data-tunnelling-ingress-confirmed/);
 assert.match(getPhaseProgressionAction(movement).blockedReason,/Tunnelling Horrors/);
 assert.throws(()=>changePhase(movement,{phase:'shooting'}),/Tunnelling Horrors/);
 assert.throws(()=>transferMapReserve(movement,{unitId:'oph1',destination:'battlefield',position:{x:5,y:15}}),/Confirm legal Ingress/);
 const arrived=transferMapReserve(movement,{unitId:'oph1',destination:'battlefield',position:{x:5,y:15},tunnellingIngressConfirmed:true});
 assert.equal(arrived.units[0].status,'deployed');
 assert.equal(arrived.history.at(-1).payload.reason,'Tunnelling Horrors ingress');
 assert.equal(arrived.history.at(-1).payload.tunnellingIngressConfirmed,true);
 assert.deepEqual(getPendingTunnellingHorrorsIngress(arrived,'p1'),[]);
 assert.equal(getPhaseProgressionAction(arrived).blockedReason,undefined);
});

test('early arrival, wrong faction window and recorded engagement are rejected',()=>{
 const state=battle(),removed=recordTunnellingHorrors(state,choice);
 assert.throws(()=>transferMapReserve(removed,{unitId:'oph1',destination:'battlefield',position:{x:5,y:15},tunnellingIngressConfirmed:true}),/next own Movement/);
 assert.equal(getTunnellingHorrorsWindow({...state,activePlayer:'p1'},'p1'),null);
 const engaged={...state,history:[{type:'charge.outcome_recorded',payload:{unitId:'enemy',outcome:'successful',targetIds:['oph1'],turn:1,round:1}}]};
 assert.equal(getTunnellingHorrorsWindow(engaged,'p1').units[0].engaged,true);
 assert.throws(()=>recordTunnellingHorrors(engaged,choice),/recorded engagement/);
});
