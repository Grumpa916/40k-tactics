import { getDamageOutcomeDistribution } from "./damage-outcome-distribution.js";
import { getProbabilisticUnitProfile } from "./saved-roster-combat-profile.js";
import { isGoldenLightActive } from './stratagem-use-state.js';
import { getShootingEngagementContext, withShootingEngagementModifier, withShootingEngagementExplanation } from './shooting-engagement-rules.js';

export function inspectAttackDamageForecast(state, { attackerId, targetId, weapon } = {}) {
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

    return {reason:null,forecast:Object.freeze({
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
