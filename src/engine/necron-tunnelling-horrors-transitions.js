import { createEvent } from '../events/event.js';
import { appendHistoryEntry } from '../state/history.js';
import { applyReserveTransfer } from './map-reserve-transitions.js';
import { getTunnellingHorrorsWindow } from '../rules/necron-tunnelling-horrors.js';

export function recordTunnellingHorrors(state, { playerId, unitId,
  unengagedConfirmed = false, phaseEndConfirmed = false } = {}) {
  const window = getTunnellingHorrorsWindow(state, playerId);
  const candidate = window?.units.find(unit => unit.id === unitId);
  if (!candidate) throw new Error('Tunnelling Horrors is available for a deployed Ophydian Destroyers unit at the end of your opponent’s turn.');
  if (candidate.engaged) throw new Error('This unit has a recorded engagement. Resolve it before Tunnelling Horrors.');
  if (unengagedConfirmed !== true || phaseEndConfirmed !== true)
    throw new Error('Confirm the unit is unengaged and the opponent’s turn is ending.');
  const unit = state.units.find(item => item.id === unitId);
  const next = applyReserveTransfer(state, { unit, destination: 'reserves', reason: 'Tunnelling Horrors' });
  return appendHistoryEntry(next, createEvent('necrons.tunnelling_horrors_recorded', {
    playerId, unitId, unengagedConfirmed: true, phaseEndConfirmed: true,
    requiredIngress: 'next own Movement phase', round: state.battle.round,
    turn: state.turn, phase: state.phase
  }));
}
