import { deploymentUnits, preparationStep, formationFor } from './event-preparation.js';
import { deploymentWorkspaceSummary } from './deployment-workspace.js';

export function getGrandIllusionOpportunity(state) {
 if(state?.battle?.status!=='deployment')return null;
 const stage=preparationStep(state);
 if(state.preparation?.mode!=='combined'&&stage!=='redeployment')return null;
 const carrier=(state.units??[]).find(unit=>unit.status!=='destroyed'&&
  state.armyRosters?.[unit.ownerId]?.faction==='Necrons'&&
  (state.armyRosters?.[unit.ownerId]?.units?.find(item=>item.id===unit.metadata?.rosterUnitId)?.datasheetId??unit.metadata?.datasheetId)==='necrons:ctan-shard-of-the-deceiver');
 if(!carrier)return null;
 const used=(state.history??[]).find(event=>event.type==='necrons.grand_illusion_recorded'&&event.payload?.playerId===carrier.ownerId);
 const allPlaced=state.preparation?.mode==='combined'
  ?deploymentWorkspaceSummary(state).every(summary=>summary.unplaced.length===0)
  :true;
 return {playerId:carrier.ownerId,carrierId:carrier.id,used:used?.payload??null,allPlaced,
  units:deploymentUnits(state).filter(unit=>unit.ownerId===carrier.ownerId)};
}
export function grandIllusionLocation(state,unit) {
 return formationFor(state,unit).kind==='reserve'||state.battlefieldMap?.declaredReserves?.[unit.id]
  ?'Strategic Reserves':state.battlefieldMap?.actualDeployment?.[unit.id]?'battlefield':'unplaced';
}
