import { getWoundLossValues } from './damage-mitigation.js';
import { buildAttackProfile } from "./combat-profile.js";
import { getContextualWeaponProfile } from "./contextual-weapon-abilities.js";
import { getWoundBracketModifiers } from "./wound-bracket.js";
import { getRollSuccessProbabilities, strongestReroll } from "./attack-roll-probabilities.js";
import {rollStage,hitCountOutcomes,attackCountValues} from "./limited-reroll-probabilities.js";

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

function addProbability(map, value, probability) {
  map.set(value, (map.get(value) ?? 0) + probability);
}

function convolve(left, right) {
  const result = new Map();
  for (const [a, pa] of left) {
    for (const [b, pb] of right) addProbability(result, a + b, pa * pb);
  }
  return result;
}

function singleSaveFailureProbability(profile, saveModifier = 0) {
  const armourTarget = Math.min(
    7,
    Math.max(
      2,
      profile.save + (-profile.ap) +
        Math.min(1, Math.max(-1, saveModifier)) +
        (profile.cover ? -1 : 0)
    )
  );
  const target = profile.invulnerableSave !== null && profile.invulnerableSave < armourTarget
    ? profile.invulnerableSave
    : armourTarget;
  if (target > 6) return 1;
  const failure = (target - 1) / 6;
  if (profile.saveRerollCount !== null) return failure;
  if (profile.saveReroll === "failed") return failure * failure;
  if (profile.saveReroll === "ones") return Math.max(0, failure - (1 / 6) + (failure / 6));
  return failure;
}

function oneSavedWoundDamageDistribution(profile, saveFailure) {
  const result = new Map();
  addProbability(result, 0, 1 - saveFailure);
  for (const [damage, probability] of getWoundLossValues(profile)) {
    addProbability(result, damage, saveFailure * probability);
  }
  return result;
}

function woundProbabilities(profile, woundTargetValue) {
  return getRollSuccessProbabilities({
    successTarget: woundTargetValue,
    criticalTarget: profile.criticalWoundTarget,
    reroll: strongestReroll(profile.woundReroll, profile.twinLinked ? "failed" : "none")
  });
}

function oneNormalHitDamageDistribution(profile, woundTargetValue, saveFailure) {
  const result = new Map();
  const woundRoll = woundProbabilities(profile, woundTargetValue);
  const critical = profile.devastatingWounds ? woundRoll.critical : 0;
  const normalWoundProbability = Math.max(0, woundRoll.success - critical);
  addProbability(result, 0, 1 - (normalWoundProbability * saveFailure + critical));
  for (const [damage, probability] of getWoundLossValues(profile)) {
    addProbability(result, damage, normalWoundProbability * saveFailure * probability);
  }
  for (const [damage, probability] of getWoundLossValues({ ...profile, damagePrevention: profile.mortalDamagePrevention })) {
    addProbability(result, damage, critical * probability);
  }
  return result;
}

function oneAttackDistribution(profile, woundTargetValue, saveFailure) {
  if (profile.torrent) return oneNormalHitDamageDistribution(profile, woundTargetValue, saveFailure);
  const result = new Map();
  const hitTarget = targetAfterModifier(profile.hitTarget, profile.hitModifier);
  const hitRoll = getRollSuccessProbabilities({
    successTarget: hitTarget,
    criticalTarget: 6,
    reroll: profile.hitReroll
  });
  const critical = hitRoll.critical;
  const nonCriticalHit = hitRoll.nonCritical;
  const miss = hitRoll.failure;
  const normalHit = oneNormalHitDamageDistribution(profile, woundTargetValue, saveFailure);
  const lethalHit = oneSavedWoundDamageDistribution(profile, saveFailure);

  addProbability(result, 0, miss);
  for (const [damage, probability] of normalHit) {
    addProbability(result, damage, nonCriticalHit * probability);
  }

  const criticalBase = profile.lethalHits ? lethalHit : normalHit;
  for (const [damage, probability] of criticalBase) {
    addProbability(result, damage, critical * probability);
  }

  if (profile.sustainedHits > 0) {
    const sustainedCount = profile.sustainedHits;
    let sustainedDistribution = new Map([[0, 1]]);
    for (let index = 0; index < sustainedCount; index += 1) {
      sustainedDistribution = convolve(sustainedDistribution, normalHit);
    }

    result.clear();
    addProbability(result, 0, miss);
    for (const [damage, probability] of normalHit) {
      addProbability(result, damage, nonCriticalHit * probability);
    }
    for (const [baseDamage, baseProbability] of criticalBase) {
      for (const [extraDamage, extraProbability] of sustainedDistribution) {
        addProbability(result, baseDamage + extraDamage, critical * baseProbability * extraProbability);
      }
    }
  }

  return result;
}

// For a batch with one limited Wound reroll, separate the distribution
// with no untouched failure from the complete baseline distribution.
// The difference contains exactly the outcomes entitled to one extra roll.
function limitedBatchDamage(profile,woundTargetValue,saveFailure,hitStage,woundStage,trackSpent=false){
  const base=oneNormalHitDamageDistribution(profile,woundTargetValue,saveFailure);
  const raw=oneNormalHitDamageDistribution({...profile,woundReroll:'none',twinLinked:false},woundTargetValue,saveFailure);
  const noEligibleOne=new Map(base);
  noEligibleOne.set(0,Math.max(0,(base.get(0)??0)-woundStage.eligibleFailure));
  const lethalOne=oneSavedWoundDamageDistribution(profile,saveFailure);
  const all=[new Map([[0,1]])],none=[new Map([[0,1]])],wounds=[all[0]],lethals=[all[0]],spentWounds=[new Map()];
  function normalDamage(count){
    while(all.length<=count){
      const i=all.length;
      all.push(convolve(all[i-1],base));
      if(woundStage.eligibleFailure<=0){wounds.push(all[i]);none.push(all[i]);spentWounds.push(new Map());continue;}
      none.push(convolve(none[i-1],noEligibleOne));
      const eligible=new Map();
      for(const [d,p] of all[i]){
        const difference=p-(none[i].get(d)??0);
        if(difference>0)eligible.set(d,difference);
      }
      const result=new Map(none[i]);
      const spent=convolve(eligible,raw);spentWounds.push(spent);
      for(const [d,p] of spent)addProbability(result,d,p);
      wounds.push(result);
    }
    return wounds[count];
  }
  function lethalDamage(count){
    while(lethals.length<=count)lethals.push(convolve(lethals.at(-1),lethalOne));
    return lethals[count];
  }
  return count=>{
    const result=new Map();
    for(const row of hitCountOutcomes(count,profile,hitStage,trackSpent)){
      const normal=normalDamage(row.normalHits),lethal=lethalDamage(row.lethalHits);
      if(trackSpent){
        for(const [woundSpent,part] of [[false,none[row.normalHits]],[true,spentWounds[row.normalHits]]]){
          for(const [damage,p] of convolve(part,lethal))
            addProbability(result,[damage,Number(row.hitSpent),Number(woundSpent)].join(':'),p*row.probability);
        }
      }else for(const [d,p] of convolve(normal,lethal))addProbability(result,d,p*row.probability);
    }
    return result;
  };
}

/**
 * Return the baseline probability distribution of damage outcomes for one
 * attack profile. Contextual abilities use known target model count, keywords
 * and conservative approximate half-range context from the live map.
 */
export function getDamageOutcomeDistribution({ attacker, target, weapon, attackerRemainingWounds = attacker?.wounds, trackLimitedRerolls=false } = {}) {
  const baseProfile = buildAttackProfile({ attacker, target, weapon });
  const profile = getContextualWeaponProfile({ attacker, target, profile: baseProfile });
  const saveModifier = target?.characteristics?.saveModifier ?? weapon?.characteristics?.saveModifier ?? 0;
  const woundBracket = getWoundBracketModifiers(attacker, { remainingWounds: attackerRemainingWounds });
  const woundTargetValue = targetAfterModifier(
    woundTarget(profile.strength, profile.toughness),
    profile.woundModifier
  );
  const saveFailure = singleSaveFailureProbability(profile, saveModifier);
  const hitModifier = profile.hitModifier + (profile.ignoreHitModifiers ? 0 : woundBracket.hitModifier);
  const outcomes = new Map(), budgetOutcomes=new Map();

  const hitStage=profile.torrent?null:rollStage(targetAfterModifier(profile.hitTarget,hitModifier),6,profile.hitReroll,profile.singleHitReroll);
  const woundStage=rollStage(woundTargetValue,profile.criticalWoundTarget,strongestReroll(profile.woundReroll,profile.twinLinked?'failed':'none'),profile.singleWoundReroll);
  const limited=hitStage?.eligibleFailure>0||woundStage.eligibleFailure>0
    ? limitedBatchDamage(profile,woundTargetValue,saveFailure,hitStage,woundStage,trackLimitedRerolls):null;
  const perAttack=limited?null:oneAttackDistribution({...profile,hitModifier},woundTargetValue,saveFailure);
  for (const [attackCount, attackCountProbability] of attackCountValues(profile.attacks)) {
    let distribution = limited?limited(attackCount):new Map([[0,1]]);
    if(!limited)for(let index=0;index<attackCount;index++){
      distribution=convolve(distribution,perAttack);
    }
    for (const [damage, probability] of distribution) {
      if(trackLimitedRerolls){
        const key=limited?damage:[damage,0,0].join(':');
        addProbability(budgetOutcomes,key,attackCountProbability*probability);
        addProbability(outcomes,Number(String(key).split(':')[0]),attackCountProbability*probability);
      }else addProbability(outcomes, damage, attackCountProbability * probability);
    }
  }

  const entries = [...outcomes.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([damage, probability]) => Object.freeze({ damage, probability }));

  return Object.freeze({
    outcomes: Object.freeze(entries),
    ...(trackLimitedRerolls?{budgetOutcomes:[...budgetOutcomes].map(([key,probability])=>{const [damage,hitSpent,woundSpent]=key.split(':').map(Number);return {damage,hitSpent:!!hitSpent,woundSpent:!!woundSpent,probability};})}:{}),
    expectedDamage: entries.reduce((sum, outcome) => sum + outcome.damage * outcome.probability, 0),
    totalProbability: entries.reduce((sum, outcome) => sum + outcome.probability, 0),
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
      extraAttacks: profile.extraAttacks,
      hitReroll: profile.hitReroll,
      woundReroll: strongestReroll(profile.woundReroll, profile.twinLinked ? "failed" : "none")
    })
  });
}
