import { getCombatFormationRoot } from './battle-unit-reference.js';
import { getFightEngagementState } from './fight-engagement-state.js';
import { necronId } from './necron-reanimation.js';

const EVENT = 'necrons.tunnelling_horrors_recorded';

export function getTunnellingHorrorsWindow(state, playerId) {
  if (state?.battle?.status !== 'active' || state.phase !== 'end_turn' ||
    (state.activePlayer ?? state.battle.activePlayerId) === playerId ||
    String(state.armyRosters?.[playerId]?.faction).toLowerCase() !== 'necrons') return null;
  const engaged = new Set(getFightEngagementState(state).engagedUnitIds);
  const units = (state.units ?? []).filter(unit => unit.ownerId === playerId &&
    unit.status === 'deployed' && necronId(state, unit) === 'necrons:ophydian-destroyers' &&
    getCombatFormationRoot(state, unit)?.id === unit.id).map(unit => ({
      id: unit.id, engaged: engaged.has(unit.id)
    }));
  return units.length ? { units } : null;
}

export function getPendingTunnellingHorrorsIngress(state, playerId) {
  if (state?.battle?.status !== 'active') return [];
  const history = state.history ?? [];
  return (state.units ?? []).filter(unit => unit.ownerId === playerId && unit.status === 'reserves' &&
    history.some((event, index) => event.type === EVENT && event.payload?.unitId === unit.id &&
      !history.slice(index + 1).some(later => later.type === 'unit.arrived_from_reserves' &&
        later.payload?.unitId === unit.id)));
}

export function getRequiredTunnellingHorrorsIngress(state, playerId) {
  if (state?.phase !== 'movement' || (state.activePlayer ?? state.battle?.activePlayerId) !== playerId) return [];
  return getPendingTunnellingHorrorsIngress(state, playerId);
}
