import { rulesContextKey } from './rules-phase-window.js';
import { getCombatFormationRoot } from './battle-unit-reference.js';

const rootId = (state, id) => {
  const unit=state.units?.find(unit=>unit.id===id);
  if(unit)return getCombatFormationRoot(state,unit)?.id??id;
  // Only the retained Character receives old formation-targeted uses.
  // Earlier history keeps the exact marker ID it originally recorded.
  return state.units?.find(unit=>unit.metadata?.splitRole==='original'&&unit.metadata?.splitFormerLeaderId===id)?.id??id;
};
export function getRecordedStratagemUses(state) {
  return (state.history ?? []).flatMap(event => {
    const p = event.payload ?? {};
    if (event.type === 'space_marines.stratagem_used' || event.type === 'fight.counteroffensive_used' || event.type === 'core.command_reroll_used') return [p];
    if (event.type === 'overwatch.interrupt_answered' && p.decision === 'use') {
      const contextKey=p.contextKey ?? (p.round===state.battle?.round && p.turn===state.turn && p.phase===state.phase ? rulesContextKey(state):null);
      return [{...p,unitId:p.firingUnitId,stratagemId:'fire-overwatch',contextKey}];
    }
    if (event.type === 'fight.heroic_intervention_recorded' && p.stratagemId === 'heroic-intervention') return [p];
    if (event.type === 'custodes.guardians_stratagem_used') return [p];
    if (event.type === 'custodes.detachment_stratagem_used') return [p];
    if (event.type === 'rules.reminder_used' && ['superhuman-focus','swift-ruin'].includes(p.ruleId)) {
      return [{...p, stratagemId:p.ruleId === 'swift-ruin' ? 'rapid-ingress' : p.ruleId}];
    }
    return [];
  });
}

export function isGoldenLightActive(state,useOrEvent,unitId=null) {
  const use=useOrEvent?.payload??useOrEvent;
  if (use?.stratagemId!=='golden-light-of-the-moiraides' || state?.battle?.status!=='active' ||
      !Number.isInteger(use.turn) || !Number.isInteger(state.turn) || state.turn<use.turn) return false;
  const usedRoot=rootId(state,use.unitId), targetRoot=rootId(state,unitId??use.unitId);
  if (!usedRoot || usedRoot!==targetRoot) return false;
  const activePlayer=state.activePlayer??state.battle?.activePlayerId;
  // Turns are globally numbered and alternate between the two players.
  // Once the owner's next turn begins, the effect must never reactivate.
  return state.turn < use.turn + 2 && !(state.turn>use.turn && activePlayer===use.playerId);
}

export function getActiveCustodesDetachmentStratagemUse(state,{unitId,stratagemId}={}) {
  if (!unitId || !stratagemId) return null;
  return getRecordedStratagemUses(state).find(use=>use.stratagemId===stratagemId&&
    (stratagemId==='golden-light-of-the-moiraides' ? isGoldenLightActive(state,use,unitId) :
      use.round===state.battle?.round&&use.turn===state.turn&&rootId(state,use.unitId)===rootId(state,unitId)))??null;
}

export function getStratagemUseBlock(state, {playerId, unitId, stratagemId, ignoreOtherUses=false}) {
  const uses = getRecordedStratagemUses(state).filter(use => use.playerId === playerId && use.contextKey === rulesContextKey(state));
  if (!ignoreOtherUses && uses.some(use => use.stratagemId === stratagemId && !use.celeritousSentries)) return 'Already used this stratagem in this phase.';
  if (uses.some(use => rootId(state, use.unitId) === rootId(state, unitId))) return 'This unit already received a stratagem this phase.';
  return null;
}

export function getActiveGuardiansEffects(state, unitId) {
  const root = rootId(state, unitId);
  return getRecordedStratagemUses(state).filter(use => {
    if (rootId(state, use.unitId) !== root || use.round !== state.battle?.round || use.turn !== state.turn) return false;
    if (use.stratagemId === 'unlimited-endurance') return true;
    if (use.stratagemId === 'preternatural-rapidity') {
      return state.phase === 'charge' && (state.activePlayer ?? state.battle?.activePlayerId) === use.playerId;
    }
    if (use.stratagemId === 'lightning-wrath') {
      return state.phase === 'fight' && !(state.history ?? []).some(event => event.type === 'fight.unit_activated' &&
        event.payload?.unitId === use.unitId && event.payload?.round === use.round && event.payload?.turn === use.turn);
    }
    if (use.contextKey !== rulesContextKey(state)) return false;
    if (['in-auramite-clad','vigil-unending'].includes(use.stratagemId)) {
      return !(state.history ?? []).some(event => event.type === 'combat.activation_finished' &&
        event.payload?.unitId === use.enemyUnitId && event.payload.round === use.round &&
        event.payload.turn === use.turn && event.payload.phase === use.phase);
    }
    if (use.stratagemId==='prime-target') return !(state.history??[]).some(event=>event.type==='combat.activation_finished' && event.payload?.unitId===use.unitId && event.payload.round===use.round && event.payload.turn===use.turn && event.payload.phase===use.phase);
    return use.stratagemId==='shield-of-honour';
  });
}

export function getPendingCounteroffensive(state) {
  if (state.phase!=='fight') return null;
  // Find an unresolved recorded use. Preserve legacy saved history without
  // permitting new uses outside the opponent's Fight phase (15.12).
  return getRecordedStratagemUses(state).find(use=>use.stratagemId==='counteroffensive' && use.contextKey===rulesContextKey(state) &&
    state.units?.some(unit=>unit.id===use.unitId && unit.status==='deployed') &&
    !(state.history??[]).some(event=>event.type==='fight.unit_activated' && event.payload?.turn===state.turn &&
      event.payload?.round===state.battle?.round && rootId(state,event.payload.unitId)===rootId(state,use.unitId)))??null;
}
