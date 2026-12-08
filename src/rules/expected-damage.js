import {getDamageOutcomeDistribution} from './damage-outcome-distribution.js';
import { getReducedDamageValues } from './damage-mitigation.js';
import { buildAttackProfile } from "./combat-profile.js";
import { getContextualWeaponProfile } from "./contextual-weapon-abilities.js";
import { getWoundBracketModifiers } from "./wound-bracket.js";
import { getRollSuccessProbabilities, strongestReroll } from "./attack-roll-probabilities.js";
import {rollStage,stageMeans,hitCountOutcomes,attackCountValues} from "./limited-reroll-probabilities.js";

function expectedDice(expression) {
  if (Number.isInteger(expression) && expression >= 0) return expression;
  if (typeof expression !== "string") {
    throw new RangeError("Attacks must be a non-negative integer or supported dice expression.");
  }

  const match = /^(\d*)D([36])(?:\+(\d+))?$/.exec(expression);
  if (!match) throw new RangeError("Unsupported attack-count dice expression.");

  const count = Number(match[1] || 1);
  const sides = Number(match[2]);
  const modifier = Number(match[3] || 0);
  return count * ((sides + 1) / 2) + modifier;
}

function targetAfterModifier(target, modifier = 0) {
  const cappedModifier = Math.min(1, Math.max(-1, modifier));
  return Math.min(6, Math.max(2, target + cappedModifier));
}

function woundTarget(strength, toughness) {
  if (strength >= toughness * 2) return 2;
  if (strength > toughness) return 3;
  if (strength === toughness) return 4;
  if (strength * 2 <= toughness) return 6;
  return 5;
}

function successProbability(target) {
  return (7 - target) / 6;
}

function saveFailureProbability(profile, saveModifier = 0) {
  const armourTarget = Math.min(
    7,
    Math.max(
      2,
      profile.save + (-profile.ap) +
        Math.min(1, Math.max(-1, saveModifier))
    )
  );

  const target = profile.invulnerableSave !== null &&
    profile.invulnerableSave < armourTarget
    ? profile.invulnerableSave
    : armourTarget;

  const failure = target > 6 ? 1 : (target - 1) / 6;
  const reroll = profile.saveReroll;

  if (profile.saveRerollCount !== null) return failure;
  if (reroll === "failed") return failure * failure;
  if (reroll === "ones") return Math.max(0, failure - (1 / 6) + (failure / 6));
  return failure;
}

function damagePreventionMultiplier(prevention) {
  if (prevention <= 0) return 1;
  return 1 - ((7 - prevention) / 6);
}

function woundProbabilities(profile, woundTargetValue) {
  return getRollSuccessProbabilities({
    successTarget: woundTargetValue,
    criticalTarget: profile.criticalWoundTarget,
    reroll: strongestReroll(profile.woundReroll, profile.twinLinked ? "failed" : "none")
  });
}

/**
 * Calculate a baseline expected damage value for one weapon profile against
 * one target profile.
 *
 * Contextual weapon abilities use known battle state only. Range-dependent
 * bonuses are deliberately withheld inside the established ±3" approximate
 * map uncertainty band, so tabletop measurement remains authoritative.
 */
export function getExpectedDamage({ attacker, target, weapon, attackerRemainingWounds = attacker?.wounds } = {}) {
  const baseProfile = buildAttackProfile({ attacker, target, weapon });
  const profile = getContextualWeaponProfile({ attacker, target, profile: baseProfile });
  const saveModifier = profile.saveModifier;
  const woundBracket = getWoundBracketModifiers(attacker, { remainingWounds: attackerRemainingWounds });
  const attacks = expectedDice(profile.attacks);

  const hitTarget = targetAfterModifier(profile.hitTarget, profile.hitModifier + (profile.ignoreHitModifiers ? 0 : woundBracket.hitModifier));
  const baseHitRoll = profile.torrent
    ? Object.freeze({ success: 1, critical: 0, nonCritical: 1, failure: 0, reroll: "none" })
    : getRollSuccessProbabilities({ successTarget: hitTarget, criticalTarget: 6, reroll: profile.hitReroll });
  const woundTargetValue = targetAfterModifier(woundTarget(profile.strength, profile.toughness),profile.woundModifier);
  const baseWoundRoll = woundProbabilities(profile,woundTargetValue);
  const hitStage=profile.torrent?null:rollStage(hitTarget,6,profile.hitReroll,profile.singleHitReroll);
  const woundStage=rollStage(woundTargetValue,profile.criticalWoundTarget,baseWoundRoll.reroll,profile.singleWoundReroll);
  let criticalHits=attacks*baseHitRoll.critical;
  let regularHits=attacks*baseHitRoll.success;
  let lethalHitWounds=profile.lethalHits?criticalHits:0;
  let normalHits=Math.max(0,regularHits+criticalHits*profile.sustainedHits-lethalHitWounds);
  let criticalWounds=normalHits*baseWoundRoll.critical;
  let normalWoundsTotal=normalHits*baseWoundRoll.success;
  if(hitStage?.eligibleFailure>0 || woundStage.eligibleFailure>0){
    // Average over actual integer attack and hit counts, not a fractional
    // expected number of dice. Extra criticals can generate Lethal/Sustained.
    criticalHits=0;regularHits=0;lethalHitWounds=0;normalHits=0;
    criticalWounds=0;normalWoundsTotal=0;
    for(const [count,probability] of attackCountValues(profile.attacks)){
      const h=profile.torrent?{success:count,critical:0}:stageMeans(count,hitStage);
      regularHits+=probability*h.success;criticalHits+=probability*h.critical;
      for(const row of hitCountOutcomes(count,profile,hitStage)){
        const p=probability*row.probability;
        const w=stageMeans(row.normalHits,woundStage);
        lethalHitWounds+=p*row.lethalHits;normalHits+=p*row.normalHits;
        normalWoundsTotal+=p*w.success;criticalWounds+=p*w.critical;
      }
    }
  }
  const hitRoll={...baseHitRoll,success:attacks?regularHits/attacks:baseHitRoll.success,critical:attacks?criticalHits/attacks:baseHitRoll.critical};
  const woundRoll={...baseWoundRoll,success:normalHits?normalWoundsTotal/normalHits:baseWoundRoll.success,critical:normalHits?criticalWounds/normalHits:baseWoundRoll.critical};
  const devastatingWounds = profile.devastatingWounds ? criticalWounds : 0;
  const normalWounds = Math.max(0, normalWoundsTotal - devastatingWounds);

  let saveFailure = saveFailureProbability(profile, saveModifier);
  const unsavedNormalWounds = normalWounds * saveFailure;
  const unsavedLethalWounds = lethalHitWounds * saveFailure;
  const damageValues = getReducedDamageValues(profile);
  const damagePerUnsavedWound = damageValues.reduce((sum, [value]) => sum + value, 0) / damageValues.length;
  const preventionMultiplier = damagePreventionMultiplier(profile.damagePrevention);

  const mortalPreventionMultiplier = damagePreventionMultiplier(profile.mortalDamagePrevention);
  let expectedDamage = damagePerUnsavedWound * (
    (unsavedNormalWounds + unsavedLethalWounds) * preventionMultiplier +
    devastatingWounds * mortalPreventionMultiplier
  );
  if(profile.saveRerollCount!=null){
    expectedDamage=getDamageOutcomeDistribution({attacker,target,weapon,attackerRemainingWounds}).expectedDamage;
    const normalCapacity=(normalWounds+lethalHitWounds)*damagePerUnsavedWound*preventionMultiplier;
    if(normalCapacity>0)saveFailure=Math.max(0,Math.min(1,(expectedDamage-devastatingWounds*damagePerUnsavedWound*mortalPreventionMultiplier)/normalCapacity));
  }

  return Object.freeze({
    expectedDamage,
    attacks,
    hitProbability: hitRoll.success,
    criticalHitProbability: hitRoll.critical,
    hitReroll: hitRoll.reroll,
    woundProbability: woundRoll.success,
    criticalWoundProbability: woundRoll.critical,
    woundReroll: woundRoll.reroll,
    saveFailureProbability: saveFailure,
    normalWounds,
    lethalWounds: lethalHitWounds,
    devastatingWounds,
    damagePerUnsavedWound,
    damagePreventionMultiplier: preventionMultiplier,
    contextualAbilities: Object.freeze({
      appliedRules: profile.appliedRules,
      damageReduction: profile.damageReduction,
      damageCharacteristic: profile.damage,
      damagePrevention: profile.damagePrevention,
      mortalDamagePrevention: profile.mortalDamagePrevention,
      blastBonus: profile.blastBonus,
      rapidFireBonus: profile.rapidFireBonus,
      meltaBonus: profile.meltaBonus,
      antiMatched: profile.antiMatched,
      criticalWoundTarget: profile.criticalWoundTarget,
      halfRangeStatus: profile.halfRangeStatus,
      approximateDistance: profile.approximateDistance,
      precision: profile.precision,
      extraAttacks: profile.extraAttacks
    })
  });
}
