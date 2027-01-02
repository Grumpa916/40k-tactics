import { renderCtanPowerControls, bindCtanPowerControls } from './necron-ctan-power-controls.js';
import { renderEngagementCorrections } from './engagement-correction-controls.js';
import { createShootingRenderCoordinator } from './shooting-render-coordinator.js';
import { createShootingMapSurface, createShootingMapMarkerController } from './shooting-map-surface.js';
import { createStateScopedComputationCache } from '../rules/state-scoped-computation-cache.js';
import { renderClassicShooting } from './shooting-classic-view.js';
import { escapeHtml, renderShootingMapIdentity, tabletopUnitSummary, renderShootingHistoryRow } from './shooting-display-helpers.js';
export { renderShootingMapIdentity, renderShootingHistoryRow } from './shooting-display-helpers.js';
import { renderLiveDefenseControls, bindLiveDefenseControls } from './live-defense-controls.js';
import { renderFiringDeckHazardControls, firingDeckHazardCommand } from './firing-deck-hazard-controls.js';
import { renderCommandRerollControl, renderCombatHazardRerollControl, commandRerollAttackTypes, bindCommandRerollControls } from './command-reroll-controls.js';
import { getShootingUnavailableReason, getRevisableShootingActivationIndex } from '../rules/shooting-candidates.js';
import { COMMAND_TYPES } from '../commands/game-commands.js';
import { renderPhaseSelectedVitals } from './phase-selected-vitals.js';
import { renderTargetDefenseReminders, renderUnitRulesReminders, renderStratagemOpportunityReminders, renderContextualUnitPrompts, renderMomentShacklePhasePrompt } from './rules-reminder-panel.js';
import { renderPhaseArmyRoster, bindPhaseArmySelection } from './phase-army-roster.js';
import { captureViewContinuity } from './view-continuity.js';
import { getPrecisionAllocationOptions } from '../rules/precision-allocation.js';
import { renderCombatMapPanel, renderSelectedUnitIdentity } from './combat-workspace.js';
import { unitDisplayName } from './map-unit-labels.js';
import { renderAdaptiveExecutionPanel } from './adaptive-execution-panel.js';
import { createMissionActionPicker } from "./mission-action-picker.js";
import { getSecondaryMissionIntelligence } from "../rules/secondary-mission-intelligence.js";
import { getLiveMissionActionOptions, getManualSecondaryActionOptions } from '../rules/mission-action-state.js';
import {
  getShootingViewModel,
  getShootingWeaponOptions,
  getShootingTargetReview,
  activateShootingUnit,
  resolveShootingAttack,
  finishShootingPhase,
  finishShootingWithUnloggedResults,
  skipRemainingShootingUnits
} from "../application/shooting-workflow.js";
import { createShootingComparisonCache } from "../rules/tactical-shooting-comparison.js";
import { shootingTargetComparisonCards, shootingAdvisory, bindShootingFullAttack } from './shooting-advisor-view.js';
import { createLiveMapView } from "./live-map-view.js";
import { bindLiveMapPositionCorrection } from "./live-map-position-correction.js";
import { finishCombatUnit } from "../application/combat-activation-workflow.js";
import { isCombatActivationFinished } from "../rules/combat-activation-state.js";
import { renderCustodesKatahPhasePanel, bindCustodesKatahActions } from "./custodes-katah-panel.js";
import { renderIncomingDamageForecast } from './incoming-damage-forecast-view.js';
import { renderShootingWeaponChoices } from './shooting-weapon-picker.js';
import { renderShootingTargetChoices } from './shooting-target-picker.js';
import { renderCombatAttackReference, fightWeaponRecordingKey } from './combat-attack-reference.js';
import { createShootingReferenceOverlay } from './shooting-reference-overlay.js';

function sameTargetWeaponRecorded(attacks, attackerId, weaponId, targetId) {
  const key = fightWeaponRecordingKey(weaponId);
  return Boolean(key && targetId && attacks.some(attack =>
    attack.attackerId === attackerId && attack.targetId === targetId &&
    fightWeaponRecordingKey(attack.weaponId) === key));
}
function repeatWeaponContextKey(state, attacks, attackerId, weaponId, targetId) {
  return JSON.stringify([state.battle?.id, state.battle?.round, state.turn, attackerId,
    fightWeaponRecordingKey(weaponId), targetId,
    attacks.filter(attack => attack.attackerId === attackerId).length]);
}

function renderSecondaryShootingIntelligence(state,playerId) {
  if(!playerId)return '';
  const plans=getSecondaryMissionIntelligence(state,{playerId})
    .filter(card=>card.verified&&card.eligibleNow&&card.action);
  if(!plans.length)return '';
  return `<details data-secondary-shooting-intelligence>
    <summary>Secondary Actions · ${plans.length} active</summary>
    ${plans.map(card=>`<p><strong>${escapeHtml(card.name)}</strong> · ${escapeHtml(card.action)}
      <small>${escapeHtml(card.advice)} Scoring is recorded manually at ${escapeHtml(card.timingLabels.join(' / ')||'the mission checkpoint')}.</small></p>`).join('')}
    <small>Use the printed Action rules on the tabletop. This reminder is not an Action recording control and does not consume an activation or award VP.</small>
  </details>`;
}

export function createShootingScreen(container, {
  session,
  perspectivePlayerId = null,
  gameData = null,
  missionActions = [],
  layoutMode = "tabletop",
  unitSelection = null
} = {}) {
  if (!container || typeof container.replaceChildren !== "function") throw new TypeError("A browser container element is required.");
  if (!session || typeof session.getState !== "function" || typeof session.subscribe !== "function") throw new TypeError("A game session is required.");

  const mapView = createLiveMapView();
  const mapSurface = createShootingMapSurface(container);
  const mapMarkers = createShootingMapMarkerController();
  const renderCoordinator = createShootingRenderCoordinator(renderNow);
  const incomingForecast = createStateScopedComputationCache(renderIncomingDamageForecast);
  const referenceOverlay = createShootingReferenceOverlay(container);
  const compareTargets = createShootingComparisonCache();
  const missionActionPicker = createMissionActionPicker({ mapPerspectivePlayerId: perspectivePlayerId });
  let pendingUnitId = null;
  let selectedAttackerId = null;
  let selectedWeaponId = null;
  let repeatShotApprovalKey = null;
  let selectedTargetId = null;
  let precisionAllocationId = null;
  let actualDamage = "0";
  let attackError = "";
  let rejectedShot = null;
  let actionPickerOpen = false;
  let endReview = false;
  let lastRenderedActiveUnitId = null;
  let restoreInheritedUnit = Boolean(unitSelection);
  let coverSelections = new Map(), coverWindow = null;
  let forecastBase, forecastSelections, forecastView;
  const coverKey = (attackerId,targetId) => JSON.stringify([attackerId,targetId]);
  function coverForecastState(state) {
    if (state.phase!=='shooting') return state;
    if (forecastBase!==state || forecastSelections!==coverSelections) {
      forecastBase=state; forecastSelections=coverSelections;
      forecastView={...state,shootingCoverDefault:true,shootingCoverOverrides:coverSelections};
    }
    return forecastView;
  }

  function clearPending() {
    pendingUnitId = null;
  }

  function tryActivate(payload) {
    try {
      activateShootingUnit(session, payload);
      return true;
    } catch (error) {
      attackError = error?.message ?? String(error);
      render();
      return false;
    }
  }

  function beginShoot(unitId) {
    if (!unitId) return false;
    const previousPendingUnitId = pendingUnitId;
    unitSelection?.select(session.getState(), unitId);
    const previewWeaponId = selectedWeaponId;
    const previewTargetId = selectedTargetId;
    selectedAttackerId = unitId;
    repeatShotApprovalKey = null;
    precisionAllocationId = null;
    pendingUnitId = null;
    actualDamage = "0";
    attackError = "";
    actionPickerOpen = false;
    try {
      activateShootingUnit(session, { unitId, actionType: "shoot" });
    } catch (error) {
      selectedAttackerId = null;
      selectedWeaponId = previewWeaponId;
      selectedTargetId = previewTargetId;
      precisionAllocationId = null;
      pendingUnitId = previousPendingUnitId ?? unitId;
      attackError = error?.message ?? String(error);
      render();
      return false;
    }
    const availableWeapons = getShootingWeaponOptions(session.getState(), { attackerId: unitId, gameData });
    selectedWeaponId = availableWeapons.some(weapon => weapon.id === previewWeaponId)
      ? previewWeaponId : availableWeapons.length === 1 ? availableWeapons[0].id : null;
    render();
    return true;
  }

  function render() { return renderCoordinator.request(); }

  function renderNow() {
    const restoreView = captureViewContinuity(container);
    referenceOverlay.beforeRender();
    const state = session.getState();
    const window = JSON.stringify([state.battle?.id,state.battle?.round,state.turn,state.activePlayer,state.phase]);
    if (coverWindow!==window) { coverWindow=window; coverSelections=new Map(); }
    const model = getShootingViewModel(state, { perspectivePlayerId });
    const viewingPlayerId = perspectivePlayerId ?? state.players?.[0]?.id ?? state.activePlayer;
    const incomingAttackMode = state.phase === 'shooting' && model.activePlayerId !== viewingPlayerId;
    const phaseNotice = state.phase !== "shooting"
      ? `<p class="shoot-error" role="status">Viewing Shooting. The game is still in ${escapeHtml(state.phase)}. Use Return to current phase, then the phase advance button to reach Shooting.</p>`
      : "";
    const configuredPrimaryActions = missionActions.filter((action) =>
      action?.missionKind === 'primary' || String(action?.definitionId ?? '').startsWith('primary-'));
    const livePrimaryActions = getLiveMissionActionOptions(state, model.activePlayerId);
    const availableMissionActions = livePrimaryActions.length ? livePrimaryActions : configuredPrimaryActions;
    const hasPrimaryMissionAction = availableMissionActions.length > 0;
    const manualSecondaryActions = getManualSecondaryActionOptions(state, model.activePlayerId);
    const hasMissionAction = hasPrimaryMissionAction || manualSecondaryActions.length > 0;
    const renderMissionActionChoices = () => (manualSecondaryActions.length
      ? '<div class="mission-action-picker"><strong>Secondary Mission Action</strong><p>Record the unit’s action only. Score manually at the checkpoint.</p><div class="choice-buttons">' + manualSecondaryActions.map(action =>
          '<button type="button" data-manual-secondary-action="'+escapeHtml(action.id)+'">'+escapeHtml(action.name)+'</button>').join('')+'</div></div>' : '') +
      (hasPrimaryMissionAction ? missionActionPicker.render(state, choiceUnitId, availableMissionActions) : '');
    const actionOnly = hasMissionAction ? (model.actionOnly ?? []) : [];
    const readyUnits = [...model.candidates, ...actionOnly];
    const openUnits = model.activations.filter(item => item.actionType === 'shoot' && !isCombatActivationFinished(state, item.unitId, 'shooting'));

    // Restoring a prior phase's selection only opens the preview. It never
    // dispatches a Shoot action or silently chooses shooting over an Action.
    if (restoreInheritedUnit) {
      restoreInheritedUnit = false;
      const inheritedId = unitSelection?.get(state, {
        eligibleIds: [...readyUnits, ...openUnits].map(item => item.unitId)
      });
      if (inheritedId) {
        if (openUnits.some(item => item.unitId === inheritedId)) selectedAttackerId = inheritedId;
        else pendingUnitId = inheritedId;
      }
    }

    if (selectedAttackerId && (isCombatActivationFinished(state, selectedAttackerId, "shooting") || !model.activations.some((activation) =>
      activation.unitId === selectedAttackerId && activation.actionType === "shoot"
    ))) {
      selectedAttackerId = null;
      selectedWeaponId = null;
      selectedTargetId = null;
      precisionAllocationId = null;
    }

    const pendingUnit = readyUnits.find((unit) => unit.unitId === pendingUnitId);
    const choiceUnitId = selectedAttackerId ?? pendingUnit?.unitId ?? null;
    const choiceUnit = pendingUnit ?? state.units.find(unit=>unit.id===choiceUnitId);
    const shootChosen = Boolean(selectedAttackerId);
    const canChangeChoice = Boolean(choiceUnitId && state.phase==='shooting' &&
      (!shootChosen || getRevisableShootingActivationIndex(state, choiceUnitId)>=0));
    if (!canChangeChoice) actionPickerOpen = false;
    const choiceLockedNotice = shootChosen && !canChangeChoice
      ? '<small role="status" style="grid-column:1/-1">Shooting already recorded. Finish this unit or correct the recorded result first.</small>' : '';
    const alternateDisabled = canChangeChoice ? '' : 'disabled';
    const unavailableReason = pendingUnit && actionOnly.some(unit=>unit.unitId===pendingUnitId)
      ? getShootingUnavailableReason(state,state.units.find(unit=>unit.id===pendingUnitId)) : null;
    const unavailableNotice = unavailableReason ? '<p class="shoot-error" role="status" style="grid-column:1/-1;margin:4px 0">Shoot unavailable · '+escapeHtml(unavailableReason)+' You may choose an eligible Mission Action or move on to another unit.</p>' : '';
    const preview = layoutMode === "tabletop" && Boolean(pendingUnit);
    const attackerId = selectedAttackerId ?? (preview ? pendingUnit.unitId : null);
    const weapons = getShootingWeaponOptions(state, { attackerId, gameData, preview });
    if (!weapons.some((weapon) => weapon.id === selectedWeaponId)) {
      selectedWeaponId = preview && weapons.length === 1 ? weapons[0].id : null;
    }
    const selectedWeapon = weapons.find((weapon) => weapon.id === selectedWeaponId) ?? null;
    const recordedShooterAttacks = model.attacks.filter(attack => attack.attackerId === attackerId);
    const recordedWeaponIds = new Set(recordedShooterAttacks.map(attack => fightWeaponRecordingKey(attack.weaponId)).filter(Boolean));
    const repeatSameTarget = sameTargetWeaponRecorded(model.attacks, attackerId, selectedWeaponId, selectedTargetId);
    const repeatContextKey = repeatWeaponContextKey(state, model.attacks, attackerId, selectedWeaponId, selectedTargetId);
    const repeatConfirmed = repeatSameTarget && repeatShotApprovalKey === repeatContextKey;
    const targetReview = getShootingTargetReview(state,{attackerId,perspectivePlayerId,preview,weapon:selectedWeapon});
    const targets = targetReview.filter(target=>target.eligible).map(({eligible,reason,...target})=>target);
    const unavailableTargets = targetReview.filter(target=>!target.eligible);
    if (rejectedShot && (rejectedShot.attackerId!==attackerId || rejectedShot.weaponId!==selectedWeaponId)) rejectedShot=null;
    const rejectedTarget = rejectedShot ? targetReview.find(target=>target.unitId===rejectedShot.targetId) : null;
    if (rejectedTarget?.eligible) {
      selectedTargetId=rejectedTarget.unitId;
      rejectedShot=null;
    }
    const rejectionNotice = rejectedTarget && !rejectedTarget.eligible
      ? `<section class="shoot-error" role="status"><strong>Shot unavailable</strong>
          <p>Shooter · ${escapeHtml(unitDisplayName(state,attackerId))}<br>Target · ${escapeHtml(rejectedTarget.name)}</p>
          <p>${escapeHtml(rejectedTarget.reason)}</p>
          ${renderEngagementCorrections(state,[attackerId,rejectedTarget.unitId])}
          <small>Correct only relationships that are no longer true on the tabletop.</small>
          <button type="button" data-shoot-dismiss-rejection>Dismiss</button></section>` : '';

    const selectableIds = new Set(state.phase === 'shooting'
      ? [...readyUnits, ...targets, ...unavailableTargets, ...openUnits].map(item => item.unitId)
      : []);
    if (!targets.some((target) => target.unitId === selectedTargetId)) selectedTargetId = null;
    const precisionOptions = selectedWeapon?.characteristics?.precision === true && selectedTargetId
      ? getPrecisionAllocationOptions(state, selectedTargetId)
      : [];
    if (!precisionOptions.some((option) => option.unitId === precisionAllocationId)) precisionAllocationId = null;

    const explicitCover = coverSelections.get(coverKey(attackerId,selectedTargetId));
    const selectedCover = explicitCover??true;
    const forecastState = coverForecastState(state);
    const coverControl = state.phase==='shooting' && attackerId && selectedTargetId
      ? `<div class="shoot-target-cover" role="group" aria-label="Target cover for this shooter"><strong>Target cover</strong><div class="shoot-target-cover__choices"><button type="button" data-shoot-cover="false" aria-pressed="${selectedCover===false}">Exposed</button><button type="button" data-shoot-cover="true" aria-pressed="${selectedCover===true}">In cover</button></div><small>${explicitCover===undefined?'Default: assumes in cover · forecast only':'Selected for this shooter · forecast only'}</small></div>` : '';
    let comparison = null, mapReused = false;
    if (layoutMode === "tabletop") {
      const activeUnitId = selectedAttackerId ?? pendingUnit?.unitId;
      const activeSummary = tabletopUnitSummary(state, activeUnitId);
      const activeUnit = activeSummary.unit;
      const activeActivation = selectedAttackerId
        ? model.activations.find((activation) => activation.unitId === selectedAttackerId && activation.actionType === "shoot")
        : null;
      const defenseContext={phase:'shooting',attackerId:selectedAttackerId,targetId:selectedTargetId,viewingPlayerId};
      const canRecordAttack = Boolean(activeActivation && selectedTargetId && (!repeatSameTarget || repeatConfirmed));
      const repeatNotice = activeActivation && selectedTargetId && repeatSameTarget
        ? '<div class="shoot-repeat-warning" role="status">This weapon was already recorded against this target. Confirm a different model or split allocation before another entry. '+
          '<button type="button" data-shoot-repeat-confirm aria-pressed="'+String(repeatConfirmed)+'">'+
          (repeatConfirmed ? 'Additional attack confirmed' : 'Confirm additional attack')+'</button></div>' : '';
      const canRecordCombined = canRecordAttack && !precisionAllocationId && !selectedWeapon?.firingDeck;
      const canExpandReference = state.phase === 'shooting' && Boolean(attackerId);
      const reminderUnitId = incomingAttackMode ? (activeActivation ? selectedTargetId : null) : activeUnitId;
      const remaining = model.candidates.length + openUnits.length;
      const actingIds = new Set(openUnits.map(item => item.unitId));
      const sections = state.phase === 'shooting' ? [
        { label: 'Acting', unitIds: actingIds },
        { label: 'Ready', unitIds: new Set(readyUnits.map(item => item.unitId)) },
        { label: 'Finished', unitIds: new Set(model.activations.map(item => item.unitId).filter(id => !actingIds.has(id))) }
      ] : [];
      comparison = !incomingAttackMode && attackerId && selectedWeapon
        ? compareTargets(forecastState, { playerId: activeUnit.ownerId, attackerId, weapon: selectedWeapon }) : null;
      const targetComparison = incomingAttackMode
        ? incomingForecast(forecastState, { attackerId, targetId: selectedTargetId, weapon: selectedWeapon })
        : shootingTargetComparisonCards(attackerId, selectedWeaponId, selectedTargetId, forecastState, weapons, perspectivePlayerId, comparison);
      const currentEvent = event => event.payload?.round === state.battle?.round &&
        event.payload?.turn === state.turn && event.payload?.phase === 'shooting';
      const finished = (state.history ?? []).findLast(event => event.type === 'combat.activation_finished' && currentEvent(event));
      const afterShootingPrompt = finished && !incomingAttackMode
        ? renderContextualUnitPrompts(state, {playerId:viewingPlayerId,window:'after-shooting',unitId:finished.payload.unitId}) : '';
      const incoming = (state.history ?? []).findLast(event => event.type === 'combat.attack_resolved' && currentEvent(event));
      const afterIncomingPrompt = incoming && incomingAttackMode
        ? renderContextualUnitPrompts(state, {playerId:viewingPlayerId,window:'after-incoming-attack',
          unitId:incoming.payload.allocationTargetId ?? incoming.payload.targetId}) : '';
      const beforeAttackPrompt = activeActivation && selectedTargetId && selectedWeapon
        ? renderContextualUnitPrompts(state, {playerId:model.activePlayerId,window:'before-attack',
          unitId:selectedAttackerId,targetId:selectedTargetId}) : '';
      const shootingReferenceControls = coverControl+
        (activeActivation && precisionOptions.length ? `<label>Precision allocation · optional<select data-shoot-precision><option value="">Normal allocation</option>${precisionOptions.map((option) => `<option value="${escapeHtml(option.unitId)}" ${option.unitId === precisionAllocationId ? "selected" : ""}>${escapeHtml(unitDisplayName(state,option.unitId))}</option>`).join("")}</select><small>Choose an attached Leader only if you allocated this Precision weapon’s wounds to that Character on the tabletop.</small></label>` : "")+
        (activeActivation && selectedTargetId && selectedWeapon ? renderCommandRerollControl(state,{unitId:attackerId,rollTypes:commandRerollAttackTypes(selectedWeapon).filter(t=>t!=='hazard'),label:'Shooter'}) + renderCommandRerollControl(state,{unitId:precisionAllocationId ?? selectedTargetId,rollTypes:['save'],label:'Defender'}) : '')+
        (activeActivation ? renderCombatHazardRerollControl(state,attackerId) : '');
      const renderTabletop = mapMarkup => `<link rel="stylesheet" href="${new URL('./styles/shooting-panel.css?v=phase-panel-width-dec18', import.meta.url).href}"><main class="shoot-screen shoot-screen--tabletop has-army-roster${state.phase === 'shooting' && activeActivation ? ' is-recording-attack' : ''}${selectedTargetId ? ' is-target-selected' : ''}${activeActivation && selectedTargetId ? ' has-attack-reference' : ''}">
        <aside class="combat-workspace__rail" id="live-units" aria-label="Shooting units and targets">
          ${renderPhaseArmyRoster(state, perspectivePlayerId, { selectedUnitId:activeUnitId, selectableIds, targetIds:[selectedTargetId], sections, enableAdjust:state.phase === 'shooting' })}
        </aside>
        ${mapMarkup}

        <section class="shoot-tabletop__control-panel">
          <div class="shoot-tabletop__unit-header">
            ${renderSelectedUnitIdentity(state, activeUnitId)}
            ${canExpandReference ? '<button class="shoot-tabletop__reference-expand" type="button" data-shoot-reference-expand aria-haspopup="dialog" aria-expanded="false" aria-controls="shoot-reference-dialog" aria-label="Expand combat reference">Expand</button>' : ""}
            <header class="shoot-tabletop__phase-heading"><h1>Shooting · Round ${escapeHtml(model.round)}</h1><span>${remaining === 0 ? "Ready to advance" : incomingAttackMode ? "Opponent turn" : "Your turn"}</span></header>
            ${activeUnit && state.phase === "shooting" ? `<div class="shoot-tabletop__unit-status">${renderPhaseSelectedVitals(state, activeUnitId)}</div>` : ""}
            ${activeActivation ? renderLiveDefenseControls(state,defenseContext) : ""}
          </div>
          <div class="shoot-tabletop__control-scroll">
            ${state.phase === 'shooting' ? renderMomentShacklePhasePrompt(state,{perspectivePlayerId:viewingPlayerId}) : ''}
            ${state.phase === 'shooting' ? renderAdaptiveExecutionPanel(state, {selectedUnitId:activeUnitId, playerId:perspectivePlayerId ?? state.activePlayer, targetId:selectedTargetId}) : ''}

            ${state.phase === 'shooting' ? renderUnitRulesReminders(state, {perspectivePlayerId,selectedUnitId:reminderUnitId,includeStratagems:false,livePanel:true}) : ''}
            ${state.phase === 'shooting' ? afterShootingPrompt + afterIncomingPrompt : ''}
            ${phaseNotice}
            ${!incomingAttackMode && state.phase === 'shooting' ? renderSecondaryShootingIntelligence(state,model.activePlayerId) : ''}
            ${attackError ? `<p class="shoot-error" role="alert">${escapeHtml(attackError)}</p>` : ""}
            ${rejectionNotice}
            ${choiceUnitId ? `<div class="shoot-tabletop__action-choice">
              <button type="button" data-choice-shoot aria-pressed="${String(shootChosen && !actionPickerOpen)}" ${actionOnly.some((unit) => unit.unitId === pendingUnitId) ? "disabled" : ""}>Shoot</button>
              ${hasMissionAction ? `<button type="button" data-choice-action-toggle aria-pressed="${String(actionPickerOpen)}" ${alternateDisabled}>Mission Action</button>` : ''}
              <button type="button" data-choice-not-shoot${canChangeChoice ? "" : " disabled"}>Do not shoot</button>
              ${choiceLockedNotice}
              ${unavailableNotice}
            </div>
            ${actionPickerOpen ? renderMissionActionChoices() : ""}` : ""}

            ${selectedAttackerId ? renderCtanPowerControls(state,selectedAttackerId) : ''}
            ${attackerId ? `<button type="button" data-change-shooter class="shoot-tabletop__change-shooter">Change shooter</button>` : ''}
            ${attackerId && (activeActivation || weapons.length || targets.length) ? `<div class="shoot-tabletop__attack-controls">
              ${preview ? '<small>Preview · choose Shoot to start recording.</small>' : ''}
              ${activeActivation && !selectedTargetId ? '<small role="status">Choose an eligible target.</small>' : activeActivation && !selectedWeaponId ? '<small>Record new damage only. Choose a weapon for forecasts or special weapon effects.</small>' : ""}
              ${renderShootingTargetChoices(targets, selectedTargetId, { hasWeapon: Boolean(selectedWeapon), unavailable: unavailableTargets, collapseSelected: true })}
              <div class="shoot-tabletop__attack-reference">${renderCombatAttackReference(state, { phase:'shooting', attackerId, targetId:selectedTargetId, weapons, selectedWeaponId, selectableWeapons:true, allowTargetCorrection:state.phase==='shooting', shootingControls:shootingReferenceControls, recordedWeaponIds })}</div>
              ${repeatNotice}
              ${renderShootingWeaponChoices(weapons, selectedWeaponId, {showChoices:false,showEffects:false})}

            </div>` : ""}


            <div class="shoot-tabletop__abilities">
            ${renderCustodesKatahPhasePanel(state, { phase: "shooting", unitId: activeUnitId, playerId: viewingPlayerId })}
            ${state.phase === 'shooting' ? renderStratagemOpportunityReminders(state, {perspectivePlayerId,selectedUnitId:reminderUnitId,livePanel:true}) : ''}
              ${activeActivation ? renderFiringDeckHazardControls(state,attackerId) : ''}
              ${beforeAttackPrompt}
            </div>
            <section class="shoot-tabletop__advisor" aria-label="${incomingAttackMode ? 'Incoming damage estimate' : 'Tactical Advisor'}">
              <div class="shoot-tabletop__advisor-heading"><div><span class="kicker">${incomingAttackMode ? 'DEFENSIVE REVIEW' : 'TACTICAL ADVISOR'}</span><h2>${incomingAttackMode ? 'Incoming attack' : 'Compare your targets'}</h2></div><span>${selectedTargetId ? "Selected target" : "Choose target · cover assumed"}</span></div>
              <div class="shoot-tabletop__target-comparisons">${targetComparison}</div>
              ${!incomingAttackMode && attackerId && selectedWeaponId && selectedTargetId ? `<details class="shoot-tabletop__selected-target" data-view-key="shoot-selected-target" open><summary>Selected target details</summary><div class="shoot-tabletop__advisor-scroll">
                ${shootingAdvisory(attackerId, selectedWeaponId, selectedTargetId, forecastState, weapons, perspectivePlayerId, { openDetails: false, comparison, deferFullAttack:true })}
              </div></details>` : ''}
            </section>

            
              ${activeActivation && selectedTargetId ? `<div class="shoot-tabletop__defensive-controls">${renderTargetDefenseReminders(state, {targetUnitId:selectedTargetId,allocationTargetId:precisionAllocationId,attackerId:selectedAttackerId,weapon:selectedWeapon,phase:'shooting',viewingPlayerId,quickControls:true})}</div>` : ''}
            <details class="shoot-tabletop__history" data-view-key="shoot-history"><summary>Phase history · ${model.attacks.length} attacks</summary>
              <ol class="history">${model.attacks.length ? model.attacks.map((item) => renderShootingHistoryRow(item, state, gameData)).join("") : "<li>No attacks recorded yet.</li>"}</ol>
            </details>
          </div>
          <footer class="shoot-tabletop__footer">${state.phase !== 'shooting' ? '' : activeActivation ? `${canRecordAttack ? `<div class="damage-control shoot-tabletop__damage"><span class="damage-control__label">Actual damage</span><div class="damage-control__buttons"><button type="button" data-shoot-damage-minus aria-label="Decrease actual damage">−</button><strong data-shoot-damage-value>${escapeHtml(actualDamage)}</strong><button type="button" data-shoot-damage-plus aria-label="Increase actual damage">+</button></div></div>` : ""}
              <button class="shoot-tabletop__record" type="button" data-attack ${canRecordAttack ? "" : "disabled"}>${selectedWeaponId ? "Record shooting attack →" : "Record combined damage →"}</button>${selectedWeaponId && canRecordCombined ? '<button type="button" data-shoot-record-total>Record combined damage</button>' : ""}
              <button class="shoot-tabletop__finish" type="button" data-finish-unit>Finish unit</button><button class="phase-end__secondary" type="button" data-workspace-panel-close aria-label="Hide phase panel">Close panel</button>` : remaining === 0 ? '<button class="complete phase-end__primary" type="button" data-complete>End Shooting · Charge →</button>' : endReview ? `
              <section class="combat-end-review phase-end__review shoot-tabletop__end-review" role="region" aria-label="End Shooting review">
                <strong>End Shooting?</strong>
                ${model.candidates.length ? `<p>Mark ${model.candidates.length} remaining ${model.candidates.length === 1 ? 'unit' : 'units'} as result not logged.</p>` : ''}
                ${openUnits.length ? `<p>Close ${openUnits.length} open ${openUnits.length === 1 ? 'activation' : 'activations'} with the attacks recorded so far.</p>` : ''}
                <button class="phase-end__primary" type="button" data-confirm-end-shooting>Confirm · End Shooting → Charge</button>
                <button class="phase-end__secondary" type="button" data-cancel-end-shooting>Keep shooting</button>
              </section>` : `<button class="shoot-tabletop__review phase-end__review-button" type="button" data-review-end-shooting>End Shooting · Review ${remaining} ${remaining === 1 ? 'unit' : 'units'}</button>`}${state.phase !== 'shooting' || !activeActivation ? '<button class="phase-end__secondary" type="button" data-workspace-panel-close aria-label="Hide phase panel">Close panel</button>' : ''}</footer>
        </section>
        ${canExpandReference ? `<dialog id="shoot-reference-dialog" class="shoot-reference-dialog" data-shoot-reference-dialog aria-labelledby="shoot-reference-heading">
          <header class="shoot-reference-dialog__header"><h2 id="shoot-reference-heading">Shooting · Combat reference</h2><button type="button" data-shoot-reference-close aria-label="Close expanded combat reference">Back to battle</button></header>
          <div class="shoot-reference-dialog__host" data-shoot-reference-host></div>
        </dialog>` : ""}
      </main>`;
      const identity = renderShootingMapIdentity(state, activeUnitId, selectedTargetId);
      const mapPerspective = perspectivePlayerId ?? model.activePlayerId;
      mapReused = mapSurface.render({state,shooterId:activeUnitId,perspectivePlayerId:mapPerspective,identity,
        renderMap:()=>renderCombatMapPanel({state,phase:'shooting',mapView,perspectivePlayerId:mapPerspective,selectedUnitId:activeUnitId,mapExtra:identity}),
        renderScreen:renderTabletop});
    } else {
      container.innerHTML = renderClassicShooting({ state, model, phaseNotice, attackError, actionOnly, pendingUnitId, choiceUnitId, choiceUnit, shootChosen, actionPickerOpen, hasMissionAction, alternateDisabled, canChangeChoice, choiceLockedNotice, unavailableNotice, renderMissionActionChoices, selectedAttackerId, selectedWeaponId, selectedTargetId, weapons, targets, precisionOptions, precisionAllocationId, actualDamage, gameData, perspectivePlayerId });
    }

    restoreView();
    bindCtanPowerControls(container,session,message=>{attackError=message;render();});
    if(layoutMode==='tabletop' && !incomingAttackMode) bindShootingFullAttack(container,forecastState,{attackerId,targetId:selectedTargetId,weapon:selectedWeapon,comparison});
    bindCommandRerollControls(container,session,message=>{attackError=message;render();});
    if(layoutMode==='tabletop')bindLiveDefenseControls(container,session,{phase:'shooting',attackerId:selectedAttackerId,targetId:selectedTargetId,viewingPlayerId},message=>{attackError=message;render();});
    const renderedActiveUnitId = selectedAttackerId ?? pendingUnitId ?? null;
    if (renderedActiveUnitId !== lastRenderedActiveUnitId) {
      const controls = container.querySelector?.('.shoot-tabletop__control-scroll');
      if (controls) controls.scrollTop = 0;
      const panel = container.querySelector?.('.shoot-tabletop__control-panel');
      if (panel) panel.scrollTop = 0;
      lastRenderedActiveUnitId = renderedActiveUnitId;
    }
    container.querySelectorAll("[data-shoot-unit]").forEach((button) => button.addEventListener("click", () => {
      pendingUnitId = button.getAttribute("data-shoot-unit");
      unitSelection?.select(session.getState(), pendingUnitId);
      selectedAttackerId = null;
      selectedWeaponId = null;
      selectedTargetId = null;
      precisionAllocationId = null;
      actionPickerOpen = false;
      render();
    }));

    if (layoutMode === "tabletop") {
      const selectMapUnit = (unitId) => {
        if (!unitId || state.phase !== "shooting") return;
        endReview = false;
        if (targets.some((target) => target.unitId === unitId)) {
          if (selectedTargetId === unitId) return;
          rejectedShot=null;
          selectedTargetId = unitId;
          precisionAllocationId = null;
          actualDamage = "0";
          attackError = "";
          render();
          return;
        }
        const rejected=unavailableTargets.find(target=>target.unitId===unitId);
        if (rejected) {
          selectedTargetId=null; precisionAllocationId=null; actualDamage="0";
          attackError="";
          rejectedShot={attackerId,weaponId:selectedWeaponId,targetId:unitId};
          render();
          return;
        }
        if (unitId === pendingUnitId || unitId === selectedAttackerId) return;
        if (readyUnits.some((unit) => unit.unitId === unitId)) {
          unitSelection?.select(state, unitId);
          pendingUnitId = unitId;
          selectedAttackerId = null;
          selectedWeaponId = null;
          selectedTargetId = null;
          precisionAllocationId = null;
          actualDamage = "0";
          attackError = "";
          actionPickerOpen = false;
          render();
          return;
        }
        if (openUnits.some(activation => activation.unitId === unitId)) {
          unitSelection?.select(state, unitId);
          selectedAttackerId = unitId;
          pendingUnitId = null;
          const availableWeapons = getShootingWeaponOptions(state, { attackerId: unitId, gameData });
          selectedWeaponId = availableWeapons.length === 1 ? availableWeapons[0].id : null;
          selectedTargetId = null;
          precisionAllocationId = null;
          actualDamage = "0";
          attackError = "";
          actionPickerOpen = false;
          render();
        }
      };
      if(!mapReused) mapView.bind(container, undefined, undefined, session);
      bindPhaseArmySelection(container, selectMapUnit);
      bindCustodesKatahActions(container, session, message => { attackError = message; }, render);
      container.querySelector('[data-change-shooter]')?.addEventListener('click',()=>{
        pendingUnitId=null; selectedAttackerId=null; selectedWeaponId=null; selectedTargetId=null;
        precisionAllocationId=null; actualDamage="0"; actionPickerOpen=false;
        attackError="Choose another shooter on the map or in Units. Any previous open activation remains available.";
        render();
      });
      container.querySelector('[data-shoot-dismiss-rejection]')?.addEventListener('click',()=>{rejectedShot=null;render();});
      container.querySelectorAll('[data-shoot-unavailable-choice]').forEach(button=>button.addEventListener('click',()=>selectMapUnit(button.getAttribute('data-shoot-unavailable-choice'))));
      container.querySelectorAll("[data-shoot-target-choice]").forEach(button => button.addEventListener("click", () => {
        selectMapUnit(button.getAttribute("data-shoot-target-choice"));
      }));
      container.querySelector("[data-shoot-target-clear]")?.addEventListener("click", () => {
        selectedTargetId = null;
        precisionAllocationId = null;
        actualDamage = "0";
        attackError = "";
        render();
      });

      container.querySelectorAll('[data-shoot-cover]').forEach(button=>button.addEventListener('click',()=>{
        if (state.phase!=='shooting'||!attackerId||!selectedTargetId) return;
        const value=button.getAttribute('data-shoot-cover')==='true';
        const key=coverKey(attackerId,selectedTargetId);
        if (coverSelections.get(key)===value) return;
        coverSelections=new Map(coverSelections).set(key,value);
        render();
      }));
      mapMarkers.update(container,{selectUnit:selectMapUnit,targets,selectableIds,selectedTargetId,activeUnitId:renderedActiveUnitId});
      container.querySelectorAll?.("[data-advisor-target]").forEach((button) => button.addEventListener?.("click", () => {
        selectMapUnit(button.getAttribute?.("data-advisor-target"));
      }));
      container.querySelector?.("[data-finish-unit]")?.addEventListener?.("click", () => renderCoordinator.batch(() => {
        try {
          finishCombatUnit(session, selectedAttackerId);
          if (selectedAttackerId) {
            try {
              const note = comparison?.cards?.[0]?.summary ?? null;
              session.dispatch({ type: COMMAND_TYPES.RECORD_DECISION_SNAPSHOT, payload: {
                unitId: selectedAttackerId, actionType: "shoot",
                targetId: selectedTargetId, weaponName: selectedWeapon?.name ?? null,
                advisorNote: note
              } });
            } catch {}
          }
        }
        catch (cause) { attackError = cause?.message ?? String(cause); render(); return; }
        selectedAttackerId = null;
        selectedWeaponId = null;
        selectedTargetId = null;
        precisionAllocationId = null;
        actualDamage = "0";
        attackError = "";
        actionPickerOpen = false;
        render();
      }));
    }

    container.querySelector?.("[data-choice-action-toggle]")?.addEventListener?.("click", () => {
      if (!canChangeChoice) return;
      actionPickerOpen = !actionPickerOpen;
      attackError = "";
      render();
    });

    container.querySelector("[data-choice-shoot]")?.addEventListener("click", () => {
      if (shootChosen) { actionPickerOpen=false; render(); return; }
      if (!pendingUnitId) return;
      renderCoordinator.batch(() => beginShoot(pendingUnitId));
    });

    container.querySelector("[data-choice-not-shoot]")?.addEventListener("click", () => renderCoordinator.batch(() => {
      if (!canChangeChoice) return;
      if (!tryActivate({ unitId: choiceUnitId, actionType: "not_shoot" })) return;
      selectedAttackerId = null;
      selectedWeaponId = null;
      selectedTargetId = null;
      precisionAllocationId = null;
      attackError = "";
      actionPickerOpen = false;
      clearPending();
      render();
    }));

    if (actionPickerOpen) {
      container.querySelectorAll('[data-manual-secondary-action]').forEach(button => button.addEventListener('click', () => renderCoordinator.batch(() => {
        if (!canChangeChoice || !tryActivate({unitId:choiceUnitId,actionType:"mission_action",actionId:button.getAttribute('data-manual-secondary-action')})) return;
        selectedAttackerId=null; selectedWeaponId=null; selectedTargetId=null; precisionAllocationId=null;
        attackError=""; actionPickerOpen=false; clearPending(); render();
      })));
      if (hasPrimaryMissionAction) missionActionPicker.bind(container, payload => renderCoordinator.batch(() => {
        if (!canChangeChoice || !tryActivate({unitId:choiceUnitId,actionType:"mission_action",...payload})) return;
        actionPickerOpen=false; clearPending(); render();
      }), render);
    }

    container.querySelector("[data-choice-cancel]")?.addEventListener("click", () => {
      actionPickerOpen = false;
      clearPending();
      render();
    });

    function deferRenderAfterSelectDismissal(select) {
      select?.blur?.();
      const nextFrame = globalThis.requestAnimationFrame ?? (callback => globalThis.setTimeout(callback, 0));
      nextFrame(() => nextFrame(render));
    }

    // Native select popovers could reopen after a redraw on iPad Safari.
    // Use the same one-tap weapon tiles as Fight; preview remains side-effect-free.
    container.querySelectorAll("[data-shoot-weapon-choice]").forEach(button => button.addEventListener("click", () => {
      const choice = button.getAttribute("data-shoot-weapon-choice");
      if (!weapons.some(weapon => weapon.id === choice)) return;
      selectedWeaponId = choice;
      repeatShotApprovalKey = null;
      precisionAllocationId = null;
      actualDamage = "0";
      attackError = "";
      render();
    }));
    container.querySelectorAll("[data-target]").forEach(select => select.addEventListener("change", event => {
      const select = event.currentTarget ?? event.target;
      selectedTargetId = select.value || null;
      repeatShotApprovalKey = null;
      precisionAllocationId = null;
      actualDamage = "0";
      attackError = "";
      deferRenderAfterSelectDismissal(select);
    }));
    container.querySelectorAll("[data-shoot-precision]").forEach(select => select.addEventListener("change", event => {
      const select = event.currentTarget ?? event.target;
      precisionAllocationId = select.value || null;
      actualDamage = "0";
      attackError = "";
      deferRenderAfterSelectDismissal(select);
    }));
    container.querySelector("[data-shoot-damage-minus]")?.addEventListener("click", () => {
      actualDamage = String(Math.max(0, Number(actualDamage) - 1));
      const value = container.querySelector("[data-shoot-damage-value]");
      if (value) value.textContent = actualDamage;
    });
    container.querySelector("[data-shoot-damage-plus]")?.addEventListener("click", () => {
      actualDamage = String(Number(actualDamage) + 1);
      const value = container.querySelector("[data-shoot-damage-value]");
      if (value) value.textContent = actualDamage;
    });
    container.querySelector('[data-firing-deck-resolve]')?.addEventListener('click',event=>{
      const root=event.target.closest('[data-firing-deck-hazard-root]');
      try { session.dispatch(firingDeckHazardCommand(root)); } catch(error) { const msg=root.querySelector('[data-firing-deck-error]');if(msg)msg.textContent=error?.message??String(error); }
    });
    container.querySelector('[data-shoot-repeat-confirm]')?.addEventListener('click', () => {
      repeatShotApprovalKey = repeatContextKey;
      attackError = '';
      render();
    });
    const recordDamage = (forceCombined=false) => renderCoordinator.batch(() => {
      const weaponId = selectedWeaponId;
      const targetId = container.querySelector("[data-target]")?.value || selectedTargetId;
      const weapon = weapons.find((item) => item.id === weaponId);
      const combined = layoutMode === "tabletop" && (forceCombined || !weaponId);
      if (!selectedAttackerId || (!combined && !weapon) || !targetId || (combined && (precisionAllocationId || weapon?.firingDeck))) {
        attackError = "Select a shooter, ranged weapon, and target before recording the attack.";
        render();
        return;
      }
      const damage = Number(actualDamage);
      if (!Number.isInteger(damage) || damage < 0) {
        attackError = "Actual damage must be zero or a positive whole number.";
        render();
        return;
      }
      const liveState = session.getState();
      const liveAttacks = getShootingViewModel(liveState, { perspectivePlayerId }).attacks;
      if (!combined && sameTargetWeaponRecorded(liveAttacks, selectedAttackerId, weaponId, targetId) &&
          repeatShotApprovalKey !== repeatWeaponContextKey(liveState, liveAttacks, selectedAttackerId, weaponId, targetId)) {
        attackError = 'This weapon was already recorded against this target. Confirm an additional model or split allocation first.';
        render();
        return;
      }
      try {
        resolveShootingAttack(session, { attackerId: selectedAttackerId, targetId, allocationTargetId: precisionAllocationId, weapon:combined?undefined:weapon, combinedResult:combined, actualDamage: damage, targetCover:layoutMode==='tabletop'&&!combined?(coverSelections.get(coverKey(selectedAttackerId,targetId))??true):undefined, targetCoverAssumed:layoutMode==='tabletop'&&!combined&&!coverSelections.has(coverKey(selectedAttackerId,targetId)), firingDeckSelectionConfirmed:!combined&&container.querySelector('[data-firing-deck-selection-confirmed]')?.checked===true });
        selectedWeaponId = combined ? null : weaponId;
        repeatShotApprovalKey = null;
        if (layoutMode !== "tabletop" || combined) selectedTargetId = null;
        precisionAllocationId = null;
        actualDamage = "0";
        attackError = "";
      } catch (error) {
        attackError = error?.message ?? String(error);
      }
      render();
    });
    container.querySelector("[data-attack]")?.addEventListener("click", () => recordDamage());
    container.querySelector("[data-shoot-record-total]")?.addEventListener("click", () => recordDamage(true));
    container.querySelector("[data-skip-shooting]")?.addEventListener("click", () => {
      try { skipRemainingShootingUnits(session); }
      catch (error) { attackError = error?.message ?? String(error); render(); }
    });
    container.querySelector("[data-review-end-shooting]")?.addEventListener("click", () => {
      endReview = true;
      render();
      container.querySelector("[data-cancel-end-shooting]")?.focus?.();
    });
    container.querySelector("[data-cancel-end-shooting]")?.addEventListener("click", () => {
      endReview = false;
      render();
      container.querySelector("[data-review-end-shooting]")?.focus?.();
    });
    container.querySelector("[data-confirm-end-shooting]")?.addEventListener("click", () => {
      try { finishShootingWithUnloggedResults(session); }
      catch (error) { attackError = error?.message ?? String(error); render(); }
    });
    container.querySelector("[data-complete]")?.addEventListener("click", () => {
      try { finishShootingPhase(session); }
      catch (error) { attackError = error?.message ?? String(error); render(); }
    });

    referenceOverlay.bind({ enabled: layoutMode === 'tabletop' && state.phase === 'shooting' && Boolean(attackerId) });
    return model;
  }

  const unbindMapCorrection = layoutMode === "tabletop"
    ? bindLiveMapPositionCorrection(container, session, { phase:"shooting", onError:message => { attackError = message; render(); } })
    : () => {};
  const unsubscribe = session.subscribe(render);
  render();
  return {
    getState: () => session.getState(),
    render,
    destroy: () => { renderCoordinator.destroy(); referenceOverlay.destroy(); unsubscribe(); unbindMapCorrection(); container.replaceChildren(); }
  };
}
