import {getCombatFormationRoot,getCombatFormationMembers} from './battle-unit-reference.js';
import {isAdeptusCustodesKeywordUnit} from './custodes-keyword-eligibility.js';
import {getFightEngagementState} from './fight-engagement-state.js';
import {isUnitBattleShocked} from './unit-status-summary.js';

export function hasRecordedConservai(state,unit){
  if(!unit||unit.status!=='deployed'||!isAdeptusCustodesKeywordUnit(state,unit))return false;
  const root=getCombatFormationRoot(state,unit);
  return (state.history??[]).some(event=>event.type==='custodes.katah_expended' &&
    event.payload?.unitId===root?.id && event.payload.playerId===unit.ownerId &&
    event.payload.katahName==='Conservai' && event.payload.phase==='command' &&
    event.payload.round===state.battle?.round && event.payload.turn===state.turn);
}

// A mission Action does not consume the unit's Shooting choice under Conservai.
// Record the Action first, then Shoot or Not shoot. Retain the Action's original
// event for all mission scoring/checkpoint consumers.
export function conservaiKeepsShootingChoice(state,unit,event){
  return event.payload?.actionType==='mission_action' &&
    (event.payload.conservaiAllowsShooting===true || hasRecordedConservai(state,unit)) &&
    hasRecordedConservai(state,unit);
}

export function getMissionActionStatusBlock(state,unit){
  if(hasRecordedConservai(state,unit))return null;
  const members=getCombatFormationMembers(state,unit);
  if(members.some(isUnitBattleShocked))return 'A Battle-shocked unit cannot start a mission Action without an applicable permission such as Conservai.';
  const root=getCombatFormationRoot(state,unit);
  if(getFightEngagementState(state).engagedUnitIds.includes(root?.id))
    return 'An engaged unit cannot start a mission Action without an applicable permission such as Conservai.';
  return null;
}
