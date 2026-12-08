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


// Allocate ordinary unsaved attacks one at a time to a known uniform target.
// Keep the raw aggregate distribution unchanged for existing callers.
// With identical wound profiles and at most one partially wounded model,
// remaining total wounds uniquely determines the next allocated model's wounds.
export function getUniformAllocationDistribution({attacker,target,weapon,woundsPerModel,modelCount,attackerRemainingWounds=attacker?.wounds,trackLimitedRerolls=false}={}) {
  const wounds=target?.wounds;
  const unavailable=reason=>({available:false,reason});
  if(!Number.isInteger(woundsPerModel)||woundsPerModel<1||!Number.isInteger(modelCount)||modelCount<1||
      !Number.isInteger(wounds)||wounds<1||wounds>modelCount*woundsPerModel||
      wounds<=(modelCount-1)*woundsPerModel)
    return unavailable('Confirmed uniform models and at most one wounded model are required.');
  const inputs=getAllocationInputs({attacker,target,weapon,attackerRemainingWounds,trackLimitedRerolls});
  if(!inputs.available)return inputs;
  const {one,woundCounts,woundBudgetCounts}=inputs;
  const states=[new Map([[wounds,1]])];
  function remainingAfter(n){
    while(states.length<=n){
      const next=new Map();
      for(const [remaining,p] of states.at(-1)){
        if(remaining===0){addProbability(next,0,p);continue;}
        const allocated=(remaining-1)%woundsPerModel+1;
        for(const [loss,q] of one)if(p*q>0)addProbability(next,remaining-Math.min(allocated,loss),p*q);
      }
      states.push(next);
    }
    return states[n];
  }
  const result=new Map();
  for(const [n,p] of woundCounts)if(p>0)for(const [remaining,q] of remainingAfter(n))
    addProbability(result,remaining,p*q);
  const budgetOutcomes=[];
  if(trackLimitedRerolls){
    const budget=new Map();
    for(const [key,p] of woundBudgetCounts){
      if(p<=0)continue;
      const [n,h,w]=key.split(':').map(Number);
      for(const [remaining,q] of remainingAfter(n))addProbability(budget,[remaining,h,w].join(':'),p*q);
    }
    for(const [key,probability] of budget){
      const [remainingWounds,hitSpent,woundSpent]=key.split(':').map(Number);
      if(probability>0)budgetOutcomes.push({remainingWounds,hitSpent:!!hitSpent,woundSpent:!!woundSpent,probability});
    }
  }
  const outcomes=[...result].sort(([a],[b])=>b-a).map(([remainingWounds,probability])=>({
    damage:wounds-remainingWounds,remainingWounds,remainingModels:Math.ceil(remainingWounds/woundsPerModel),probability
  }));
  const mass=outcomes.reduce((sum,o)=>sum+o.probability,0);
  if(!Number.isFinite(mass)||Math.abs(mass-1)>1e-6)return unavailable('Allocation distribution is invalid.');
  return {available:true,model:'uniform-no-spillover',assumption:'Uniform model defenses; at most one wounded model; recorded attack modifiers and reroll availability.',outcomes,totalProbability:mass,...(trackLimitedRerolls?{budgetOutcomes}:{}),
    expectedDamage:outcomes.reduce((sum,o)=>sum+o.damage*o.probability,0),
    expectedModelsDestroyed:outcomes.reduce((sum,o)=>sum+(modelCount-o.remainingModels)*o.probability,0),
    destructionProbability:outcomes.filter(o=>o.remainingWounds===0).reduce((sum,o)=>sum+o.probability,0)};
}


// Shared wound-count and one-wound loss kernel for allocation-aware estimates.
export function getAllocationInputs({attacker,target,weapon,attackerRemainingWounds=attacker?.wounds,trackLimitedRerolls=false}){
  const wounds=target?.wounds;
  const unavailable=reason=>({available:false,reason});
  const profile=getContextualWeaponProfile({attacker,target,profile:buildAttackProfile({attacker,target,weapon})});
  if(profile.devastatingWounds||profile.saveRerollCount!=null)
    return unavailable('Devastating Wounds or limited save rerolls require a separate allocation audit.');
  const attacks=attackCountValues(profile.attacks);
  // Bound synchronous work on a tablet; the baseline remains available.
  if(attacks.some(([n])=>n*(1+(profile.sustainedHits??0))>80)||wounds>300||(profile.sustainedHits??0)>3)
    return unavailable('Allocation forecast exceeds the supported calculation size.');
  const hitModifier=profile.hitModifier+(profile.ignoreHitModifiers?0:getWoundBracketModifiers(attacker,{remainingWounds:attackerRemainingWounds}).hitModifier);
  const hitStage=profile.torrent?null:rollStage(targetAfterModifier(profile.hitTarget,hitModifier),6,profile.hitReroll,profile.singleHitReroll);
  const woundStage=rollStage(targetAfterModifier(woundTarget(profile.strength,profile.toughness),profile.woundModifier),
    profile.criticalWoundTarget,strongestReroll(profile.woundReroll,profile.twinLinked?'failed':'none'),profile.singleWoundReroll);
  const fail=singleSaveFailureProbability(profile,target?.characteristics?.saveModifier??weapon?.characteristics?.saveModifier??0);
  // Wound count DP: track whether one original, non-rerolled failure can
  // receive the limited wound reroll. Full/ones rerolls are already in base.
  const normalCache=new Map();
  const normalStages=[new Map([['0:0',1]])];
  function normalWounds(n){
    if(normalCache.has(n))return normalCache.get(n);
    while(normalStages.length<=n){
      const next=new Map();
      for(const [key,p] of normalStages.at(-1)){
        if(!p)continue;
        const [count,eligible]=key.split(':').map(Number);
        addProbability(next,(count+1)+':'+eligible,p*woundStage.base.success);
        addProbability(next,count+':'+eligible,p*Math.max(0,woundStage.base.failure-woundStage.eligibleFailure));
        addProbability(next,count+':1',p*woundStage.eligibleFailure);
      }
      normalStages.push(next);
    }
    const result=new Map();
    for(const [key,p] of normalStages[n]){
      if(!p)continue;
      const [count,eligible]=key.split(':').map(Number);
      if(eligible){
        addProbability(result,trackLimitedRerolls?(count+1)+':1':count+1,p*woundStage.raw.success);
        addProbability(result,trackLimitedRerolls?count+':1':count,p*woundStage.raw.failure);
      }else addProbability(result,trackLimitedRerolls?count+':0':count,p);
    }
    normalCache.set(n,result);return result;
  }
  const woundCounts=new Map(),woundBudgetCounts=new Map();
  for(const [n,weight] of attacks)for(const hit of hitCountOutcomes(n,profile,hitStage,trackLimitedRerolls)){
    if(!hit.probability)continue;
    for(const [key,p] of normalWounds(hit.normalHits)){
      const [normal,spent]=trackLimitedRerolls?key.split(':').map(Number):[key,0];
      const total=normal+hit.lethalHits,probability=p*hit.probability*weight;
      addProbability(woundCounts,total,probability);
      if(trackLimitedRerolls)addProbability(woundBudgetCounts,[total,Number(hit.hitSpent),spent].join(':'),probability);
    }
  }
  // Each wound uses the same save and damage distribution in this supported
  // uniform, non-Devastating case. A saved wound is a zero-loss transition.
  const one=oneSavedWoundDamageDistribution(profile,fail);
  return {available:true,one,woundCounts,woundBudgetCounts,profile};
}

// Mixed 3W/4W models share the reviewed Terminator defensive characteristics.
// Bounds allow a choice of the next model after each casualty, and optimize
// each metric independently conditional on wound count. They are conservative
// envelopes, not probabilities for an assumed allocation policy.
export function getMixedShieldAllocationBounds({attacker,target,weapon,shieldCount,modelCount,attackerRemainingWounds=attacker?.wounds}={}){
  const unavailable=reason=>({available:false,reason});
  if(!Number.isInteger(modelCount)||modelCount<2||modelCount>10||
      !Number.isInteger(shieldCount)||shieldCount<1||shieldCount>=modelCount)
    return unavailable('Confirmed mixed Terminator survivors (up to ten) are required.');
  const ordinary=modelCount-shieldCount,capacity=3*ordinary+4*shieldCount,wounds=target?.wounds;
  const missing=capacity-wounds;
  if(!Number.isInteger(wounds)||wounds<1||missing<0||missing>3)
    return unavailable('Wound totals do not establish at most one partially wounded Terminator.');
  const inputs=getAllocationInputs({attacker,target,weapon,attackerRemainingWounds});
  if(!inputs.available)return inputs;
  const {one,woundCounts}=inputs;
  // Vector: min/max future wounds removed, min/max future models lost,
  // min/max probability of destruction. Values may come from different policies.
  const memo=new Map(),zero=[0,0,0,0,0,0],dead=[0,0,0,0,1,1];
  const combine=(a,b)=>a.map((v,i)=>i%2?Math.max(v,b[i]):Math.min(v,b[i]));
  function solve(n,a,b,hp){
    if(a+b===0&&hp===0)return dead;
    if(n===0)return zero;
    const key=[n,a,b,hp].join(':');
    if(memo.has(key))return memo.get(key);
    let value;
    if(hp===0){
      // Select before resolving the next wound, including a successful save.
      const choices=[];
      if(a)choices.push(solve(n,a-1,b,3));
      if(b)choices.push(solve(n,a,b-1,4));
      value=choices.reduce(combine);
    }else{
      value=[0,0,0,0,0,0];
      for(const [loss,p] of one){
        if(p<=0)continue;
        const removed=Math.min(hp,loss),killed=Number(removed===hp);
        const future=solve(n-1,a,b,hp-removed);
        for(let i=0;i<6;i++)value[i]+=p*(future[i]+(i<2?removed:i<4?killed:0));
      }
    }
    memo.set(key,value);return value;
  }
  const totals=[0,0,0,0,0,0];
  let mass=0;
  for(const [n,p] of woundCounts){
    if(p<=0)continue;
    let result;
    if(missing===0)result=solve(n,ordinary,shieldCount,0);
    else{
      const choices=[];
      if(ordinary&&missing<3)choices.push(solve(n,ordinary-1,shieldCount,3-missing));
      if(shieldCount&&missing<4)choices.push(solve(n,ordinary,shieldCount-1,4-missing));
      result=choices.reduce(combine);
    }
    for(let i=0;i<6;i++)totals[i]+=p*result[i];
    mass+=p;
  }
  if(!Number.isFinite(mass)||Math.abs(mass-1)>1e-6||totals.some(v=>!Number.isFinite(v)))
    return unavailable('Allocation bounds are invalid.');
  const pair=(i,max)=>({min:Math.max(0,Math.min(max,totals[i])),max:Math.max(0,Math.min(max,totals[i+1]))});
  return {available:true,model:'mixed-shield-bounds',ordinaryCount:ordinary,shieldCount,totalProbability:mass,
    assumption:'Known surviving 3W and 4W models; identical defenses apart from wounds; at most one wounded model; unknown allocation order. Conservative per-metric bounds.',
    expectedDamageRange:pair(0,wounds),expectedModelsDestroyedRange:pair(2,modelCount),destructionProbabilityRange:pair(4,1)};
}
