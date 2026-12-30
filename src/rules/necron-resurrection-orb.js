import { getBattleRosterUnit, getBattleUnitDatasheet, getCombatFormationRoot } from './battle-unit-reference.js';
import { getNecronHealingCandidate, necronId, reanimationKey } from './necron-reanimation.js';

const ownUnitOrbIds=new Set(['necrons:overlord','necrons:overlord-with-translocation-shroud','necrons:lokhust-lord']);
function equippedOrb(state,unit) {
 if(necronId(state,unit)==='necrons:overlord-with-translocation-shroud')return true;
 return getBattleRosterUnit(state,unit)?.equippedWargear?.some(item=>/resurrection orb/i.test(item.name)&&item.quantity>0)===true;
}
function eligibleBargeTarget(state,unit) {
 const keywords=getBattleUnitDatasheet(state,unit)?.keywords??unit.keywords??[];
 return keywords.some(word=>['INFANTRY','MOUNTED'].includes(String(word).toUpperCase()));
}

export function getResurrectionOrbOpportunities(state,playerId) {
 if(state?.battle?.status!=='active'||String(state.armyRosters?.[playerId]?.faction).toLowerCase()!=='necrons')return [];
 const key=reanimationKey(state);
 const turnUsed=(state.history??[]).some(event=>event.type==='necrons.resurrection_orb_recorded'&&event.payload?.playerId===playerId&&event.payload?.turnKey===key);
 const targets=(state.units??[]).filter(unit=>unit.ownerId===playerId&&unit.status==='deployed'&&getCombatFormationRoot(state,unit)?.id===unit.id)
  .map(unit=>getNecronHealingCandidate(state,unit)).filter(candidate=>candidate?.missing>0&&!candidate.manualOnly);
 return (state.units??[]).filter(unit=>unit.ownerId===playerId&&unit.status==='deployed'&&
   (necronId(state,unit)==='necrons:catacomb-command-barge'||(ownUnitOrbIds.has(necronId(state,unit))&&equippedOrb(state,unit)))&&
   !(state.history??[]).some(event=>event.type==='necrons.resurrection_orb_recorded'&&event.payload?.sourceId===unit.id))
  .map(source=>{
   const barge=necronId(state,source)==='necrons:catacomb-command-barge';
   const root=getCombatFormationRoot(state,source);
   return {sourceId:source.id,barge,turnUsed,
    targets:targets.filter(target=>barge?eligibleBargeTarget(state,state.units.find(unit=>unit.id===target.unitId)):target.unitId===root.id)};
  }).filter(entry=>entry.targets.length);
}
