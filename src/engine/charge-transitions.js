import { isOrdinaryDisembarkChargeRestricted } from '../rules/disembark-modes.js';
import { isEmergencyDisembarkChargeRestricted } from '../rules/emergency-disembark.js';
import { getChargeReviewSnapshot } from '../rules/charge-review-snapshot.js';
import { isFallBackActionRestricted } from '../rules/fall-back-permissions.js';
import { isEternityGateChargeRestricted } from '../rules/necron-eternity-gate.js';
import { UNIT_STATUS } from "../state/unit.js";
import { createEvent } from "../events/event.js";
import { appendHistoryEntry } from "../state/history.js";

function validateMeasuredDistances(targetIds, measuredDistances) {
  if (!measuredDistances || typeof measuredDistances !== "object" || Array.isArray(measuredDistances)) {
    throw new TypeError("Measured Charge distances must be provided per target.");
  }

  const targetIdSet = new Set(targetIds);
  const distanceIds = Object.keys(measuredDistances);
  if (distanceIds.some((targetId) => !targetIdSet.has(targetId))) {
    throw new Error("Measured Charge distances must match declared targets.");
  }
  if (distanceIds.length !== targetIds.length) {
    throw new Error("A measured Charge distance is required for every declared target.");
  }

  return Object.fromEntries(targetIds.map((targetId) => {
    const distance = measuredDistances[targetId];
    if (typeof distance !== "number" || !Number.isFinite(distance) || distance < 0) {
      throw new TypeError("Measured Charge distance must be a non-negative number.");
    }
    return [targetId, distance];
  }));
}

export function recordChargeOutcome(state, {
  unitId,
  succeeded,
  targetIds = [],
  measuredDistances = {}
} = {}) {
  if((state.history??[]).some(event=>event.type==='fight.heroic_intervention_recorded'&&event.payload?.endConfirmed===true&&event.payload?.round===state.battle?.round&&event.payload?.turn===state.turn)) throw new Error('The end-of-Charge window has been resolved; no further normal charges may be recorded.');
  if (!unitId) throw new TypeError("Charging unit id is required.");
  if (typeof succeeded !== "boolean") {
    throw new TypeError("Charge outcome must be successful or failed.");
  }
  if (!Array.isArray(targetIds)) throw new TypeError("Charge targets must be an array.");
  if (!state.battle || state.battle.status !== "active") throw new Error("Battle must be active.");
  if (state.phase !== "charge") throw new Error("Charge outcomes may only be recorded in the Charge phase.");

  const charger = state.units.find((unit) => unit.id === unitId);
  if (!charger) throw new Error("Charging unit not found: " + unitId);
  if (charger.ownerId !== state.activePlayer) {
    throw new Error("Only the active player's units may attempt a charge.");
  }
  if (charger.status !== UNIT_STATUS.DEPLOYED) {
    throw new Error("Charging unit must be deployed.");
  }
  if (isOrdinaryDisembarkChargeRestricted(state,unitId)) throw new Error("This disembark mode does not permit a charge this turn.");
  if (isEmergencyDisembarkChargeRestricted(state, unitId)) throw new Error('A unit that made an Emergency Disembark cannot declare a charge this turn.');
  if (isEternityGateChargeRestricted(state, unitId)) throw new Error('An Eternity Gate ingress unit cannot make a charge move this turn.');
  if (isFallBackActionRestricted(state, unitId)) {
    throw new Error("A unit that Fell Back cannot declare a charge this turn.");
  }

  if (state.history.some((event) =>
    event.type === "charge.outcome_recorded" &&
    event.payload?.unitId === unitId &&
    event.payload?.turn === state.turn
  )) {
    throw new Error("A unit can attempt only one charge per turn.");
  }

  const uniqueTargets = new Set(targetIds);
  if (uniqueTargets.size !== targetIds.length || targetIds.some((id) => !id)) {
    throw new Error("Charge targets must be unique valid unit ids.");
  }
  if (targetIds.length === 0) {
    throw new Error("A Charge attempt must record at least one declared target.");
  }

  const normalizedMeasuredDistances = validateMeasuredDistances(targetIds, measuredDistances);

  for (const targetId of targetIds) {
    const target = state.units.find((unit) => unit.id === targetId);
    if (!target || target.status !== UNIT_STATUS.DEPLOYED || target.ownerId === charger.ownerId) {
      throw new Error("Charge targets must be deployed enemy units.");
    }
  }

  const event = createEvent("charge.outcome_recorded", {
    unitId,
    playerId: state.activePlayer,
    outcome: succeeded ? "successful" : "failed",
    targetIds: [...targetIds],
    measuredDistances: normalizedMeasuredDistances,
    reviewSnapshot: getChargeReviewSnapshot(state, charger, targetIds, normalizedMeasuredDistances),
    round: state.battle.round,
    turn: state.turn
  });
  return appendHistoryEntry(state, event);
}


export function recordChargeDeclined(state, { unitId } = {}) {
  if((state.history??[]).some(event=>event.type==='fight.heroic_intervention_recorded'&&event.payload?.endConfirmed===true&&event.payload?.round===state.battle?.round&&event.payload?.turn===state.turn)) throw new Error('The end-of-Charge window has been resolved; no further normal charges may be recorded.');
  if (!unitId) throw new TypeError("Charging unit id is required.");
  if (!state.battle || state.battle.status !== "active") throw new Error("Battle must be active.");
  if (state.phase !== "charge") throw new Error("Charge decisions may only be recorded in the Charge phase.");

  const charger = state.units.find((unit) => unit.id === unitId);
  if (!charger) throw new Error("Charging unit not found: " + unitId);
  if (charger.ownerId !== state.activePlayer) throw new Error("Only the active player's units may make a Charge decision.");
  if (charger.status !== UNIT_STATUS.DEPLOYED) throw new Error("Charging unit must be deployed.");
  if (isFallBackActionRestricted(state, unitId)) throw new Error("A unit that Fell Back cannot declare a charge this turn.");
  if (state.history.some((event) =>
    event.type === "charge.outcome_recorded" && event.payload?.unitId === unitId && event.payload?.turn === state.turn
  )) throw new Error("A unit can make only one Charge decision per turn.");

  return appendHistoryEntry(state, createEvent("charge.outcome_recorded", {
    unitId,
    playerId: state.activePlayer,
    outcome: "declined",
    targetIds: [],
    measuredDistances: {},
    round: state.battle.round,
    turn: state.turn
  }));
}
