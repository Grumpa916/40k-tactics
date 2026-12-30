import { createEvent } from '../events/event.js';
import { appendHistoryEntry } from '../state/history.js';
import { getCanoptekSwarmOpportunities } from '../rules/necron-command-abilities.js';
import { reanimationKey } from '../rules/necron-reanimation.js';
import { getLiveUnitVitals } from '../rules/live-unit-vitals.js';
import { getCasualtyLoadoutState, normalizeCasualtySelectionName } from '../rules/live-casualty-loadout.js';
import { getTyranidWargearRuleSet } from '../data/tyranid-wargear-rules.js';

export function recordCanoptekSwarm(state,{playerId,spyderId,targetId,rangeConfirmed=false,placementConfirmed=false}={}) {
 const opportunity=getCanoptekSwarmOpportunities(state,playerId).find(entry=>entry.unitId===spyderId);
 if(!opportunity||opportunity.used)throw new Error('Choose a deployed Canoptek Spyder that has not used Canoptek Swarm this Command phase.');
 if(!opportunity.targets.some(entry=>entry.unitId===targetId))throw new Error('Choose a deployed Scarab Swarm with destroyed models.');
 if(rangeConfirmed!==true||placementConfirmed!==true)throw new Error('Confirm the Scarabs are within 6″ and each returned model is legally placed at the table.');
 const target=state.units.find(unit=>unit.id===targetId),vitals=getLiveUnitVitals(state,target);
 const delta=Math.min(opportunity.models,vitals.startingModels-vitals.models);
 const perModel=vitals.startingWounds/vitals.startingModels;
 if(!Number.isInteger(perModel)||perModel<=0||!Number.isInteger(vitals.wounds))throw new Error('The Scarab model and wound counts must be confirmed before returning models.');
 const casualty=getCasualtyLoadoutState(state,target),rules=getTyranidWargearRuleSet('necrons:canoptek-scarab-swarms');
 const selections={...casualty.activeSelections};
 for(const item of rules.fixed??[])if(item.perModel){
  const key=normalizeCasualtySelectionName(item.name);
  selections[key]=(selections[key]??0)+delta*item.perModel;
 }
 const anchor=target.position??target.models?.find(model=>model.position)?.position??null;
 const updated={...target,currentStrength:vitals.models+delta,wounds:vitals.wounds+delta*perModel,
  liveWargear:{...target.liveWargear,source:'canoptek-swarm-confirmed',modelsRemaining:vitals.models+delta,activeSelections:selections,undoSnapshot:null},
  ...(target.models?.length?{models:[],position:anchor}:{})};
 const next={...state,units:state.units.map(unit=>unit.id===targetId?updated:unit)};
 return appendHistoryEntry(next,createEvent('necrons.canoptek_swarm_recorded',{
  playerId,spyderId,targetId,modelsReturned:delta,modelsBefore:vitals.models,modelsAfter:updated.currentStrength,
  woundsBefore:vitals.wounds,woundsAfter:updated.wounds,rangeConfirmed:true,placementConfirmed:true,
  mapModelsCollapsed:!!target.models?.length,turnKey:reanimationKey(state),round:state.battle.round,turn:state.turn,phase:state.phase
 }));
}
