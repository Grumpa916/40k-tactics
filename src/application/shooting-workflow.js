import { isTesseractVault } from '../rules/necron-ctan-powers.js';
import {expandWeaponModeOptions} from '../rules/alternate-weapon-mode.js';
import { isCombatActivationFinished } from "../rules/combat-activation-state.js";
import { createCommand } from "../commands/command.js";
import { COMMAND_TYPES } from "../commands/game-commands.js";
import { executeCommand } from "../engine/command-engine.js";
import { getShootingState } from "../rules/shooting-state.js";
import { getShootingCandidates } from "../rules/shooting-candidates.js";
import { getCombatFormationWeaponOptions } from "../rules/saved-roster-combat-profile.js";
import { getFiringDeckWeaponOptions } from "../rules/firing-deck.js";
import { getCombatFormationMembers, getCombatFormationRoot } from "../rules/battle-unit-reference.js";
import { unitDisplayLabels } from "../ui/map-unit-labels.js";
import { getShootingEngagementContext } from '../rules/shooting-engagement-rules.js';

function playerName(player) {
  return player?.name ?? player?.id ?? "Unknown";
}

function describeUnit(state, unitId, perspectivePlayerId) {
  const unit = state.units.find((item) => item?.id === unitId);
  const displayName = unitDisplayLabels(state.units,state).get(unitId);
  if (!unit) {
    return { unitId, name: unitId, ownerId: null, ownerName: "Unknown", side: null, status: null };
  }
  const owner = state.players.find((player) => player?.id === unit.ownerId);
  return {
    unitId: unit.id,
    name: displayName ?? unit.name ?? unit.id,
    ownerId: unit.ownerId ?? null,
    ownerName: playerName(owner),
    side: perspectivePlayerId
      ? unit.ownerId === perspectivePlayerId ? "self" : "opponent"
      : null,
    status: unit.status ?? null
  };
}

function wasActivatedToShootThisTurn(state, unitId) {
  const history = Array.isArray(state?.history) ? state.history : [];
  return history.some((event) =>
    event?.type === "shooting.unit_activated" &&
    event?.payload?.unitId === unitId &&
    event?.payload?.round === state?.battle?.round &&
    event?.payload?.turn === state?.turn &&
    (event?.payload?.actionType ?? "shoot") === "shoot"
  );
}

function shootingActivationPayload({
  unitId,
  actionType,
  actionId,
  missionInstanceId,
  objectiveId,
  terrainAreaId,
  targetUnitId,
  reviewTiming,
  rulesConfirmed,
  locateSetupOnly,
  locateMarkerSetupTerrainAreaIds,
  extractRelicSetupOnly,
  extractRelicMarkerSetupTerrainAreaIds
}) {
  return {
    unitId,
    actionType,
    actionId,
    missionInstanceId,
    objectiveId,
    ...(terrainAreaId != null ? { terrainAreaId } : {}),
    ...(targetUnitId != null ? { targetUnitId } : {}),
    reviewTiming,
    rulesConfirmed,
    ...(locateSetupOnly === true ? { locateSetupOnly: true } : {}),
    ...(Array.isArray(locateMarkerSetupTerrainAreaIds) ? { locateMarkerSetupTerrainAreaIds } : {}),
    ...(extractRelicSetupOnly === true ? { extractRelicSetupOnly: true } : {}),
    ...(Array.isArray(extractRelicMarkerSetupTerrainAreaIds) ? { extractRelicMarkerSetupTerrainAreaIds } : {})
  };
}

export function getShootingViewModel(state, { perspectivePlayerId = null } = {}) {
  const shooting = getShootingState(state);
  return {
    phase: shooting.phase,
    round: shooting.round,
    turn: shooting.turn,
    activePlayerId: shooting.activePlayerId,
    candidates: shooting.candidates.available.map((unitId) =>
      describeUnit(state, unitId, perspectivePlayerId)
    ),
    actionOnly: shooting.candidates.actionOnly.map((unitId) => describeUnit(state, unitId, perspectivePlayerId)),
    activations: shooting.activations.map((activation) => ({
      ...activation,
      unit: describeUnit(state, activation.unitId, perspectivePlayerId)
    })),
    attacks: shooting.attacks,
    canComplete: shooting.canComplete
  };
}

export function recordShootingActivation(state, {
  unitId,
  actionType = "shoot",
  actionId = null,
  missionInstanceId = null,
  objectiveId = null,
  terrainAreaId = null,
  targetUnitId = null,
  reviewTiming = null,
  rulesConfirmed = false,
  locateSetupOnly = false,
  locateMarkerSetupTerrainAreaIds = null,
  extractRelicSetupOnly = false,
  extractRelicMarkerSetupTerrainAreaIds = null
} = {}, context = {}) {
  return executeCommand(
    state,
    createCommand(COMMAND_TYPES.RECORD_SHOOTING_ACTIVATION, shootingActivationPayload({
      unitId,
      actionType,
      actionId,
      missionInstanceId,
      objectiveId,
      terrainAreaId,
      targetUnitId,
      reviewTiming,
      rulesConfirmed,
      locateSetupOnly,
      locateMarkerSetupTerrainAreaIds,
      extractRelicSetupOnly,
      extractRelicMarkerSetupTerrainAreaIds
    })),
    context
  );
}

export function completeShootingPhase(state, context = {}) {
  return executeCommand(
    state,
    createCommand(COMMAND_TYPES.COMPLETE_SHOOTING_PHASE),
    context
  );
}

export function activateShootingUnit(session, {
  unitId,
  actionType = "shoot",
  actionId = null,
  missionInstanceId = null,
  objectiveId = null,
  terrainAreaId = null,
  targetUnitId = null,
  reviewTiming = null,
  rulesConfirmed = false,
  locateSetupOnly = false,
  locateMarkerSetupTerrainAreaIds = null,
  extractRelicSetupOnly = false,
  extractRelicMarkerSetupTerrainAreaIds = null
} = {}, context = {}) {
  if (!session || typeof session.dispatch !== "function") {
    throw new TypeError("A game session is required.");
  }
  return session.dispatch(
    createCommand(COMMAND_TYPES.RECORD_SHOOTING_ACTIVATION, shootingActivationPayload({
      unitId,
      actionType,
      actionId,
      missionInstanceId,
      objectiveId,
      terrainAreaId,
      targetUnitId,
      reviewTiming,
      rulesConfirmed,
      locateSetupOnly,
      locateMarkerSetupTerrainAreaIds,
      extractRelicSetupOnly,
      extractRelicMarkerSetupTerrainAreaIds
    })),
    context
  );
}

export function resolveShootingAttack(session, {
  attackerId,
  targetId,
  allocationTargetId = null,
  weapon,
  combinedResult = false,
  actualDamage = null,
  firingDeckSelectionConfirmed=false,
  targetCover,
  targetCoverAssumed=false
} = {}, context = {}) {
  if (!session || typeof session.dispatch !== "function") {
    throw new TypeError("A game session is required.");
  }
  return session.dispatch(
    createCommand(COMMAND_TYPES.RESOLVE_ATTACK, {
      attackerId,
      targetId,
      allocationTargetId,
      weapon,
      ...(combinedResult?{combinedResult:true}:{}),
      actualDamage,
      ...(typeof targetCover==='boolean'&&!combinedResult?{targetCover,...(targetCoverAssumed===true?{targetCoverAssumed:true}:{})}:{}),
      firingDeckSelectionConfirmed
    }),
    context
  );
}

function completeRemainingShootingUnits(session, actionType, context) {
  if (!session || typeof session.getState !== "function" || typeof session.dispatchBatch !== "function") {
    throw new TypeError("A game session with batch dispatch is required.");
  }
  const state = session.getState();
  if (state.phase !== "shooting") throw new Error("Skipping units is only available during Shooting.");
  const shooting = getShootingState(state);
  const commands = [
    ...shooting.activations
      .filter((activation) => activation.actionType === "shoot" &&
        !isCombatActivationFinished(state, activation.unitId, "shooting"))
      .map((activation) => createCommand(COMMAND_TYPES.FINISH_COMBAT_ACTIVATION, { unitId: activation.unitId })),
    ...shooting.candidates.available
      .map((unitId) => createCommand(COMMAND_TYPES.RECORD_SHOOTING_ACTIVATION,
        shootingActivationPayload({ unitId, actionType }))),
    createCommand(COMMAND_TYPES.COMPLETE_SHOOTING_PHASE)
  ];
  // Commit all choices and the phase transition together, so a failed command
  // cannot leave some units skipped and others still awaiting a choice.
  return session.dispatchBatch(commands, context);
}

export function skipRemainingShootingUnits(session, context = {}) {
  return completeRemainingShootingUnits(session, "not_shoot", context);
}

export function finishShootingWithUnloggedResults(session, context = {}) {
  return completeRemainingShootingUnits(session, "unlogged", context);
}

export function finishShootingPhase(session, context = {}) {
  if (!session || typeof session.dispatch !== "function") {
    throw new TypeError("A game session is required.");
  }
  return session.dispatch(
    createCommand(COMMAND_TYPES.COMPLETE_SHOOTING_PHASE),
    context
  );
}

function canInspectShot(state, attackerId, preview) {
  if (!attackerId || isCombatActivationFinished(state, attackerId, "shooting")) return false;
  return wasActivatedToShootThisTurn(state, attackerId) ||
    (preview && state.phase === "shooting" && getShootingCandidates(state).available.includes(attackerId));
}

export function getShootingWeaponOptions(state, { attackerId, gameData = null, preview = false } = {}) {
  if (!canInspectShot(state, attackerId, preview)) return [];
  const attacker = state?.units?.find((unit) => unit?.id === attackerId);
  if (!attacker) return [];

  const withFiringDeck = weapons => [...expandWeaponModeOptions(state,weapons), ...getFiringDeckWeaponOptions(state, attacker)];
  const formationMembers = getCombatFormationMembers(state, attacker);
  if (formationMembers.length > 1 || isTesseractVault(state,attacker)) {
    return withFiringDeck(getCombatFormationWeaponOptions(state, attacker, { type: "ranged" }));
  }

  const weaponIds = Array.isArray(attacker.profile?.weaponIds)
    ? attacker.profile.weaponIds
    : Array.isArray(attacker.weaponIds) ? attacker.weaponIds : [];
  const weapons = Array.isArray(gameData?.weapons) ? gameData.weapons : [];
  const linkedWeapons = weaponIds
    .map((weaponId) => weapons.find((weapon) => weapon?.id === weaponId))
    .filter((weapon) => weapon?.type === "ranged")
    .map((weapon) => ({
      id: weapon.id,
      name: weapon.name ?? weapon.id,
      displayName: weapon.name ?? weapon.id,
      type: weapon.type,
      sourceUnitId: attacker.id,
      sourceUnitName: attacker.name ?? attacker.id,
      formationUnitId: attacker.id,
      ...(weapon.abilities != null ? { displayAbilities: weapon.abilities } : {}),
      characteristics: { ...(weapon.characteristics ?? {}) }
    }));
  return withFiringDeck(linkedWeapons.length ? linkedWeapons : getCombatFormationWeaponOptions(state, attacker, { type: "ranged" }));
}

export function getShootingTargetReview(state, { attackerId, perspectivePlayerId = null, preview = false, weapon = null } = {}) {
  if (!canInspectShot(state, attackerId, preview)) return [];
  const attacker = state?.units?.find((unit) => unit?.id === attackerId);
  if (!attacker) return [];
  return state.units.filter(unit =>
    unit?.status === "deployed" && unit.id !== attackerId &&
    unit.ownerId !== attacker.ownerId && getCombatFormationRoot(state, unit)?.id === unit.id
  ).map(unit => {
    const context = weapon ? getShootingEngagementContext(state, {attackerId, targetId:unit.id, weapon}) : {eligible:true,reason:null};
    return {...describeUnit(state,unit.id,perspectivePlayerId), eligible:context.eligible, reason:context.reason};
  });
}

export function getShootingTargetOptions(state, options = {}) {
  return getShootingTargetReview(state,options).filter(target=>target.eligible)
    .map(({eligible,reason,...target})=>target);
}
