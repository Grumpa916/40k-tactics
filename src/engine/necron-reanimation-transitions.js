import { createEvent } from '../events/event.js';
import { appendHistoryEntry } from '../state/history.js';
import { getNecronReanimationOpportunities, getNecronReanimationSources, necronId, reanimationKey } from '../rules/necron-reanimation.js';
import { getCasualtyLoadoutState, normalizeCasualtySelectionName } from '../rules/live-casualty-loadout.js';
import { getTyranidWargearRuleSet } from '../data/tyranid-wargear-rules.js';

export function healNecronUnit(state,opportunity,healing,placementConfirmed) {
 const {vitals,unitId}=opportunity;
 if(opportunity.manualOnly)throw new Error('An attached model has lost wounds. Confirm allocation within the combined unit at the table before changing its live wound totals.');
 const afterWounds=Math.min(vitals.startingWounds,vitals.wounds+healing);
 const perModel=vitals.startingWounds/vitals.startingModels;
 const afterModels=Number.isInteger(perModel)&&Number.isInteger(vitals.models)?Math.min(vitals.startingModels,Math.max(vitals.models,Math.ceil(afterWounds/perModel))):vitals.models;
 if(afterModels>vitals.models&&!opportunity.canRestoreModels)throw new Error('Restoring a model needs a confirmed surviving model loadout; this unit has mixed or unreviewed equipment.');
 if(afterModels>vitals.models&&placementConfirmed!==true)throw new Error('Confirm legal placement of returned models in unit coherency at the table.');
 const unit=state.units.find(item=>item.id===unitId);
 let liveWargear=unit.liveWargear;
 if(afterModels>vitals.models) {
  const casualty=getCasualtyLoadoutState(state,unit),rules=getTyranidWargearRuleSet(necronId(state,unit));
  const delta=afterModels-vitals.models,activeSelections={...casualty.activeSelections};
  for(const item of rules.fixed??[])if(item.perModel){const key=normalizeCasualtySelectionName(item.name);activeSelections[key]=(activeSelections[key]??0)+delta*item.perModel;}
  for(const slot of rules.slots??[])if(slot.perModel){
   const present=slot.choices.filter(choice=>(activeSelections[normalizeCasualtySelectionName(choice.name)]??0)>0);
   if(present.length!==1)throw new Error('Choose the returned model’s weapon before applying Reanimation.');
   const key=normalizeCasualtySelectionName(present[0].name);activeSelections[key]+=delta*slot.perModel;
  }
  for(const item of rules.optional??[])if(item.perModel){
   const key=normalizeCasualtySelectionName(item.name),amount=activeSelections[key]??0;
   if(amount===vitals.models*item.perModel)activeSelections[key]=amount+delta*item.perModel;
  }
  liveWargear={...unit.liveWargear,source:'necron-reanimation-confirmed',modelsRemaining:afterModels,activeSelections,undoSnapshot:null};
 }
 // Returned models need tabletop placement. Preserve a single map marker until
 // the player expands the squad again, rather than retain stale model positions.
 const mapReset=afterModels>vitals.models&&unit.models?.length
  ?{models:[],position:unit.position??unit.models.find(model=>model.position)?.position??null}:{};
 const updated={...unit,wounds:afterWounds,...(afterModels!==vitals.models?{currentStrength:afterModels,liveWargear,...mapReset}:{})};
 return {state:{...state,units:state.units.map(item=>item.id===unitId?updated:item)},
  woundsBefore:vitals.wounds,woundsAfter:afterWounds,modelsBefore:vitals.models,modelsAfter:afterModels,
  placementConfirmed:afterModels>vitals.models,mapModelsCollapsed:!!mapReset.models};
}

export function recordNecronReanimation(state,{playerId,unitId,roll,rerolled=false,reanimatorUnitId=null,reanimatorRoll=null,projectorUnitId=null,rangeConfirmed=false,placementConfirmed=false}={}) {
 const opportunity=getNecronReanimationOpportunities(state,playerId).find(entry=>entry.unitId===unitId);
 if(!opportunity||opportunity.used)throw new Error('Choose an injured Necron unit in its own Command phase that has not reanimated this phase.');
 if(opportunity.manualOnly)throw new Error('An attached model has lost wounds. Confirm allocation within the combined unit at the table before changing its live wound totals.');
 if(!Number.isInteger(roll)||roll<1||roll>3)throw new Error('Enter the final D3 Reanimation roll (1–3).');
 if(rerolled&&!opportunity.warrior)throw new Error('Only Necron Warriors can re-roll this Reanimation die.');
 const sources=getNecronReanimationSources(state,playerId);
 const reanimator=sources.reanimators.find(unit=>unit.id===reanimatorUnitId);
 const projector=sources.projectors.find(unit=>unit.id===projectorUnitId);
 if(reanimatorUnitId&&!reanimator)throw new Error('Choose a deployed friendly Canoptek Reanimator.');
 if(projectorUnitId&&!projector)throw new Error('Choose a deployed Macrocyte unit equipped with a nanoscarab projector.');
 if(reanimator && (!Number.isInteger(reanimatorRoll)||reanimatorRoll<1||reanimatorRoll>3))throw new Error('Enter the separate D3 Reanimator aura roll.');
 if(!reanimator&&reanimatorRoll!=null)throw new Error('A Reanimator aura roll needs its source unit.');
 if((reanimator||projector)&&rangeConfirmed!==true)throw new Error('Confirm the 3″ range to each selected source at the table.');
 if(projector&&(state.history??[]).some(event=>
    ['necrons.reanimation_recorded','necrons.resurrection_orb_recorded'].includes(event.type)&&
    event.payload?.projectorUnitId===projectorUnitId&&event.payload?.round===state.battle.round))
  throw new Error('This nanoscarab projector has already been used this battle round.');
 const healing=roll+(reanimatorRoll??0)+(projector?1:0);
 const applied=healNecronUnit(state,opportunity,healing,placementConfirmed);
 return appendHistoryEntry(applied.state,createEvent('necrons.reanimation_recorded',{
  kind:'command',unitId,playerId,roll,rerolled,reanimatorUnitId,reanimatorRoll,projectorUnitId,
  ...Object.fromEntries(Object.entries(applied).filter(([key])=>key!=='state')),
  healing,turnKey:reanimationKey(state),round:state.battle.round,turn:state.turn,phase:state.phase
 }));
}
