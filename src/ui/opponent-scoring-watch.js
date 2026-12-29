import { getSecondaryMissionIntelligence } from '../rules/secondary-mission-intelligence.js';
import { objectivePickerLabel } from '../rules/objective-display-labels.js';

const escapeHtml = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#039;');

function denialQuestion(state, card, playerId) {
  const target = card.selectedObjectiveId
    ? objectivePickerLabel(state, card.selectedObjectiveId, playerId) : null;
  switch (card.definitionId) {
    case 'secondary-beacon':
      return card.recordedUnit
        ? `Can you destroy the designated Beacon unit (${card.recordedUnit}) before the checkpoint?`
        : 'Which unit did the opponent designate as Beacon? Confirm it on the tabletop.';
    case 'secondary-display-of-might':
      return 'Count eligible units wholly in No Man’s Land. A tie denies their end-of-your-turn 5 VP.';
    case 'secondary-defend-stronghold':
      return 'Can you contest their home? A unit in their deployment zone denies the extra 2 VP.';
    case 'secondary-secure-no-mans-land':
      return 'Count every No Man’s Land objective they control. They need at least two at the end of their turn.';
    case 'secondary-cleanse':
      return 'Which non-home objectives can they cleanse with different units in Shooting and still control at turn end?';
    case 'secondary-a-tempting-target':
      return target ? `Can you keep ${target} contested at the end of their turn?`
        : 'Which No Man’s Land objective was chosen for their Tempting Target?';
    case 'secondary-behind-enemy-lines':
      return 'Can you prevent their eligible units ending wholly inside your deployment zone?';
    case 'secondary-forward-position':
      return 'Protect your home and prevent them controlling both expansion objectives.';
    case 'secondary-centre-ground':
      return 'Can you put a unit within 3″ of the battlefield centre by their scoring checkpoint?';
    case 'secondary-burden-of-trust':
      return 'Can you remove a designated guard or contest its objective at the checkpoint?';
    case 'secondary-engage-on-all-fronts':
      return 'Check their eligible units wholly in each table quarter. Can you remove one quarter of presence?';
    case 'secondary-outflank':
      return 'Check their eligible units near the battlefield edges, especially opposite edges.';
    case 'secondary-plunder':
      return 'Can you keep their unit out of eligible terrain before their Shooting-phase Action?';
    case 'secondary-assassination':
      return 'Which of your CHARACTER models could they destroy during this turn?';
    case 'secondary-bring-it-down':
      return 'Which of your models with a 10+ Wounds characteristic could they destroy this turn?';
    case 'secondary-a-grievous-blow':
      return 'Can you preserve units that began the battle with at least 13 models?';
    case 'secondary-no-prisoners':
      return 'Which weakened units could they finish this turn?';
    case 'secondary-overwhelming-force':
      return 'Which of your units began the turn within objective range and could be destroyed?';
    default:
      return 'Check the printed card with your opponent before committing a move.';
  }
}

function vpLabel(card, window) {
  const tiers = window.tiers ?? [];
  const cap = Math.max(0, ...tiers.map(tier => Number(tier.maxVP) || 0));
  if (cap) return `up to ${cap} VP`;
  const values = tiers.map(tier => Number(tier.vp) || 0);
  if (!values.length) return 'VP on card';
  if (tiers.some(tier => tier.relationship === 'cumulative')) {
    return `up to ${values.reduce((sum, value) => sum + value, 0)} VP`;
  }
  const value = Math.max(...values);
  if (['secondary-a-grievous-blow', 'secondary-bring-it-down'].includes(card.definitionId) &&
      card.mode === 'fixed') return `${value} VP per qualifying destruction`;
  return values.length > 1 ? `up to ${value} VP` : `${value} VP`;
}

function cardMarkup(state, card, window, playerId) {
  const label = card.verified ? vpLabel(card, window) : 'Check card';
  const question = card.verified ? denialQuestion(state, card, playerId)
    : 'Confirm the printed scoring condition and timing with your opponent.';
  return `<li><strong>${escapeHtml(card.name)}</strong> <span>${escapeHtml(label)}</span>
    <small>${escapeHtml(question)}</small></li>`;
}

export function renderOpponentScoringWatch(state, { playerId } = {}) {
  if (!playerId || state?.phase !== 'movement' ||
      (state.activePlayer ?? state.battle?.activePlayerId) !== playerId) return '';
  const opponent = (state.players ?? []).find(player => player.id !== playerId);
  if (!opponent) return '';
  const cards = getSecondaryMissionIntelligence(state, { playerId: opponent.id });
  const round = Number(state.battle?.round ?? 1);
  const dueNow = [], dueOnTheirTurn = [], timingUnclear = [];
  for (const card of cards) {
    const windows = card.scoringWindows.filter(window => !window.minRound || round >= window.minRound);
    const now = windows.find(window => window.timing === 'end-of-opponent-turn');
    const later = windows.find(window => window.timing === 'end-of-turn');
    if (now) dueNow.push(cardMarkup(state, card, now, playerId));
    else if (later) dueOnTheirTurn.push(cardMarkup(state, card, later, playerId));
    else {
      const futureRound = Math.min(...card.scoringWindows.map(window => window.minRound ?? Infinity));
      const note = Number.isFinite(futureRound)
        ? `Scoring starts in Round ${futureRound}.`
        : 'Confirm this card’s timing on the tabletop.';
      timingUnclear.push(`<li><strong>${escapeHtml(card.name)}</strong>
        <small>${escapeHtml(note)}</small></li>`);
    }
  }
  const name = escapeHtml(opponent.name ?? 'Opponent');
  const dueNames = dueNow.length
    ? cards.filter(card => card.scoringWindows.some(window =>
      window.timing === 'end-of-opponent-turn' && (!window.minRound || round >= window.minRound)))
      .map(card => card.name).join(' · ')
    : '';
  const section = (heading, entries) => entries.length
    ? `<div class="opponent-scoring-watch__group"><strong>${heading}</strong><ul>${entries.join('')}</ul></div>` : '';
  return `<details class="opponent-scoring-watch" data-view-key="opponent-scoring-watch">
    <summary>${name} scoring watch · ${dueNow.length} due when your turn ends${dueNames ? ' · ' + escapeHtml(dueNames) : ''}</summary>
    ${cards.length ? section('When your turn ends', dueNow) +
      section('On their turn, if the card stays active', dueOnTheirTurn) +
      section('Check timing', timingUnclear)
      : '<p>No active cards recorded for the opponent. Check their physical hand.</p>'}
    <small>Check actual positions, eligibility and the printed card. This is planning guidance, not an automatic VP award. New cards drawn on their next turn are unknown.</small>
  </details>`;
}
