import { UNIT_STATUS } from "../state/unit.js";
import { getPendingCounteroffensive } from "./stratagem-use-state.js";
import { getBattleUnitDatasheet, getCombatFormationMembers, getCombatFormationRoot, getCombatFormationRootId } from "./battle-unit-reference.js";
import { hasCustodesFightsFirst } from "./custodes-tactical-advisor.js";
import {
  getFightEngagementState,
  getFightStepStartEngagementState
} from "./fight-engagement-state.js";

const CHARGE_EVENT = "charge.outcome_recorded";
const FIGHT_ACTIVATION_EVENT = "fight.unit_activated";

function currentTurnEvents(state, type) {
  return (state.history ?? []).filter((event) =>
    event?.type === type &&
    event?.payload?.turn === state.turn
  );
}

function hasEngagementAwareHistory(state) {
  return (Array.isArray(state?.history) ? state.history : []).some((event) =>
    event?.type === "unit.fell_back" ||
    event?.type === "combat.attack_resolved" && event?.payload?.phase === "fight" ||
    (['unit.emergency_disembarked','unit.combat_disembarked'].includes(event?.type) && Array.isArray(event?.payload?.engagedEnemyIds)) ||
    event?.type === CHARGE_EVENT && Array.isArray(event?.payload?.targetIds)
  );
}

function canonicalSet(state, ids) {
  return new Set([...ids].map((id) => getCombatFormationRootId(state, id)).filter(Boolean));
}

function getEligibility(state, units) {
  if (!hasEngagementAwareHistory(state)) {
    return {
      eligible: new Set(units.map((unit) => unit.id)),
      engagedNow: new Set(),
      wasEngagedAtFightStepStart: new Set()
    };
  }

  const current = getFightEngagementState(state);
  const start = getFightStepStartEngagementState(state);

  const chargedThisTurn = canonicalSet(state,
    currentTurnEvents({ ...state, history: state.history }, CHARGE_EVENT)
      .filter((event) =>
        event?.payload?.outcome === "successful" &&
        event?.payload?.unitId
      )
      .map((event) => event.payload.unitId)
  );

  const engagedNow = canonicalSet(state, current.engagedUnitIds);
  const wasEngagedAtFightStepStart = canonicalSet(state, start.engagedUnitIds);
  const eligible = new Set([
    ...engagedNow,
    ...wasEngagedAtFightStepStart,
    ...chargedThisTurn
  ]);

  return { eligible, engagedNow, wasEngagedAtFightStepStart };
}

export function getFightCandidates(state) {
  const units = Array.isArray(state?.units) ? state.units : [];
  const history = Array.isArray(state?.history) ? state.history : [];

  const activated = canonicalSet(state,
    history
      .filter((event) =>
        event?.type === FIGHT_ACTIVATION_EVENT &&
        event?.payload?.turn === state?.turn
      )
      .map((event) => event?.payload?.unitId)
      .filter(Boolean)
  );

  const fightsFirst = canonicalSet(state,
    currentTurnEvents({ ...state, history }, CHARGE_EVENT)
      .filter((event) =>
        event?.payload?.outcome === "successful" &&
        event?.payload?.unitId
      )
      .map((event) => event.payload.unitId)
  );

  // Datasheet abilities apply to the formation as well. A Leader's
  // "while leading" ability only applies while actually attached.
  for (const unit of units) {
    if (!unit?.id || unit.status !== UNIT_STATUS.DEPLOYED ||
        getCombatFormationRoot(state, unit)?.id !== unit.id) continue;
    const members = getCombatFormationMembers(state, unit);
    const hasFirst = members.some(member => {
      if (hasCustodesFightsFirst(state, member.id)) return true;
      const abilities = getBattleUnitDatasheet(state, member)?.abilities ?? [];
      return Array.isArray(abilities) && abilities.some(ability => {
        const name = String(ability?.name ?? ability ?? '').trim();
        const description = String(ability?.description ?? '').trim();
        return /^fights first$/i.test(name) ||
          /^this (?:unit|model) has (?:the )?fights first(?: ability)?(?:[.!]|$)/i.test(description) ||
          (member.id !== unit.id && /^while this model is leading a unit, that unit has (?:the )?fights first(?: ability)?(?:[.!]|$)/i.test(description));
      });
    });
    if (hasFirst) fightsFirst.add(unit.id);
  }

  const pending=getPendingCounteroffensive(state);
  if(pending) fightsFirst.add(getCombatFormationRootId(state,pending.unitId));
  const deployed = units.filter((unit) =>
    unit?.status === UNIT_STATUS.DEPLOYED &&
    unit?.id &&
    getCombatFormationRoot(state, unit)?.id === unit.id
  );

  const available = deployed.filter((unit) => !activated.has(unit.id));
  const eligibility = getEligibility(state, available);
  const eligibleAvailable = available.filter((unit) => eligibility.eligible.has(unit.id));

  return {
    fightsFirst: eligibleAvailable
      .filter((unit) => fightsFirst.has(unit.id))
      .map((unit) => unit.id),
    normal: eligibleAvailable
      .filter((unit) => !fightsFirst.has(unit.id))
      .map((unit) => unit.id),
    activated: deployed
      .filter((unit) => activated.has(unit.id))
      .map((unit) => unit.id)
  };
}
