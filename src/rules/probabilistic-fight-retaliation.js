import { getProbabilisticUnitProfile } from "./saved-roster-combat-profile.js";
import { getPostFightTargetStates } from "./post-fight-target-states.js";
import { inspectBestFightRetaliation, getMixedShieldReturnBounds } from "./tactical-fight-retaliation.js";
import {getTacticalAllocationImpact} from "./tactical-allocation-impact.js";

function unitById(state, unitId) {
  return (Array.isArray(state?.units) ? state.units : [])
    .find((unit) => unit?.id === unitId) ?? null;
}

/**
 * Evaluate retaliation across the possible post-Fight states of the selected
 * enemy target. Expected damage is never treated as a guaranteed result.
 */
export function getProbabilisticFightRetaliation(
  state,
  {
    playerId,
    attackerId,
    sourceAttackerId = null,
    targetId,
    weapon,
    distribution = null,
    allocationImpact = null,
    targetHitModifier = 0
  } = {}
) {
  if (!playerId) throw new TypeError("playerId is required.");
  if (!attackerId || !targetId) throw new TypeError("attackerId and targetId are required.");

  const attacker = unitById(state, attackerId);
  const sourceAttacker = sourceAttackerId ? unitById(state, sourceAttackerId) : attacker;
  const target = unitById(state, targetId);
  if (!attacker || attacker.ownerId !== playerId) return null;
  if (!sourceAttacker || sourceAttacker.ownerId !== playerId) return null;
  if (!target || target.ownerId === playerId) return null;
  if (!weapon) throw new TypeError("A Fight weapon is required.");

  const sourceProfile = getProbabilisticUnitProfile(state, sourceAttacker);
  const targetProfile = getProbabilisticUnitProfile(state, target);
  let postAttack,model='explicit-aggregate',attached=null;
  if(distribution){
    // Preserve the explicit caller-supplied distribution contract; it does
    // not establish casualty identity or a model-aware forecast.
    postAttack=getPostFightTargetStates({target:targetProfile,distribution});
  }else{
    // The caller may supply the already computed model-aware offensive impact
    // for this exact state/weapon/target. Do not replace it with a raw distribution.
    const impact=allocationImpact??getTacticalAllocationImpact(state,target,{attacker:sourceProfile,target:targetProfile,weapon});
    model=impact.model;
    if(model==='mixed-shield-bounds'){
      const mixed=getMixedShieldReturnBounds(state,{playerId,attackerId,target,sourceProfile,targetProfile,weapon,targetHitModifier});
      return Object.freeze({outcomes:[],model,confidence:'low',
        survivalProbability:impact.survivalProbability,destructionProbability:impact.destructionProbability,
        expectedRetaliationDamage:mixed.available?mixed.retaliationRange.max:null,
        retaliationRange:mixed.available?mixed.retaliationRange:null,
        reason:mixed.reason});
    }
    if(model!=='uniform-no-spillover'&&model!=='attached-bodyguard-first'){
      // Do not remove a surviving attached leader or assume which mixed
      // weapon bearer dies. Expose known destruction bounds but withhold
      // casualty-weighted return attacks pending a richer projection.
      return Object.freeze({outcomes:[],expectedRetaliationDamage:null,confidence:'low',
        survivalProbability:impact.survivalProbability,destructionProbability:impact.destructionProbability,
        model,reason:impact.reason??'Return attack depends on unresolved formation/casualty identity.'});
    }
    if(model==='attached-bodyguard-first')attached=impact.allocation;
    postAttack={states:impact.distribution.outcomes.map(o=>({
      ...o,remainingWounds:attached?o.bodyguardWounds+o.leaderWounds:o.remainingWounds,
      destroyed:attached?o.bodyguardWounds+o.leaderWounds===0:o.remainingWounds===0
    })),survivalProbability:impact.survivalProbability,destructionProbability:impact.destructionProbability};
  }
  const outcomes=postAttack.states.filter(o=>o.probability>0).map(postState=>{
    const remainingWoundsByUnit=attached?{[attached.bodyguardId]:postState.bodyguardWounds,[attached.leaderId]:postState.leaderWounds}:{[target.id]:postState.remainingWounds};
    const remainingModelsByUnit=attached?{[attached.bodyguardId]:Math.ceil(postState.bodyguardWounds/attached.bodyguardWoundsPerModel),
      [attached.leaderId]:Number(postState.leaderWounds>0)}:Number.isInteger(postState.remainingModels)?{[target.id]:postState.remainingModels}:{};
    const destroyedUnitIds=Object.keys(remainingWoundsByUnit).filter(id=>remainingWoundsByUnit[id]===0);
    const result=inspectBestFightRetaliation(state,{playerId,attackerId,destroyedUnitIds,remainingWoundsByUnit,remainingModelsByUnit,targetHitModifier});
    return Object.freeze({...postState,retaliationExpectedDamage:result.best?.expectedDamage??0,
      retaliation:result.best,incomplete:result.incomplete});
  });
  const incomplete=outcomes.some(o=>o.incomplete);
  const known=outcomes.some(o=>o.retaliation!==null);
  const returnModels=[...new Set(outcomes.flatMap(o=>o.retaliation?.damageModel?[o.retaliation.damageModel]:[]))];
  const rawReturn=returnModels.includes("raw-return-baseline");
  const expectedRetaliationDamage=incomplete||!known?null:outcomes.reduce((s,o)=>s+o.probability*o.retaliationExpectedDamage,0);
  return Object.freeze({
    outcomes: Object.freeze(outcomes),
    expectedRetaliationDamage,
    survivalProbability: postAttack.survivalProbability,
    destructionProbability: postAttack.destructionProbability,
    targetHitModifier, model, returnModels,
    reason:incomplete?"At least one possible surviving weapon loadout is unconfirmed.":rawReturn?"Return threat includes a raw-damage baseline because incoming allocation is unconfirmed.":null,
    confidence: Number.isFinite(expectedRetaliationDamage)&&!rawReturn?"moderate":"low"
  });
}
