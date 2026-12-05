import { getSecondaryMissionHistory, getSecondaryMissionMode, SECONDARY_MISSION_STATUS } from './secondary-mission-lifecycle.js';
import { getPrimaryMissionDefinition } from '../data/primary-mission-catalog.js';
import { getCompleteSecondaryMissionById } from '../data/secondary-mission-complete-catalog.js';
import { getLocateAndDenyState } from './locate-and-deny-state.js';
import { getTriangulationState } from './triangulation-state.js';
import { getVitalLinkState } from './vital-link-state.js';
import { getSecureAssetState } from './secure-asset-state.js';
import { getExtractRelicState } from './extract-relic-state.js';
import { getVanguardOperationState } from './vanguard-operation-state.js';
import { getSabotageState } from './sabotage-state.js';

export const ACTION_REVIEW_TIMINGS = ['command-phase','end-of-turn','end-of-opponent-turn'];

const LOCATE_AND_DENY_ACTION = Object.freeze({
  id: 'sensor-sweep',
  name: 'Sensor Sweep',
  phase: 'shooting',
  reviewTiming: 'end-of-turn',
  summary: 'Once per turn, a qualifying unit within range of a central objective can remove one of your operation markers at end of turn if it controls that objective. This Action cannot start when only one marker remains.'
});

function getPrimaryMissionActionOption(state, playerId) {
  const players = state.players ?? [];
  const myPlayerId = players[0]?.id ?? null;
  const setup = state.battlefieldMap?.missionSetup;
  if (!playerId || !setup?.myDisposition || !setup?.opponentDisposition) return null;
  const ownDisposition = playerId === myPlayerId ? setup.myDisposition : setup.opponentDisposition;
  const opponentDisposition = playerId === myPlayerId ? setup.opponentDisposition : setup.myDisposition;
  const definition = getPrimaryMissionDefinition(ownDisposition, opponentDisposition);
  let action = definition?.action;
  if (definition?.id === 'primary-locate-and-deny') {
    const locate = getLocateAndDenyState(state, { playerId, perspectivePlayerId: myPlayerId ?? playerId });
    if (locate.setupComplete && !locate.sensorSweepAvailable) return null;
    action = LOCATE_AND_DENY_ACTION;
  }
  if (definition?.id === 'primary-triangulation') {
    const triangulation = getTriangulationState(state, { playerId, perspectivePlayerId: myPlayerId ?? playerId });
    if (!triangulation.actionAvailableThisTurn) return null;
  }
  if (definition?.id === 'primary-vital-link') {
    const vitalLink = getVitalLinkState(state, { playerId, perspectivePlayerId: myPlayerId ?? playerId });
    if (!vitalLink.actionAvailableThisTurn) return null;
  }
  if (definition?.id === 'primary-secure-asset') {
    const secure = getSecureAssetState(state, { playerId, perspectivePlayerId: myPlayerId ?? playerId });
    if (!secure.actionAvailableThisTurn) return null;
  }
  if (definition?.id === 'primary-extract-relic') {
    const extractRelic = getExtractRelicState(state, { playerId, perspectivePlayerId: myPlayerId ?? playerId });
    if (extractRelic.opponentMarkerSetupComplete && !extractRelic.sensorSweepAvailable) return null;
  }
  if (definition?.id === 'primary-vanguard-operation') {
    const vanguard = getVanguardOperationState(state, { playerId, perspectivePlayerId: myPlayerId ?? playerId });
    if (!vanguard.actionAvailableThisTurn) return null;
  }
  if (definition?.id === 'primary-sabotage') {
    const sabotage = getSabotageState(state, { playerId, perspectivePlayerId: myPlayerId ?? playerId });
    if (!sabotage.actionAvailableThisTurn) return null;
  }
  if (!definition || !action || action.phase !== 'shooting') return null;
  const round = state.battle?.round ?? 0;
  if (Number.isInteger(action.minRound) && round < action.minRound) return null;
  const instanceId = `primary:${playerId}:${definition.id}`;
  return {
    id: instanceId,
    instanceId,
    definitionId: definition.id,
    name: `${definition.name} — ${action.name}`,
    missionName: definition.name,
    actionName: action.name,
    missionKind: 'primary',
    missionAction: action,
    knownShootingAction: true,
    actionSummary: action.summary ?? null,
    timings: [action.reviewTiming ?? 'end-of-turn'],
    notes: [action.summary],
    rulesVerified: definition.rulesVerified === true,
    fallbackTiming: action.reviewTiming ?? 'end-of-turn'
  };
}

// Live play intentionally exposes only Primary mission Actions. Secondary missions are
// resolved manually at their scoring checkpoints; historical secondary Action helpers
// remain available below for Advisor/review compatibility with older battles.
export function getLiveMissionActionOptions(state, playerId = state.activePlayer) {
  const primary = getPrimaryMissionActionOption(state, playerId);
  return primary ? [primary] : [];
}

export function getMissionActionOptions(state, playerId = state.activePlayer) {
  const mode = getSecondaryMissionMode(state, playerId);
  const secondary = getSecondaryMissionHistory(state, playerId).filter(item => item.status === SECONDARY_MISSION_STATUS.ACTIVE).map(item => {
    const windows = (item.definition.scoringWindows ?? []).filter(window => !window.modes?.length || window.modes.includes(mode));
    const complete = getCompleteSecondaryMissionById(item.definitionId);
    const missionAction = complete?.missionAction ?? null;
    return { id:item.instanceId, instanceId:item.instanceId, definitionId:item.definitionId, name:item.definition.name,
      missionKind:'secondary', missionAction, knownShootingAction:missionAction?.phase === 'shooting', actionSummary:missionAction?.summary ?? null,
      timings:[...new Set(windows.map(window=>window.timing).filter(t=>ACTION_REVIEW_TIMINGS.includes(t)))],
      notes:item.definition.referenceNotes ?? [], rulesVerified:item.definition.rulesVerified === true,
      fallbackTiming:ACTION_REVIEW_TIMINGS.includes(item.definition.timing) ? item.definition.timing : 'end-of-turn' };
  });
  const primary = getPrimaryMissionActionOption(state, playerId);
  return primary ? [primary, ...secondary] : secondary;
}

// Secondary actions are optional activation records, never scoring evidence.
export function getManualSecondaryActionOptions(state, playerId = state.activePlayer) {
  if (!playerId) return [];
  return getSecondaryMissionHistory(state, playerId)
    .filter(item => item.status === SECONDARY_MISSION_STATUS.ACTIVE)
    .flatMap(item => {
      const definition = getCompleteSecondaryMissionById(item.definitionId);
      if (definition?.missionAction?.phase !== 'shooting') return [];
      return [{id:item.definitionId, name:definition.missionAction.name ?? item.definition?.name ?? item.definitionId}];
    })
    .filter((item,index,all) => all.findIndex(other => other.id===item.id)===index);
}

export function getMissionActionReviews(state, { playerId, checkpoint, round = state.battle?.round, turn = state.turn } = {}) {
  const reviewed = new Map((state.history ?? []).filter(e=>e.type==='mission_action.reviewed').map(e=>[e.payload.actionKey,e.payload]));
  return (state.history ?? []).filter(e=>e.type==='shooting.unit_activated' && e.payload?.missionInstanceId && e.payload?.actionCompletedImmediately!==true).map(e=>{
    const action=e.payload, key=[action.round,action.turn,action.unitId].join(':');
    const unit=state.units.find(u=>u.id===action.unitId);
    return { ...action, actionKey:key, unitName:unit?.name ?? action.unitId, unitStatus:unit?.status,
      review:reviewed.get(key) ?? null, objective:state.objectives?.find(o=>o.id===action.objectiveId) ?? null };
  }).filter(action=>action.playerId===playerId && action.reviewTiming===checkpoint &&
    (checkpoint==='end-of-opponent-turn' ? action.turn < turn : action.turn <= turn) && action.round<=round && (!action.review || action.review.turn===turn && action.review.round===round));
}
