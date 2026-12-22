import { getCleanseActionState, getPlunderActionState } from '../rules/secondary-mission-action-state.js';
import { getSecondaryMissionHistory } from '../rules/secondary-mission-lifecycle.js';
import { getSecondaryMissionIntelligence } from "../rules/secondary-mission-intelligence.js";

const esc = v => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function recordedProgress(state,playerId,card) {
  if (!card.instanceId) return '';
  const options = {playerId,instanceId:card.instanceId};
  if (card.definitionId === 'secondary-cleanse') {
    const p = getCleanseActionState(state,options);
    if (p.attemptCount) return 'This turn · '+p.cleansedCount+' cleansed · '+p.pendingCount+' pending · '+p.failedCount+' failed';
  }
  if (card.definitionId === 'secondary-plunder') {
    const p = getPlunderActionState(state,options);
    if (p.attemptCount) return 'This turn · '+p.completedCount+' completed';
  }
  const entry = getSecondaryMissionHistory(state,playerId).find(e=>e.instanceId===card.instanceId);
  return entry?.scoredTurn != null && entry.scoredTurn===state.turn && entry.scoredRound===state.battle?.round
    ? 'Scored this turn' : '';
}

function renderCard(card, state, playerId) {
  const title = esc(card.name);
  if (!card.verified || !['fixed','tactical'].includes(card.mode)) {
    return '<p>' + title + ' · Check mode and physical card</p>';
  }
  // The lifecycle also exposes an opponent checkpoint for either-turn cards.
  const windows = card.scoringWindows.filter(w => w.timing !== 'end-of-opponent-turn' ||
    !card.scoringWindows.some(other => other.timingLabel === "End of either player's turn" &&
      JSON.stringify(other.tiers) === JSON.stringify(w.tiers)));
  const tiers = windows.flatMap(w => w.tiers);
  const vp = [...new Set(tiers.map(t => t.vp))].join(' / ');
  const cap = tiers.find(t=>t.maxVP)?.maxVP;
  const choice = card.choicePending ? (card.definitionId === 'secondary-beacon' ?
    'Choose a Beacon unit' : 'Opponent must designate an objective') : '';
  const objective = state.objectives?.find(o => o.id === card.selectedObjectiveId);
  const notes = [recordedProgress(state,playerId,card),card.action, choice, card.recordedUnit, objective?.name,
    !card.eligibleNow && 'Check the minimum round', card.advice].filter(Boolean);
  const scoring = windows.map(w => {
    const timing = w.timingLabel + (w.minRound ? ' · Round ' + w.minRound + '+' : '');
    return '<strong>' + esc(timing) + '</strong>' + w.tiers.map(t =>
      '<p>' + esc(t.vp) + ' VP' + (t.maxVP ? ' (max ' + esc(t.maxVP) + ')' : '') +
      ' · ' + esc(t.summary) + '</p>').join('');
  }).join('');
  return '<details><summary>' + title + ' <b>' + esc(vp) + ' VP' + (cap ? ' · max '+esc(cap) : '') + '</b></summary>' +
    scoring + notes.map(note => '<p>' + esc(note) + '</p>').join('') + '</details>';
}

// Native disclosure works in every phase without dispatching a selection or score.
export function renderLiveTacticalPanel(state, { playerId } = {}) {
  const owner = state.players?.find(player => player.id === playerId);
  const cards = playerId ? getSecondaryMissionIntelligence(state, { playerId }) : [];
  const content = cards.length ? cards.map(card => renderCard(card,state,playerId)).join('') :
    (playerId ? '<p>No active secondaries.</p>' : '<p>Select a player to review cards.</p>');
  return '<aside class="live-tactical-panel"><section class="live-tactical-panel__secondaries">' +
    '<h3>Secondary Missions</h3>' + (cards.length ? '<small>' + esc(owner?.name ?? playerId) +
    ' · ' + esc(cards[0].mode ?? 'Check mode') + '</small>' : '') + content + '</section></aside>';
}
