import { necronId } from './necron-reanimation.js';

// Objective control is recorded by the player, while physical model-to-marker
// range and reserve placement are confirmed at the table.
export function getObeliskNodeControlSources(state, arrivingPlayerId) {
  const controlling = new Set((state?.objectives ?? []).filter(objective =>
    objective.control?.controlState === 'controlled' &&
    objective.control?.controllerId && objective.control.controllerId !== arrivingPlayerId
  ).map(objective => objective.control.controllerId));
  return (state?.units ?? []).filter(unit => unit.status === 'deployed' &&
    controlling.has(unit.ownerId) && necronId(state, unit) === 'necrons:geomancer');
}
