import { renderUnitRulesReminders, renderStratagemOpportunityReminders, renderMomentShacklePhasePrompt } from './rules-reminder-panel.js';
import { renderPhaseArmyRoster, bindPhaseArmySelection } from './phase-army-roster.js';
import { renderLiveTacticalPanel, bindLiveTacticalPanel } from './live-tactical-panel.js';
import { selectUnitForSecondary } from '../rules/secondary-selection.js';
import { createLiveMapView } from './live-map-view.js';
import { renderEarlyTurnPlanPanel, renderEarlyTurnPlanLimitations } from './early-turn-plan-panel.js';
import { renderMovementEstimateLimitations } from './movement-advisor.js';
import { renderAdaptiveExecutionPanel } from './adaptive-execution-panel.js';
import { getSelectedUnitActiveStatuses } from '../rules/unit-active-statuses.js';
import { getCombatFormationRoot, getCombatFormationRootId, getCombatFormationMembers } from '../rules/battle-unit-reference.js';
import { unitDisplayLabels, unitDisplayName } from './map-unit-labels.js';
export { getSelectedUnitActiveStatuses } from '../rules/unit-active-statuses.js';

export const escapeHtml = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#039;');

export function renderSelectedUnitActiveStatus(state, selectedUnitId) {
  const unit = (state?.units ?? []).find(item => item.id === selectedUnitId);
  const statuses = getSelectedUnitActiveStatuses(state, selectedUnitId);
  if (!unit || statuses.length === 0) return '';
  return `<section class="combat-workspace__active-status" data-selected-unit-active-status aria-label="Active status for ${escapeHtml(unitDisplayName(state,unit))}">
    <strong>Active Status</strong>
    <ul>${statuses.map(status => `<li><span class="combat-workspace__status-icon" aria-hidden="true">${escapeHtml(status.icon)}</span><span>${escapeHtml(status.label)}</span></li>`).join('')}</ul>
  </section>`;
}

function formationAwareMapHtml(state, phase, mapHtml) {
  if (phase !== 'shooting') return mapHtml;
  let html = mapHtml;
  for (const unit of state?.units ?? []) {
    const root = getCombatFormationRoot(state, unit);
    if (!root?.id || root.id === unit?.id) continue;
    const memberId = escapeHtml(unit.id);
    const rootId = escapeHtml(root.id);
    html = html.replaceAll(
      `data-map-unit-id="${memberId}"`,
      `data-map-unit-id="${rootId}" data-map-member-id="${memberId}"`
    );
  }
  return html;
}

export function renderSelectedUnitIdentity(state, selectedUnitId) {
  const unit = (state?.units ?? []).find(item => item.id === selectedUnitId);
  const label = unit ? unitDisplayLabels(state.units ?? [], state).get(unit.id) ?? unit.name ?? unit.id : 'Choose a unit';
  const attached = unit ? getCombatFormationMembers(state, unit).filter(member => member.id !== unit.id) : [];
  return `<div class="combat-workspace__unit-identity" aria-live="polite"><small>Selected unit</small><strong>${escapeHtml(label)}</strong>${attached.length ? `<span>With ${attached.map(member => escapeHtml(unitDisplayName(state,member))).join(', ')}</span>` : ''}</div>`;
}

// Tabletop mode keeps the battlefield as the dominant surface. Phase-specific
// guidance belongs in the context panel instead of consuming map height.
export function renderCombatMapPanel({ state, phase, perspectivePlayerId, selectedUnitId, interactivePlayerId = null, mapView = createLiveMapView(), mapExtra = '' }) {
  const styles = new URL('./styles/combat-workspace.css?v=incoming-outlook-1', import.meta.url).href;
  const mapKeyStyles = new URL('./styles/live-map-key.css?v=attack-identity-toolbar-dec16', import.meta.url).href;
  const selectedUnit = (state?.units ?? []).find(unit => unit.id === selectedUnitId) ?? null;
  const selectedName = selectedUnit ? unitDisplayLabels(state.units ?? [], state).get(selectedUnit.id) ?? selectedUnit.name ?? selectedUnit.id : '';
  const selectedUnitBanner = selectedUnit
    ? `<p class="combat-workspace__selected-unit" aria-live="polite"><strong>Selected unit</strong><span>${escapeHtml(selectedName)}</span></p>`
    : '';
  let mapHtml = formationAwareMapHtml(state, phase, mapView.render(state, {
    mode: 'live', perspectivePlayerId, interactivePlayerId, selectedUnitId, showZoomControls: false,
    showMapPlanner: phase === 'movement', showMapKey: true
  }));
  // Attack identity belongs in the existing toolbar, never over the board.
  // Custom map renderers without a toolbar still place it above the map.
  const attackIdentity = ['shooting','fight'].includes(phase);
  const toolbar = '<nav class="live-map__tools" aria-label="Live battlefield display controls">';
  if (attackIdentity && mapExtra && mapHtml.includes(toolbar)) {
    mapHtml = mapHtml.replace(toolbar, () => toolbar + mapExtra);
    mapExtra = '';
  }
  return `<link rel="stylesheet" href="${escapeHtml(styles)}"><link rel="stylesheet" href="${escapeHtml(mapKeyStyles)}"><section class="combat-workspace__map" data-tabletop-map-phase="${escapeHtml(phase)}">
      ${selectedUnitBanner}
      ${attackIdentity ? mapExtra : ''}
      ${mapHtml}
      ${attackIdentity ? '' : mapExtra}
    </section>`;
}

// Each phase owns its selection and command handling. Use the shared reference
// roster unless the phase supplies its own selection rail.
export function renderCombatWorkspace({ state, phase, perspectivePlayerId, selectedUnitId, mapSelectedUnitId = selectedUnitId, selectableIds = [], targetIds = [], interactivePlayerId = null, controls, topControls = '', leadControls = '', footer = '', mapExtra = '', leftRail = '', afterRuleReminders = '', reminderUnitId = selectedUnitId, adaptiveContext = {}, rosterSections = [], mapView = createLiveMapView(), showIdentity = true, mapMarkup = null, showAdaptiveExecution = true }) {
  const useTacticalPanel = ['movement', 'shooting', 'charge', 'fight'].includes(phase);
  const rosterRail = leftRail || renderPhaseArmyRoster(state, perspectivePlayerId, {
    selectedUnitId:mapSelectedUnitId, selectableIds: state.phase === phase ? selectableIds : [], targetIds,
    sections: rosterSections, enableAdjust: state.phase === phase
  });
  leftRail = rosterRail + (useTacticalPanel && !leftRail
    ? renderLiveTacticalPanel(state, { playerId: perspectivePlayerId, selectedUnitId })
    : '');
  const adaptiveExecution = showAdaptiveExecution && state.phase === phase ? renderAdaptiveExecutionPanel(state, {selectedUnitId, playerId:perspectivePlayerId, ...adaptiveContext}) : '';
  const momentShackle = state.phase === phase ? renderMomentShacklePhasePrompt(state,{perspectivePlayerId}) : '';
  const momentNotice = phase==='fight' && momentShackle.includes('data-record-rule-use')
    ? '<p class="combat-workspace__phase-notice"><a href="#fight-moment-shackle">Moment Shackle · start of phase decision ↓</a></p>' : '';
  const hasLeftRail = Boolean(String(leftRail ?? '').trim());
  return `<main class="combat-workspace${hasLeftRail ? ' has-left-rail' : ''}" data-combat-phase="${phase}">
    ${hasLeftRail ? `<aside class="combat-workspace__rail"${phase === 'movement' ? ' id="movement-units"' : ['shooting','charge','fight'].includes(phase) ? ' id="live-units"' : ''} aria-label="${phase.charAt(0).toUpperCase() + phase.slice(1)} unit list">${leftRail}</aside>` : ''}
    ${mapMarkup ?? renderCombatMapPanel({ state, phase, perspectivePlayerId, selectedUnitId:mapSelectedUnitId, interactivePlayerId, mapView, mapExtra })}
    <section class="combat-workspace__panel" aria-label="${phase.charAt(0).toUpperCase() + phase.slice(1)} controls and Tactical Advisor">
      ${showIdentity ? renderSelectedUnitIdentity(state, selectedUnitId) : ''}
      ${topControls ? `<div class="combat-workspace__top-controls">${topControls}${phase === 'fight' ? renderSelectedUnitActiveStatus(state, selectedUnitId) : ''}</div>` : ''}
      <div class="combat-workspace__scroll">${phase==='fight' ? momentNotice : momentShackle}${leadControls}${state.phase === phase ? renderStratagemOpportunityReminders(state, {perspectivePlayerId, selectedUnitId:reminderUnitId, livePanel:true}) : ''}${phase === 'fight' && topControls ? '' : renderSelectedUnitActiveStatus(state, selectedUnitId)}${state.phase === phase ? renderEarlyTurnPlanPanel(state, {selectedUnitId, playerId:perspectivePlayerId, includeLimitations:phase !== 'movement'}) : ''}${phase !== 'fight' ? adaptiveExecution : ''}${controls}${phase === 'fight' ? adaptiveExecution : ''}${phase==='fight' && momentShackle ? `<div id="fight-moment-shackle">${momentShackle}</div>` : ''}${state.phase === phase ? renderUnitRulesReminders(state, {perspectivePlayerId, selectedUnitId:reminderUnitId, includeStratagems:false, livePanel:true, suppressFightKatah:phase==='fight'}) : ''}${afterRuleReminders}${phase === 'movement' && state.phase === phase ? renderMovementEstimateLimitations(state, perspectivePlayerId, renderEarlyTurnPlanLimitations(state,{selectedUnitId,playerId:perspectivePlayerId})) : ''}</div>${footer ? `<footer>${footer}</footer>` : ''}
    </section></main>`;
}

export function bindCombatMap(container, { state, selectedUnitId, targetIds = [], selectableIds = [], onSelect, onRosterSelect = onSelect, markerController = null }) {
  bindPhaseArmySelection(container, onRosterSelect);
  bindLiveTacticalPanel(container, {
    onSelectUnit: onSelect,
    onSelectSecondary: (defId) => {
      const unitId = selectUnitForSecondary?.(state, { playerId: state.activePlayer, definitionId: defId });
      if (unitId) onSelect?.(unitId);
    }
  });
  if(markerController){
    markerController.update(container,{state,selectedUnitId,targetIds,selectableIds,onSelect});
    return;
  }
  const targets = new Set(targetIds), selectable = new Set(selectableIds);
  container.querySelectorAll?.('[data-map-unit-id]').forEach(marker => {
    const markerId = marker.getAttribute('data-map-unit-id');
    const id = getCombatFormationRootId(state, markerId);
    const selected = id === selectedUnitId || targets.has(id);
    if (targets.has(id)) marker.classList?.add?.('is-targeted');
    if (selectable.has(id)) marker.setAttribute?.('data-phase-map-select', 'true');
    marker.setAttribute?.('role', 'button');
    marker.setAttribute?.('tabindex', '0');
    marker.setAttribute?.('aria-pressed', String(selected));
    marker.setAttribute?.('aria-label', (marker.getAttribute('title') ?? id) + (targets.has(id) ? ' · selected target' : selectable.has(id) ? ' · available' : ''));
    const select = () => onSelect(id);
    marker.addEventListener('click', select);
    marker.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault?.(); select(); }
    });
  });
}
