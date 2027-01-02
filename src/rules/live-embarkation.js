import { getEffectiveMovementAction } from '../engine/movement-refinement-transitions.js';
import { getDeploymentTransports, assessDeploymentEmbarkation } from './deployment-transport-eligibility.js';
import { getCombatFormationRoot, getBattleRosterUnit, getBattleUnitDatasheet } from './battle-unit-reference.js';

export function getEmbarkationMembers(state,passenger) {
  return (state.units??[]).filter(unit=>unit.status!=='destroyed' &&
    getCombatFormationRoot(state,unit)?.id===passenger?.id);
}
const setupTypes=new Set(['unit.disembarked','unit.combat_disembarked','unit.emergency_disembarked',
  'unit.arrived_from_reserves','unit.deployed']);
export function getLiveEmbarkationBlock(state,passenger) {
  if(state.battle?.status!=='active'||state.battle.round<1||state.phase!=='movement')
    return 'Embark during your Movement phase after the battle has started.';
  if(!passenger||passenger.ownerId!==(state.activePlayer??state.battle.activePlayerId))
    return 'Select a unit from the active army.';
  if(passenger.status!=='deployed')return 'Select a unit on the battlefield.';
  if(getCombatFormationRoot(state,passenger)?.id!==passenger.id)return 'Select the Bodyguard to embark its whole attached unit.';
  const members=getEmbarkationMembers(state,passenger);
  if(members.some(unit=>unit.status!=='deployed'))return 'All surviving members of the attached unit must be on the battlefield.';
  const memberIds=new Set(members.map(unit=>unit.id));
  if((state.history??[]).some(event=>setupTypes.has(event.type)&&memberIds.has(event.payload?.unitId)&&
    event.payload.turn===state.turn&&event.payload.round===state.battle.round))
    return 'This unit was set up or disembarked this turn. It can embark in a later own Movement phase.';
  const move=getEffectiveMovementAction(state,passenger.id);
  if(!move||move.baseEvent?.payload?.round!==state.battle.round||!['normal','advance','fall_back'].includes(move.movementType))
    return 'Record a Normal Move, Advance or Fall Back before embarking.';
  return null;
}
export function assessLiveEmbarkation(state,passenger,transport) {
  const reason=getLiveEmbarkationBlock(state,passenger);
  if(reason)return {ok:false,reason};
  if(!transport||transport.status!=='deployed')return {ok:false,reason:'Choose a transport on the battlefield.'};
  const id=getBattleRosterUnit(state,transport)?.datasheetId??transport.metadata?.datasheetId;
  if(id==='space-marines:drop-pod'||getBattleUnitDatasheet(state,transport)?.abilities?.some(a=>a.name==='Deployment Complete'))
    return {ok:false,reason:'Units cannot embark in a Drop Pod after it has deployed.'};
  return assessDeploymentEmbarkation(state,passenger,transport,{live:true});
}
export function getLiveEmbarkationChoices(state,passenger) {
  return getDeploymentTransports(state,passenger?.ownerId).filter(t=>t.status==='deployed'&&t.id!==passenger?.id)
    .map(transport=>({transport,...assessLiveEmbarkation(state,passenger,transport)}));
}
