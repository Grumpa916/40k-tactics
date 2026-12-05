import {
  getCombatFormationMembers,
  getCombatFormationRoot,
  getCombatFormationRootId,
  hasConfirmedNoRangedWeaponsForFormation,
  hasInvalidWargear
} from "./battle-unit-reference.js";
import { getCombatFormationWeaponOptions } from "./saved-roster-combat-profile.js";
import { getLiveMissionActionOptions, getManualSecondaryActionOptions } from "./mission-action-state.js";
import { UNIT_STATUS } from "../state/unit.js";

const SHOOTING_ACTIVATION_EVENT = "shooting.unit_activated";

function currentTurnEvents(state, type) {
  return (Array.isArray(state?.history) ? state.history : []).filter((event) =>
    event?.type === type &&
    event?.payload?.round === state?.battle?.round &&
    event?.payload?.turn === state?.turn
  );
}

export function getShootingUnavailableReason(state, unit) {
  if (!unit) return null;
  if (hasConfirmedNoRangedWeaponsForFormation(state, unit)) return "No ranged weapons equipped. This unit does not shoot.";

  const members = getCombatFormationMembers(state, unit);
  const hasInvalidSavedLoadout = members.some((member) => hasInvalidWargear(state, member));

  // Invalid or unverified saved wargear is deliberately excluded from combat
  // weapon options. If that leaves the formation with no usable ranged weapon,
  // do not offer Shoot and strand the player in an empty weapon selector. Keep
  // generic missing/mixed legacy weapon data unresolved as before.
  return hasInvalidSavedLoadout &&
    getCombatFormationWeaponOptions(state, unit, { type: "ranged" }).length === 0
      ? "No usable ranged weapon profile: saved wargear is invalid or unverified. Review the unit loadout." : null;
}

function isActionOnlyCandidate(state, unit) {
  return Boolean(getShootingUnavailableReason(state, unit));
}

export function getShootingCandidates(state) {
  const units = Array.isArray(state?.units) ? state.units : [];
  const activated = new Set(
    currentTurnEvents(state, SHOOTING_ACTIVATION_EVENT)
      .map((event) => getCombatFormationRootId(state, event?.payload?.unitId))
      .filter(Boolean)
  );
  const activePlayerId = state?.activePlayer ?? state?.battle?.activePlayerId ?? null;
  const hasLiveMissionAction = getLiveMissionActionOptions(state, activePlayerId).length > 0 || getManualSecondaryActionOptions(state, activePlayerId).length > 0;

  const deployedRoots = units.filter((unit) =>
    unit?.status === UNIT_STATUS.DEPLOYED &&
    unit?.id &&
    getCombatFormationRoot(state, unit)?.id === unit.id
  );
  const unresolved = deployedRoots.filter((unit) =>
    (!activePlayerId || unit.ownerId === activePlayerId) &&
    !activated.has(unit.id)
  );
  const actionOnly = unresolved.filter((unit) => isActionOnlyCandidate(state, unit));

  return {
    available: unresolved.filter((unit) => !isActionOnlyCandidate(state, unit)).map((unit) => unit.id),
    actionOnly: hasLiveMissionAction ? actionOnly.map((unit) => unit.id) : [],
    activated: deployedRoots
      .filter((unit) => activated.has(unit.id))
      .map((unit) => unit.id)
  };
}
