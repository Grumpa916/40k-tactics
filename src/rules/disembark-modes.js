import { getEffectiveMovementAction } from '../engine/movement-refinement-transitions.js';
import { getBattleUnitDatasheet } from './battle-unit-reference.js';

const current = (state,event) => event.payload?.turn===state.turn &&
  event.payload?.round===state.battle?.round && event.payload?.phase==='movement';

export function getDisembarkMode(state,passenger,{tacticalPlacementImpossible=false,assaultPermissionConfirmed=false,shockPermissionConfirmed=false}={}) {
  const transport=state.units?.find(unit=>unit.id===passenger?.transportId&&unit.ownerId===passenger.ownerId);
  if(!transport||transport.status!=='deployed') return {block:'Select a deployed friendly transport.'};
  const history=state.history??[];
  if(history.some(event=>event.type==='unit.embarked'&&current(state,event)&&event.payload.unitId===passenger.id&&
    (!event.payload.transportId||event.payload.transportId===transport.id)))return {block:'A unit cannot disembark from a transport it embarked in this phase.'};
  const movement=getEffectiveMovementAction(state,transport.id)?.movementType;
  const ingress=history.some(event=>event.type==='unit.arrived_from_reserves'&&current(state,event)&&event.payload.unitId===transport.id);
  const abilities=(getBattleUnitDatasheet(state,transport)?.abilities??[]).map(ability=>typeof ability==='string'?ability:ability?.name??'');
  const has=name=>abilities.some(value=>value.toLowerCase()===name.toLowerCase());
  if(movement==='fall_back')return {block:'Disembarkation after a Fall Back is not supported by the core modes.'};
  if(movement==='special')return {block:'Confirm the transport movement type before disembarking.'};
  if(movement==='advance'){
    if(!(has('Assault Vehicle')||has('Rapid Disembarkation')||shockPermissionConfirmed===true))return {block:'An Advanced transport requires a confirmed Shock Disembark permission.'};
    return {mode:'shock',distance:3,chargeRestricted:true,movementRestricted:true};
  }
  if(ingress||movement==='normal'){
    if(tacticalPlacementImpossible)return {block:'After a Normal or Ingress move, legal Rapid or Assault placement is required.'};
    if(!ingress&&(has('Assault Ramp')||assaultPermissionConfirmed===true))return {mode:'assault',distance:3,chargeRestricted:false,movementRestricted:true};
    return {mode:'rapid',distance:3,chargeRestricted:true,movementRestricted:true,ingress};
  }
  if(tacticalPlacementImpossible)return {mode:'combat',distance:6,chargeRestricted:true,movementRestricted:true,hazards:true};
  return {mode:'tactical',distance:3,chargeRestricted:false,movementRestricted:false};
}
export function getRecordedDisembarkMode(state,unitId){
  return (state.history??[]).findLast(event=>['unit.disembarked','unit.combat_disembarked'].includes(event.type)&&
    event.payload?.unitId===unitId&&event.payload.turn===state.turn&&event.payload.round===state.battle?.round&&
    event.payload.disembarkMode)?.payload??null;
}
export function isDisembarkMovementRestricted(state,unitId){
  return getRecordedDisembarkMode(state,unitId)?.movementRestricted===true ||
    (state.history??[]).some(event=>event.type==='unit.emergency_disembarked'&&event.payload?.phase==='movement'&&event.payload?.unitId===unitId&&
      event.payload.turn===state.turn&&event.payload.round===state.battle?.round);
}
export function isOrdinaryDisembarkChargeRestricted(state,unitId){
  return getRecordedDisembarkMode(state,unitId)?.chargeRestricted===true;
}
