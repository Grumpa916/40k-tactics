import { attachmentParent } from './event-preparation.js';
import { getLiveUnitVitals } from './live-unit-vitals.js';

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
