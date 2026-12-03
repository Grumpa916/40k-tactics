import { getEffectiveMovementAction } from '../engine/movement-refinement-transitions.js';
import { getActiveSpaceMarineUnitDoctrines } from './space-marine-doctrines.js';
import { getLiveUnitVitals } from './live-unit-vitals.js';
import { getBattleUnitDatasheet } from './battle-unit-reference.js';
import { getDatasheetWeaponOptions } from './saved-roster-combat-profile.js';
import { getSpaceMarinesWargearRuleSet } from '../data/space-marines-wargear-rules.js';
import { attachmentParent, formationFor } from './event-preparation.js';

/** Read "Firing Deck N" only from text already stored on the transport. */
export function firingDeckCapacityFromText(text) {
  const match = String(text ?? '').match(/Firing Deck\s+(\d+)/i);
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isInteger(value) && value > 0 ? value : null;
}

function abilityText(ability) {
  if (!ability) return '';
  if (typeof ability === 'string') return ability;
  return `${ability.name ?? ''} ${ability.description ?? ''}`;
}

export function getFiringDeckCapacity(state, transport) {
  if (!transport) return null;
  const datasheet = getBattleUnitDatasheet(state, transport);
  const chunks = (datasheet?.abilities ?? []).map(abilityText);
  const roster = state?.armyRosters?.[transport.ownerId]?.units?.find(item => item.id === transport.metadata?.rosterUnitId);
  const datasheetId = roster?.datasheetId ?? transport.metadata?.datasheetId ?? datasheet?.id ?? null;
  chunks.push(...(getSpaceMarinesWargearRuleSet(datasheetId)?.manualWargearNotes ?? []));
  for (const chunk of chunks) {
    const capacity = firingDeckCapacityFromText(chunk);
    if (capacity) return capacity;
  }
  return null;
}

export function weaponIsHazardous(weapon) {
  const parts = [
    weapon?.abilities,
    weapon?.characteristics?.abilities,
    ...(Array.isArray(weapon?.keywords) ? weapon.keywords : [])
  ];
  return parts.some(part => /\bhazardous\b/i.test(String(part ?? ''))) || weapon?.characteristics?.hazardous === true;
}

function modelCount(state, unit) {
  const count = getLiveUnitVitals(state, unit).models;
  return Number.isInteger(count) && count > 0 ? count : null;
}

export function getEmbarkedPassengers(state, transport) {
  if (!transport) return [];
  return (state?.units ?? [])
    .filter(unit => unit && unit.id !== transport.id && unit.ownerId === transport.ownerId && unit.status !== 'destroyed')
    .filter(unit => {
      if (state.battle?.status === 'active') return unit.status === 'embarked' && unit.transportId === transport.id;
      const formation = formationFor(state, unit);
      return (unit.status === 'embarked' && unit.transportId === transport.id) ||
        (formation.kind === 'embarked' && formation.transportId === transport.id);
    })
    .sort((a, b) => String(a.id).localeCompare(String(b.id)));
}

const inTurn=(state,event)=>event.payload?.round===state.battle?.round&&event.payload?.turn===state.turn;
function passengerRoot(state,unit){
 const parent=state.units?.find(item=>item.id===attachmentParent(state,unit)&&item.status==='embarked'&&item.transportId===unit.transportId);
 return parent?.id??unit.id;
}
export function firingDeckEligiblePassengers(state,transport){
 if(!getFiringDeckCapacity(state,transport))return [];
 const activation=(state.history??[]).find(event=>inTurn(state,event)&&event.type==='shooting.unit_activated'&&event.payload?.unitId===transport.id&&event.payload.actionType==='shoot');
 const snapshot=activation?.payload?.firingDeckPassengerIds;
 return getEmbarkedPassengers(state,transport).filter(unit=>modelCount(state,unit)!==null&&
   (!snapshot||snapshot.includes(unit.id))&&!(state.history??[]).some(event=>inTurn(state,event)&&event.type==='shooting.unit_activated'&&
   [unit.id,passengerRoot(state,unit)].includes(event.payload?.unitId)&&(event.payload.actionType??'shoot')==='shoot'));
}
export function firingDeckAttacks(state,transportId){
 return (state.history??[]).filter(event=>inTurn(state,event)&&event.type==='combat.attack_resolved'&&event.payload?.phase==='shooting'&&
   event.payload.attackerId===transportId&&event.payload.firingDeck===true).map(event=>event.payload);
}
export function firingDeckHazardsResolved(state,transportId){
 return (state.history??[]).some(event=>inTurn(state,event)&&event.type==='firing_deck.hazardous_resolved'&&event.payload?.transportId===transportId);
}
export function getPendingFiringDeckHazardous(state,transportId=null){
 if(state.phase!=='shooting'||state.battle?.status!=='active')return [];
 const ids=transportId?[transportId]:[...new Set((state.units??[]).map(unit=>unit.id))];
 return ids.flatMap(id=>{
   const attacks=firingDeckAttacks(state,id).filter(attack=>attack.hazardousWeapon===true);
   return attacks.length&&!firingDeckHazardsResolved(state,id)?[{transportId:id,rollCount:attacks.length}]:[];
 });
}
export function isFiringDeckPassengerShootingRestricted(state,unitId){
 return (state.history??[]).some(event=>inTurn(state,event)&&event.type==='shooting.unit_activated'&&
   event.payload?.firingDeckPassengerIds?.includes(unitId));
}
function modelSlots(state,unit){
 const count=modelCount(state,unit);
 const ids=unit.models?.map(model=>model.id);
 return Array.from({length:count??0},(_,i)=>({id:ids?.length===count&&new Set(ids).size===count&&ids.every(Boolean)?String(ids[i]):'slot-'+(i+1),label:i+1}));
}
function isOneShot(weapon){
 return /\bone[ -]shot\b/i.test([weapon.abilities,weapon.characteristics?.abilities,...(weapon.keywords??[])].join(' '))||weapon.characteristics?.oneShot===true;
}
export function getFiringDeckWeaponOptions(state,transport){
 if(!transport||state.battle?.status!=='active'||state.phase!=='shooting'||transport.status!=='deployed'||
    transport.ownerId!==(state.activePlayer??state.battle.activePlayerId)||firingDeckHazardsResolved(state,transport.id))return [];
 const capacity=getFiringDeckCapacity(state,transport);
 const attacks=firingDeckAttacks(state,transport.id);
 const advanced=getEffectiveMovementAction(state,transport.id)?.movementType==='advance';
 const devastator=getActiveSpaceMarineUnitDoctrines(state,transport).includes('devastator');
 if(!capacity||attacks.length>=capacity)return [];
 return firingDeckEligiblePassengers(state,transport).flatMap(unit=>{
   const used=attacks.filter(attack=>attack.firingDeckPassengerId===unit.id);
   const weapons=getDatasheetWeaponOptions(state,unit,{type:'ranged',firingDeckSingleModel:true})
     .filter(weapon=>!isOneShot(weapon))
     .map(weapon=>devastator?{...weapon,characteristics:{...weapon.characteristics,assault:true}}:weapon)
     .filter(weapon=>!advanced||weapon.characteristics?.assault===true||/\bassault\b/i.test(String(weapon.abilities??'')));
   return modelSlots(state,unit).filter(model=>!used.some(attack=>attack.firingDeckModelId===model.id)).flatMap(model=>
     weapons.filter(weapon=>{
       // Unknown model-specific ownership is confirmed on the tabletop; known
       // aggregate equipped counts still cap how many copies may be recorded.
       const count=weapon.activeQuantity;
       const confirmed=!weapon.quantityUncertain&&weapon.quantityBasis!=='unit-profile'&&Number.isInteger(count);
       return !confirmed||used.filter(attack=>attack.firingDeckSelectionKey===weapon.firingDeckSelectionKey).length<count;
     }).map(weapon=>{
       const profileName=weapon.name;
       const label=(unit.name??unit.id)+' · model '+model.label+' · '+profileName;
       return {...weapon,id:weapon.id+':firing-deck:'+model.id,firingDeck:true,firingDeckTransportId:transport.id,
         firingDeckPassengerId:unit.id,firingDeckModelId:model.id,firingDeckModelNumber:model.label,
         firingDeckPassengerName:unit.name??unit.id,firingDeckCapacity:capacity,
         firingDeckRemaining:capacity-attacks.length,hazardousBearerId:weaponIsHazardous(weapon)?transport.id:null,
         name:label,displayName:label,profileName,sourceUnitId:transport.id,
         sourceUnitName:transport.name??transport.id,formationUnitId:transport.id};
     }));
 });
}
export function hazardousBearerForWeapon(weapon){
 return weapon?.firingDeck&&weaponIsHazardous(weapon)?weapon.firingDeckTransportId??null:null;
}
