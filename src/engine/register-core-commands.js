import { embarkUnit } from './embarkation-transitions.js';
import { selectCtanPowers } from './necron-ctan-power-transitions.js';
import { recordDreadfulFoe } from './custodes-dreadful-foe-transitions.js';
import { recordRulesReminderUse, setUnitBattleNote } from './rules-reminder-transitions.js';
import { recordVenatariAbilityUse } from './venatari-ability-transitions.js';
import { recordGuardiansStratagemUse } from './guardians-stratagem-transitions.js';
import { recordCustodesDetachmentStratagemUse } from './custodes-detachment-stratagem-transitions.js';
import { resolveEmergencyDisembark, resolveCombatDisembark } from './emergency-disembark-transitions.js';
import { transferMapReserve } from './map-reserve-transitions.js';
import { updateDeploymentWorkspace } from './deployment-workspace-transitions.js';
import { setManualBattleShock } from "./manual-battle-shock-transitions.js";
import { reviewMissionAction } from "./mission-action-transitions.js";
import { finishCombatActivation } from "./combat-activation-transitions.js";
import { recordDecisionSnapshot } from "./decision-snapshot-transitions.js";
import { updatePreparation } from "./event-preparation-transitions.js";
import { recordPunishmentCondemnation } from "./punishment-transitions.js";
import { recordConsecrateReview } from "./consecrate-transitions.js";
import { recordSmokeAndMirrorsMarkerRemoval } from "./smoke-and-mirrors-removal-transitions.js";
import { recordLocateAndDenyMarkerSetup } from "./locate-and-deny-transitions.js";
import { COMMAND_TYPES } from "../commands/game-commands.js";
import { applyArmyRosterToBattle, clearArmyRosterFromBattle } from "./army-roster-transitions.js";
import { setPreGameRoles, setBattleSize } from "./battle-setup-transitions.js";
import { registerCommandHandler } from "./command-engine.js";
import { recordUnitCasualty, undoUnitCasualty } from './unit-casualty-transitions.js';
import { clearUnitEngagement } from "../rules/fight-engagement-state.js";
import { adjustUnitWounds, confirmUnitVitals } from './unit-vitals-transitions.js';
import {
  startBattle,
  enterDeployment,
  deployUnit,
  startFirstTurn,
  changePhase,
  endTurn,
  advanceBattleRound,
  completeBattle,
  recordObjectiveControl
} from "./state-transitions.js";
import { resolveUnitAttack } from "./combat-transitions.js";
import { resolveFiringDeckHazardous } from "./firing-deck-transitions.js";
import { resolveNormalMove, resolveAdvance, recordFallBack, recordStationary, undoMovementAction } from "./movement-transitions.js";
import { refineMovementAction, undoMovementRefinement } from './movement-refinement-transitions.js';
import { recordCustodesKatahUse } from './custodes-katah-transitions.js';
import { recordSpaceMarineDoctrineUse } from '../rules/space-marine-doctrines.js';
import { recordSpaceMarineStratagemUse } from './space-marine-stratagem-transitions.js';
import { recordChargeOutcome, recordChargeDeclined } from "./charge-transitions.js";
import { recordOverwatchUse, declineOverwatch } from "../rules/overwatch-interrupt.js";
import { recordCounteroffensiveUse, declineCounteroffensive } from "../rules/counteroffensive-interrupt.js";
import { recordCommandReroll, undoCommandReroll } from "./command-reroll-transitions.js";
import { recordShootingActivation, completeShootingPhase } from "./shooting-transitions.js";
import { recordFightActivation, completeFightPhase } from "./fight-transitions.js";
import { recordPileIn, recordConsolidate, recordHeroicIntervention } from "../rules/fight-maneuvers.js";
import { recordCommandPointChange } from "./command-points-ledger.js";
import { adjustVictoryPoints, recordVictoryPointsAward, undoLatestVictoryPointsAward } from "./victory-points-ledger.js";
import { recordSecondaryMissionScore } from "./secondary-mission-scoring.js";
import { correctSecondaryMissionScore, clearAlreadyRecordedSecondary } from "./secondary-score-correction.js";
import { useSecondaryMissionRedraw } from "./secondary-mission-redraw.js";
import { discardTacticalSecondariesForCommandPoint } from "./tactical-secondary-discard.js";
import { recordBattleShockTest } from "./battle-shock-transitions.js";
import { recordFactionAbilityDecision } from "./faction-ability-transitions.js";
import { recordNecronReanimation } from './necron-reanimation-transitions.js';
import { recordGrandIllusion } from './necron-grand-illusion-transitions.js';
import { recordCanoptekSwarm } from './necron-command-ability-transitions.js';
import { recordResurrectionOrb } from './necron-resurrection-orb-transitions.js';
import { startLordOfStorm, resolveLordOfStormTarget } from './necron-lord-of-storm-transitions.js';
import { recordTectonicReverberations } from './necron-geomancer-transitions.js';
import { recordEternityGate } from './necron-eternity-gate-transitions.js';
import { recordTunnellingHorrors } from './necron-tunnelling-horrors-transitions.js';
import { startTurnClock, pauseTurnClock } from "./turn-clock-transitions.js";
import {
  setDeploymentPlanPosition,
  clearDeploymentPlanPosition,
  clearDeploymentPlan,
  setActualDeploymentPosition,
  adjustLiveMapPosition,
  expandLiveSquadModels,
  declareUnitReserve,
  setEventCompanionMissionSetup
} from "./battlefield-map-transitions.js";
import { drawSecondaryMission, setSecondaryMissionMode, returnSecondaryMissionForRule, recordSecondaryMissionCardChoice, releaseSecondaryMissionSelection } from "../rules/secondary-mission-lifecycle.js";

export function registerCoreCommandHandlers() {
  const handlers = [
    [COMMAND_TYPES.EMBARK_UNIT, (state, command) => embarkUnit(state, command.payload)],
    [COMMAND_TYPES.SELECT_NECRON_CTAN_POWERS, (state, command) => selectCtanPowers(state, command.payload)],
    [COMMAND_TYPES.RECORD_RULES_REMINDER_USE, (state, command) => recordRulesReminderUse(state, command.payload)],
    [COMMAND_TYPES.RECORD_NECRON_REANIMATION, (state, command) => recordNecronReanimation(state, command.payload)],
    [COMMAND_TYPES.RECORD_NECRON_GRAND_ILLUSION, (state, command) => recordGrandIllusion(state, command.payload)],
    [COMMAND_TYPES.RECORD_NECRON_CANOPTEK_SWARM, (state, command) => recordCanoptekSwarm(state, command.payload)],
    [COMMAND_TYPES.RECORD_NECRON_RESURRECTION_ORB, (state, command) => recordResurrectionOrb(state, command.payload)],
    [COMMAND_TYPES.START_NECRON_LORD_OF_STORM, (state, command) => startLordOfStorm(state, command.payload)],
    [COMMAND_TYPES.RESOLVE_NECRON_LORD_OF_STORM_TARGET, (state, command) => resolveLordOfStormTarget(state, command.payload)],
    [COMMAND_TYPES.RECORD_NECRON_TECTONIC_REVERBERATIONS, (state, command) => recordTectonicReverberations(state, command.payload)],
    [COMMAND_TYPES.RECORD_NECRON_ETERNITY_GATE, (state, command) => recordEternityGate(state, command.payload)],
    [COMMAND_TYPES.RECORD_NECRON_TUNNELLING_HORRORS, (state, command) => recordTunnellingHorrors(state, command.payload)],
    [COMMAND_TYPES.RECORD_VENATARI_ABILITY_USE, (state, command) => recordVenatariAbilityUse(state, command.payload)],
    [COMMAND_TYPES.RECORD_GUARDIANS_STRATAGEM_USE, (state, command) => recordGuardiansStratagemUse(state, command.payload)],
    [COMMAND_TYPES.RECORD_CUSTODES_DETACHMENT_STRATAGEM_USE, (state, command) => recordCustodesDetachmentStratagemUse(state, command.payload)],
    [COMMAND_TYPES.SET_UNIT_BATTLE_NOTE, (state, command) => setUnitBattleNote(state, command.payload)],
    [COMMAND_TYPES.RESOLVE_EMERGENCY_DISEMBARK, (state, command) => resolveEmergencyDisembark(state, command.payload)],
    [COMMAND_TYPES.RESOLVE_COMBAT_DISEMBARK, (state, command) => resolveCombatDisembark(state, command.payload)],
    [COMMAND_TYPES.TRANSFER_MAP_RESERVE, (state, command) => transferMapReserve(state, command.payload)],
    [COMMAND_TYPES.UPDATE_DEPLOYMENT_WORKSPACE, (state, command) => updateDeploymentWorkspace(state, command.payload)],
    [COMMAND_TYPES.UPDATE_PREPARATION, (state, command) => updatePreparation(state, command.payload)],
    [COMMAND_TYPES.START_BATTLE, (state, command) => startBattle(state, command.payload)],
    [COMMAND_TYPES.APPLY_ARMY_ROSTER_TO_BATTLE, (state, command) => applyArmyRosterToBattle(state, command.payload)],
    [COMMAND_TYPES.CLEAR_ARMY_ROSTER_FROM_BATTLE, (state, command) => clearArmyRosterFromBattle(state, command.payload)],
    [COMMAND_TYPES.ENTER_DEPLOYMENT, (state) => enterDeployment(state)],
    [COMMAND_TYPES.DEPLOY_UNIT, (state, command) => deployUnit(state, command.payload)],
    [COMMAND_TYPES.SET_DEPLOYMENT_PLAN_POSITION, (state, command) => setDeploymentPlanPosition(state, command.payload)],
    [COMMAND_TYPES.CLEAR_DEPLOYMENT_PLAN_POSITION, (state, command) => clearDeploymentPlanPosition(state, command.payload)],
    [COMMAND_TYPES.CLEAR_DEPLOYMENT_PLAN, (state, command) => clearDeploymentPlan(state, command.payload)],
    [COMMAND_TYPES.SET_ACTUAL_DEPLOYMENT_POSITION, (state, command) => setActualDeploymentPosition(state, command.payload)],
    [COMMAND_TYPES.ADJUST_LIVE_MAP_POSITION, (state, command) => adjustLiveMapPosition(state, command.payload)],
    [COMMAND_TYPES.EXPAND_LIVE_SQUAD_MODELS, (state, command) => expandLiveSquadModels(state, command.payload)],
    [COMMAND_TYPES.DECLARE_UNIT_RESERVE, (state, command) => declareUnitReserve(state, command.payload)],
    [COMMAND_TYPES.SET_EVENT_COMPANION_MISSION_SETUP, (state, command) => setEventCompanionMissionSetup(state, command.payload)],
    [COMMAND_TYPES.SET_PRE_GAME_ROLES, (state, command) => setPreGameRoles(state, command.payload)],
    [COMMAND_TYPES.SET_BATTLE_SIZE, (state, command) => setBattleSize(state, command.payload)],
    [COMMAND_TYPES.RECORD_OBJECTIVE_CONTROL, (state, command) => recordObjectiveControl(state, command.payload)],
    [COMMAND_TYPES.RECORD_PUNISHMENT_CONDEMNATION, (state, command) => recordPunishmentCondemnation(state, command.payload)],
    [COMMAND_TYPES.RECORD_CONSECRATE_REVIEW, (state, command) => recordConsecrateReview(state, command.payload)],
    [COMMAND_TYPES.RECORD_SMOKE_AND_MIRRORS_MARKER_REMOVAL, (state, command) => recordSmokeAndMirrorsMarkerRemoval(state, command.payload)],
    [COMMAND_TYPES.RECORD_LOCATE_AND_DENY_MARKER_SETUP, (state, command) => recordLocateAndDenyMarkerSetup(state, command.payload)],
    [COMMAND_TYPES.START_FIRST_TURN, (state, command) => startFirstTurn(state, command.payload)],
    [COMMAND_TYPES.CHANGE_PHASE, (state, command) => changePhase(state, command.payload)],
    [COMMAND_TYPES.END_TURN, (state, command) => endTurn(state, command.payload)],
    [COMMAND_TYPES.ADVANCE_BATTLE_ROUND, (state) => advanceBattleRound(state)],
    [COMMAND_TYPES.COMPLETE_BATTLE, (state) => completeBattle(state)],
    [COMMAND_TYPES.RESOLVE_NORMAL_MOVE, (state, command) => resolveNormalMove(state, command.payload)],
    [COMMAND_TYPES.RECORD_FALL_BACK, (state, command) => recordFallBack(state, command.payload)],
    [COMMAND_TYPES.RESOLVE_ADVANCE, (state, command) => resolveAdvance(state, command.payload)],
    [COMMAND_TYPES.RECORD_STATIONARY, (state, command) => recordStationary(state, command.payload)],
    [COMMAND_TYPES.REFINE_MOVEMENT_ACTION, (state, command) => refineMovementAction(state, command.payload)],
    [COMMAND_TYPES.UNDO_MOVEMENT_REFINEMENT, (state, command) => undoMovementRefinement(state, command.payload)],
    [COMMAND_TYPES.UNDO_MOVEMENT_ACTION, (state, command) => undoMovementAction(state, command.payload)],
    [COMMAND_TYPES.RECORD_CUSTODES_KATAH_USE, (state, command) => recordCustodesKatahUse(state, command.payload)],
    [COMMAND_TYPES.RECORD_SPACE_MARINE_DOCTRINE, (state, command) => recordSpaceMarineDoctrineUse(state, command.payload)],
    [COMMAND_TYPES.RECORD_SPACE_MARINE_STRATAGEM_USE, (state, command) => recordSpaceMarineStratagemUse(state, command.payload)],
    [COMMAND_TYPES.RECORD_UNIT_CASUALTY, (state, command) => recordUnitCasualty(state, command.payload)],
    [COMMAND_TYPES.UNDO_UNIT_CASUALTY, (state, command) => undoUnitCasualty(state, command.payload)],
    [COMMAND_TYPES.ADJUST_UNIT_WOUNDS, (state, command) => adjustUnitWounds(state, command.payload)],
    [COMMAND_TYPES.CONFIRM_UNIT_VITALS, (state, command) => confirmUnitVitals(state, command.payload)],
    [COMMAND_TYPES.CLEAR_UNIT_ENGAGEMENT, (state, command) => clearUnitEngagement(state, command.payload)],
    [COMMAND_TYPES.RECORD_CHARGE_OUTCOME, (state, command) => recordChargeOutcome(state, command.payload)],
    [COMMAND_TYPES.RECORD_CHARGE_DECLINED, (state, command) => recordChargeDeclined(state, command.payload)],
    [COMMAND_TYPES.RECORD_SHOOTING_ACTIVATION, (state, command) => recordShootingActivation(state, command.payload)],
    [COMMAND_TYPES.RECORD_DECISION_SNAPSHOT, (state, command) => recordDecisionSnapshot(state, command.payload)],
    [COMMAND_TYPES.COMPLETE_SHOOTING_PHASE, (state) => completeShootingPhase(state)],
    [COMMAND_TYPES.RECORD_FIGHT_ACTIVATION, (state, command) => recordFightActivation(state, command.payload)],
    [COMMAND_TYPES.COMPLETE_FIGHT_PHASE, (state, command) => completeFightPhase(state, command.payload)],
    [COMMAND_TYPES.FINISH_COMBAT_ACTIVATION, (state, command) => finishCombatActivation(state, command.payload)],
    [COMMAND_TYPES.REVIEW_MISSION_ACTION, (state, command) => reviewMissionAction(state, command.payload)],
    [COMMAND_TYPES.RESOLVE_ATTACK, (state, command, context) =>
      resolveUnitAttack(state, { ...command.payload, random: context.random ?? Math.random })
    ],
    [COMMAND_TYPES.RESOLVE_FIRING_DECK_HAZARDOUS, (state, command) => resolveFiringDeckHazardous(state, command.payload)],
    [COMMAND_TYPES.RECORD_COMMAND_POINT_CHANGE, (state, command) => recordCommandPointChange(state, command.payload)],
    [COMMAND_TYPES.SET_MANUAL_BATTLE_SHOCK, (state, command) => setManualBattleShock(state, command.payload)],
    [COMMAND_TYPES.RECORD_BATTLE_SHOCK_TEST, (state, command) => recordBattleShockTest(state, command.payload)],
    [COMMAND_TYPES.RECORD_FACTION_ABILITY_DECISION, (state, command) => recordFactionAbilityDecision(state, command.payload)],
    [COMMAND_TYPES.START_TURN_CLOCK, (state, command) => startTurnClock(state, command.payload)],
    [COMMAND_TYPES.PAUSE_TURN_CLOCK, (state, command) => pauseTurnClock(state, command.payload)],
    [COMMAND_TYPES.RECORD_VICTORY_POINTS, (state, command) => recordVictoryPointsAward(state, command.payload)],
    [COMMAND_TYPES.ADJUST_VICTORY_POINTS, (state, command) => adjustVictoryPoints(state, command.payload)],
    [COMMAND_TYPES.UNDO_LATEST_VICTORY_POINTS_AWARD, (state, command) => undoLatestVictoryPointsAward(state, command.payload)],
    [COMMAND_TYPES.DRAW_SECONDARY_MISSION, (state, command) => drawSecondaryMission(state, command.payload)],
    [COMMAND_TYPES.RECORD_SECONDARY_MISSION_CARD_CHOICE, (state, command) => recordSecondaryMissionCardChoice(state, command.payload)],
    [COMMAND_TYPES.RETURN_SECONDARY_MISSION_FOR_RULE, (state, command) => returnSecondaryMissionForRule(state, command.payload)],
    [COMMAND_TYPES.RETURN_SECONDARY_MISSION, (state, command) => releaseSecondaryMissionSelection(state, command.payload)],
    [COMMAND_TYPES.SET_SECONDARY_MISSION_MODE, (state, command) => setSecondaryMissionMode(state, command.payload)],
    [COMMAND_TYPES.RECORD_SECONDARY_MISSION_SCORE, (state, command) => recordSecondaryMissionScore(state, command.payload)],
    [COMMAND_TYPES.CORRECT_SECONDARY_MISSION_SCORE, (state, command) => correctSecondaryMissionScore(state, command.payload)],
    [COMMAND_TYPES.CLEAR_ALREADY_RECORDED_SECONDARY, (state, command) => clearAlreadyRecordedSecondary(state, command.payload)],
    [COMMAND_TYPES.USE_SECONDARY_MISSION_REDRAW, (state, command) => useSecondaryMissionRedraw(state, command.payload)],
    [COMMAND_TYPES.DISCARD_TACTICAL_SECONDARIES_FOR_CP, (state, command) => discardTacticalSecondariesForCommandPoint(state, command.payload)],
    [COMMAND_TYPES.RECORD_PILE_IN, (state, command) => recordPileIn(state, command.payload)],
    [COMMAND_TYPES.RECORD_CONSOLIDATE, (state, command) => recordConsolidate(state, command.payload)],
    [COMMAND_TYPES.RECORD_HEROIC_INTERVENTION, (state, command) => recordHeroicIntervention(state, command.payload)],
    [COMMAND_TYPES.RECORD_COMMAND_REROLL, (state, command) => recordCommandReroll(state, command.payload)],
    [COMMAND_TYPES.UNDO_COMMAND_REROLL, (state, command) => undoCommandReroll(state, command.payload)],
    [COMMAND_TYPES.RECORD_COUNTEROFFENSIVE, (state, command) => recordCounteroffensiveUse(state, command.payload)],
    [COMMAND_TYPES.DECLINE_COUNTEROFFENSIVE, (state, command) => declineCounteroffensive(state, command.payload)],
    [COMMAND_TYPES.RECORD_OVERWATCH, (state, command) => recordOverwatchUse(state, command.payload)],
    [COMMAND_TYPES.DECLINE_OVERWATCH, (state, command) => declineOverwatch(state, command.payload)]
  ];

  for (const [type, handler] of handlers) registerCommandHandler(type, handler);
}
