const PIN_EVENT = 'necrons.tectonic_reverberations_recorded';

function laterMovement(state, history, index, playerId) {
  return history.slice(index + 1).some(event => event.type === 'turn.phase_changed' &&
    event.payload?.phase === 'movement' && event.payload?.activePlayerId === playerId) ||
    // Saved battles can omit the phase event while retaining the current phase.
    (state.phase === 'movement' && (state.activePlayer ?? state.battle?.activePlayerId) === playerId &&
      (state.battle?.round > history[index].payload?.round || state.turn > history[index].payload?.turn));
}

export function getNecronPinnedStatus(state, unitId) {
  const history = state?.history ?? [];
  const active = history.flatMap((event, index) => event.type === PIN_EVENT && event.payload?.targetId === unitId &&
    !laterMovement(state, history, index, event.payload.playerId) ? [event.payload] : []);
  if (!active.length) return null;
  return { pinned: true, movementModifier: -2, chargeModifier: -2,
    sourceIds: [...new Set(active.map(item => item.sourceId))] };
}
