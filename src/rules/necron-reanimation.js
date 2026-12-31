import { getBattleRosterUnit, getCombatFormationRoot, getCombatFormationMembers } from './battle-unit-reference.js';
import { getLiveUnitVitals } from './live-unit-vitals.js';
import { getCasualtyLoadoutState } from './live-casualty-loadout.js';
import { getTyranidWargearRuleSet } from '../data/tyranid-wargear-rules.js';

const necronRoster = (state,playerId) => String(state?.armyRosters?.[playerId]?.faction??'').toLowerCase()==='necrons';
export const necronId = (state,unit) => getBattleRosterUnit(state,unit)?.datasheetId ?? unit?.metadata?.datasheetId;
export const reanimationKey = state => `${state?.battle?.round}:${state?.turn}`;
export function getNecronHealingCandidate(state,unit,{damageByUnitId=null}={}) {
 if(!unit||unit.status!=='deployed'||String(necronId(state,unit)).startsWith('necrons:')===false)return null;
 const vitals=getLiveUnitVitals(state,unit,{damageByUnitId});
 const ownMissing=Number.isInteger(vitals.startingWounds)&&Number.isInteger(vitals.wounds)?vitals.startingWounds-vitals.wounds:0;
 const attachedMissing=getCombatFormationMembers(state,unit).filter(member=>member.id!==unit.id)
  .reduce((sum,member)=>{const health=getLiveUnitVitals(state,member,{damageByUnitId});return sum+(Number.isInteger(health.startingWounds)&&Number.isInteger(health.wounds)?health.startingWounds-health.wounds:0);},0);
 const missing=ownMissing+attachedMissing;
 const casualty=missing>0?getCasualtyLoadoutState(state,unit,{vitals}):null;
 const perModel=Number.isInteger(vitals.startingModels)&&vitals.startingModels>0?vitals.startingWounds/vitals.startingModels:null;
 const canRestoreModels=Number.isInteger(perModel)&&perModel>0&&Number.isInteger(vitals.models)&&
  !casualty?.requiresIdentity&&!!getTyranidWargearRuleSet(necronId(state,unit));
 const woundedCapacity=Number.isInteger(vitals.models)&&Number.isInteger(perModel)?Math.max(0,vitals.models*perModel-vitals.wounds):0;
 return {unitId:unit.id,name:unit.name,vitals,missing,canRestoreModels,woundedCapacity,manualOnly:attachedMissing>0,
  needsLoadoutReview:missing>woundedCapacity&&!canRestoreModels,warrior:necronId(state,unit)==='necrons:necron-warriors'};
}
export function getNecronReanimationOpportunities(state,playerId) {
 if(state?.battle?.status!=='active'||state.phase!=='command'||(state.activePlayer??state.battle.activePlayerId)!==playerId||!necronRoster(state,playerId))return [];
 const key=reanimationKey(state);
 // A single pass replaces a history scan for every unit and every vitals or
 // loadout lookup. This index lives only for this evaluation.
 const damageByUnitId=new Map(),usedUnitIds=new Set();
 for(const event of state.history??[]){
  const p=event.payload??{};
  if(event.type==='combat.attack_resolved'){
   const id=p.allocationTargetId??p.targetId;
   if(id!=null)damageByUnitId.set(id,(damageByUnitId.get(id)??0)+(p.actualDamage??p.result?.damage?.totalDamage??0));
  }
  if(event.type==='necrons.reanimation_recorded'&&p.turnKey===key&&p.kind==='command')usedUnitIds.add(p.unitId);
 }
 return (state.units??[]).filter(unit=>unit.ownerId===playerId&&unit.status==='deployed'&&getCombatFormationRoot(state,unit)?.id===unit.id&&String(necronId(state,unit)).startsWith('necrons:'))
  .map(unit=>{
   return {...getNecronHealingCandidate(state,unit,{damageByUnitId}),used:usedUnitIds.has(unit.id)};
  }).filter(entry=>entry.missing>0);
}

export function getNecronReanimationSources(state,playerId) {
 const deployed=(state.units??[]).filter(unit=>unit.ownerId===playerId&&unit.status==='deployed');
 return {
  reanimators:deployed.filter(unit=>necronId(state,unit)==='necrons:canoptek-reanimator'),
  projectors:deployed.filter(unit=>necronId(state,unit)==='necrons:canoptek-macrocytes'&&
   getBattleRosterUnit(state,unit)?.equippedWargear?.some(item=>item.name==='Atomiser beam and nanoscarab projector'&&item.quantity>0))
 };
}
