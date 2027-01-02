import { assessLiveEmbarkation, getEmbarkationMembers } from '../rules/live-embarkation.js';
import { createEvent } from '../events/event.js';
import { appendHistoryEntry } from '../state/history.js';

export function embarkUnit(state,{unitId,transportId,rangeConfirmed=false}={}) {
  const passenger=state.units?.find(unit=>unit.id===unitId),transport=state.units?.find(unit=>unit.id===transportId);
  const assessment=assessLiveEmbarkation(state,passenger,transport);
  if(!assessment.ok)throw new Error(assessment.reason);
  if(rangeConfirmed!==true)throw new Error('Confirm every surviving model, including attached Characters, ended its move within 3″ of the transport on the tabletop.');
  const members=getEmbarkationMembers(state,passenger),ids=new Set(members.map(unit=>unit.id));
  const formations={...state.preparation?.formations,[unitId]:{kind:'embarked',transportId}};
  const actualDeployment={...state.battlefieldMap?.actualDeployment},declaredReserves={...state.battlefieldMap?.declaredReserves};
  for(const id of ids){delete actualDeployment[id];delete declaredReserves[id];}
  let next={...state,preparation:{...state.preparation,formations},
    battlefieldMap:{...state.battlefieldMap,actualDeployment,declaredReserves},
    units:state.units.map(unit=>!ids.has(unit.id)?unit:{...unit,status:'embarked',transportId,position:null,
      ...(Array.isArray(unit.models)?{models:unit.models.map(model=>({...model,position:null}))}:{})})};
  for(const member of members)next=appendHistoryEntry(next,createEvent('unit.embarked',{
    unitId:member.id,formationUnitId:unitId,playerId:passenger.ownerId,transportId,rangeConfirmed:true,
    spaces:assessment.spaces,capacity:assessment.capacity,usedBefore:assessment.used,
    round:state.battle.round,turn:state.turn,phase:'movement'
  }));
  return next;
}
