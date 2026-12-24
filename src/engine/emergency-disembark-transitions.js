import { confirmEmergencyCasualties, applyEmergencyCasualtyDetails } from '../rules/emergency-disembark-casualties.js';
import { createEvent } from '../events/event.js';
import { appendHistoryEntry } from '../state/history.js';
import { getBattleUnitDatasheet } from '../rules/battle-unit-reference.js';
import { getLiveUnitVitals } from '../rules/live-unit-vitals.js';
import { getEmergencyDisembarkBlock, getEmergencyPassengerMembers, getCombatDisembarkBlock, getDisembarkPlacementAnchor } from '../rules/emergency-disembark.js';
import { applyReserveTransfer } from './map-reserve-transitions.js';
import { recordCommandReroll } from './command-reroll-transitions.js';
import { setManualBattleShock } from './manual-battle-shock-transitions.js';

// Standalone passengers: physical dice and explicitly confirmed surviving models/wargear.
export function resolveEmergencyDisembark(state,input={}) {
  return resolveHazardDisembark(state,input,false);
}
export function resolveCombatDisembark(state,input={}) {
  if(input.tacticalPlacementImpossible!==true) throw new Error('Confirm Tactical placement is impossible before Combat Disembark.');
  return resolveHazardDisembark(state,input,true);
}
function validatePlacementEngagement(state,unit,remainingModels,ids=[],confirmed=false) {
  if(!Array.isArray(ids)||new Set(ids).size!==ids.length||ids.some(id=>!state.units.some(enemy=>enemy.id===id&&enemy.status==='deployed'&&enemy.ownerId!==unit.ownerId)))throw new Error('Choose distinct deployed enemy units for confirmed engagement.');
  if(ids.length&&(!remainingModels||confirmed!==true))throw new Error('Confirm legal engaged placement with those enemies before recording.');
  return ids;
}
function resolvePlacementAnchor(state,transportId,requested) {
  if(requested==null) return getDisembarkPlacementAnchor(state,transportId);
  if(!Number.isFinite(requested.x)||!Number.isFinite(requested.y)||requested.x<0||requested.x>60||requested.y<0||requested.y>44)
    throw new Error('The selected map position must be within the battlefield.');
  return {x:requested.x,y:requested.y};
}
function resolveHazardDisembark(state,{
  unitId,failedRolls,rerollResult=null,rerollPerformed=false,rerollConfirmed=false,timingConfirmed=false,
  actualHazardDamage,remainingModels,remainingWounds,position:requestedPosition=null,placementConfirmed=false,
  removedModelIds=[],survivingSelections=null,memberResults=null,engagedEnemyIds=[],engagedPlacementConfirmed=false
}={},combat=false) {
  const blocked=combat?getCombatDisembarkBlock(state,unitId):getEmergencyDisembarkBlock(state,unitId);
  const hazardContext=combat?'combat-disembark':'emergency-disembark';
  const reason=combat?'Combat Disembark':'Emergency Disembark';
  const eventType=combat?'unit.combat_disembarked':'unit.emergency_disembarked';
  const disembark=combat?{mode:'combat',distance:6,movementRestricted:true,chargeRestricted:true}:null;
  if(blocked) throw new Error(blocked);
  const unit=state.units.find(item=>item.id===unitId), transportId=unit.transportId;
  const members=getEmergencyPassengerMembers(state,unit);
  if(members.length>1) return resolveAttachedEmergency(state,unit,members,{failedRolls,rerollResult,rerollPerformed,rerollConfirmed,timingConfirmed,placementConfirmed,memberResults},combat);
  const before=getLiveUnitVitals(state,unit);
  if(timingConfirmed!==true||placementConfirmed!==true) throw new Error('Confirm timing, physical hazards and legal placement or destruction.');
  if(!Number.isInteger(failedRolls)||failedRolls<0||failedRolls>before.models) throw new Error('Enter failed hazard rolls from zero to surviving model count.');
  const rerolled=rerollPerformed===true||rerollResult!==null;
  if(rerolled&&(rerollConfirmed!==true||(!rerollPerformed&&(!failedRolls||!Number.isInteger(rerollResult)||rerollResult<1||rerollResult>6))))
    throw new Error('Confirm one failed, not previously re-rolled hazard die and its new physical result.');
  const finalFailures=failedRolls-(!rerollPerformed&&rerolled&&rerollResult>=3?1:0);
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
  if((combat||remainingModels===before.models) && remainingWounds!==before.wounds-actualHazardDamage)
    throw new Error('Wounds lost without model casualties must match the actual hazard damage.');
  const engagements=validatePlacementEngagement(state,unit,remainingModels,engagedEnemyIds,engagedPlacementConfirmed);
  const casualties=confirmEmergencyCasualties(state,unit,before,remainingModels,{removedModelIds,survivingSelections});
  const position=remainingModels?resolvePlacementAnchor(state,transportId,requestedPosition):null;
  let next=rerolled?recordCommandReroll(state,{unitId,rollType:'hazard',hazardContext,timingConfirmed:true,notRerolledConfirmed:true,legalRollConfirmed:true}):state;
  next={...next,units:next.units.map(item=>item.id===unitId?applyEmergencyCasualtyDetails(item,casualties,remainingModels):item)};
  if(remainingModels) {
    next=applyReserveTransfer(next,{unit:next.units.find(item=>item.id===unitId),destination:'battlefield',position,reason,disembark});
    next={...next,units:next.units.map(item=>item.id===unitId?{...item,wounds:remainingWounds,currentStrength:remainingModels}:item)};
    next=setManualBattleShock(next,{unitId,battleShocked:true});
  } else {
    const formations={...next.preparation?.formations}; delete formations[unitId];
    const declaredReserves={...next.battlefieldMap?.declaredReserves}; delete declaredReserves[unitId];
    const actualDeployment={...next.battlefieldMap?.actualDeployment}; delete actualDeployment[unitId];
    next={...next,battlefieldMap:{...next.battlefieldMap,declaredReserves,actualDeployment},preparation:{...next.preparation,formations},units:next.units.map(item=>item.id===unitId?{...item,status:'destroyed',transportId:null,position:null,wounds:0,currentStrength:0}:item)};
  }
  return appendHistoryEntry(next,createEvent(eventType,{
    unitId,transportId,...(combat?{disembarkMode:'combat',chargeRestricted:true,movementRestricted:true,setupDistance:6}:{}),playerId:unit.ownerId,round:state.battle.round,turn:state.turn,phase:state.phase,
    failedRolls,rerollResult,...(rerollPerformed?{rerollPerformed:true,failedRollsAreFinal:true}:{}),finalFailures,mortalWoundsGenerated:generated,actualHazardDamage,
    modelsBefore:before.models,woundsBefore:before.wounds,remainingModels,remainingWounds,position:remainingModels?position:null,
    ...(remainingModels?{positionSource:requestedPosition?'map-selection':position?'transport-anchor':'unrecorded'}:{}),
    removedModelIds:remainingModels?removedModelIds:(unit.models??[]).map(model=>model.id),
    survivingSelections:casualties.selections,engagedEnemyIds:engagements
  }));
}

 // A formation has one dice pool and at most one Command Re-roll. Per-member
 // damage, placement and casualties are confirmed at the physical tabletop.
function resolveAttachedEmergency(state,root,members,{failedRolls,rerollResult,rerollPerformed=false,rerollConfirmed,timingConfirmed,placementConfirmed,memberResults},combat=false) {
  const hazardContext=combat?'combat-disembark':'emergency-disembark';
  const eventType=combat?'unit.combat_disembarked':'unit.emergency_disembarked';
  if(timingConfirmed!==true || placementConfirmed!==true)
    throw new Error('Confirm the immediate destruction window, resolved physical hazards and legal placement or destruction.');
  if(!Array.isArray(memberResults)||memberResults.length!==members.length||
     new Set(memberResults.map(result=>result?.unitId)).size!==members.length||
     members.some(member=>!memberResults.some(result=>result?.unitId===member.id)))
    throw new Error('Attached passenger formations require one explicit result for every member.');
  const before=members.map(member=>getLiveUnitVitals(state,member));
  const totalModels=before.reduce((sum,v)=>sum+v.models,0);
  if(!Number.isInteger(failedRolls)||failedRolls<0||failedRolls>totalModels)
    throw new Error('Enter failed hazard rolls from zero to surviving formation model count.');
  const rerolled=rerollPerformed===true||rerollResult!==null;
  if(rerolled&&(rerollConfirmed!==true||(!rerollPerformed&&(!failedRolls||!Number.isInteger(rerollResult)||rerollResult<1||rerollResult>6))))
    throw new Error('Confirm one failed, not previously re-rolled hazard die and its new physical result.');
  const multipliers=members.map(member=>{
    const keywords=getBattleUnitDatasheet(state,member)?.keywords??member.keywords;
    if(!Array.isArray(keywords)||!keywords.length) throw new Error('Passenger keywords must be known to calculate hazard mortal wounds.');
    return keywords.some(k=>['VEHICLE','MONSTER'].includes(String(k).toUpperCase()))?3:1;
  });
  const finalFailures=failedRolls-(!rerollPerformed&&rerolled&&rerollResult>=3?1:0);
  const generated=finalFailures*(multipliers.every(value=>value===3)?3:1);
  const allocations=members.map((member,index)=>{
    const v=before[index],result=memberResults.find(item=>item.unitId===member.id);
    const {actualHazardDamage,remainingModels,remainingWounds}=result;
    const position=remainingModels?resolvePlacementAnchor(state,root.transportId,result.position):null;
    if(!Number.isInteger(actualHazardDamage)||actualHazardDamage<0||actualHazardDamage>v.wounds)
      throw new Error('Invalid actual hazard damage for '+member.id+'.');
    if(!Number.isInteger(remainingModels)||remainingModels<0||remainingModels>v.models||
       !Number.isInteger(remainingWounds)||remainingWounds<0||remainingWounds>v.wounds-actualHazardDamage||
       (remainingModels===0)!==(remainingWounds===0)||remainingModels>remainingWounds)
      throw new Error('Enter consistent final surviving model and wound totals for '+member.id+'.');
    const perModel=v.startingModels&&v.startingWounds?v.startingWounds/v.startingModels:null;
    if(Number.isInteger(perModel)&&remainingWounds>remainingModels*perModel) throw new Error('Remaining wounds exceed the surviving models’ capacity.');
    if((combat||remainingModels===v.models)&&remainingWounds!==v.wounds-actualHazardDamage)
      throw new Error('Wounds lost without model casualties must match the actual hazard damage.');
    const casualties=confirmEmergencyCasualties(state,member,v,remainingModels,result);
    const engagements=validatePlacementEngagement(state,member,remainingModels,result.engagedEnemyIds,result.engagedPlacementConfirmed);
    return {member,v,result:{...result,position,positionSource:result.position?'map-selection':position?'transport-anchor':'unrecorded'},casualties,engagements};
  });
  const totalDamage=allocations.reduce((sum,a)=>sum+a.result.actualHazardDamage,0);
  if(totalDamage>generated) throw new Error('Actual formation hazard damage must not exceed generated mortal wounds.');
  let next=rerolled?recordCommandReroll(state,{unitId:root.id,rollType:'hazard',hazardContext,timingConfirmed:true,notRerolledConfirmed:true,legalRollConfirmed:true}):state;
  const formations={...next.preparation?.formations}, declaredReserves={...next.battlefieldMap?.declaredReserves}, actualDeployment={...next.battlefieldMap?.actualDeployment};
  const updated=new Map();
  for(const {member,result,casualties} of allocations) {
    const {remainingModels,remainingWounds,position}=result;
    const placed=remainingModels>0;
    delete declaredReserves[member.id]; delete actualDeployment[member.id];
    if(placed) formations[member.id]={kind:'field'}; else delete formations[member.id];
    const unit=applyEmergencyCasualtyDetails(member,casualties,remainingModels);
    updated.set(member.id,{...unit,status:placed?'deployed':'destroyed',transportId:null,position:placed&&position?{...position}:null,
      wounds:remainingWounds,currentStrength:remainingModels,
      ...(Array.isArray(unit.models)?{models:placed?unit.models.map(model=>({...model,position:position?{...position}:null})):[]}: {})});
  }
  next={...next,preparation:{...next.preparation,formations},battlefieldMap:{...next.battlefieldMap,declaredReserves,actualDeployment},units:next.units.map(unit=>updated.get(unit.id)??unit)};
  for(const {member,v,result,casualties,engagements} of allocations) {
    const {remainingModels,remainingWounds,position,actualHazardDamage,removedModelIds=[]}=result;
    if(remainingModels) next=setManualBattleShock(next,{unitId:member.id,battleShocked:true});
    next=appendHistoryEntry(next,createEvent(eventType,{
      unitId:member.id,transportId:root.transportId,formationId:root.id,...(combat?{disembarkMode:'combat',chargeRestricted:true,movementRestricted:true,setupDistance:6}:{}),playerId:member.ownerId,round:state.battle.round,turn:state.turn,phase:state.phase,
      ...(member.id===root.id?{failedRolls,rerollResult,...(rerollPerformed?{rerollPerformed:true,failedRollsAreFinal:true}:{}),finalFailures,mortalWoundsGenerated:generated,formationHazardDamage:totalDamage}:{}),
      actualHazardDamage,modelsBefore:v.models,woundsBefore:v.wounds,remainingModels,remainingWounds,position:remainingModels?position:null,
      ...(remainingModels?{positionSource:result.positionSource}:{}),
      removedModelIds:remainingModels?removedModelIds:(member.models??[]).map(model=>model.id),survivingSelections:casualties.selections,engagedEnemyIds:engagements
    }));
  }
  return next;
}
