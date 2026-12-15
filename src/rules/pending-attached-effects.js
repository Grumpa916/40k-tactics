import { isCombatActivationFinished } from './combat-activation-state.js';

// Core Rules 19.04: only the inherited effect persists. Never restore a
// destroyed source's wounds, membership, personal abilities or eligibility.
// New attack records carry explicit source/recipient evidence; legacy and
// manual destruction without this evidence must not manufacture effects.
export function getPendingAttachedEffects(state,{incomingAttackerId,targetId}={}) {
  if(!incomingAttackerId||!targetId||!['shooting','fight'].includes(state?.phase)) return [];
  if(isCombatActivationFinished(state,incomingAttackerId)) return [];
  const units=state.units??[];
  if(!units.some(u=>u.id===targetId&&u.status==='deployed'))return [];
  const result=[];
  for(let i=(state.history??[]).length-1;i>=0;i--){
    const event=state.history[i],p=event.payload??{};
    if(p.round!==state.battle?.round||p.turn!==state.turn||p.phase!==state.phase)continue;
    if(event.type==='combat.activation_finished'&&p.unitId===incomingAttackerId)break;
    if(event.type!=='combat.attack_resolved')continue;
    // Another unit's actual attacks begin a new attack sequence. Merely
    // inspecting a different attacker must not mutate this history.
    if(p.attackerId!==incomingAttackerId)break;
    for(const row of p.deferredAttachedEffects??[]){
      if(!Array.isArray(row.effects)||!row.effects.length||!row.recipientUnitIds?.includes(targetId))continue;
      if(!units.some(u=>u.id===row.sourceUnitId&&u.status==='destroyed'))continue;
      result.push(Object.freeze({sourceUnitId:row.sourceUnitId,sourceName:row.sourceName,
        effects:Object.freeze([...row.effects])}));
    }
  }
  return Object.freeze(result);
}
