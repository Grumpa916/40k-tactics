import {getAttachedWeaponSequenceDistribution} from './attached-weapon-sequence.js';
import {getUniformWeaponSequenceDistribution} from './uniform-weapon-sequence.js';
import {getAttackDamageForecast} from './attack-damage-forecast.js';
import {getLiveUnitVitals} from './live-unit-vitals.js';
import {getFormationAttackDistribution} from './formation-attack-distribution.js';
import { evaluateFullAttack } from './full-attack-sequence.js';
import { getDamageOutcomeDistribution } from './damage-outcome-distribution.js';
import { getProbabilisticUnitProfile, getCombatFormationWeaponOptions } from './saved-roster-combat-profile.js';
import { getCombatFormationMembers, getBattleUnitDatasheet, hasInvalidWargear } from './battle-unit-reference.js';
import { getChargeSuccessProbability } from './tactical-charge-opportunity.js';
import { getCustodesChargeAdvisorContext, hasCustodesFightsFirst } from './custodes-tactical-advisor.js';
import { getEffectiveMovementAction } from '../engine/movement-refinement-transitions.js';
import { getFightEngagementState } from './fight-engagement-state.js';
import { isFallBackActionRestricted } from './fall-back-permissions.js';

const unknown = reason => ({ available: false, reason });
const unitById = (state, id) => state.units?.find(unit => unit.id === id);
const mean = outcomes => outcomes.reduce((sum, item) => sum + item.damage * item.probability, 0);

function fightOrderUncertain(state, unit) {
  return getCombatFormationMembers(state, unit).some(member => {
    const sheet = getBattleUnitDatasheet(state, member);
    const text = JSON.stringify([sheet?.abilities, member.abilities, member.combatRules, member.keywords]);
    return hasCustodesFightsFirst(state, member.id) || /fights?\s*first|fight.?on.?death|fight[^.]{0,80}(?:destroyed|death)/i.test(text);
  });
}

// A conservative legal subset: one normal melee profile per formation member,
// plus that member's Extra Attacks. Never sum mutually exclusive normal profiles.
function meleePlan(state, attacker, target, charged) {
  const plan = [];
  for (const member of getCombatFormationMembers(state, attacker)) {
    if (hasInvalidWargear(state, member)) return null;
    const weapons = getCombatFormationWeaponOptions(state, attacker, { type: 'melee' })
      .filter(weapon => weapon.sourceUnitId === member.id);
    if (!weapons.length || weapons.some(weapon => weapon.quantityUncertain)) return null;
    const profile = getProbabilisticUnitProfile(state, member);
    const scored = weapons.map(weapon => ({ weapon, value: mean(getDamageOutcomeDistribution({
      attacker: { ...profile, combatRules: { ...profile.combatRules, chargedThisTurn: charged } }, target, weapon
    }).outcomes) }));
    const normals = scored.filter(item => !item.weapon.characteristics.extraAttacks).sort((a,b) => b.value-a.value);
    if (normals.length) plan.push(normals[0].weapon);
    plan.push(...scored.filter(item => item.weapon.characteristics.extraAttacks).map(item => item.weapon));
  }
  return plan.length ? plan : null;
}

function meleeOutcomes(state, attacker, target, plan, charged) {
  const batches=plan.map(weapon=>{
    const profile=getProbabilisticUnitProfile(state,unitById(state,weapon.sourceUnitId));
    return {attacker:{...profile,combatRules:{...profile.combatRules,chargedThisTurn:charged}},target,weapon};
  });
  return getFormationAttackDistribution(batches,{damageCap:target.wounds}).outcomes;
}

export function getFullAttackAdvice(state, { attackerId, targetId, weapon, shooting, mapDistance = null, measuredDistance = null } = {}) {
  try {
    const attacker = unitById(state, attackerId), target = unitById(state, targetId);
    if (!attacker || !target || attacker.ownerId === target.ownerId) return unknown('Choose a deployed enemy target.');
    if (state.phase !== 'shooting' || state.activePlayer !== attacker.ownerId) return unknown('Full Attack previews the active player’s Shooting → Charge → Fight.');
    if (attacker.status !== 'deployed' || target.status !== 'deployed') return unknown('Both units must be deployed.');
    const members = getCombatFormationMembers(state, attacker);
    const ids = new Set(members.map(member => member.id));
    const currentEvents = (state.history ?? []).filter(event => event.payload?.turn === state.turn && event.payload?.round === state.battle?.round);
    if (currentEvents.some(event => event.type === 'combat.attack_resolved' && ids.has(event.payload?.attackerId)))
      return unknown('Attack already recorded: this preview would count the selected shot again.');
    if (currentEvents.some(event => event.type === 'charge.outcome_recorded' && ids.has(event.payload?.unitId)))
      return unknown('This formation already has a charge result.');
    if (getFightEngagementState(state).engagedUnitIds.some(id => ids.has(id))) return unknown('Already engaged: a new charge sequence does not apply.');
    const chargeRules = getCustodesChargeAdvisorContext(state, { playerId: attacker.ownerId, unitId: attackerId, baseProbability: 0 });
    for (const member of members) {
      const movement = getEffectiveMovementAction(state, member.id)?.movementType;
      if (movement === 'fall_back' && isFallBackActionRestricted(state, attackerId)) return unknown('Fell Back: no recorded permission to charge.');
      if (movement === 'advance' && !chargeRules.advanceChargePermission) return unknown('Advanced: no recorded permission to charge.');
    }
    const targetMembers=getCombatFormationMembers(state,target);
    const attached=targetMembers.length>1;
    // A saved limited-save count does not say when it replenishes. Do not
    // assume it resets across Shooting and Fight without a recorded rule.
    if(targetMembers.some(member=>getProbabilisticUnitProfile(state,member)?.characteristics?.saveRerollCount!=null)||weapon?.characteristics?.saveRerollCount!=null)
      return unknown('Full Attack cannot infer when a limited saving throw reroll resets between phases.');
    if (fightOrderUncertain(state, target)) return unknown('Enemy Fights First or fight-on-death requires a different sequence; combined forecast withheld.');
    if (!weapon || weapon.quantityUncertain || hasInvalidWargear(state, attacker)) return unknown('Confirm the selected weapon loadout and surviving models.');
    if (!shooting?.damageDistribution?.outcomes || shooting.impactClassification === 'unknown') return unknown('Shooting probability unavailable.');
    const targetProfile = getProbabilisticUnitProfile(state, target);
    const friendlyProfile = getProbabilisticUnitProfile(state, attacker);
    if (!(targetProfile.wounds > 0) || !(friendlyProfile.wounds > 0)) return unknown('Remaining wounds unavailable.');
    const plan = meleePlan(state, attacker, targetProfile, true);
    if (!plan) return unknown('Saved melee loadout or surviving weapon counts unavailable.');
    const distance = Number.isFinite(measuredDistance) ? measuredDistance : mapDistance;
    if (!Number.isFinite(distance) || distance < 0) return unknown('Place both units on the map to estimate the charge.');
    const exact = Number.isFinite(measuredDistance);
    const distances = exact ? [distance] : [...new Set([Math.max(2, distance - 3), Math.max(2, distance), distance + 3])];
    if(attached)return attachedFullAttackPreview(state,{attacker,target,weapon,shooting,plan,distances,exact,chargeRules});
    const meleeCache = new Map(), returnCache = new Map();
    const meleeForRemainingWounds = wounds => {
      if (!meleeCache.has(wounds)) meleeCache.set(wounds, meleeOutcomes(state, attacker, { ...targetProfile, wounds }, plan, true));
      return meleeCache.get(wounds);
    };
    // Multi-model casualty identity and attached-friendly allocation can change
    // return attacks. Withhold those estimates rather than scale damage linearly.
    const retaliationForRemainingWounds = wounds => {
      if (targetProfile.modelCount !== 1 || members.length !== 1) return null;
      if (!returnCache.has(wounds)) {
        const projected = { ...state, phase: 'fight', units: state.units.map(unit => unit.id === targetId ? { ...unit, wounds } : unit) };
        const enemy = unitById(projected, targetId);
        const returnPlan = meleePlan(projected, enemy, friendlyProfile, false);
        returnCache.set(wounds, returnPlan ? mean(meleeOutcomes(projected, enemy, friendlyProfile, returnPlan, false)) : null);
      }
      return returnCache.get(wounds);
    };
    const scenarios = distances.map(requiredRoll => {
      const chargeProbability = getCustodesChargeAdvisorContext(state, { playerId: attacker.ownerId, unitId: attackerId,
        baseProbability: getChargeSuccessProbability(requiredRoll) }).adjustedProbability;
      return { requiredRoll, chargeProbability, ...evaluateFullAttack({ targetWounds: targetProfile.wounds,
        shootingOutcomes: shooting.damageDistribution.outcomes, chargeProbability, meleeForRemainingWounds, retaliationForRemainingWounds }) };
    });
    if (scenarios.some(result => !result.available)) return unknown('Incomplete probability data for this sequence.');
    const allocationPreview=uniformFullAttackPreview(state,{attackerId,targetId,weapon,target,plan,scenarios});
    const strategy = shooting.strategicContext;
    return { available: true, scenarios, allocationPreview, exact, weaponName: weapon.name, meleeWeapons: plan.map(item => item.name),
      mission: { primary: strategy?.primary?.reason ?? shooting.primaryMissionImpact?.reason,
        secondary: strategy?.secondary?.reason ?? shooting.secondaryMissionImpact?.reason,
        objective: strategy?.objectiveSwing?.potentialFlip ? `Removing this target could flip ${strategy.objectiveSwing.objectiveId}; confirm OC at the scoring window.` : null,
        killVp: strategy?.primaryStrategy?.nextKillVpLeverage ?? 0 },
      chargeRule: chargeRules.reason,
      assumptions: 'Selected ranged profile only; other shooting is excluded. Melee uses one strongest normal profile per member plus Extra Attacks. Magna Imperator shares one Hit and one Wound reroll across ordered melee batches, spent on the first eligible failure. Baseline damage uses the existing aggregate-wounds model, so model-by-model damage waste is not simulated. Assumes this charger fights before the target. No Overwatch, intervention, new Stratagem spending, or other enemy activations. Confirm charge path, eligibility and fight order on the table. VP remains manual.' };
  } catch {
    return unknown('A required saved combat profile is incomplete.');
  }
}


// Parallel allocation-aware forecast. Existing aggregate calculations and
// retaliation remain untouched until their broader audit is complete.
function uniformFullAttackPreview(state,{attackerId,targetId,weapon,target,targetProfile,plan,scenarios}){
  try {
    const shot=getAttackDamageForecast(state,{attackerId,targetId,weapon,includeAllocation:true})?.allocation;
    if(!shot?.available||shot.model!=='uniform-no-spillover')
      return unknown(shot?.reason??'A confirmed uniform shooting forecast is required.');
    const v=getLiveUnitVitals(state,target),per=v.woundCap/v.models;
    if(!Number.isInteger(per)||per<1||v.wounds>40)return unknown('Confirmed uniform target within forecast size is required.');
    // A hypothetical Fight uses a new selection context. Preserve the
    // actual post-shooting surviving model count for that activation.
    // Explicitly do not predict unrecorded or newly chosen abilities.
    const projectedFight={...state,phase:'fight'};
    const fightTarget=getProbabilisticUnitProfile(projectedFight,target);
    const batches=plan.map(weapon=>{
      const attacker=getProbabilisticUnitProfile(projectedFight,unitById(state,weapon.sourceUnitId));
      return {attacker:{...attacker,combatRules:{...attacker.combatRules,chargedThisTurn:true}},weapon};
    });
    const cache=new Map();let reason=null;
    const meleeForRemainingWounds=wounds=>{
      if(!cache.has(wounds)){
        const result=getUniformWeaponSequenceDistribution({
          target:{...fightTarget,wounds,modelCount:Math.ceil(wounds/per)},woundsPerModel:per,batches
        });
        if(!result.available)reason=result.reason;
        cache.set(wounds,result.available?result.outcomes:null);
      }
      return cache.get(wounds);
    };
    const corrected=scenarios.map(({requiredRoll,chargeProbability})=>({
      requiredRoll,chargeProbability,...evaluateFullAttack({targetWounds:v.wounds,shootingOutcomes:shot.outcomes,chargeProbability,meleeForRemainingWounds})
    }));
    if(corrected.some(item=>!item.available))return unknown(reason??'Allocation-aware sequence unavailable.');
    return {available:true,scenarios:corrected,assumptions:'Selected shot and ordered melee pools only; no spillover. Conditional on the same charge distances and selected melee plan. No newly activated abilities, changed position/cover or model-aware retaliation forecast.'};
  } catch(error){return unknown(error?.message??'Allocation-aware sequence unavailable.');}
}


function attachedFullAttackPreview(state,{attacker,target,weapon,shooting,plan,distances,exact,chargeRules}){
 const shot=getAttackDamageForecast(state,{attackerId:attacker.id,targetId:target.id,weapon,includeAllocation:true})?.allocation;
 if(!shot?.available||shot.model!=='attached-ordered-saves')return unknown(shot?.reason??'Confirmed attached allocation required.');
 const b=unitById(state,shot.bodyguardId),l=unitById(state,shot.leaderId),per=shot.bodyguardWoundsPerModel;
 const rows=shot.normal.outcomes.filter(o=>o.probability>0);
 if(rows.length*plan.length>48)return unknown('Attached Full Attack exceeds the supported tablet workload.');
 const initial=getLiveUnitVitals(state,b).wounds+getLiveUnitVitals(state,l).wounds;
 const cache=new Map();
 function fight(row){
   const key=row.bodyguardWounds+':'+row.leaderWounds;
   if(cache.has(key))return cache.get(key);
   const project=(u,w,n)=>({...u,wounds:w,status:w?'deployed':'destroyed',currentStrength:n,
     metadata:{...u.metadata,currentModelCount:n}});
   const bodyguard=project(b,row.bodyguardWounds,Math.ceil(row.bodyguardWounds/per)),leader=project(l,row.leaderWounds,Number(row.leaderWounds>0));
   const view={...state,phase:'fight',units:state.units.map(u=>u.id===b.id?bodyguard:u.id===l.id?leader:u)};
   const batches=plan.map(weapon=>{
     const p=getProbabilisticUnitProfile(view,unitById(view,weapon.sourceUnitId));
     return {attacker:{...p,combatRules:{...p.combatRules,chargedThisTurn:true}},weapon};
   });
   const r=getAttachedWeaponSequenceDistribution({bodyguard:getProbabilisticUnitProfile(view,bodyguard),
     leader:getProbabilisticUnitProfile(view,leader),bodyguardWoundsPerModel:per,batches});
   cache.set(key,r);return r;
 }
 const scenarios=[];
 for(const requiredRoll of distances){
   const chargeProbability=getCustodesChargeAdvisorContext(state,{playerId:attacker.ownerId,unitId:attacker.id,
     baseProbability:getChargeSuccessProbability(requiredRoll)}).adjustedProbability;
   let expectedDamage=0,shootingKillProbability=0,meleeKillProbability=0,exposureProbability=0;
   for(const row of rows){
     const p=row.probability,remaining=row.bodyguardWounds+row.leaderWounds;
     expectedDamage+=row.damage*p;
     if(!remaining){shootingKillProbability+=p;continue;}
     if(!chargeProbability)continue;
     const r=fight(row);
     if(!r.available)return unknown(r.reason);
     expectedDamage+=p*chargeProbability*r.expectedDamage;
     meleeKillProbability+=p*chargeProbability*r.destructionProbability;
     exposureProbability+=p*chargeProbability*(1-r.destructionProbability);
   }
   scenarios.push({requiredRoll,chargeProbability,expectedDamage,shootingKillProbability,meleeKillProbability,
     destructionProbability:shootingKillProbability+meleeKillProbability,exposureProbability,retaliationExpectedDamage:null});
 }
 const strategy=shooting?.strategicContext;
 return {available:true,modelAwareOnly:true,scenarios,exact,weaponName:weapon.name,meleeWeapons:plan.map(w=>w.name),
   mission:{primary:strategy?.primary?.reason,secondary:strategy?.secondary?.reason,objective:null,killVp:strategy?.primaryStrategy?.nextKillVpLeverage??0},
   chargeRule:chargeRules.reason,
   assumptions:'Model-aware attached target: selected shot, normal bodyguard-first allocation, separate surviving character and bodyguard across ordered melee pools. No assumed Precision, new abilities, fight-back, changed range or charge distance after casualties. Confirm exact legality at the tabletop. VP remains manual.'};
}
