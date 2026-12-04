import { getBattlePrimaryMissions, getEventCompanionMapLayout } from "./event-companion-map-catalog.js";

/**
 * Conservative application-level pre-game checks.
 *
 * These checks validate the current V2 state shape only. They intentionally do
 * not encode mission-pack rules, terrain requirements, deployment-zone rules,
 * or faction-specific declarations; those need verified rules data first.
 */
export function evaluatePreGameReadiness(state = {}) {
  const checks = [];
  const players = Array.isArray(state.players) ? state.players : [];
  const units = Array.isArray(state.units) ? state.units : [];

  checks.push({
    id: "players",
    label: "Two players configured",
    todo: "Add both players",
    status: players.length === 2 && players.every((player) => player?.id)
      ? "complete" : "incomplete",
    detail: players.length === 2 && players.every((player) => player?.id)
      ? "Both player records have identifiers."
      : "Configure exactly two players with identifiers."
  });

  const playerIds = new Set(players.map((player) => player?.id).filter(Boolean));
  const unitsByPlayer = new Map(players.map((player) => [player.id, 0]));
  const invalidOwnerUnits = [];

  for (const unit of units) {
    if (!unit || unit.status === "destroyed") continue;
    if (!playerIds.has(unit.ownerId)) {
      invalidOwnerUnits.push(unit.name ?? unit.id ?? "Unnamed unit");
      continue;
    }
    unitsByPlayer.set(unit.ownerId, (unitsByPlayer.get(unit.ownerId) ?? 0) + 1);
  }

  checks.push({
    id: "armies",
    label: "Both armies represented",
    todo: "Add at least one unit for each army",
    status: players.length === 2 && players.every((player) => (unitsByPlayer.get(player.id) ?? 0) > 0)
      ? "complete" : "incomplete",
    detail: players.length === 2 && players.every((player) => (unitsByPlayer.get(player.id) ?? 0) > 0)
      ? "Each player has at least one non-destroyed unit."
      : "Each player needs at least one non-destroyed unit."
  });

  checks.push({
    id: "unit-ownership",
    label: "Unit ownership is valid",
    todo: "Give every unit a player",
    status: invalidOwnerUnits.length === 0 && units.length > 0 ? "complete" : "incomplete",
    detail: invalidOwnerUnits.length === 0 && units.length > 0
      ? "All non-destroyed units belong to a configured player."
      : invalidOwnerUnits.length
        ? "Resolve units without a configured owner: " + invalidOwnerUnits.join(", ") + "."
        : "Add units before continuing."
  });

  const missionId = state.battle?.missionId ?? state.missionId ?? null;
  const missionSetup = state.battlefieldMap?.missionSetup;
  const primaryMissions = missionSetup?.myDisposition && missionSetup?.opponentDisposition
    ? getBattlePrimaryMissions(missionSetup.myDisposition, missionSetup.opponentDisposition)
    : null;
  const eventCompanionLayout = primaryMissions && ["A", "B", "C"].includes(missionSetup?.layout)
    ? getEventCompanionMapLayout(primaryMissions.myMission, primaryMissions.opponentMission, missionSetup.layout)
    : null;
  const verifiedEventCompanionSetup = Boolean(eventCompanionLayout?.verified);
  const missionSelected = Boolean(missionId) || verifiedEventCompanionSetup;
  checks.push({
    id: "mission",
    label: "Mission selected",
    todo: "Select a mission and a battlefield layout",
    status: missionSelected ? "complete" : "incomplete",
    detail: missionId
      ? "A mission identifier is recorded."
      : verifiedEventCompanionSetup
        ? "Both Primary Missions and a verified Event Companion battlefield layout are selected."
        : "Select a mission and a battlefield layout."
  });

  const roleSetup = state.preGameSetup ?? {};
  const validPlayerIds = new Set(players.map((player) => player?.id).filter(Boolean));
  const rolesComplete = players.length === 2 &&
    validPlayerIds.has(roleSetup.attackerPlayerId) &&
    validPlayerIds.has(roleSetup.defenderPlayerId) &&
    roleSetup.attackerPlayerId !== roleSetup.defenderPlayerId;
  checks.push({
    id: "battle-roles",
    label: "Attacker and defender designated",
    status: rolesComplete ? "complete" : "incomplete",
    detail: rolesComplete
      ? "Attacker and defender are recorded. First turn is determined after redeployment."
      : "Choose the attacker. The defender is automatically the other army."
  });

  const missing = checks.filter((check) => check.status !== "complete");
  return {
    ready: missing.length === 0,
    checks,
    missing: missing.map((check) => ({ id: check.id, label: check.label, detail: check.detail, todo: check.todo }))
  };
}
