import { getDamageOutcomeDistribution, getUniformAllocationDistribution, getMixedShieldAllocationBounds } from "./damage-outcome-distribution.js";
import { getLiveUnitVitals } from "./live-unit-vitals.js";
import { getBattleUnitDatasheet, getCombatFormationMembers, hasInvalidWargear } from "./battle-unit-reference.js";
import { getRavenerModelState } from "./ravener-model-state.js";
import { getProbabilisticUnitProfile } from "./saved-roster-combat-profile.js";
import { isGoldenLightActive } from './stratagem-use-state.js';
import { getShootingEngagementContext, withShootingEngagementModifier, withShootingEngagementExplanation } from './shooting-engagement-rules.js';

export function inspectAttackDamageForecast(state, { attackerId, targetId, weapon, includeAllocation = false } = {}) {
  if (!attackerId || !targetId || !weapon) return {forecast:null,reason:'Select attacker, target and weapon.'};
  const attacker = state?.units?.find((unit) => unit?.id === attackerId);
  const sourceAttacker = weapon?.sourceUnitId
    ? state?.units?.find((unit) => unit?.id === weapon.sourceUnitId)
    : attacker;
  const target = state?.units?.find((unit) => unit?.id === targetId);
  if (!attacker || !sourceAttacker || !target) return {forecast:null,reason:'Attacker, weapon bearer or target is missing.'};
  const engagement = state?.phase === 'shooting'
    ? getShootingEngagementContext(state, { attackerId, targetId, weapon }) : null;
  if (engagement && !engagement.eligible) return {forecast:null,reason:engagement.reason};

  try {
    const targetProfile=getProbabilisticUnitProfile(state,target);
    const goldenLightActive=(state.history??[]).some(event=>event.type==='custodes.detachment_stratagem_used' &&
      isGoldenLightActive(state,event,target.id));
    const defensiveTarget=goldenLightActive
      ? {...targetProfile,combatRules:{...(targetProfile.combatRules??{}),goldenLightOfMoirades:true}}
      : targetProfile;
    const distribution = withShootingEngagementExplanation(getDamageOutcomeDistribution({
      attacker: getProbabilisticUnitProfile(state, sourceAttacker),
      target: defensiveTarget,
      weapon: withShootingEngagementModifier(weapon, engagement)
    }), engagement);
    const expectedDamage = distribution.expectedDamage;
    if (!Number.isFinite(expectedDamage) || !Number.isFinite(distribution.totalProbability) || Math.abs(distribution.totalProbability-1)>1e-6) throw new Error('Damage distribution is invalid. Review the combat profile.');
    const thresholdDamage = Math.max(1, Math.round(expectedDamage));
    const probabilityAtLeastThreshold = distribution.outcomes.reduce(
      (sum, outcome) => sum + (outcome.damage >= thresholdDamage ? outcome.probability : 0),
      0
    );
    const probabilityAnyDamage = distribution.outcomes.reduce(
      (sum, outcome) => sum + (outcome.damage > 0 ? outcome.probability : 0),
      0
    );

    const allocation = includeAllocation ? inspectModelAllocation(state,target,{attacker:getProbabilisticUnitProfile(state,sourceAttacker),target:defensiveTarget,weapon:withShootingEngagementModifier(weapon,engagement)}) : null;
    return {reason:null,forecast:Object.freeze({
      ...(includeAllocation?{allocation}:{}),
      appliedRules: distribution.contextualAbilities?.appliedRules ?? [],
      damageReduction: distribution.contextualAbilities?.damageReduction ?? 0,
      damageCharacteristic: distribution.contextualAbilities?.damageCharacteristic ?? null,
      expectedDamage,
      thresholdDamage,
      probabilityAtLeastThreshold,
      probabilityAnyDamage,
      outcomes: distribution.outcomes
    })};
  } catch(error) {
    return {forecast:null,reason:`${sourceAttacker.name??sourceAttacker.id} · ${weapon.name??weapon.id} → ${target.name??target.id}: ${error?.message??String(error)}`};
  }
}

export function getAttackDamageForecast(state,options={}) {
  return inspectAttackDamageForecast(state,options).forecast;
}


// Only opt in from callers that explicitly display the allocation assumption.
// Formation-wide or mixed-defense allocation is deliberately not inferred.
function inspectModelAllocation(state,unit,args){
  const unavailable=reason=>({available:false,reason});
  try {
    if(unit.status!=='deployed'||getCombatFormationMembers(state,unit).length!==1)
      return unavailable('Attached or off-battlefield targets require separate allocation review.');
    if(hasInvalidWargear(state,unit)||getRavenerModelState(state,unit)||
        (getBattleUnitDatasheet(state,unit)?.modelProfiles?.length??0)>1)
      return unavailable('Mixed or unconfirmed model profiles require tabletop allocation.');
    const v=getLiveUnitVitals(state,unit);
    if(v.stormShields?.mixed && !Number.isInteger(v.stormShields.activeShields))
      return unavailable('Surviving Storm Shield identities are unknown; confirm casualties in the existing controls.');
    if(!Number.isInteger(v.models)||v.models<1||!Number.isInteger(v.startingModels)||v.startingModels<1||
       !Number.isInteger(v.startingWounds)||!Number.isInteger(v.woundCap)||
       !Number.isInteger(unit.wounds)||unit.wounds!==v.wounds)
      return unavailable('Confirmed remaining wounds and model counts are required.');
    if(v.stormShields){
      const shieldCount=v.stormShields.activeShields;
      if(!Number.isInteger(shieldCount)||shieldCount<0||shieldCount>v.models||v.woundCap!==3*v.models+shieldCount)
        return unavailable('Confirmed surviving shield count and wound capacity are required.');
      if(shieldCount>0&&shieldCount<v.models)
        return getMixedShieldAllocationBounds({...args,shieldCount,modelCount:v.models});
      return getUniformAllocationDistribution({...args,woundsPerModel:shieldCount===v.models?4:3,modelCount:v.models});
    }
    const perModel=v.startingWounds/v.startingModels;
    if(!Number.isInteger(perModel)||perModel<1||v.woundCap!==v.models*perModel)
      return unavailable('Uniform wound capacity is not established.');
    return getUniformAllocationDistribution({...args,woundsPerModel:perModel,modelCount:v.models});
  } catch(error) {
    return unavailable('Allocation forecast unavailable: '+(error?.message??String(error)));
  }
}
