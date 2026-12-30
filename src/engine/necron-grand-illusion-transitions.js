import { createEvent } from '../events/event.js';
import { appendHistoryEntry } from '../state/history.js';
import { getGrandIllusionOpportunity, grandIllusionLocation } from '../rules/necron-grand-illusion.js';

export function recordGrandIllusion(state,{playerId,unitIds=[],placementsConfirmed=false}={}) {
 const opportunity=getGrandIllusionOpportunity(state);
 if(!opportunity||opportunity.playerId!==playerId||opportunity.used)throw new Error('Grand Illusion is not available in this redeployment window.');
 if(!opportunity.allPlaced)throw new Error('Place both armies before resolving Grand Illusion.');
 if(!Array.isArray(unitIds)||unitIds.length>3||new Set(unitIds).size!==unitIds.length)throw new Error('Select no more than three distinct Necron units.');
 const eligible=new Set(opportunity.units.map(unit=>unit.id));
 if(unitIds.some(id=>!eligible.has(id)))throw new Error('Select only eligible Necron formations from this army.');
 if(unitIds.length&&placementsConfirmed!==true)throw new Error('Confirm the selected units were legally redeployed or placed into Strategic Reserves at the table.');
 const locations=unitIds.map(unitId=>{
  const unit=opportunity.units.find(item=>item.id===unitId),location=grandIllusionLocation(state,unit);
  if(location==='unplaced')throw new Error('Place or reserve each selected unit before recording Grand Illusion.');
  return {unitId,location};
 });
 return appendHistoryEntry(state,createEvent('necrons.grand_illusion_recorded',{
  playerId,carrierId:opportunity.carrierId,unitIds,locations,declined:unitIds.length===0,
  stage:state.preparation?.mode==='combined'?'combined-deployment':'redeployment'
 }));
}
