import { confirmEmergencyCasualties, applyEmergencyCasualtyDetails } from '../rules/emergency-disembark-casualties.js';
import { createEvent } from '../events/event.js';
import { appendHistoryEntry } from '../state/history.js';
import { getBattleUnitDatasheet } from '../rules/battle-unit-reference.js';
import { getLiveUnitVitals } from '../rules/live-unit-vitals.js';
import { getEmergencyDisembarkBlock } from '../rules/emergency-disembark.js';
import { applyReserveTransfer } from './map-reserve-transitions.js';
import { recordCommandReroll } from './command-reroll-transitions.js';
import { setManualBattleShock } from './manual-battle-shock-transitions.js';

// Standalone passengers: physical dice and explicitly confirmed surviving models/wargear.
export function resolveEmergencyDisembark(state,{
  unitId,failedRolls,rerollResult=null,rerollConfirmed=false,timingConfirmed=false,
  actualHazardDamage,remainingModels,remainingWounds,position=null,placementConfirmed=false,
  removedModelIds=[],survivingSelections=null
}={}) {
  const blocked=getEmergencyDisembarkBlock(state,unitId);
  if(blocked) throw new Error(blocked);
  const unit=state.units.find(item=>item.id===unitId), transportId=unit.transportId;
  const before=getLiveUnitVitals(state,unit);
  if(timingConfirmed!==true||placementConfirmed!==true) throw new Error('Confirm the immediate destruction window, resolved physical hazards and legal placement or destruction.');
  if(!Number.isInteger(failedRolls)||failedRolls<0||failedRolls>before.models) throw new Error('Enter failed hazard rolls from zero to surviving model count.');
  const rerolled=rerollResult!==null;
  if(rerolled&&(!failedRolls||rerollConfirmed!==true||!Number.isInteger(rerollResult)||rerollResult<1||rerollResult>6))
    throw new Error('Confirm one failed, not previously re-rolled hazard die and its new physical result.');
  const finalFailures=failedRolls-(rerolled&&rerollResult>=3?1:0);
  // Single-datasheet standalone units: explicit keywords only. If unknown, stop rather than invent a multiplier.
  const keywords=getBattleUnitDatasheet(state,unit)?.keywords??unit.keywords;
  if(!Array.isArray(keywords)||!keywords.length) throw new Error('Passenger keywords must be known to calculate hazard mortal wounds.');
  const multiplier=keywords.some(k=>['VEHICLE','MONSTER'].includes(String(k).toUpperCase()))?3:1;
  const generated=finalFailures*multiplier;
  if(!Number.isInteger(actualHazardDamage)||actualHazardDamage<0||actualHazardDamage>Math.min(generated,before.wounds)) throw new Error('Actual hazard wounds lost must not exceed generated mortal wounds or remaining wounds.');
  if(!Number.isInteger(remainingModels)||remainingModels<0||remainingModels>before.models||
     !Number.isInteger(remainingWounds)||remainingWounds<0||remainingWounds>before.wounds-actualHazardDamage||
     (remainingModels===0)!==(remainingWounds===0)||remainingModels>remainingWounds)
    throw new Error('Enter consistent final surviving model and wound totals after hazards and placement.');
  const perModel=before.startingModels&&before.startingWounds?before.startingWounds/before.startingModels:null;
  if(Number.isInteger(perModel)&&remainingWounds>remainingModels*perModel) throw new Error('Remaining wounds exceed the surviving models’ capacity.');
  if(remainingModels===before.models && remainingWounds!==before.wounds-actualHazardDamage)
    throw new Error('Wounds lost without model casualties must match the actual hazard damage.');
  const casualties=confirmEmergencyCasualties(state,unit,before,remainingModels,{removedModelIds,survivingSelections});
  if(remainingModels&&(!position||!Number.isFinite(position.x)||!Number.isFinite(position.y)||position.x<0||position.x>60||position.y<0||position.y>44))
    throw new Error('Choose a legal tabletop-confirmed map position within 6 inches of the destroyed transport.');
  let next=rerolled?recordCommandReroll(state,{unitId,rollType:'hazard',hazardContext:'emergency-disembark',timingConfirmed:true,notRerolledConfirmed:true,legalRollConfirmed:true}):state;
  next={...next,units:next.units.map(item=>item.id===unitId?applyEmergencyCasualtyDetails(item,casualties,remainingModels):item)};
  if(remainingModels) {
    next=applyReserveTransfer(next,{unit:next.units.find(item=>item.id===unitId),destination:'battlefield',position,reason:'Emergency Disembark'});
    next={...next,units:next.units.map(item=>item.id===unitId?{...item,wounds:remainingWounds,currentStrength:remainingModels}:item)};
    next=setManualBattleShock(next,{unitId,battleShocked:true});
  } else {
    const formations={...next.preparation?.formations}; delete formations[unitId];
    const declaredReserves={...next.battlefieldMap?.declaredReserves}; delete declaredReserves[unitId];
    const actualDeployment={...next.battlefieldMap?.actualDeployment}; delete actualDeployment[unitId];
    next={...next,battlefieldMap:{...next.battlefieldMap,declaredReserves,actualDeployment},preparation:{...next.preparation,formations},units:next.units.map(item=>item.id===unitId?{...item,status:'destroyed',transportId:null,position:null,wounds:0,currentStrength:0}:item)};
  }
  return appendHistoryEntry(next,createEvent('unit.emergency_disembarked',{
    unitId,transportId,playerId:unit.ownerId,round:state.battle.round,turn:state.turn,phase:state.phase,
    failedRolls,rerollResult,finalFailures,mortalWoundsGenerated:generated,actualHazardDamage,
    modelsBefore:before.models,woundsBefore:before.wounds,remainingModels,remainingWounds,position:remainingModels?position:null,
    removedModelIds:remainingModels?removedModelIds:(unit.models??[]).map(model=>model.id),
    survivingSelections:casualties.selections
  }));
}
