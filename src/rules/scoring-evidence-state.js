import { getLiveUnitPosition } from "./spatial-context.js";

export function createTurnSnapshot(state, {
  turn = state?.turn ?? 0,
  round = state?.battle?.round ?? 0,
  playerId = state?.activePlayer ?? state?.battle?.activePlayerId ?? null
} = {}) {
  return Object.freeze({
    turn,
    round,
    playerId,
    objectives: Object.freeze(
      (Array.isArray(state?.objectives) ? state.objectives : []).map((objective) =>
        Object.freeze({ id: objective.id, control: objective.control ?? null })
      )
    ),
    units: Object.freeze(
      (Array.isArray(state?.units) ? state.units : []).map((unit) =>
        Object.freeze({
          id: unit.id,
          ownerId: unit.ownerId,
          status: unit.status,
          wounds: unit.wounds ?? null,
          position: getLiveUnitPosition(state, unit) ?? null
        })
      )
    )
  });
}

export function getTurnSnapshot(state, turn) {
  if (!Number.isInteger(turn) || turn < 0) throw new TypeError("turn must be a non-negative integer.");
  return (Array.isArray(state?.scoring?.turnSnapshots) ? state.scoring.turnSnapshots : [])
    .find((snapshot) => snapshot.turn === turn) ?? null;
}

export function getPreviousTurnSnapshot(state) {
  const currentTurn = Number.isInteger(state?.turn) ? state.turn : 0;
  return getTurnSnapshot(state, Math.max(0, currentTurn - 1));
}

export function getScoringEventsForTurn(state, turn) {
  if (!Number.isInteger(turn) || turn < 0) throw new TypeError("turn must be a non-negative integer.");
  return (Array.isArray(state?.history) ? state.history : [])
    .filter((event) => event?.payload?.turn === turn);
}

// Resolve recorded casualty reversals across the entire history, including a
// later-turn correction. Prefer a stable event ID to a legacy array index.
export function getReversedCasualtyIndices(history = []) {
  const reversed = new Set(), stacks = new Map(), ids = new Map();
  history.forEach((event, index) => {
    const p = event?.payload ?? {};
    if (event?.type === 'unit.casualty_recorded') {
      if (!stacks.has(p.unitId)) stacks.set(p.unitId, []);
      stacks.get(p.unitId).push(index);
      if (event.id) ids.set(event.id, index);
    }
    if (event?.type !== 'unit.casualty_undone') return;
    const stack = stacks.get(p.unitId) ?? [];
    const original = p.originalCasualtyEventId ? ids.get(p.originalCasualtyEventId)
      : Number.isInteger(p.originalCasualtyEventIndex) ? p.originalCasualtyEventIndex : stack.at(-1);
    if (!stack.includes(original)) return;
    reversed.add(original);
    stack.splice(stack.indexOf(original), 1);
  });
  return reversed;
}

// Overwatch applies damage via the wound adjustment transition, then
// immediately records the authoritative combat result. Older saves contain both
// entries as well. Match the full adjacent transition rather than suppressing
// independent wound corrections in the same phase.
function isOverwatchDamageAdjustment(event,state,index) {
  if(event?.type!=='unit.wounds_adjusted' || !Number.isInteger(index)) return false;
  const next=state.history?.[index+1], p=event.payload ?? {}, attack=next?.payload ?? {}, delta=attack.stateDelta?.target;
  return next?.type==='combat.attack_resolved' && attack.overwatch===true &&
    attack.round===p.round && attack.turn===p.turn && attack.phase===p.phase &&
    delta?.unitId===p.unitId && delta.woundsBefore===p.woundsBefore &&
    delta.woundsAfter===p.woundsAfter && delta.statusBefore===p.statusBefore && delta.statusAfter===p.statusAfter;
}

export function getRecordedNonAttackLoss(event, state, index) {
  if(isOverwatchDamageAdjustment(event,state,index)) return null;
  const p = event?.payload ?? {};
  const casualty = event?.type === 'unit.casualty_recorded';
  const disembark = ['unit.emergency_disembarked', 'unit.combat_disembarked'].includes(event?.type);
  const woundCorrection = event?.type === 'unit.wounds_adjusted' &&
    p.statusBefore !== 'destroyed' && p.statusBefore != null && p.statusAfter === 'destroyed' && p.woundsAfter === 0;
  if ((!casualty && !disembark && !woundCorrection) || !p.unitId) return null;
  const after = casualty || woundCorrection ? p.modelsAfter : p.remainingModels;
  const modelsLost = Number.isInteger(p.modelsBefore) && Number.isInteger(after)
    ? Math.max(0, p.modelsBefore - after) : null;
  const destroyed = woundCorrection || (casualty ? p.statusBefore === 'deployed' && p.statusAfter === 'destroyed'
    : Number.isInteger(p.modelsBefore) && p.modelsBefore > 0 && after === 0 && p.remainingWounds === 0);
  if (!destroyed && !(modelsLost > 0)) return null;
  return { unitId:p.unitId, ownerId:p.playerId ?? state.units?.find(unit=>unit.id===p.unitId)?.ownerId ?? null,
    modelsLost, destroyed, phase:p.phase ?? null, attackerId:null, source:event.type };
}

function destructionFromEvent(event, state, index) {
  const loss = getRecordedNonAttackLoss(event, state, index);
  if (loss?.destroyed) return { unitId:loss.unitId, ownerId:loss.ownerId, source:loss.source, attackerId:null, phase:loss.phase };
  if (event?.type === "unit.destroyed") {
    return event.payload?.unitId
      ? { unitId: event.payload.unitId, ownerId: event.payload.ownerId ?? null, source: event.type }
      : null;
  }
  if (event?.type !== "combat.attack_resolved") return null;
  const delta = event.payload?.stateDelta?.target;
  if (!delta || delta.statusAfter !== "destroyed" || delta.statusBefore === "destroyed") return null;
  const destroyedUnitId = delta.unitId ?? event.payload?.allocationTargetId ?? event.payload?.targetId ?? null;
  if (!destroyedUnitId) return null;
  return {
    unitId: destroyedUnitId,
    ownerId: event.payload?.targetOwnerId ?? (Array.isArray(state?.units) ? state.units.find((unit) => unit.id === destroyedUnitId)?.ownerId ?? null : null),
    source: event.type,
    attackerId: event.payload.attackerId ?? null,
    phase: event.payload.phase ?? null
  };
}

// A manual restoration from zero wounds is a correction, not a new healing
// ability. Cancel the preceding destruction episode without deleting recorded
// damage, modifying historical VP awards, or inventing an attacker.
export function getReversedDestructionIndices(state) {
  const history = Array.isArray(state?.history) ? state.history : [];
  const reversedCasualties = getReversedCasualtyIndices(history);
  const reversed = new Set(), pending = new Map();
  history.forEach((event,index) => {
    const p = event?.payload ?? {};
    if (event?.type === 'unit.wounds_adjusted' && p.unitId &&
        p.statusBefore === 'destroyed' && ['deployed','reserves'].includes(p.statusAfter) &&
        p.woundsBefore === 0 && Number.isFinite(p.woundsAfter) && p.woundsAfter > 0) {
      for (const original of pending.get(p.unitId) ?? []) reversed.add(original);
      pending.delete(p.unitId);
      return;
    }
    if (reversedCasualties.has(index)) return;
    const destruction = destructionFromEvent(event,state,index);
    if (!destruction) return;
    if (!pending.has(destruction.unitId)) pending.set(destruction.unitId,[]);
    pending.get(destruction.unitId).push(index);
  });
  return reversed;
}

export function getUnitDestructionsForTurn(state, turn) {
  if (!Number.isInteger(turn) || turn < 0) throw new TypeError("turn must be a non-negative integer.");
  const history = Array.isArray(state?.history) ? state.history : [];
  const reversed = getReversedCasualtyIndices(history);
  const restored = getReversedDestructionIndices(state);
  return history.flatMap((event,index) => {
    if (event?.payload?.turn !== turn || reversed.has(index) || restored.has(index)) return [];
    const destruction = destructionFromEvent(event,state,index);
    return destruction ? [destruction] : [];
  });
}

export function getFriendlyUnitDestructionsForTurn(state, playerId, turn) {
  if (!playerId) throw new TypeError("playerId is required.");
  return getUnitDestructionsForTurn(state, turn).filter((event) => event.ownerId === playerId);
}

export function getEnemyUnitDestructionsForTurn(state, playerId, turn) {
  if (!playerId) throw new TypeError("playerId is required.");
  return getUnitDestructionsForTurn(state, turn).filter(
    (event) => event.ownerId != null && event.ownerId !== playerId
  );
}

export function getUnitStateAtTurnStart(state, unitId, turn) {
  if (!unitId) throw new TypeError("unitId is required.");
  const snapshot = getTurnSnapshot(state, turn);
  return snapshot?.units.find((unit) => unit.id === unitId) ?? null;
}

export function getObjectiveStateAtTurnStart(state, objectiveId, turn) {
  if (!objectiveId) throw new TypeError("objectiveId is required.");
  const snapshot = getTurnSnapshot(state, turn);
  return snapshot?.objectives.find((objective) => objective.id === objectiveId) ?? null;
}
