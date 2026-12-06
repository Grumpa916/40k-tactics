import { conservaiKeepsShootingChoice } from './conservai-action-permissions.js';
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
      .filter(event => !conservaiKeepsShootingChoice(state, units.find(unit => unit.id===event.payload.unitId),event))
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

// A Shoot choice is provisional until the formation records a combat result or
// commits a related attack-specific rule. Return its event index for atomic
// replacement; never undo another unit's action or any CP/damage history.
export function getRevisableShootingActivationIndex(state, unitId) {
  if (state?.phase !== 'shooting' || state.battle?.status !== 'active') return -1;
  const unit = (state.units ?? []).find(item => item.id === unitId);
  if (!unit || unit.status !== UNIT_STATUS.DEPLOYED || unit.ownerId !== (state.activePlayer ?? state.battle.activePlayerId) ||
      getCombatFormationRoot(state, unit)?.id !== unitId) return -1;
  const ids = new Set(getCombatFormationMembers(state, unit).map(member => member.id));
  const history = state.history ?? [];
  const current = p => p?.round === state.battle.round && p?.turn === state.turn;
  const activations = history.map((event,index)=>({event,index})).filter(({event}) =>
    event.type === SHOOTING_ACTIVATION_EVENT && current(event.payload) && ids.has(event.payload.unitId));
  if (activations.length !== 1 || activations[0].event.payload.unitId !== unitId ||
      (activations[0].event.payload.actionType ?? 'shoot') !== 'shoot') return -1;
  const index = activations[0].index;
  for (const event of history.slice(index + 1)) {
    const p = event.payload ?? {};
    if (!current(p)) continue;
    if (event.type === 'combat.attack_resolved' && p.phase === 'shooting' &&
        [p.attackerId,p.sourceAttackerId].some(id=>ids.has(id))) return -1;
    if (event.type === 'combat.activation_finished' && p.phase === 'shooting' && ids.has(p.unitId)) return -1;
    if (event.type === 'firing_deck.hazardous_resolved' && ids.has(p.transportId)) return -1;
    if (event.type === 'core.command_reroll_used' &&
        ([p.unitId,p.formationId].some(id=>ids.has(id)) || p.rollType === 'save')) return -1;
    // A defender may have already spent CP targeting this shooter. Preserve
    // such commitments rather than leaving an orphaned recorded stratagem.
    if (/stratagem_used$|reminder_used$|katah_expended$/.test(event.type) &&
        [p.unitId,p.formationId,p.attackerId,p.enemyUnitId,p.targetUnitId].some(id=>ids.has(id))) return -1;
  }
  return index;
}
