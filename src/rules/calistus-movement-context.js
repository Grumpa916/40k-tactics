import {getCombatFormationRoot,getCombatFormationMembers,getBattleUnitMovement} from './battle-unit-reference.js';
import {getRosterDetachmentNames,isAdeptusCustodesFaction} from './roster-detachment-selection.js';
import {getBaseMovementAction} from '../engine/movement-refinement-transitions.js';

// Physical paths are authoritative. This describes a recorded permission and
// effective characteristic, not a collision check or an extra movement action.
export function getCalistusMovementPermission(state,unit){
  const none={active:false,moveThroughModels:false,moveBonus:0};
  if(!unit||unit.status!=='deployed'||state.battle?.status!=='active'||state.phase!=='movement'||
    unit.ownerId!==(state.activePlayer??state.battle.activePlayerId))return none;
  const root=getCombatFormationRoot(state,unit);
  const roster=state.armyRosters?.[unit.ownerId];
  if(!root||!isAdeptusCustodesFaction(roster?.faction))return none;
  const active=(state.history??[]).some(e=>e.type==='custodes.katah_expended'&&
    e.payload?.playerId===unit.ownerId&&e.payload.unitId===root.id&&e.payload.katahName==='Calistus'&&
    e.payload.phase==='movement'&&e.payload.round===state.battle.round&&e.payload.turn===state.turn);
  return active?{active:true,moveThroughModels:true,moveBonus:getRosterDetachmentNames(roster).includes('Solar Watch')?2:0}:none;
}
export function getCalistusEffectiveMove(state,unit,model){
  const base=getBattleUnitMovement(state,unit,model);
  return Number.isFinite(base)?base+getCalistusMovementPermission(state,unit).moveBonus:null;
}
export function hasFormationMovementAction(state,unit){
  return getCombatFormationMembers(state,unit).some(member=>getBaseMovementAction(state,member.id));
}
