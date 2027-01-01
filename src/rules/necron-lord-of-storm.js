import { getCombatFormationRoot } from './battle-unit-reference.js';
import { necronId, reanimationKey } from './necron-reanimation.js';

export function getLordOfStormWindow(state,playerId) {
 if(state?.battle?.status!=='active'||state.phase!=='command'||
    (state.activePlayer??state.battle.activePlayerId)!==playerId||
    String(state.armyRosters?.[playerId]?.faction).toLowerCase()!=='necrons')return null;
 const source=state.units?.find(unit=>unit.ownerId===playerId&&unit.status==='deployed'&&
   necronId(state,unit)==='necrons:imotekh-the-stormlord');
 if(!source)return null;
 const started=(state.history??[]).find(event=>event.type==='necrons.lord_of_storm_started'&&event.payload?.sourceId===source.id);
 const resolved=(state.history??[]).filter(event=>event.type==='necrons.lord_of_storm_target_resolved'&&event.payload?.sourceId===source.id);
 const targets=(state.units??[]).filter(unit=>unit.ownerId!==playerId&&unit.status==='deployed'&&getCombatFormationRoot(state,unit)?.id===unit.id);
 return {sourceId:source.id,turnKey:reanimationKey(state),started:started?.payload??null,
  targets:started?started.payload.targetIds.map(id=>state.units.find(unit=>unit.id===id)).filter(Boolean):targets,
  resolvedIds:new Set(resolved.map(event=>event.payload.targetId))};
}
