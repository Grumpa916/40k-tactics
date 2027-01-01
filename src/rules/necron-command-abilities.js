import { getLiveUnitVitals } from './live-unit-vitals.js';
import { getCasualtyLoadoutState } from './live-casualty-loadout.js';
import { getTyranidWargearRuleSet } from '../data/tyranid-wargear-rules.js';
import { necronId, reanimationKey } from './necron-reanimation.js';

export function getCanoptekSwarmOpportunities(state,playerId) {
 if(state?.battle?.status!=='active'||state.phase!=='command'||
    (state.activePlayer??state.battle.activePlayerId)!==playerId||
    String(state.armyRosters?.[playerId]?.faction).toLowerCase()!=='necrons')return [];
 const targets=(state.units??[]).filter(unit=>unit.ownerId===playerId&&unit.status==='deployed'&&necronId(state,unit)==='necrons:canoptek-scarab-swarms')
  .map(unit=>({unit,vitals:getLiveUnitVitals(state,unit),loadout:getCasualtyLoadoutState(state,unit)}))
  .filter(entry=>Number.isInteger(entry.vitals.models)&&entry.vitals.models>0&&entry.vitals.models<entry.vitals.startingModels&&
    !!getTyranidWargearRuleSet(necronId(state,entry.unit))&&!entry.loadout.requiresIdentity);
 return (state.units??[]).filter(unit=>unit.ownerId===playerId&&unit.status==='deployed'&&necronId(state,unit)==='necrons:canoptek-spyders')
  .map(unit=>({unitId:unit.id,models:getLiveUnitVitals(state,unit).models,
   used:(state.history??[]).some(event=>event.type==='necrons.canoptek_swarm_recorded'&&event.payload?.spyderId===unit.id&&event.payload?.turnKey===reanimationKey(state)),
   targets:targets.map(entry=>({unitId:entry.unit.id,name:entry.unit.name,missingModels:entry.vitals.startingModels-entry.vitals.models}))}))
  .filter(entry=>Number.isInteger(entry.models)&&entry.models>0&&entry.targets.length);
}
