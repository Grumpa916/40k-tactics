import { getDamageOutcomeDistribution, getUniformAllocationDistribution, getMixedShieldAllocationBounds } from "./damage-outcome-distribution.js";
import { getAttachedAllocationForecast } from './attached-allocation-forecast.js';
import { getLiveUnitVitals } from "./live-unit-vitals.js";
import { getBattleUnitDatasheet, getCombatFormationMembers, getCombatFormationRoot, hasInvalidWargear } from "./battle-unit-reference.js";
import { getRavenerModelState } from "./ravener-model-state.js";
import { getProbabilisticUnitProfile } from "./saved-roster-combat-profile.js";
import { isGoldenLightActive } from './stratagem-use-state.js';
import { prepareBattleAttack } from './battle-attack-context.js';
import { withShootingEngagementExplanation } from './shooting-engagement-rules.js';

export function inspectAttackDamageForecast(state, { attackerId, targetId, weapon, includeAllocation = false } = {}) {
  let prepared;
  try {
    prepared=prepareBattleAttack(state,{attackerId,targetId,weapon});
    if(prepared.reason) return {forecast:null,reason:prepared.reason};
    const {args,engagement,target}=prepared;
    const distribution=withShootingEngagementExplanation(getDamageOutcomeDistribution(args),engagement);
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

    const allocation = includeAllocation ? inspectModelAllocation(state,target,args) : null;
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
    return {forecast:null,reason:`${prepared?.sourceAttacker?.name??attackerId} · ${weapon?.name??weapon?.id} → ${prepared?.target?.name??targetId}: ${error?.message??String(error)}`};
  }
}

export function getAttackDamageForecast(state,options={}) {
  return inspectAttackDamageForecast(state,options).forecast;
}


// Only opt in from callers that explicitly display the allocation assumption.
// Formation-wide or mixed-defense allocation is deliberately not inferred.
export function inspectModelAllocation(state,unit,args){
  const unavailable=reason=>({available:false,reason});
  try {
    if(unit.status!=='deployed')return unavailable('Target must be deployed.');
    const members=getCombatFormationMembers(state,unit);
    if(members.length>1)return inspectAttachedAllocation(state,unit,args,members);
    if(hasInvalidWargear(state,unit)||getRavenerModelState(state,unit)||
        (getBattleUnitDatasheet(state,unit)?.modelProfiles?.length??0)>1)
      return unavailable('Mixed or unconfirmed model profiles require tabletop allocation.');
    const v=getLiveUnitVitals(state,unit);
    // An old casualty edit may leave raw wounds above the surviving models'
    // capacity. The target card caps this for display, but does not save a
    // correction; never infer an exact model-aware damage estimate from it.
    if(Number.isInteger(unit.wounds)&&Number.isInteger(v.woundCap)&&
       Number.isInteger(v.models)&&unit.wounds>v.woundCap)
      return unavailable('Saved '+unit.wounds+' wounds exceed the '+v.woundCap+
        ' wounds available on '+v.models+' surviving models. Open Correct target status and confirm wounds and models to restore the forecast.');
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


function inspectAttachedAllocation(state,unit,args,members){
  const unavailable=reason=>({available:false,reason});
  const root=getCombatFormationRoot(state,unit);
  if(members.length!==2||!root)return unavailable('Multiple leaders or support groups require separate allocation review.');
  const leader=members.find(m=>m.id!==root.id);
  if(members.some(m=>hasInvalidWargear(state,m)||getRavenerModelState(state,m)||
    (getBattleUnitDatasheet(state,m)?.modelProfiles?.length??0)>1))
    return unavailable('Mixed or unconfirmed formation profiles require tabletop allocation.');
  const b=getLiveUnitVitals(state,root),l=getLiveUnitVitals(state,leader);
  if(b.stormShields?.mixed && (!Number.isInteger(b.stormShields.activeShields)||
    (b.stormShields.activeShields>0&&b.stormShields.activeShields<b.models)))
    return unavailable('Mixed surviving bodyguard wound groups need formation allocation review.');
  if(!Number.isInteger(b.models)||b.models<1||l.models!==1||l.startingModels!==1||
    !Number.isInteger(root.wounds)||root.wounds!==b.wounds||
    !Number.isInteger(leader.wounds)||leader.wounds!==l.wounds||
    !Number.isInteger(l.woundCap)||l.wounds<1||l.wounds>l.woundCap)
    return unavailable('Confirmed remaining bodyguard and character wounds and models are required.');
  const per=b.stormShields?(b.stormShields.activeShields===b.models?4:3):b.startingWounds/b.startingModels;
  if(!Number.isInteger(per)||b.woundCap!==per*b.models)
    return unavailable('Uniform bodyguard wound capacity is not established.');
  const incomingAttackerId=args.attacker?.combatRules?.formationRootId??args.attacker?.id;
  let bodyguard=getProbabilisticUnitProfile(state,root,{incomingAttackerId}),character=getProbabilisticUnitProfile(state,leader,{incomingAttackerId});
  if(!(character.keywords??[]).some(k=>String(k).toLowerCase()==='character')||
    (bodyguard.keywords??[]).some(k=>String(k).toLowerCase()==='character'))
    return unavailable('Exactly one confirmed Character model and non-Character bodyguards are required.');
  // Reuse existing recorded Golden Light check for either allocated member.
  const applyGolden=profile=>(state.history??[]).some(event=>event.type==='custodes.detachment_stratagem_used'&&isGoldenLightActive(state,event,profile.id))
    ?{...profile,combatRules:{...profile.combatRules,goldenLightOfMoirades:true}}:profile;
  bodyguard=applyGolden(bodyguard);character=applyGolden(character);
  const selectionCounts=args.attacker.cleaveSelectionCounts??{};
  const hasCleaveSnapshot=args.weapon?.characteristics?.cleave>0&&Object.hasOwn(selectionCounts,root.id);
  const result=getAttachedAllocationForecast({attacker:args.attacker,bodyguard,leader:character,weapon:args.weapon,
    bodyguardWoundsPerModel:per,bodyguardModels:b.models,
    ...(hasCleaveSnapshot?{selectionModelCount:selectionCounts[root.id]}:{})});
  return result.available?{...result,bodyguardId:root.id,leaderId:leader.id,bodyguardWoundsPerModel:per}:result;
}
