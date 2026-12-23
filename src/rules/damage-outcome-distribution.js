import { getWoundLossValues } from './damage-mitigation.js';
import { resolveAttackContext, targetAfterModifier, saveFailureProbability as singleSaveFailureProbability } from './resolved-attack-context.js';
import { getRollSuccessProbabilities, strongestReroll } from "./attack-roll-probabilities.js";
import {rollStage,hitCountOutcomes,attackCountValues} from "./limited-reroll-probabilities.js";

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
  const { profile, rolls, hitModifier } = resolveAttackContext({ attacker, target, weapon, attackerRemainingWounds });
  const woundTargetValue = rolls.wound;
  const saveFailure = singleSaveFailureProbability(profile);
  const outcomes = new Map(), budgetOutcomes=new Map();

  const hitStage=profile.torrent?null:rollStage(rolls.hit,6,profile.hitReroll,profile.singleHitReroll);
  const woundStage=rollStage(woundTargetValue,profile.criticalWoundTarget,strongestReroll(profile.woundReroll,profile.twinLinked?'failed':'none'),profile.singleWoundReroll);
  const limited=hitStage?.eligibleFailure>0||woundStage.eligibleFailure>0
    ? limitedBatchDamage(profile,woundTargetValue,saveFailure,hitStage,woundStage,trackLimitedRerolls):null;
  const perAttack=limited?null:oneAttackDistribution({...profile,hitModifier},woundTargetValue,saveFailure);
  if(profile.saveRerollCount!=null){
    const inputs=getSpecialAllocationInputs(profile,attackCountValues(profile.attacks),hitStage,woundStage);
    if(!inputs.available)throw new RangeError(inputs.reason);
    for(const [key,probability] of specialDamageStates(inputs,{initial:0,cap:(total,loss)=>total+loss,trackLimitedRerolls})){
      const damage=trackLimitedRerolls?Number(key.split(':')[0]):key;
      if(trackLimitedRerolls)addProbability(budgetOutcomes,key,probability);
      addProbability(outcomes,damage,probability);
    }
  }else for (const [attackCount, attackCountProbability] of attackCountValues(profile.attacks)) {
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
    ...(trackLimitedRerolls?{budgetOutcomes:[...budgetOutcomes].map(([key,probability])=>{const [damage,hitSpent,woundSpent,saveSpent]=key.split(':').map(Number);return {damage,hitSpent:!!hitSpent,woundSpent:!!woundSpent,...(saveSpent!=null?{saveSpent}:{}),probability};})}:{}),
    expectedDamage: entries.reduce((sum, outcome) => sum + outcome.damage * outcome.probability, 0),
    totalProbability: entries.reduce((sum, outcome) => sum + outcome.probability, 0),
    contextualAbilities: Object.freeze({
      appliedRules: profile.appliedRules,
      damageReduction: profile.damageReduction,
      damageCharacteristic: profile.damage,
      damagePrevention: profile.damagePrevention,
      mortalDamagePrevention: profile.mortalDamagePrevention,
      blastBonus: profile.blastBonus,
      cleaveBonus: profile.cleaveBonus,
      cleaveTargetModels: profile.cleaveTargetModels,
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
export function getUniformAllocationDistribution({attacker,target,weapon,woundsPerModel,modelCount,rerollLowestD3=false,attackerRemainingWounds=attacker?.wounds,trackLimitedRerolls=false}={}) {
  const wounds=target?.wounds;
  const unavailable=reason=>({available:false,reason});
  if(!Number.isInteger(woundsPerModel)||woundsPerModel<1||!Number.isInteger(modelCount)||modelCount<1||
      !Number.isInteger(wounds)||wounds<1||wounds>modelCount*woundsPerModel||
      wounds<=(modelCount-1)*woundsPerModel)
    return unavailable('Confirmed uniform models and at most one wounded model are required.');
  const inputs=getAllocationInputs({attacker,target,weapon,attackerRemainingWounds,trackLimitedRerolls,allowSpecial:true,rerollLowestD3});
  if(!inputs.available)return inputs;
  if(inputs.special)return uniformSpecialDistribution(inputs,{wounds,woundsPerModel,modelCount,trackLimitedRerolls});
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
export function getAllocationInputs({attacker,target,weapon,attackerRemainingWounds=attacker?.wounds,trackLimitedRerolls=false,allowSpecial=false,forceSpecial=false,rerollLowestD3=false}){
  const wounds=target?.wounds;
  const unavailable=reason=>({available:false,reason});
  const {profile,rolls}=resolveAttackContext({attacker,target,weapon,attackerRemainingWounds});
  // Only projected batches explicitly opting into a lowest-face D3 re-roll.
  const lossProfile=rerollLowestD3 ? {...profile,rerollLowestD3:true} : profile;
  const special=forceSpecial||profile.devastatingWounds||profile.saveRerollCount!=null;
  if(special&&!allowSpecial)return unavailable('Devastating Wounds or limited save rerolls require separate allocation-group review.');
  const attacks=attackCountValues(profile.attacks);
  // Bound synchronous work on a tablet; the baseline remains available.
  if(attacks.some(([n])=>n*(1+(profile.sustainedHits??0))>80)||wounds>300||(profile.sustainedHits??0)>3)
    return unavailable('Allocation forecast exceeds the supported calculation size.');
  const hitStage=profile.torrent?null:rollStage(rolls.hit,6,profile.hitReroll,profile.singleHitReroll);
  const woundStage=rollStage(rolls.wound,
    profile.criticalWoundTarget,strongestReroll(profile.woundReroll,profile.twinLinked?'failed':'none'),profile.singleWoundReroll);
  const fail=singleSaveFailureProbability(profile,profile.saveModifier);
  if(special)return getSpecialAllocationInputs(lossProfile,attacks,hitStage,woundStage,wounds);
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
  const one=oneSavedWoundDamageDistribution(lossProfile,fail);
  return {available:true,one,woundCounts,woundBudgetCounts,profile};
}

// Mixed 3W/4W models share the reviewed Terminator defensive characteristics.
// Bounds allow a choice of the next model after each casualty, and optimize
// each metric independently conditional on wound count. They are conservative
// envelopes, not probabilities for an assumed allocation policy.
export function getMixedShieldAllocationBounds({attacker,target,weapon,shieldCount,modelCount,attackerRemainingWounds=attacker?.wounds,terminalValue=null}={}){
  const unavailable=reason=>({available:false,reason});
  if(!Number.isInteger(modelCount)||modelCount<2||modelCount>10||
      !Number.isInteger(shieldCount)||shieldCount<1||shieldCount>=modelCount)
    return unavailable('Confirmed mixed Terminator survivors (up to ten) are required.');
  const ordinary=modelCount-shieldCount,capacity=3*ordinary+4*shieldCount,wounds=target?.wounds;
  const missing=capacity-wounds;
  if(!Number.isInteger(wounds)||wounds<1||missing<0||missing>3)
    return unavailable('Wound totals do not establish at most one partially wounded Terminator.');
  const inputs=getAllocationInputs({attacker,target,weapon,attackerRemainingWounds,allowSpecial:true});
  if(!inputs.available)return inputs;
  const {one,woundCounts}=inputs;
  if(inputs.special&&([...inputs.jointCounts].some(([k,p])=>p>0&&k.split(':').slice(0,2).map(Number).reduce((a,b)=>a+b,0)>16)||inputs.saveBudget>4))
    return unavailable('Mixed special allocation exceeds supported tablet workload.');
  const packets=new Map();
  if(inputs.special){
    for(const [k,p] of inputs.jointCounts){const [n,m]=k.split(':').map(Number);addProbability(packets,n+':'+m,p);}
  }else for(const [n,p] of woundCounts)addProbability(packets,n+':0',p);
  const transitionCache=new Map();
  function transitions(n,save){
    if(!n)return inputs.mortalLosses.map(([loss,p])=>({loss,p,spent:0}));
    if(!inputs.special)return [...one].map(([loss,p])=>({loss,p,spent:0}));
    if(transitionCache.has(save))return transitionCache.get(save);
    const {fail,eligible,normalLosses}=inputs,reroll=save>0?eligible:0;
    const result=[{loss:0,p:1-fail,spent:0},{loss:0,p:reroll*(1-fail),spent:1}];
    for(const [loss,p] of normalLosses){result.push({loss,p:p*(fail-reroll),spent:0},{loss,p:p*reroll*fail,spent:1});}
    transitionCache.set(save,result);return result;
  }
  // Vector: min/max future wounds removed, min/max future models lost,
  // min/max probability of destruction. Values may come from different policies.
  const memo=new Map(),zero=[0,0,0,0,0,0],dead=[0,0,0,0,1,1],terminalCache=new Map();
  const size=terminalValue?8:6;
  function terminal(a,b,hp,kind){
    const destroyed=a+b===0&&hp===0,base=destroyed?dead:zero;
    if(!terminalValue)return base;
    const ordinaryCount=a+Number(hp>0&&kind===3),shieldCount=b+Number(hp>0&&kind===4),remainingWounds=3*a+4*b+hp;
    const key=[ordinaryCount,shieldCount,remainingWounds].join(':');
    if(!terminalCache.has(key)){
      const result=terminalValue({ordinaryCount,shieldCount,remainingWounds});
      if(!Number.isFinite(result?.min)||!Number.isFinite(result?.max)||result.min<0||result.max<result.min)
        throw new Error('Mixed-shield return profile or surviving weapon identity is unconfirmed.');
      terminalCache.set(key,result);
    }
    const r=terminalCache.get(key);
    return [...base,r.min,r.max];
  }
  const combine=(a,b)=>a.map((v,i)=>i%2?Math.max(v,b[i]):Math.min(v,b[i]));
  function solve(n,m,a,b,hp,save,kind=0){
    if(a+b===0&&hp===0||n===0&&m===0)return terminal(a,b,hp,kind);
    const key=[n,m,a,b,hp,save,terminalValue?kind:0].join(':');
    if(memo.has(key))return memo.get(key);
    let value;
    if(hp===0){
      // Select before resolving the next wound, including a successful save.
      const choices=[];
      if(a)choices.push(solve(n,m,a-1,b,3,save,3));
      if(b)choices.push(solve(n,m,a,b-1,4,save,4));
      value=choices.reduce(combine);
    }else{
      value=Array(size).fill(0);
      for(const {loss,p,spent} of transitions(n,save)){
        if(p<=0)continue;
        const removed=Math.min(hp,loss),killed=Number(removed===hp);
        const future=solve(n? n-1:0,n?m:m-1,a,b,hp-removed,save-spent,hp>removed?kind:0);
        for(let i=0;i<size;i++)value[i]+=p*(future[i]+(i<2?removed:i<4?killed:0));
      }
    }
    memo.set(key,value);return value;
  }
  const totals=Array(size).fill(0);
  let mass=0;
  for(const [key,p] of packets){
    if(p<=0)continue;
    const [n,m]=key.split(':').map(Number),save=inputs.saveBudget??0;
    let result;
    if(missing===0)result=solve(n,m,ordinary,shieldCount,0,save);
    else{
      const choices=[];
      if(ordinary&&missing<3)choices.push(solve(n,m,ordinary-1,shieldCount,3-missing,save,3));
      if(shieldCount&&missing<4)choices.push(solve(n,m,ordinary,shieldCount-1,4-missing,save,4));
      result=choices.reduce(combine);
    }
    for(let i=0;i<size;i++)totals[i]+=p*result[i];
    mass+=p;
  }
  if(!Number.isFinite(mass)||Math.abs(mass-1)>1e-6||totals.some(v=>!Number.isFinite(v)))
    return unavailable('Allocation bounds are invalid.');
  const pair=(i,max)=>({min:Math.max(0,Math.min(max,totals[i])),max:Math.max(0,Math.min(max,totals[i+1]))});
  return {available:true,model:'mixed-shield-bounds',ordinaryCount:ordinary,shieldCount,totalProbability:mass,
    assumption:'Known surviving 3W and 4W models; identical defenses apart from wounds; at most one wounded model; unknown allocation order. Conservative per-metric bounds.',
    expectedDamageRange:pair(0,wounds),expectedModelsDestroyedRange:pair(2,modelCount),destructionProbabilityRange:pair(4,1),...(terminalValue?{retaliationRange:pair(6,Infinity)}:{})};
}


// Preserve normal and critical wound counts, not their combined damage.
// Normal damage resolves first (06.02, 24.10); each critical wound then
// inflicts its own capped packet of mortal wounds with mortal-specific FNP.
// The ordinary 32-attack critical/normal wound algorithm tracks each roll's
// limited-reroll eligibility. For large independent attack pools without
// limited rerolls, Lethal Hits or Sustained Hits, collapse each attack to one
// of three outcomes (no wound, normal wound, critical wound). Keep the two
// wound classes separate for ordered allocation and mortal-specific FNP.
function independentSpecialWoundCounts(profile,attacks,hitStage,woundStage){
  const hit=profile.torrent?1:hitStage.base.success;
  const critical=profile.devastatingWounds?woundStage.base.critical:0;
  const normalChance=hit*(woundStage.base.success-critical);
  const criticalChance=hit*critical;
  const missChance=Math.max(0,1-normalChance-criticalChance);
  const max=Math.max(0,...attacks.map(([n])=>n));
  const weights=new Map(attacks);
  const jointCounts=new Map();
  let layer=new Map([['0:0',1]]);
  for(let n=0;n<=max;n++){
    const weight=weights.get(n)??0;
    if(weight>0)for(const [key,p] of layer)
      if(p>0)addProbability(jointCounts,key+':0:0',p*weight);
    if(n===max)break;
    const next=new Map();
    for(const [key,p] of layer){
      if(p<=0)continue;
      const [normal,criticalCount]=key.split(':').map(Number);
      if(missChance>0)addProbability(next,key,p*missChance);
      if(normalChance>0)addProbability(next,(normal+1)+':'+criticalCount,p*normalChance);
      if(criticalChance>0)addProbability(next,normal+':'+(criticalCount+1),p*criticalChance);
    }
    layer=next;
  }
  return jointCounts;
}

function getSpecialAllocationInputs(profile,attacks,hitStage,woundStage,wounds=0){
  const unavailable=reason=>({available:false,reason});
  const limited=profile.saveRerollCount!=null;
  if(limited&&(!Number.isInteger(profile.saveRerollCount)||profile.saveRerollCount<0||profile.saveRerollCount>10||
      !['none','ones','failed'].includes(profile.saveReroll)))
    return unavailable('Unsupported limited saving throw reroll budget.');
  const exceedsLegacyLimit=attacks.some(([n])=>n*(1+(profile.sustainedHits??0))>32);
  // Keep the original conservative path for shared/limited reroll budgets
  // and extra-hit mechanics. Cap the independent workload for iPad use.
  const independent=!limited && !profile.lethalHits && !(profile.sustainedHits>0) &&
    !(hitStage?.eligibleFailure>0) && !(woundStage.eligibleFailure>0);
  const maxAttacks=Math.max(0,...attacks.map(([n])=>n));
  const bounded=maxAttacks<=64 && maxAttacks*maxAttacks*Math.max(1,wounds||18)<=120000;
  if(exceedsLegacyLimit&&(!independent||!bounded))
    return unavailable('Separate critical and normal wound forecast exceeds supported calculation size.');
  const critical=p=>profile.devastatingWounds?p.critical:0;
  const layers=[new Map([['0:0:0',1]])],cache=new Map();
  const add=(map,k,p)=>{if(p>0)addProbability(map,k,p);};
  const key=(n,c,e)=>[n,c,Number(e)].join(':');
  function counts(n){
    while(layers.length<=n){
      const next=new Map();
      for(const [k,p] of layers.at(-1)){
        const [a,c,e]=k.split(':').map(Number),crit=critical(woundStage.base);
        add(next,key(a+1,c,e),p*(woundStage.base.success-crit));
        add(next,key(a,c+1,e),p*crit);
        add(next,key(a,c,e),p*Math.max(0,woundStage.base.failure-woundStage.eligibleFailure));
        add(next,key(a,c,1),p*woundStage.eligibleFailure);
      }
      layers.push(next);
    }
    if(!cache.has(n)){
      const result=new Map();
      for(const [k,p] of layers[n]){
        const [a,c,e]=k.split(':').map(Number);
        if(!e){add(result,key(a,c,0),p);continue;}
        const crit=critical(woundStage.raw);
        add(result,key(a+1,c,1),p*(woundStage.raw.success-crit));
        add(result,key(a,c+1,1),p*crit);
        add(result,key(a,c,1),p*woundStage.raw.failure);
      }
      cache.set(n,result);
    }
    return cache.get(n);
  }
  const jointCounts=exceedsLegacyLimit
    ?independentSpecialWoundCounts(profile,attacks,hitStage,woundStage)
    :new Map();
  if(!exceedsLegacyLimit)for(const [n,weight] of attacks)for(const hit of hitCountOutcomes(n,profile,hitStage,true)){
    if(!hit.probability)continue;
    for(const [k,p] of counts(hit.normalHits)){
      const [normal,crit,spent]=k.split(':').map(Number);
      add(jointCounts,[normal+hit.lethalHits,crit,Number(hit.hitSpent),spent].join(':'),p*hit.probability*weight);
    }
  }
  const normalLosses=getWoundLossValues(profile),mortalLosses=getWoundLossValues({...profile,damagePrevention:profile.mortalDamagePrevention});
  const fail=singleSaveFailureProbability(profile,profile.saveModifier);
  const eligible=limited&&fail<1?(profile.saveReroll==='failed'?fail:profile.saveReroll==='ones'?1/6:0):0;
  return {available:true,special:true,profile,jointCounts,normalLosses,mortalLosses,fail,eligible,saveBudget:limited?profile.saveRerollCount:0};
}

// For a homogeneous save group, the number of failed saves is independent
// of their sorted order. Reroll original eligible dice, up to the explicit
// budget, before applying normal damage. Track spent rerolls even on failure.
function specialDamageStates(inputs,{initial,cap,trackLimitedRerolls=false}){
  const {jointCounts,normalLosses,mortalLosses,fail,eligible,saveBudget}=inputs;
  const add=(map,k,p)=>{if(p>0)addProbability(map,k,p);};
  const normal=[new Map([[initial+':0',1]])],mortalCache=new Map(),result=new Map();
  function normalAfter(n){
    while(normal.length<=n){
      const next=new Map();
      for(const [key,p] of normal.at(-1)){
        const [state,spent]=key.split(':').map(Number);
        const reroll=spent<saveBudget?eligible:0;
        add(next,state+':'+spent,p*(1-fail));
        if(reroll)add(next,state+':'+(spent+1),p*reroll*(1-fail));
        for(const [loss,q] of normalLosses){
          const end=cap(state,loss);
          add(next,end+':'+spent,p*(fail-reroll)*q);
          if(reroll)add(next,end+':'+(spent+1),p*reroll*fail*q);
        }
      }
      normal.push(next);
    }
    return normal[n];
  }
  function mortalAfter(state,n){
    const k=state+':'+n;
    if(mortalCache.has(k))return mortalCache.get(k);
    let rows;
    if(!n)rows=new Map([[state,1]]);
    else{
      rows=new Map();
      for(const [loss,p] of mortalLosses)if(p>0)
        for(const [end,q] of mortalAfter(cap(state,loss),n-1))add(rows,end,p*q);
    }
    mortalCache.set(k,rows);return rows;
  }
  for(const [key,p] of jointCounts){
    const [n,m,h,w]=key.split(':').map(Number);
    for(const [k,q] of normalAfter(n)){
      const [state,spent]=k.split(':').map(Number);
      for(const [end,r] of mortalAfter(state,m)){
        add(result,trackLimitedRerolls?[end,h,w,spent].join(':'):end,p*q*r);
      }
    }
  }
  return result;
}
function uniformSpecialDistribution(inputs,{wounds,woundsPerModel,modelCount,trackLimitedRerolls}){
  const cap=(remaining,loss)=>remaining===0?0:remaining-Math.min((remaining-1)%woundsPerModel+1,loss);
  const rows=specialDamageStates(inputs,{initial:wounds,cap,trackLimitedRerolls});
  const result=new Map(),budgetOutcomes=[];
  for(const [k,p] of rows){
    const [remainingWounds,h,w,saveSpent]=trackLimitedRerolls?k.split(':').map(Number):[k,0,0,0];
    addProbability(result,remainingWounds,p);
    if(trackLimitedRerolls)budgetOutcomes.push({remainingWounds,hitSpent:!!h,woundSpent:!!w,saveSpent,probability:p});
  }
  const outcomes=[...result].sort(([a],[b])=>b-a).map(([remainingWounds,probability])=>({
    damage:wounds-remainingWounds,remainingWounds,remainingModels:Math.ceil(remainingWounds/woundsPerModel),probability
  }));
  const totalProbability=outcomes.reduce((s,o)=>s+o.probability,0);
  if(!Number.isFinite(totalProbability)||Math.abs(totalProbability-1)>1e-6)return {available:false,reason:'Invalid special allocation distribution.'};
  const mean=fn=>outcomes.reduce((s,o)=>s+fn(o)*o.probability,0);
  return {available:true,model:'uniform-no-spillover',outcomes,totalProbability,
    ...(trackLimitedRerolls?{budgetOutcomes}:{}),expectedDamage:mean(o=>o.damage),expectedModelsDestroyed:mean(o=>modelCount-o.remainingModels),
    destructionProbability:mean(o=>Number(!o.remainingWounds)),
    assumption:'Uniform defenses; normal damage first, then one capped mortal packet per critical wound; limited save rerolls use first eligible original dice.'};
}
