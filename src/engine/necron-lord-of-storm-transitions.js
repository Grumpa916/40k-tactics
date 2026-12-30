import { createEvent } from '../events/event.js';
import { appendHistoryEntry } from '../state/history.js';
import { getLordOfStormWindow } from '../rules/necron-lord-of-storm.js';
import { getLiveUnitVitals } from '../rules/live-unit-vitals.js';
import { getCasualtyLoadoutState, normalizeCasualtySelectionName } from '../rules/live-casualty-loadout.js';
import { getTyranidWargearRuleSet } from '../data/tyranid-wargear-rules.js';
import { getBattleRosterUnit } from '../rules/battle-unit-reference.js';

export function startLordOfStorm(state,{playerId,sourceId,targetIds=[],rangeConfirmed=false,phaseEndConfirmed=false}={}) {
 const window=getLordOfStormWindow(state,playerId);
 if(!window||window.sourceId!==sourceId||window.started)throw new Error('Lord of the Storm is not available at the end of this Command phase.');
 if(!Array.isArray(targetIds)||!targetIds.length||new Set(targetIds).size!==targetIds.length)throw new Error('Select each distinct enemy unit within 12″ of Imotekh.');
 if(targetIds.some(id=>!window.targets.some(unit=>unit.id===id)))throw new Error('Select only deployed enemy units.');
 if(rangeConfirmed!==true||phaseEndConfirmed!==true)throw new Error('Confirm 12″ range for every selected unit and the end of your Command phase.');
 return appendHistoryEntry(state,createEvent('necrons.lord_of_storm_started',{
  playerId,sourceId,targetIds,turnKey:window.turnKey,round:state.battle.round,turn:state.turn,phase:'command'
 }));
}

function applyMortalWounds(state,target,actualWounds,modelsAfter) {
 const vitals=getLiveUnitVitals(state,target);
 if(!Number.isInteger(vitals.wounds)||!Number.isInteger(vitals.models)||!Number.isInteger(vitals.startingModels))
  throw new Error('Confirm the target’s wounds and surviving models before recording this result.');
 if(!Number.isInteger(actualWounds)||actualWounds<0||actualWounds>vitals.wounds)throw new Error('Enter actual wounds lost, after defenses, within the target’s remaining wounds.');
 const woundsAfter=vitals.wounds-actualWounds,perModel=vitals.startingWounds/vitals.startingModels;
 if(!Number.isInteger(perModel)||perModel<1)throw new Error('Mixed wound profiles need a manual target status correction.');
 if(!Number.isInteger(modelsAfter)||modelsAfter<0||modelsAfter>vitals.models||
    (modelsAfter===0)!==(woundsAfter===0)||
    (modelsAfter>0&&(woundsAfter<modelsAfter||woundsAfter>modelsAfter*perModel)))
  throw new Error('Confirm the surviving model count after allocating mortal wounds at the table.');
 const removed=vitals.models-modelsAfter;
 let liveWargear=target.liveWargear;
 if(removed>0&&modelsAfter>0) {
  const roster=getBattleRosterUnit(state,target),rules=getTyranidWargearRuleSet(roster?.datasheetId);
  const casualty=getCasualtyLoadoutState(state,target);
  if(!rules||casualty?.requiresIdentity)throw new Error('Mixed or unreviewed equipment needs the manual casualty controls before recording this result.');
  const selections={...casualty.activeSelections};
  for(const item of rules.fixed??[])if(item.perModel){
   const key=normalizeCasualtySelectionName(item.name);selections[key]=Math.max(0,(selections[key]??0)-removed*item.perModel);
  }
  for(const slot of rules.slots??[])if(slot.perModel){
   const choices=slot.choices.filter(choice=>(selections[normalizeCasualtySelectionName(choice.name)]??0)>0);
   if(choices.length!==1)throw new Error('Choose the destroyed model’s weapon in the manual casualty controls.');
   const key=normalizeCasualtySelectionName(choices[0].name);selections[key]=Math.max(0,selections[key]-removed*slot.perModel);
  }
  for(const item of rules.optional??[])if(item.perModel){
   const key=normalizeCasualtySelectionName(item.name);
   if((selections[key]??0)===vitals.models*item.perModel)selections[key]=modelsAfter*item.perModel;
  }
  liveWargear={...target.liveWargear,source:'lord-of-storm-confirmed',modelsRemaining:modelsAfter,activeSelections:selections,undoSnapshot:null};
 }
 const mapReset=removed>0&&target.models?.length?{models:[],position:target.position??target.models.find(model=>model.position)?.position??null}:{};
 return {updated:{...target,wounds:woundsAfter,status:woundsAfter===0?'destroyed':target.status,
   ...(removed>0?{currentStrength:modelsAfter,liveWargear,...mapReset}:{})},
  woundsBefore:vitals.wounds,woundsAfter,modelsBefore:vitals.models,modelsAfter,mapModelsCollapsed:!!mapReset.models};
}

export function resolveLordOfStormTarget(state,{playerId,sourceId,targetId,roll,damageRoll=null,actualWounds=0,modelsAfter=null,modelsConfirmed=false}={}) {
 const window=getLordOfStormWindow(state,playerId);
 if(!window?.started||window.sourceId!==sourceId||window.started.turnKey!==window.turnKey||
    window.resolvedIds.has(targetId)||!window.started.targetIds.includes(targetId))
  throw new Error('Choose an unresolved Lord of the Storm target in the same Command phase.');
 if(!Number.isInteger(roll)||roll<1||roll>6)throw new Error('Enter the D6 result (1–6) for this target.');
 if(roll>1&&(!Number.isInteger(damageRoll)||damageRoll<1||damageRoll>3))throw new Error('Enter the D3 mortal wound result (1–3).');
 if(roll===1&&damageRoll!=null)throw new Error('A roll of 1 does not generate mortal wounds.');
 const generated=roll===1?0:damageRoll+(roll===6?3:0);
 if(!Number.isInteger(actualWounds)||actualWounds<0||actualWounds>generated)throw new Error('Actual wounds lost cannot exceed generated mortal wounds.');
 const target=state.units.find(unit=>unit.id===targetId);
 if(!target||target.status==='destroyed')throw new Error('The selected enemy unit is no longer on the battlefield.');
 if(modelsConfirmed!==true)throw new Error('Confirm remaining models and actual wounds lost after defensive rolls at the table.');
 const applied=applyMortalWounds(state,target,actualWounds,modelsAfter);
 const next={...state,units:state.units.map(unit=>unit.id===targetId?applied.updated:unit)};
 return appendHistoryEntry(next,createEvent('necrons.lord_of_storm_target_resolved',{
  playerId,sourceId,targetId,roll,damageRoll,generated,actualWounds,
  woundsBefore:applied.woundsBefore,woundsAfter:applied.woundsAfter,
  modelsBefore:applied.modelsBefore,modelsAfter:applied.modelsAfter,mapModelsCollapsed:applied.mapModelsCollapsed,
  turnKey:window.turnKey,round:state.battle.round,turn:state.turn,phase:'command'
 }));
}
