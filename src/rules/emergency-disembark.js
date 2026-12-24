import { getDisembarkMode } from './disembark-modes.js';
import { attachmentParent } from './event-preparation.js';
import { getLiveUnitVitals } from './live-unit-vitals.js';
import { getLiveUnitPosition } from './spatial-context.js';

// A disembark may use the transport's last recorded position as an approximate
// map anchor. A missing anchor stays unknown until the player places the unit.
export function getDisembarkPlacementAnchor(state, transportId) {
  const transport=state.units?.find(unit=>unit.id===transportId);
  const position=transport?getLiveUnitPosition(state,transport):null;
  return Number.isFinite(position?.x)&&Number.isFinite(position?.y)&&
    position.x>=0&&position.x<=60&&position.y>=0&&position.y<=44 ? {...position} : null;
}

// Derived from saved unit state so an interrupted battle can recover pending passengers.
export function getPendingEmergencyDisembarks(state) {
  if(state.battle?.status!=='active') return [];
  return (state.units??[]).filter(unit=>unit.status==='embarked'&&!state.units.some(parent=>parent.id===attachmentParent(state,unit)&&parent.status==='embarked'&&parent.transportId===unit.transportId)&&
    state.units.some(transport=>transport.id===unit.transportId&&transport.ownerId===unit.ownerId&&transport.status==='destroyed'));
}
export function getEmergencyPassengerMembers(state, passenger) {
  if (!passenger) return [];
  return [passenger, ...(state.units??[]).filter(unit=>unit.status==='embarked' &&
    unit.ownerId===passenger.ownerId && unit.transportId===passenger.transportId &&
    attachmentParent(state,unit)===passenger.id)];
}
export function getEmergencyDisembarkBlock(state,unitId) {
  const passenger=getPendingEmergencyDisembarks(state).find(unit=>unit.id===unitId);
  if(!passenger) return 'Choose a passenger of a destroyed transport.';
  return validatePassengerVitals(state,passenger);
}
export function getCombatDisembarkBlock(state,unitId) {
  const passenger=state.units?.find(unit=>unit.id===unitId);
  if(state.battle?.status!=='active'||state.phase!=='movement'||passenger?.ownerId!==(state.activePlayer??state.battle?.activePlayerId)||passenger?.status!=='embarked')return 'Select an embarked unit in its owning Movement phase.';
  if(state.units.some(parent=>parent.id===attachmentParent(state,passenger)&&parent.status==='embarked'&&parent.transportId===passenger.transportId))return 'Resolve the attached formation together.';
  const mode=getDisembarkMode(state,passenger,{tacticalPlacementImpossible:true});
  if(mode.mode!=='combat')return mode.block??'Combat Disembark is only available when Tactical placement is impossible.';
  return validatePassengerVitals(state,passenger);
}
function validatePassengerVitals(state,passenger) {
  for(const member of getEmergencyPassengerMembers(state,passenger)) {
    const {models,wounds}=getLiveUnitVitals(state,member);
    if(!Number.isInteger(models)||models<1||!Number.isInteger(wounds)||wounds<1)
      return 'Confirm the surviving passenger model and wound totals before resolving.';
  }
  return null;
}
export function isEmergencyDisembarkChargeRestricted(state,unitId) {
  return (state.history??[]).some(event=>event.type==='unit.emergency_disembarked'&&
    event.payload?.unitId===unitId&&event.payload.round===state.battle?.round&&event.payload.turn===state.turn);
}
