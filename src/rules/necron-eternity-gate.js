import { getBattleUnitDatasheet, getCombatFormationRoot } from './battle-unit-reference.js';
import { necronId, reanimationKey } from './necron-reanimation.js';
import { hasBaseMovementAction } from '../engine/movement-refinement-transitions.js';
import { attachmentParent } from './event-preparation.js';

const GATE_EVENT = 'necrons.eternity_gate_recorded';

export function getEternityGateArrival(state, unitId) {
  return (state?.history ?? []).findLast(event => event.type === GATE_EVENT &&
    event.payload?.unitId === unitId && event.payload?.turn === state.turn &&
    event.payload?.round === state.battle?.round)?.payload ?? null;
}

export function isEternityGateMovementRestricted(state, unitId) {
  return state?.phase === 'movement' && !!getEternityGateArrival(state, unitId);
}

export function isEternityGateChargeRestricted(state, unitId) {
  return !!getEternityGateArrival(state, unitId);
}

export function getEternityGateWindow(state, playerId) {
  if (state?.battle?.status !== 'active' || state.phase !== 'movement' ||
    state.battle.round < 2 || (state.activePlayer ?? state.battle.activePlayerId) !== playerId ||
    String(state.armyRosters?.[playerId]?.faction).toLowerCase() !== 'necrons') return null;
  const turnKey = reanimationKey(state);
  const sources = (state.units ?? []).filter(unit => unit.ownerId === playerId && unit.status === 'deployed' &&
    necronId(state, unit) === 'necrons:monolith').map(unit => ({ id: unit.id,
      used: (state.history ?? []).some(event => event.type === GATE_EVENT &&
        event.payload?.sourceId === unit.id && event.payload?.turnKey === turnKey) }));
  if (!sources.length) return null;
  const targets = (state.units ?? []).filter(unit => unit.ownerId === playerId &&
    ['deployed', 'reserves'].includes(unit.status) &&
    !attachmentParent(state, unit) &&
    getCombatFormationRoot(state, unit)?.id === unit.id &&
    String(necronId(state, unit)).startsWith('necrons:') &&
    (getBattleUnitDatasheet(state, unit)?.keywords ?? unit.profile?.keywords ?? [])
      .some(keyword => String(keyword).toLowerCase() === 'infantry') &&
    !hasBaseMovementAction(state, unit.id) &&
    !(state.history ?? []).some(event => event.type === 'unit.arrived_from_reserves' &&
      event.payload?.unitId === unit.id && event.payload?.turn === state.turn &&
      event.payload?.round === state.battle.round));
  return { turnKey, sources, targets };
}
