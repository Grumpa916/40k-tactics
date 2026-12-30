import { createEvent } from '../events/event.js';
import { appendHistoryEntry } from '../state/history.js';
import { getTectonicReverberationsWindow } from '../rules/necron-geomancer.js';

export function recordTectonicReverberations(state, { playerId, sourceId, targetId,
  rangeConfirmed = false, visibilityConfirmed = false } = {}) {
  const window = getTectonicReverberationsWindow(state, playerId);
  if (!window || !window.sources.some(source => source.id === sourceId && !source.used))
    throw new Error('Choose a deployed Geomancer once in your Movement phase.');
  if (!window.targets.some(target => target.id === targetId))
    throw new Error('Choose one deployed enemy unit.');
  if (rangeConfirmed !== true || visibilityConfirmed !== true)
    throw new Error('Confirm the target is visible and within 18″ at the table.');
  return appendHistoryEntry(state, createEvent('necrons.tectonic_reverberations_recorded', {
    playerId, sourceId, targetId, turnKey: window.turnKey,
    round: state.battle.round, turn: state.turn, phase: 'movement'
  }));
}
