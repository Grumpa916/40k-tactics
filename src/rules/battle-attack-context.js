import { getProbabilisticUnitProfile } from './saved-roster-combat-profile.js';
import { isGoldenLightActive } from './stratagem-use-state.js';
import { getShootingEngagementContext, withShootingEngagementModifier } from './shooting-engagement-rules.js';
import { resolveAttackContext } from './resolved-attack-context.js';

// Shared state adapter for forecast and future live reference; no new terrain inference.
export function prepareBattleAttack(state, { attackerId, targetId, weapon } = {}) {
  if (!attackerId || !targetId || !weapon) return { reason:'Select attacker, target and weapon.' };
  const attacker=state?.units?.find(unit=>unit?.id===attackerId);
  const sourceAttacker=weapon.sourceUnitId?state?.units?.find(unit=>unit?.id===weapon.sourceUnitId):attacker;
  const target=state?.units?.find(unit=>unit?.id===targetId);
  if(!attacker||!sourceAttacker||!target) return {reason:'Attacker, weapon bearer or target is missing.'};
  const engagement=state?.phase==='shooting'?getShootingEngagementContext(state,{attackerId,targetId,weapon}):null;
  if(engagement&&!engagement.eligible) return {reason:engagement.reason};
  const targetProfile=getProbabilisticUnitProfile(state,target,{incomingAttackerId:attackerId});
  const goldenLightActive=(state.history??[]).some(event=>event.type==='custodes.detachment_stratagem_used'&&isGoldenLightActive(state,event,target.id));
  const defensiveTarget=goldenLightActive?{...targetProfile,combatRules:{...(targetProfile.combatRules??{}),goldenLightOfMoirades:true}}:targetProfile;
  const args={attacker:getProbabilisticUnitProfile(state,sourceAttacker),target:defensiveTarget,weapon:withShootingEngagementModifier(weapon,engagement)};
  return {reason:null,args,engagement,target,sourceAttacker};
}

// Base values are normalized forecast inputs, not necessarily printed per-model stats.
export function inspectBattleAttackContext(state, options={}) {
  try {
    const prepared=prepareBattleAttack(state,options);
    if(prepared.reason) return {context:null,reason:prepared.reason};
    return {context:resolveAttackContext(prepared.args),reason:null};
  } catch(error) {
    return {context:null,reason:String(error?.message??error)};
  }
}
