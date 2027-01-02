import { renderEmbarkationControls } from './embarkation-controls.js';
import { renderThreatList } from './movement-threats.js';
import { getDisembarkMode, getRecordedDisembarkMode, isDisembarkMovementRestricted } from '../rules/disembark-modes.js';
import { renderCombatDisembarkPanel, emergencyDisembarkControlCommand } from './emergency-disembark-panel.js';
import { renderCommandRerollControl, commandRerollControlCommand, bindCommandRerollControls } from './command-reroll-controls.js';
import { renderMovementReserveDock, tappedMapPosition } from './map-reserve-tray.js';
import { getPendingVenatariIngress } from '../rules/venatari-abilities.js';
import { attachmentParent } from '../rules/event-preparation.js';
import { getCombatFormationRootId } from '../rules/battle-unit-reference.js';
import { createLiveMapView } from './live-map-view.js';
import { MAP_PLANNING_BUTTON, openMapPlanning } from './map-planning.js';
import { renderCombatWorkspace } from './combat-workspace.js';
import { renderOpponentScoringWatch } from './opponent-scoring-watch.js';
import { captureViewContinuity } from './view-continuity.js';
import { renderMovementAdvisor } from './movement-advisor.js';
import { renderMovementRosterRail, renderMovementSelectedUnitCard } from './movement-dashboard-view.js';
import { renderSmokeAndMirrorsRemovalControls } from './smoke-and-mirrors-removal-controls.js';
import { renderTectonicReverberationsControls, renderNecronPinnedReminder, readTectonicReverberations } from './necron-geomancer-controls.js';
import { canUseTransdimensionalDisplacement } from '../rules/necron-transdimensional-displacement.js';
import { getEternityGateWindow, isEternityGateMovementRestricted } from '../rules/necron-eternity-gate.js';
import { renderEternityGateControls, readEternityGateSelection } from './necron-eternity-gate-controls.js';
import { getObeliskNodeControlSources } from '../rules/necron-obelisk-node.js';
import { getRequiredTunnellingHorrorsIngress } from '../rules/necron-tunnelling-horrors.js';
import { renderTunnellingIngressReminder } from './necron-tunnelling-horrors-controls.js';
import { getCustodesKatahDefinition, getCustodesKatahState } from '../rules/custodes-tactical-advisor.js';
import { COMMAND_TYPES } from "../commands/game-commands.js";
import { isUnitBattleShocked } from '../rules/unit-status-summary.js';
import { renderBattlefieldMap } from "./battlefield-map.js";
import { renderOverwatchInterrupt, stepOverwatchDamage, overwatchInterruptCommand, applyOverwatchMapPick, isOverwatchMapPicking, refreshOverwatchWeaponReference } from './overwatch-interrupt-controls.js';
import { getOverwatchOffer } from '../rules/overwatch-interrupt.js';

function escapeHtml(value) {
  return String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;");
}

function modelsFor(unit) {
  return Array.isArray(unit.models) && unit.models.length
    ? unit.models
    : unit.position ? [{ id: unit.id, position: unit.position }] : [];
}

function movesAtCurrentPositions(unit) {
  return modelsFor(unit).map((model) => ({
    modelId: model.id,
    position: { ...model.position }
  }));
}

function ownerLabel(unit, state, perspectivePlayerId) {
  if (perspectivePlayerId) return unit.ownerId === perspectivePlayerId ? "You" : "Opponent";
  return state.players.find((player) => player.id === unit.ownerId)?.name ?? unit.ownerId ?? "Unknown";
}

const MOVEMENT_LABELS = {
  "unit.normal_move_resolved": "Normal Move recorded",
  "unit.fell_back": "Fall Back recorded",
  "unit.advanced": "Advance recorded",
  "unit.stationary_recorded": "Did Not Move"
};

function movementActionLabel(action, refinement = null) {
  if (!action) return "Select movement";
  if (action.type === 'necrons.eternity_gate_recorded') return 'Eternity Gate ingress recorded';
  if (action.payload?.transdimensionalDisplacement) return 'Transdimensional Advance recorded';
  if (refinement?.movementType === 'advance') {
    const roll = Number(refinement.advanceRoll);
    return Number.isInteger(roll) ? `Advance recorded · +${roll}\"` : "Advance recorded";
  }
  if (refinement?.movementType === 'fall_back') return "Fall Back recorded";
  if (refinement?.movementType === 'special') return "Special movement recorded";
  const base = MOVEMENT_LABELS[action.type] ?? "Movement recorded";
  const roll = Number(action.payload?.advanceRoll);
  if (action.type === "unit.advanced" && Number.isInteger(roll) && roll >= 1 && roll <= 6) {
    return `${base} · +${roll}\"`;
  }
  return base;
}

function movementRefinement(state, unitId) {
  const history = Array.isArray(state?.history) ? state.history : [];
  for (let index = history.length - 1; index >= 0; index -= 1) {
    const event = history[index];
    if (event?.payload?.movementRefinement !== true || event.payload?.unitId !== unitId) continue;
    if (event.payload?.turn !== state.turn || event.payload?.round !== state.battle?.round) continue;
    return {
      movementType: event.payload?.movementType ?? null,
      advanceRoll: Number.isInteger(event.payload?.advanceRoll) ? event.payload.advanceRoll : null
    };
  }
  return null;
}

function renderCalistus(state, unit, action) {
  if (!unit) return "";
  const katah = getCustodesKatahState(state, { playerId: unit.ownerId, unitId: unit.id });
  if (!katah.eligible) return "";
  const definition = getCustodesKatahDefinition("Calistus");
  const active = !katah.readied && katah.lastKatah === "Calistus";
  if (!active && (!katah.readied || action)) return "";
  const border = active ? '#d9b65b' : '#76b979';
  const status = active ? 'ACTIVE' : 'READIED';
  const statusColor = active ? '#f2ce69' : '#9edb9f';
  return `<section class="move-katah" data-move-katah="Calistus" style="border:1px solid ${border};border-radius:9px;padding:10px;margin:0 0 10px;background:#202d26">
    <div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><strong>CALISTUS</strong><span style="color:${statusColor};font-weight:800;font-size:12px">${status}</span></div>
    <small style="display:block;margin:5px 0;color:#bdc9c8">Movement Phase · ${escapeHtml(definition?.effect ?? 'Move through models during a Normal Move, Advance or Fall Back move.')}</small>
    ${active ? '' : '<button type="button" data-move-katah-calistus>Use Calistus for this unit</button>'}
  </section>`;
}

export function createMovementScreen(container, { session, perspectivePlayerId = null, layoutMode = "tabletop", unitSelection = null } = {}) {
  if (!container || typeof container.replaceChildren !== "function") throw new TypeError("A browser container element is required.");
  if (!session || typeof session.getState !== "function" || typeof session.subscribe !== "function" || typeof session.dispatch !== "function") {
    throw new TypeError("A dispatchable game session is required.");
  }

  const mapView = createLiveMapView();
  let selectedUnitId = unitSelection?.get(session.getState()) ?? null;
  let errorMessage = "";
  let advanceRoll = null;
  let livePointerDrag = null;
  const rosterSideForUnit = (state, unitId) => {
    const localId = perspectivePlayerId ?? state.players?.[0]?.id ?? state.activePlayer;
    const unit = state.units?.find(item => item.id === unitId);
    return unit && localId && unit.ownerId !== localId ? 'opponent' : 'mine';
  };
  let rosterView = rosterSideForUnit(session.getState(), selectedUnitId);
  let overwatchReviewKey = null;
  let pendingEternityGate = null;

  function movementAction(state, unitId) {
    const history = Array.isArray(state?.history) ? state.history : [];
    for (let index = history.length - 1; index >= 0; index -= 1) {
      const event = history[index];
      if (event?.payload?.movementRefinement === true) continue;
      if (["unit.normal_move_resolved", "unit.fell_back", "unit.advanced", "unit.stationary_recorded", "necrons.eternity_gate_recorded"].includes(event.type) &&
        event.payload?.unitId === unitId && event.payload?.turn === state.turn) return event;
    }
    return null;
  }

  function selectUnit(unitId) {
    if (unitId !== selectedUnitId) advanceRoll = null;
    if (pendingEternityGate && pendingEternityGate.unitId !== unitId) pendingEternityGate = null;
    selectedUnitId = unitId;
    unitSelection?.select(session.getState(), unitId);
    rosterView = rosterSideForUnit(session.getState(), unitId);
    errorMessage = "";
  }

  let inspectedEnemy = null;
  function render() {
    const previousList = container.querySelector?.(".movement-threats[open] [data-threat-list]");
    const restoreView = captureViewContinuity(container);
    const state = session.getState();
    const playerId = state.activePlayer ?? state.battle?.activePlayerId;
    const eligible = state.units.filter((unit) => unit.ownerId === playerId && unit.status === "deployed");
    const pendingIngressIds = new Set(getPendingVenatariIngress(state).map(unit => unit.id));
    const selectable=state.units.filter(unit=>(unit.ownerId===playerId || pendingIngressIds.has(unit.id)) && ['deployed','reserves','embarked'].includes(unit.status) && !attachmentParent(state,unit));
    if (!selectable.some((unit) => unit.id === selectedUnitId)) {
      selectedUnitId = eligible[0]?.id ?? selectable[0]?.id ?? null;
      advanceRoll = null;
      rosterView = rosterSideForUnit(state, selectedUnitId);
    }
    const selected = eligible.find((unit) => unit.id === selectedUnitId) ?? null;
    const selectedAny = selectable.find((unit) => unit.id === selectedUnitId) ?? null;

    const unitCards = eligible.length ? eligible.map((unit) => {
      const action = movementAction(state, unit.id);
      const refinement = movementRefinement(state, unit.id);
      return `<button type="button" class="move-unit${unit.id === selectedUnitId ? " is-selected" : ""}" data-move-unit="${escapeHtml(unit.id)}">
        <strong>${escapeHtml(unit.name)}</strong>
        <span>${escapeHtml(ownerLabel(unit, state, perspectivePlayerId))}</span>
        <small>${escapeHtml(movementActionLabel(action, refinement))}</small>
      </button>`;
    }).join("") : "<p>No deployed units are available to move.</p>";

    let editor = "<p>Select a deployed unit to record its movement choice.</p>";
    if (selected) {
      const action = movementAction(state, selected.id);
      const refinement = movementRefinement(state, selected.id);
      const advanceReady = Number.isInteger(advanceRoll) && advanceRoll >= 1 && advanceRoll <= 6;
      const advanceRollButtons = [1,2,3,4,5,6].map((value) => `<button type="button" data-advance-roll="${value}" aria-pressed="${value === advanceRoll}" class="${value === advanceRoll ? "is-selected" : ""}"${value === advanceRoll ? ' style="background:#c4e99b;color:#17212b;border-color:#c4e99b;font-weight:800"' : ""}>${value}</button>`).join("");
      const canRefine = action && action.type !== 'unit.stationary_recorded';
      const canRefineMovement = canRefine && !action.payload?.transdimensionalDisplacement && action.type !== 'necrons.eternity_gate_recorded';
      const markerRemovalControls = renderSmokeAndMirrorsRemovalControls(state, {
        playerId,
        unitId: selected.id,
        perspectivePlayerId: perspectivePlayerId ?? state.players?.[0]?.id ?? playerId,
        movementCompleted: Boolean(canRefineMovement)
      });
      const refinementControls = canRefineMovement ? `<details class="move-refine"><summary>Refine move type</summary>
        <div class="move-actions">
          <div class="advance-choice">
            <span>Advance roll: <strong data-advance-roll-value>${advanceReady ? advanceRoll : "—"}</strong></span>
            <div class="advance-roll-buttons">${advanceRollButtons}</div>
            ${state.phase==='movement' && advanceReady ? renderCommandRerollControl(state,{unitId:selected.id,rollTypes:['advance']}) : ''}
            <button type="button" data-refine-advance${advanceReady ? "" : " disabled"}>${advanceReady ? `Mark Advance +${advanceRoll}\"` : "Select Advance roll"}</button>
          </div>
          <button type="button" data-refine-fallback>Mark Fall Back</button>
          <button type="button" data-refine-special>Special movement</button>
        </div>
      </details>` : '';
      editor = `<div class="move-editor">
        <h2>${escapeHtml(selected.name)}</h2>
        ${renderNecronPinnedReminder(state, selected)}
        ${action
          ? `<p class="move-editor__status"><strong>✓ ${escapeHtml(movementActionLabel(action, refinement))}</strong></p>
             ${markerRemovalControls}
             ${refinementControls}`
          : `<div class="move-actions move-actions--choices">
              <button type="button" data-move-save>Normal Move</button>
              <button type="button" data-move-stationary>Did Not Move</button>
              <div class="advance-choice">
                <span>Advance roll: <strong data-advance-roll-value>${advanceReady ? advanceRoll : "—"}</strong></span>
                <div class="advance-roll-buttons">${advanceRollButtons}</div>
            ${state.phase==='movement' && advanceReady ? renderCommandRerollControl(state,{unitId:selected.id,rollTypes:['advance']}) : ''}
                <button type="button" data-move-advance${advanceReady ? "" : " disabled"}>${advanceReady ? `Advance +${advanceRoll}"` : "Select Advance roll"}</button>
              </div>
              ${state.phase==='movement' ? renderCommandRerollControl(state,{unitId:selected.id,rollTypes:['hazard'],label:'Desperate Escape · before moving',hazardContext:'desperate-escape'}) : ''}
            </div>${canUseTransdimensionalDisplacement(state, selected) ? `<div class="move-actions"><strong>Transdimensional Displacement</strong>
              <p>Advance with no maximum distance and move through any models. Drag this marker to its destination after confirming the physical position.</p>
              <label><input type="checkbox" data-transdimensional-advance> Use Transdimensional Advance on the next map drag</label>
              <label><input type="checkbox" data-transdimensional-placement-confirmed> Final position will be more than 8″ horizontally from every enemy unit</label>
            </div>` : ''}`}
        ${renderCalistus(state, selected, action)}
      </div>`;
    }

    if(selected && isDisembarkMovementRestricted(state,selected.id)) {
      const mode=getRecordedDisembarkMode(state,selected.id)?.disembarkMode??'emergency';
      editor='<div class="move-editor"><p class="move-editor__status"><strong>✓ '+escapeHtml(mode.toUpperCase())+' Disembark recorded</strong></p><p>No further movement action. Adjust map position only to correct the tabletop record.</p></div>';
    }
    if (selected && isEternityGateMovementRestricted(state, selected.id)) {
      editor = '<div class="move-editor"><p class="move-editor__status"><strong>✓ Eternity Gate ingress recorded</strong></p><p>No further Movement action this phase. This unit cannot charge this turn.</p></div>';
    }
    const reserved=selectable.find(unit=>unit.id===selectedUnitId && unit.status==='reserves');
    if(reserved)editor=`<div class="move-editor"><p class="move-editor__status"><strong>Reserves</strong></p><p>Tap an empty map position to place this unit on the battlefield.</p></div>`;
    const embarked=selectable.find(unit=>unit.id===selectedUnitId && unit.status==='embarked');
    if(embarked){
      const plan=getDisembarkMode(state,embarked);
      const label=plan.block??(plan.mode.toUpperCase()+' Disembark · wholly within '+plan.distance+'″. '+(plan.chargeRestricted?'Cannot charge this turn.':'Charge permitted if otherwise eligible.'));
      editor='<div class="move-editor"><p class="move-editor__status"><strong>Embarked</strong></p><p>'+escapeHtml(label)+'</p>'+
        '<p>For legal unengaged placement, tap the map after confirming the physical setup.</p>'+
        (plan.ingress?'<label><input type="checkbox" data-disembark-ingress-confirmed> Confirm all transport ingress placement restrictions.</label>':'')+
        '<details><summary>Other confirmed transport ability</summary><label><input type="checkbox" data-disembark-assault-permission> Confirm rule permits Assault Disembark after Normal move.</label><label><input type="checkbox" data-disembark-shock-permission> Confirm rule permits Shock Disembark after Advance.</label></details>'+
        renderCombatDisembarkPanel(state,embarked)+'</div>';
    }
    if(selected)editor+=renderEmbarkationControls(state,selected);
    const reserveTray=renderMovementReserveDock(state,{selectedUnitId,playerId});
    const advisor=renderMovementAdvisor(state,{playerId,selectedUnitId,perspectivePlayerId:perspectivePlayerId ?? playerId,includeLimitations:layoutMode !== 'tabletop'});
    if (layoutMode === 'tabletop') {
      const selectedAction = selectedAny ? movementAction(state, selectedAny.id) : null;
      const selectedRefinement = selectedAny ? movementRefinement(state, selectedAny.id) : null;
      const dashboardStyles = new URL('./styles/movement-dashboard.css', import.meta.url);
      dashboardStyles.searchParams.set('v', 'reserve-panel-flow-1');
      const leftRail = `<link rel="stylesheet" href="${dashboardStyles}">${renderMovementRosterRail(state, {
        playerId,
        perspectivePlayerId: perspectivePlayerId ?? playerId,
        selectedUnitId,
        rosterView,
        actionForUnit: unitId => movementAction(state, unitId),
        refinementForUnit: unitId => movementRefinement(state, unitId)
      })}`;
      const selectedCard = renderMovementSelectedUnitCard(state, selectedAny, {action:selectedAction, refinement:selectedRefinement, perspectivePlayerId:perspectivePlayerId ?? state?.players?.[0]?.id ?? playerId});
      const threatPanel = playerId === (perspectivePlayerId ?? state.players?.[0]?.id)
        ? '<details class="movement-threats"><summary data-threat-toggle>Enemy threat ranges</summary><div data-threat-list></div></details>' : '';
      const scoringWatch = renderOpponentScoringWatch(state, { playerId: perspectivePlayerId ?? playerId });
      const leadControls = `<div class="movement-screen movement-screen--dashboard">${selectedCard}${scoringWatch}${editor}${overwatchReviewKey===getOverwatchOffer(state)?.triggerKey ? renderOverwatchInterrupt(state,{selectedUnitId,mapPick:true,reviewOpen:true}) : ''}${renderTectonicReverberationsControls(state, playerId)}${renderEternityGateControls(state, playerId)}${renderTunnellingIngressReminder(state,playerId)}${pendingEternityGate ? `<p class="move-note" role="status">Eternity Gate: tap an empty map position for ${escapeHtml(state.units.find(unit => unit.id === pendingEternityGate.unitId)?.name ?? 'the selected unit')}. <button type="button" data-eternity-gate-cancel>Cancel</button></p>` : ''}${threatPanel}</div>`;
      const controls = `<div class="movement-screen movement-screen--dashboard">${reserveTray}${errorMessage ? `<p class="move-error" role="alert">${escapeHtml(errorMessage)}</p>` : ''}<details class="movement-advisor-drawer"><summary>Tactical Advisor</summary>${advisor}</details></div>`;
      container.innerHTML = renderCombatWorkspace({state,phase:'movement',perspectivePlayerId:perspectivePlayerId ?? playerId,selectedUnitId,interactivePlayerId:playerId,mapView,
        leftRail,leadControls,controls,footer:''});
      mapView.bind(container, undefined, undefined, session);
      if (previousList && threatPanel) {
        const list = container.querySelector('[data-threat-list]');
        list.innerHTML = renderThreatList(state,playerId,inspectedEnemy,selectedUnitId);
      }
      restoreView();
      if (previousList && threatPanel) container.querySelector('[data-threat-list]').scrollTop = previousList.scrollTop;
      return;
    }
    container.innerHTML = `<main class="movement-screen">
      <header><div><div class="move-kicker">LIVE BATTLE</div><h1>Movement Phase</h1><p>Round ${escapeHtml(state.battle?.round ?? "—")} · Turn ${escapeHtml(state.turn ?? "—")}</p></div><strong>${eligible.length} deployed units</strong></header>
      <p class="move-note">Map positions are approximate and may be adjusted repeatedly. The app does not enforce movement distance. Each unit still records one gameplay movement choice per turn.</p>
      ${overwatchReviewKey===getOverwatchOffer(state)?.triggerKey ? renderOverwatchInterrupt(state,{selectedUnitId,reviewOpen:true}) : ''}
      <section class="battlefield-map-section">
        <div class="move-heading"><h2>Live Battlefield</h2><span>Recorded positions · both armies</span></div>
        ${MAP_PLANNING_BUTTON}
        ${renderBattlefieldMap(state, { mode: "live", perspectivePlayerId: perspectivePlayerId ?? playerId, interactivePlayerId: playerId, selectedUnitId })}
        ${reserveTray}
        <p>Drag an active player’s marker to place or refine its approximate position. If no movement choice has been recorded yet, the first drag records a Normal Move. Later drags only refine map position.</p>
      </section>
      ${errorMessage ? `<p class="move-error" role="alert">${escapeHtml(errorMessage)}</p>` : ""}
      ${renderEternityGateControls(state, playerId)}
      ${renderTunnellingIngressReminder(state,playerId)}
      ${pendingEternityGate ? '<p class="move-note" role="status">Eternity Gate: tap an empty map position. <button type="button" data-eternity-gate-cancel>Cancel</button></p>' : ''}
      ${renderTectonicReverberationsControls(state, playerId)}
      <section>${advisor}</section>
      <section><div class="move-heading"><h2>Eligible units</h2><span>Active player only</span></div><div class="move-units">${unitCards}</div></section>
      <section>${editor}</section>
    </main>`;
    restoreView();
  }

  function handleLivePointerDown(event) {
    const marker = event.target?.closest?.("[data-map-unit-id]");
    if (!marker || !marker.closest?.('[data-map-mode="live"]')) return;
    const state = session.getState();
    const unitId = marker.getAttribute("data-map-unit-id");
    const unit = state.units.find((item) => item.id === unitId);
    if (state.phase !== "movement" || state.battle?.status !== "active") return;
    if (!unit || unit.ownerId !== (state.activePlayer ?? state.battle?.activePlayerId) || unit.status !== "deployed") return;
    const board = marker.closest("[data-battlefield-map-board]");
    if (!board) return;
    livePointerDrag = {
      unitId, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, board, marker,
      markerX: parseFloat(marker.style.left) / 100 * 60,
      markerY: 44 - parseFloat(marker.style.top) / 100 * 44,
      left: marker.style.left, top: marker.style.top, moved: false
    };
    selectUnit(unitId);
    marker.classList?.add?.("is-dragging");
    try { marker.setPointerCapture?.(event.pointerId); } catch {}
  }

  function handleLivePointerMove(event) {
    const drag = livePointerDrag;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) >= 8) drag.moved = true;
    if (!drag.moved) return;
    const rect = drag.board.getBoundingClientRect?.();
    if (!rect || !rect.width || !rect.height) return;
    const x = Math.max(0, Math.min(60, (event.clientX - rect.left) / rect.width * 60));
    const y = Math.max(0, Math.min(44, (1 - (event.clientY - rect.top) / rect.height) * 44));
    event.preventDefault?.();
    drag.marker.style.left = x / 60 * 100 + "%";
    drag.marker.style.top = (44 - y) / 44 * 100 + "%";
  }

  function handleLivePointerUp(event) {
    const drag = livePointerDrag;
    if (!drag || drag.pointerId !== event.pointerId) return;
    livePointerDrag = null;
    drag.marker.classList?.remove?.("is-dragging");
    if (!drag.moved) { render(); return; }
    const rect = drag.board.getBoundingClientRect?.();
    if (!rect || !rect.width || !rect.height) return;
    const x = Math.max(0, Math.min(60, (event.clientX - rect.left) / rect.width * 60));
    const y = Math.max(0, Math.min(44, (1 - (event.clientY - rect.top) / rect.height) * 44));
    const dx = x - drag.markerX;
    const dy = y - drag.markerY;
    try {
      const state = session.getState();
      const unit = state.units.find((item) => item.id === drag.unitId);
      if (!unit) throw new Error("Selected unit is no longer available.");
      const moves = modelsFor(unit).map((model) => ({
        modelId: model.id,
        position: {
          x: Math.round(Math.max(0, Math.min(60, model.position.x + dx)) * 10) / 10,
          y: Math.round(Math.max(0, Math.min(44, model.position.y + dy)) * 10) / 10
        }
      }));
      const actionRecorded = Boolean(movementAction(state, unit.id)) || isDisembarkMovementRestricted(state,unit.id) || isEternityGateMovementRestricted(state,unit.id);
      const special = !actionRecorded && selectedUnitId === unit.id && canUseTransdimensionalDisplacement(state, unit) &&
        container.querySelector?.('[data-transdimensional-advance]')?.checked === true;
      session.dispatch({
        type: actionRecorded ? COMMAND_TYPES.ADJUST_LIVE_MAP_POSITION : special ? COMMAND_TYPES.RESOLVE_ADVANCE : COMMAND_TYPES.RESOLVE_NORMAL_MOVE,
        payload: actionRecorded ? { unitId: unit.id, playerId: unit.ownerId, moves } : special
          ? { unitId: unit.id, moves, transdimensionalDisplacement: true,
            placementConfirmed: container.querySelector?.('[data-transdimensional-placement-confirmed]')?.checked === true }
          : { unitId: unit.id, moves }
      });
      errorMessage = "";
    } catch (error) {
      errorMessage = error?.message ?? String(error);
    }
    render();
  }

  function handleLivePointerCancel(event) {
    const drag = livePointerDrag;
    if (!drag || drag.pointerId !== event.pointerId) return;
    livePointerDrag = null;
    drag.marker.classList?.remove?.("is-dragging");
    drag.marker.style.left = drag.left;
    drag.marker.style.top = drag.top;
    render();
  }

  function stopOverwatchMapDrag(event) {
    const root = container.querySelector('[data-overwatch-interrupt]');
    if (isOverwatchMapPicking(root) && event.target?.closest?.('[data-battlefield-map-board]')) event.stopPropagation();
  }

  function handleOverwatchMapClick(event) {
    const root = container.querySelector('[data-overwatch-interrupt]');
    if (!root) return;
    const pick = event.target?.closest?.('[data-overwatch-pick-role]');
    const close = event.target?.closest?.('[data-overwatch-close]');
    const summary = root.querySelector('summary');
    if (pick && root.contains(pick)) {
      const role = pick.getAttribute('data-overwatch-pick-role');
      root.setAttribute('data-overwatch-pick', role);
      summary?.setAttribute('data-overwatch-pick-hint', role === 'unit' ? 'Tap firing unit on map · tap here to cancel' : 'Tap target on map · tap here to cancel');
      event.stopPropagation();
      return;
    }
    if (close && root.contains(close)) {
      root.querySelector('[data-overwatch-menu]').open = false;
      event.stopPropagation();
      return;
    }
    if (!isOverwatchMapPicking(root)) return;
    if (root.hasAttribute('data-overwatch-pick') && summary?.contains(event.target)) {
      event.preventDefault();
      root.removeAttribute('data-overwatch-pick');
      summary.removeAttribute('data-overwatch-pick-hint');
      event.stopPropagation();
      return;
    }
    if (event.target?.closest?.('[data-battlefield-map-board]')) {
      event.preventDefault();
      event.stopPropagation();
      const marker = event.target.closest('[data-map-unit-id], [data-live-model-unit-id]');
      if (marker) {
        const ids = ['data-map-member-id','data-map-unit-id','data-live-model-unit-id'].map(key => marker.getAttribute(key)).filter(Boolean);
        const formationIds = ids.map(id => getCombatFormationRootId(session.getState(), id));
        if(applyOverwatchMapPick(root,[...ids,...formationIds]))refreshOverwatchWeaponReference(root,session.getState());
      }
    }
  }

  function inspectThreats(id) {
    const panel = container.querySelector?.('.movement-threats');
    if (!panel) return;
    inspectedEnemy = id ?? null;
    const state = session.getState();
    const list = panel.querySelector('[data-threat-list]');
    list.innerHTML = renderThreatList(state,state.activePlayer ?? state.battle.activePlayerId,id,selectedUnitId);
    if (id) {
      panel.open = true;
      list.scrollTop = 0;
      panel.scrollIntoView?.({block:'nearest'});
      const selected=list.querySelector?.('details[open]');
      if (selected) list.scrollTop=selected.getBoundingClientRect().top-list.getBoundingClientRect().top;
    }
  }

  function handleClick(event) {
    if (event.target?.closest?.('[data-threat-toggle]')) {
      if (!event.target.closest('details').open) inspectThreats();
      return;
    }
    const step = event.target?.closest?.('[data-overwatch-step]');
    if (step) return stepOverwatchDamage(step);
    try { const reroll=commandRerollControlCommand(event); if(reroll){session.dispatch(reroll);return;} }
    catch(error){errorMessage=error?.message??String(error);render();return;}
    const overwatch = overwatchInterruptCommand(event);
    if (overwatch) {
      try { session.dispatch(overwatch); errorMessage = ''; }
      catch (error) { errorMessage = error?.message ?? String(error); }
      render();
      return;
    }
    const planningButton = event.target?.closest?.('[data-open-map-planning]');
    if (planningButton) {
      openMapPlanning(planningButton, { session, mode: 'movement', selectedUnitId, perspectivePlayerId });
      return;
    }
    const battleShock = event.target?.closest?.('[data-movement-battle-shock]');
    if (battleShock) {
      const unit = session.getState().units.find(item => item.id === battleShock.getAttribute('data-movement-battle-shock'));
      try {
        if (!unit) throw new Error('Select a unit before changing Battle-shock.');
        session.dispatch({ type: COMMAND_TYPES.SET_MANUAL_BATTLE_SHOCK, payload: { unitId: unit.id, battleShocked: !isUnitBattleShocked(unit) } });
        errorMessage = '';
      } catch (error) { errorMessage = error?.message ?? String(error); }
      render();
      return;
    }
    const embark=event.target?.closest?.('[data-embark-unit]');
    if(embark){
      try {session.dispatch({type:COMMAND_TYPES.EMBARK_UNIT,payload:{unitId:embark.getAttribute('data-embark-unit'),transportId:embark.getAttribute('data-embark-transport'),rangeConfirmed:container.querySelector?.('[data-embark-range]')?.checked===true}});errorMessage='';}
      catch(error){errorMessage=error.message;}
      render();return;
    }
    const combatDisembark=event.target?.closest?.('[data-emergency-mode="combat"] [data-emergency-resolve]');
    if(combatDisembark){
      event.preventDefault?.();event.stopPropagation?.();
      const form=combatDisembark.closest('[data-emergency-passenger]');
      try{session.dispatch(emergencyDisembarkControlCommand(form));}
      catch(error){const message=form?.querySelector('[data-emergency-error]');if(message)message.textContent=error?.message??String(error);}
      return;
    }
    if (event.target?.closest?.('[data-eternity-gate-cancel]')) {
      pendingEternityGate = null; errorMessage = ''; render(); return;
    }
    const rosterTab = event.target?.closest?.('[data-movement-roster-view]');
    if (rosterTab) { rosterView = rosterTab.getAttribute('data-movement-roster-view') === 'opponent' ? 'opponent' : 'mine'; render(); return; }
    const rosterUnit = event.target?.closest?.('[data-move-roster-unit]');
    if (rosterUnit) { selectUnit(rosterUnit.getAttribute('data-move-roster-unit')); render(); return; }
    const reserve=event.target?.closest?.('[data-map-reserve-select]');
    if(reserve){selectUnit(reserve.getAttribute('data-map-reserve-select'));render();return;}
    const area=event.target?.closest?.('[data-map-reserve-area]');
    const board=event.target?.closest?.('[data-battlefield-map-board]');
    const state=session.getState();
    const selected=state.units.find(unit=>unit.id===selectedUnitId);
    if (pendingEternityGate && board && !event.target?.closest?.('[data-map-unit-id],[data-map-objective-id]')) {
      try {
        const position = tappedMapPosition(event, board);
        session.dispatch({ type: COMMAND_TYPES.RECORD_NECRON_ETERNITY_GATE,
          payload: { ...pendingEternityGate, position } });
        pendingEternityGate = null; errorMessage = '';
      } catch (error) { errorMessage = error?.message ?? String(error); }
      render(); return;
    }
    if(area || (board && ['reserves','embarked'].includes(selected?.status) && !event.target?.closest?.('[data-map-unit-id]') && !event.target?.closest?.('[data-map-objective-id]'))) {
      if(area && ['reserves','embarked'].includes(selected?.status))return;
      try {
        const position=board?tappedMapPosition(event,board):null;
        errorMessage='';
        session.dispatch({type:COMMAND_TYPES.TRANSFER_MAP_RESERVE,payload:{unitId:selectedUnitId,destination:area?'reserves':'battlefield',...(board?{position}:{}),obeliskPlacementConfirmed:container.querySelector?.('[data-obelisk-placement-confirmed]')?.checked===true,tunnellingIngressConfirmed:container.querySelector?.('[data-tunnelling-ingress-confirmed]')?.checked===true,...(selected?.status==='embarked'?{disembarkOptions:{ingressRestrictionsConfirmed:container.querySelector?.('[data-disembark-ingress-confirmed]')?.checked===true,assaultPermissionConfirmed:container.querySelector?.('[data-disembark-assault-permission]')?.checked===true,shockPermissionConfirmed:container.querySelector?.('[data-disembark-shock-permission]')?.checked===true,tacticalPlacementImpossible:container.querySelector?.('[data-emergency-mode="combat"] [data-emergency-check="tacticalPlacementImpossible"]')?.checked===true}}:{})}});
      }catch(error){errorMessage=error.message;}
      render();return;
    }
    const mapMarker = event.target?.closest?.("[data-map-unit-id]");
    if (mapMarker && mapMarker.closest?.('[data-map-mode="live"]')) {
      const unitId = mapMarker.getAttribute("data-map-unit-id");
      const state = session.getState();
      const unit = state.units.find((item) => item.id === unitId);
      if (unit && unit.ownerId !== (state.activePlayer ?? state.battle?.activePlayerId)) {
        if (rosterView !== rosterSideForUnit(state, unitId)) {
          rosterView = rosterSideForUnit(state, unitId);
          render();
        }
        inspectThreats(getCombatFormationRootId(state,unit));
        return;
      }
      if (unit?.ownerId === (state.activePlayer ?? state.battle?.activePlayerId) && unit.status === "deployed") {
        selectUnit(unitId);
        render();
      }
      return;
    }

    const button = event.target?.closest?.("button");
    if (!button || button.hasAttribute("data-map-zoom")) return;
    try {
      if (button.dataset.moveUnit) {
        selectUnit(button.dataset.moveUnit);
        render();
        return;
      }
      if (button.hasAttribute("data-advance-roll")) {
        const nextRoll = Number(button.getAttribute("data-advance-roll"));
        if (!Number.isInteger(nextRoll) || nextRoll < 1 || nextRoll > 6) throw new Error("Choose an Advance roll from 1 to 6.");
        advanceRoll = nextRoll;
        errorMessage = "";
        render();
        return;
      }

      const state = session.getState();
      const unit = state.units.find((item) => item.id === selectedUnitId);
      if (!unit) throw new Error("Select a unit before recording movement.");

      if (button.hasAttribute("data-remove-smoke-decoy")) {
        session.dispatch({
          type: COMMAND_TYPES.RECORD_SMOKE_AND_MIRRORS_MARKER_REMOVAL,
          payload: {
            playerId: unit.ownerId,
            unitId: unit.id,
            objectiveId: button.getAttribute("data-remove-smoke-decoy"),
            markerOwnerPlayerId: button.getAttribute("data-marker-owner-player-id"),
            tabletopConfirmed: true
          }
        });
        errorMessage = "";
        render();
        return;
      }
      if (button.hasAttribute("data-move-katah-calistus")) {
        session.dispatch({ type: COMMAND_TYPES.RECORD_CUSTODES_KATAH_USE, payload: { playerId: unit.ownerId, unitId: unit.id, katahName: "Calistus" } });
        errorMessage = "";
        render();
        return;
      }
      if (button.hasAttribute("data-refine-advance")) {
        if (!Number.isInteger(advanceRoll) || advanceRoll < 1 || advanceRoll > 6) throw new Error("Select the Advance roll (1–6) first.");
        session.dispatch({ type: COMMAND_TYPES.REFINE_MOVEMENT_ACTION, payload: { unitId: unit.id, movementType: 'advance', advanceRoll } });
        advanceRoll = null;
      } else if (button.hasAttribute("data-refine-fallback")) {
        session.dispatch({ type: COMMAND_TYPES.REFINE_MOVEMENT_ACTION, payload: { unitId: unit.id, movementType: 'fall_back' } });
        advanceRoll = null;
      } else if (button.hasAttribute("data-refine-special")) {
        session.dispatch({ type: COMMAND_TYPES.REFINE_MOVEMENT_ACTION, payload: { unitId: unit.id, movementType: 'special' } });
        advanceRoll = null;
      } else if (button.hasAttribute("data-move-stationary")) {
        session.dispatch({ type: COMMAND_TYPES.RECORD_STATIONARY, payload: { unitId: unit.id } });
        advanceRoll = null;
      } else if (button.hasAttribute("data-move-save") || button.hasAttribute("data-move-advance") || button.hasAttribute("data-move-fallback")) {
        const moves = movesAtCurrentPositions(unit);
        if (!moves.length) throw new Error("This unit has no map position yet. Place it on the battlefield map first.");
        if (button.hasAttribute("data-move-save")) {
          session.dispatch({ type: COMMAND_TYPES.RESOLVE_NORMAL_MOVE, payload: { unitId: unit.id, moves } });
          try { session.dispatch({ type: COMMAND_TYPES.RECORD_DECISION_SNAPSHOT, payload: { unitId: unit.id, actionType: "move" } }); } catch {}
        } else if (button.hasAttribute("data-move-advance")) {
          if (!Number.isInteger(advanceRoll) || advanceRoll < 1 || advanceRoll > 6) throw new Error("Select the Advance roll (1–6) first.");
          session.dispatch({ type: COMMAND_TYPES.RESOLVE_ADVANCE, payload: { unitId: unit.id, moves, advanceRoll } });
        } else {
          session.dispatch({ type: COMMAND_TYPES.RECORD_FALL_BACK, payload: { unitId: unit.id } });
        }
        advanceRoll = null;
      } else {
        return;
      }
      errorMessage = "";
      render();
    } catch (error) {
      errorMessage = error?.message ?? String(error);
      render();
    }
  }

  function resetOverwatchConfirmation(event) {
    if(!event.target?.matches?.('[data-overwatch-unit],[data-overwatch-target]')) return;
    const root=event.target.closest('[data-overwatch-interrupt]');
    const reroll=root?.querySelector('[data-overwatch-defender-reroll]');
    if(reroll)reroll.checked=false;
    if(event.target.matches('[data-overwatch-unit]'))refreshOverwatchWeaponReference(root,session.getState());
  }
  function handleSubmit(event) {
    const gateForm = event.target?.closest?.('[data-necron-eternity-gate]');
    if (gateForm) {
      event.preventDefault();
      const state = session.getState();
      const choice = readEternityGateSelection(gateForm, state.activePlayer ?? state.battle?.activePlayerId);
      const window = getEternityGateWindow(state, choice.playerId);
      if (!window?.sources.some(source => source.id === choice.sourceId && !source.used) ||
          !window.targets.some(unit => unit.id === choice.unitId)) {
        errorMessage = 'Choose an unused Monolith and an unmoved Necrons Infantry unit.';
      } else if (!choice.withinSixConfirmed || !choice.unengagedConfirmed) {
        errorMessage = 'Confirm the entire unit will be wholly within 6″ and unengaged at the table.';
      } else if (getObeliskNodeControlSources(state, choice.playerId).length && !choice.obeliskPlacementConfirmed) {
        errorMessage = 'Confirm the opposing Geomancer reserve restriction at the table.';
      } else {
        selectUnit(choice.unitId);
        pendingEternityGate = choice;
        errorMessage = '';
      }
      render(); return;
    }
    const form = event.target?.closest?.('[data-necron-geomancer]');
    if (!form) return;
    event.preventDefault();
    try {
      const state = session.getState();
      session.dispatch({ type: COMMAND_TYPES.RECORD_NECRON_TECTONIC_REVERBERATIONS,
        payload: readTectonicReverberations(form, state.activePlayer ?? state.battle?.activePlayerId) });
      errorMessage = '';
    } catch (error) { errorMessage = error?.message ?? String(error); }
    render();
  }
  container.addEventListener('submit', handleSubmit);
  container.addEventListener("change", resetOverwatchConfirmation);
  container.addEventListener("click", handleOverwatchMapClick, true);
  container.addEventListener("pointerdown", stopOverwatchMapDrag, true);
  container.addEventListener("click", handleClick);
  container.addEventListener("pointerdown", handleLivePointerDown);
  container.addEventListener("pointermove", handleLivePointerMove);
  container.addEventListener("pointerup", handleLivePointerUp);
  container.addEventListener("pointercancel", handleLivePointerCancel);
  const unsubscribe = session.subscribe(render);
  render();
  return {
    render,
    requestPhaseEnd() {
      const state=session.getState();
      if (state.phase!=='movement') return;
      if (pendingEternityGate) { errorMessage='Place the selected Eternity Gate unit or cancel the placement before ending Movement.'; render(); return; }
      if (getPendingVenatariIngress(state).length) {
        errorMessage='Place confirmed reserve arrivals before ending Movement.'; render(); return;
      }
      if (getRequiredTunnellingHorrorsIngress(state,state.activePlayer??state.battle?.activePlayerId).length) {
        errorMessage='Place the Tunnelling Horrors unit from Strategic Reserves before ending Movement.'; render(); return;
      }
      const offer=getOverwatchOffer(state);
      if (offer?.cpAvailable) {
        overwatchReviewKey=offer.triggerKey; errorMessage=''; render();
        const menu=container.querySelector('[data-overwatch-menu]');
        if (menu) { menu.open=true; menu.querySelector('summary')?.focus?.(); }
        return;
      }
      try { session.dispatch({type:COMMAND_TYPES.CHANGE_PHASE,payload:{phase:'shooting'}}); errorMessage=''; }
      catch (error) {errorMessage=error?.message??String(error); render();}
    },
    destroy() {
      unsubscribe();
      container.removeEventListener('submit', handleSubmit);
      container.removeEventListener("change", resetOverwatchConfirmation);
      container.removeEventListener("click", handleOverwatchMapClick, true);
      container.removeEventListener("pointerdown", stopOverwatchMapDrag, true);
      container.removeEventListener("click", handleClick);
      container.removeEventListener("pointerdown", handleLivePointerDown);
      container.removeEventListener("pointermove", handleLivePointerMove);
      container.removeEventListener("pointerup", handleLivePointerUp);
      container.removeEventListener("pointercancel", handleLivePointerCancel);
      container.replaceChildren();
    }
  };
}


