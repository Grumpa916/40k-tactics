import { createEvent } from '../events/event.js';
import { appendHistoryEntry } from '../state/history.js';
import { applyReserveTransfer } from './map-reserve-transitions.js';
import { getEternityGateWindow } from '../rules/necron-eternity-gate.js';
import { getObeliskNodeControlSources } from '../rules/necron-obelisk-node.js';

export function recordEternityGate(state, { playerId, sourceId, unitId, position,
  withinSixConfirmed = false, unengagedConfirmed = false, obeliskPlacementConfirmed = false } = {}) {
  const window = getEternityGateWindow(state, playerId);
  if (!window || !window.sources.some(source => source.id === sourceId && !source.used))
    throw new Error('Eternity Gate requires an unused deployed Monolith in your Movement phase after battle round 1.');
  const unit = window.targets.find(target => target.id === unitId);
  if (!unit) throw new Error('Select an unmoved friendly Necrons Infantry unit on the battlefield or in Strategic Reserves.');
  if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.y) ||
    position.x < 0 || position.x > 60 || position.y < 0 || position.y > 44)
    throw new Error('Tap a valid battlefield destination for Eternity Gate.');
  if (withinSixConfirmed !== true || unengagedConfirmed !== true)
    throw new Error('Confirm the entire unit is wholly within 6″ of the Monolith and unengaged at the table.');
  const obeliskSources = getObeliskNodeControlSources(state, playerId);
  if (obeliskSources.length && obeliskPlacementConfirmed !== true)
    throw new Error('Confirm any opposing Geomancer Obelisk Node Control restriction before reserve placement.');
  let next = state;
  if (unit.status === 'deployed') {
    next = applyReserveTransfer(next, { unit, destination: 'reserves', reason: 'Eternity Gate reposition' });
  }
  next = applyReserveTransfer(next, { unit: next.units.find(item => item.id === unitId),
    destination: 'battlefield', position, reason: 'Eternity Gate ingress',
    obeliskPlacementConfirmed: obeliskSources.length ? true : null });
  return appendHistoryEntry(next, createEvent('necrons.eternity_gate_recorded', {
    playerId, sourceId, unitId, fromBattlefield: unit.status === 'deployed',
    position, setupDistance: 6, withinSixConfirmed: true, unengagedConfirmed: true,
    chargeRestricted: true, movementRestricted: true,
    ...(obeliskSources.length ? { obeliskPlacementConfirmed: true } : {}),
    turnKey: window.turnKey, round: state.battle.round, turn: state.turn, phase: 'movement'
  }));
}
