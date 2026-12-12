// Read split lineage without rewriting past battle events. Historical saves
// without the December event marker retain their previous interpretation.
export function getLionsSplitLineage(state,unitId){
 const history=state?.history??[];
 for(let index=history.length-1;index>=0;index--){
   const event=history[index],p=event?.payload;
   if(event?.type==='custodes.terminators_split'&&p?.ruleRevision==='2026-12-09-v1.7'&&p.unitIds?.includes(unitId))
     return {index,originalUnitId:p.originalUnitId,formerLeaderUnitId:p.formerLeaderUnitId,predecessorIds:p.predecessorIds??[],newUnitIds:p.newUnitIds??[]};
 }
 return null;
}
// Bearer-only effects (e.g. Moment Shackle) were recorded against the
// Character's old live marker before the split, not the old bodyguard.
export function matchesLionsModelHistory(state,unitId,recordedUnitId,eventIndex){
 if(unitId===recordedUnitId)return true;
 const split=getLionsSplitLineage(state,unitId);
 return Boolean(split&&unitId===split.originalUnitId&&recordedUnitId===split.formerLeaderUnitId&&eventIndex<split.index);
}
// Once-per-battle use is inherited only if it was spent BEFORE separation.
// A subsequent use by one independent model does not spend another's.
export function matchesLionsOncePerBattleUse(state,unitId,recordedUnitId,eventIndex){
 if(unitId===recordedUnitId)return true;
 const split=getLionsSplitLineage(state,unitId);
 return Boolean(split&&eventIndex<split.index&&split.predecessorIds.includes(recordedUnitId));
}
