import { hasThreeDetachment } from './custodes-three-detachment-context.js';
import { getCommandPointBalance } from '../engine/command-points-ledger.js';
import { getStratagemUseBlock } from './stratagem-use-state.js';
import { getExpectedDamage } from './expected-damage.js';
import { strongestReroll } from './attack-roll-probabilities.js';
import { getSpatialContext } from "./spatial-context.js";
import { getTacticalAllocationImpact } from "./tactical-allocation-impact.js";
import { evaluateShootingOpportunity } from "./tactical-shooting-opportunity.js";
import { getCombatFormationRoot } from "./battle-unit-reference.js";
import { getProbabilisticUnitProfile } from "./saved-roster-combat-profile.js";
import { getCustodesShootingRangeContext, getHonouredCompanionsContext } from "./custodes-tactical-advisor.js";
import { getShootingEngagementContext, withShootingEngagementModifier, withShootingEngagementExplanation } from "./shooting-engagement-rules.js";

function unitById(state, unitId) {
  return (Array.isArray(state?.units) ? state.units : []).find((unit) => unit.id === unitId) ?? null;
}

const RANGE_UNCERTAINTY_MARGIN = 3;

function rangeFromWeapon(weapon) {
  const value = weapon?.characteristics?.range ?? weapon?.range;
  return Number.isFinite(value) ? value : null;
}

function proximityScore(band) {
  return {
    close: 3,
    near: 2,
    mid: 1,
    far: 0,
    "very-far": -2
  }[band] ?? 0;
}

export function classifyShootingImpact({ expectedDamage, destructionProbability, targetWounds } = {}) {
  if (!Number.isFinite(expectedDamage) || !Number.isFinite(destructionProbability) || !Number.isFinite(targetWounds) || targetWounds <= 0) return "unknown";
  if (destructionProbability >= 0.8) return "likely-destruction";
  if (destructionProbability >= 0.5) return "possible-destruction";
  if (expectedDamage >= targetWounds * 0.5) return "likely-severe-degradation";
  if (expectedDamage > 0) return "limited-impact";
  return "no-baseline-impact";
}

function rangeScore(distance, range) {
  if (range == null || distance == null) return 0;
  return distance <= range ? 2 : -2;
}

/**
 * Rank enemy targets for a player's Shooting activation.
 *
 * This is advisory only. It uses the coarse spatial context and authoritative
 * combat history, but never determines whether an attack is legally possible.
 * A weapon range, when supplied, is treated as an approximate prioritization
 * signal rather than a range/LOS legality check.
 */
export function getShootingTargetPriorities(state, {
  playerId,
  attackerId,
  weapon = null
} = {}) {
  if (!playerId) throw new TypeError("playerId is required.");
  if (!attackerId) throw new TypeError("attackerId is required.");

  const attacker = unitById(state, attackerId);
  if (!attacker || attacker.ownerId !== playerId) {
    throw new Error("Shooting attacker must belong to playerId.");
  }
  const sourceAttacker = weapon?.sourceUnitId ? unitById(state, weapon.sourceUnitId) ?? attacker : attacker;

  const spatial = getSpatialContext(state, { playerId });
  const proximities = spatial.unitProximity.filter(
    (item) => item.unitId === attackerId
  );
  const baseRange = rangeFromWeapon(weapon);
  const custodesRange = getCustodesShootingRangeContext(state, { playerId, unitId: attackerId, baseRange });
  const range = custodesRange.extendedRange ?? baseRange;
  const priorities = [];

  for (const proximity of proximities) {
    const target = unitById(state, proximity.otherUnitId);
    if (!target || target.ownerId === playerId || target.status === "destroyed") continue;
    if (getCombatFormationRoot(state, target)?.id !== target.id) continue;

    const engagement = weapon ? getShootingEngagementContext(state, { attackerId, targetId: target.id, weapon }) : null;
    if (engagement && !engagement.eligible) continue;

    // Keep one coarse bucket beyond range as borderline; screen farther targets.
    if (range != null && proximity.distance > range + RANGE_UNCERTAINTY_MARGIN) continue;

    let priority = proximityScore(proximity.band);
    priority += rangeScore(proximity.distance, range);

    let expectedDamage = null;
    let destructionProbability = null;
    let survivalProbability = null;
    let mostLikelyRemainingWounds = null;
    let impactClassification = "unknown";
    let damageDistribution = null, allocationDistribution = null, damageModel = 'allocation-unknown', rawExpectedDamage = null, allocationReason = null, targetWounds = null, allocation = null;
    if (weapon?.characteristics) {
      try {
        const attackerProfile = getProbabilisticUnitProfile(state, sourceAttacker);
        const targetProfile = getProbabilisticUnitProfile(state, target,{shootingAttackerId:attackerId});
        const effectiveWeapon = withShootingEngagementModifier(weapon, engagement);
        const impact=getTacticalAllocationImpact(state,target,{attacker:attackerProfile,target:targetProfile,weapon:effectiveWeapon});
        damageDistribution=withShootingEngagementExplanation(impact.rawDistribution,engagement);
        allocationDistribution=impact.distribution;
        allocation=impact.allocation;
        damageModel=impact.model; allocationReason=impact.reason??null;
        rawExpectedDamage=impact.rawExpectedDamage; targetWounds=impact.targetWounds;
        expectedDamage=impact.expectedDamage; destructionProbability=impact.destructionProbability;
        survivalProbability=impact.survivalProbability;
        const mostLikelyState=(allocationDistribution?.outcomes??[]).reduce((best,item)=>!best||item.probability>best.probability?item:best,null);
        mostLikelyRemainingWounds=mostLikelyState?targetWounds-mostLikelyState.damage:null;
        impactClassification=classifyShootingImpact({expectedDamage,destructionProbability,targetWounds});
        if(Number.isFinite(expectedDamage))priority+=Math.min(3,expectedDamage);
        if(Number.isFinite(destructionProbability))priority+=Math.min(2,destructionProbability*2);
      } catch(error) {
        // Preserve target eligibility, but never silently hide why the
        // model-aware forecast is unavailable. The UI escapes this reason.
        allocationReason='Forecast unavailable: '+(error?.message ?? String(error));
      }
    }

    const reasons = [];
    if (engagement?.appliedRule) reasons.push(engagement.appliedRule);
    const rangeStatus = range == null ? "unknown" : proximity.distance <= range ? "within" : "borderline";
    const targetProfile = getProbabilisticUnitProfile(state, target);
    const opportunity = evaluateShootingOpportunity({
      expectedDamage,
      destructionProbability,
      survivalProbability,
      targetWounds: targetWounds??targetProfile?.wounds,
      impactClassification,
      rangeStatus
    });
    if (proximity.band === "close" || proximity.band === "near") {
      reasons.push("Enemy is approximately " + proximity.distance + " inches away.");
    }
    if (expectedDamage != null) {
      reasons.push((damageModel==='mixed-shield-bounds'?'Conservative expected wound-loss bound is ':'Expected wounds removed: ') + expectedDamage.toFixed(2) + ".");
    }
    if(allocationReason)reasons.push("Model-aware impact unavailable: "+allocationReason);
    if(damageModel==='attached-bodyguard-first')reasons.push("Bodyguard-first allocation; Precision visibility not assumed.");
    if (impactClassification !== "unknown") {
      reasons.push("Outcome profile: " + impactClassification.replaceAll("-", " ") + ".");
    }
    if (destructionProbability != null) {
      reasons.push((damageModel==='mixed-shield-bounds'?'Lower destruction bound: ':'Estimated destruction chance: ') + (destructionProbability * 100).toFixed(0) + "%.");
    }
    const honoured=getHonouredCompanionsContext(state,{playerId,unitId:attackerId});
    let honouredPreview=null;
    if(honoured.available && weapon?.characteristics) {
      try {
        const attackerProfile=getProbabilisticUnitProfile(state,sourceAttacker);
        const previewWeapon={...weapon,characteristics:{...weapon.characteristics,
          woundReroll:strongestReroll(weapon.characteristics.woundReroll,'ones')}};
        const before=getExpectedDamage({attacker:attackerProfile,target:targetProfile,weapon:withShootingEngagementModifier(weapon,engagement)}).expectedDamage;
        const after=getExpectedDamage({attacker:attackerProfile,target:targetProfile,weapon:withShootingEngagementModifier(previewWeapon,engagement)}).expectedDamage;
        honouredPreview={before,after,requiresTableConfirmation:true};
        reasons.push('Companion’s Watch may re-roll Wound rolls of 1. Confirm objective range at the table ('+before.toFixed(2)+' → '+after.toFixed(2)+' expected damage).');
      } catch {}
    }
    let tipOfTheTalonPreview=null;
    if(weapon?.characteristics && proximity.distance<=9 && hasThreeDetachment(state,playerId,'Aquilan Shield') &&
       (state.activePlayer??state.battle?.activePlayerId)===playerId && state.phase==='shooting' &&
       getCommandPointBalance(state,playerId)>=1 && !getStratagemUseBlock(state,{playerId,unitId:attackerId,stratagemId:'tip-of-the-talon'})) {
      try {
        const attackerProfile=getProbabilisticUnitProfile(state,sourceAttacker);
        const baseWeapon=withShootingEngagementModifier(weapon,engagement);
        const previewWeapon={...baseWeapon,characteristics:{...baseWeapon.characteristics}};
        const strength=Number(previewWeapon.characteristics.strength);
        if(Number.isFinite(strength) && !attackerProfile.combatRules?.tipOfTheTalon) {
          previewWeapon.characteristics.strength=strength+1;
          const before=getExpectedDamage({attacker:attackerProfile,target:targetProfile,weapon:baseWeapon}).expectedDamage;
          const after=getExpectedDamage({attacker:attackerProfile,target:targetProfile,weapon:previewWeapon}).expectedDamage;
          tipOfTheTalonPreview={before,after,requiresTableConfirmation:true};
          reasons.push('Tip of the Talon may add 1 Strength for 1 CP within 9″ ('+before.toFixed(2)+' → '+after.toFixed(2)+' expected damage). Confirm range and timing.');
        }
      } catch {}
    }
    if (range != null) {
      if (custodesRange.available && Number.isFinite(baseRange) && proximity.distance > baseRange && proximity.distance <= range) {
        reasons.push(`Target is outside the base ${baseRange}\" range but inside the ${range}\" Aquilan Shield Salvus range; confirm Salvus if you choose this shot.`);
      } else {
        reasons.push(
          proximity.distance <= range
            ? "Target is within the weapon's approximate range."
            : "Target is just beyond the weapon's approximate range; exact tabletop measurement is required."
        );
      }
    }

    priorities.push({
      type: "shooting-target",
      priority,
      unitId: attackerId,
      sourceUnitId: sourceAttacker?.id ?? attackerId,
      targetUnitId: target.id,
      targetDistance: proximity.distance,
      targetBand: proximity.band,
      weaponId: weapon?.id ?? null,
      engagement,
      baseRange,
      effectiveRange: range,
      custodesRange,
      honouredPreview,
      tipOfTheTalonPreview,
      rangeStatus,
      expectedDamage,
      destructionProbability,
      survivalProbability,
      mostLikelyRemainingWounds,
      damageDistribution, allocationDistribution, allocation, damageModel, rawExpectedDamage, allocationReason, targetWounds,
      impactClassification,
      targetImpact: opportunity.targetImpact,
      normalizedImpact: opportunity.normalizedImpact,
      rangeConfidence: opportunity.rangeConfidence,
      confidence: damageModel==='mixed-shield-bounds'?'low':opportunity.confidence,
      recommendationReason: opportunity.recommendationReason,
      reason: reasons.join(" ")
    });
  }

  priorities.sort((a, b) =>
    b.priority - a.priority ||
    (a.targetDistance ?? Infinity) - (b.targetDistance ?? Infinity) ||
    a.targetUnitId.localeCompare(b.targetUnitId)
  );

  return {
    playerId,
    attackerId,
    sourceUnitId: sourceAttacker?.id ?? attackerId,
    weaponId: weapon?.id ?? null,
    priorities
  };
}
