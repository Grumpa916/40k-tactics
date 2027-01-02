import { COMMAND_TYPES } from '../commands/game-commands.js';
import { isUnitBattleShocked } from '../rules/unit-status-summary.js';

function parseSimpleCasualty(button) {
  const slotId = button.getAttribute('data-casualty-slot-id');
  const selection = button.getAttribute('data-casualty-selection');
  return {
    unitId: button.getAttribute('data-unit-id'),
    slotSelections: slotId && selection ? { [slotId]: selection } : {},
    optionalSelections: {}
  };
}

function parseComplexCasualty(editor) {
  const slotSelections = {};
  editor.querySelectorAll('[data-casualty-slot]').forEach((select) => {
    const slotId = select.getAttribute('data-casualty-slot');
    if (slotId && select.value) slotSelections[slotId] = select.value;
  });
  const optionalSelections = {};
  editor.querySelectorAll('[data-casualty-optional]').forEach((input) => {
    const name = input.getAttribute('data-casualty-optional');
    if (name) optionalSelections[name] = Boolean(input.checked);
  });
  return {
    unitId: editor.getAttribute('data-casualty-editor'),
    slotSelections,
    optionalSelections
  };
}

function showError(button, error) {
  const host = button.closest?.('[data-casualty-editor], [data-casualty-controls]')
    ?.querySelector?.('[data-casualty-message]');
  if (host) host.textContent = error?.message ?? String(error);
}

function showGlobalMessage(button, message) {
  const host = button?.closest?.('[data-global-state-controls]')?.querySelector?.('[data-global-state-message]');
  if (host) host.textContent = message ?? '';
}

function tappedBoardPosition(event, board) {
  const rect = board?.getBoundingClientRect?.();
  if (!rect || !rect.width || !rect.height) throw new Error('Battlefield map is not available for placement.');
  const x = Math.max(0, Math.min(60, (event.clientX - rect.left) / rect.width * 60));
  const y = Math.max(0, Math.min(44, (1 - (event.clientY - rect.top) / rect.height) * 44));
  return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
}

function positionedModels(unit) {
  if (Array.isArray(unit?.models) && unit.models.length) {
    return unit.models.filter((model) => Number.isFinite(model?.position?.x) && Number.isFinite(model?.position?.y));
  }
  return Number.isFinite(unit?.position?.x) && Number.isFinite(unit?.position?.y)
    ? [{ id: unit.id, position: unit.position }]
    : [];
}

function translatedMoves(unit, target) {
  const models = positionedModels(unit);
  if (!models.length) throw new Error('This unit has no current map position to reposition.');
  const anchor = models.reduce((sum, model) => ({ x: sum.x + model.position.x, y: sum.y + model.position.y }), { x: 0, y: 0 });
  anchor.x /= models.length;
  anchor.y /= models.length;
  const minX = Math.min(...models.map((model) => model.position.x));
  const maxX = Math.max(...models.map((model) => model.position.x));
  const minY = Math.min(...models.map((model) => model.position.y));
  const maxY = Math.max(...models.map((model) => model.position.y));
  const dx = Math.max(-minX, Math.min(60 - maxX, target.x - anchor.x));
  const dy = Math.max(-minY, Math.min(44 - maxY, target.y - anchor.y));
  return models.map((model) => ({
    modelId: model.id,
    position: {
      x: Math.round((model.position.x + dx) * 10) / 10,
      y: Math.round((model.position.y + dy) * 10) / 10
    }
  }));
}

// Capture before per-screen selection listeners redraw the roster. The
// existing view-continuity snapshot then retains this expansion across
// selected-unit changes and state updates.
export function toggleRosterUnitAdjustment(event, container) {
  const row = event.target?.closest?.('[data-roster-adjust-toggle]');
  if (!row || !container?.contains?.(row)) return false;
  const entry = row.closest?.('.phase-army-roster__entry, .movement-roster__item');
  const editor = entry?.querySelector?.('.roster-unit-editor');
  if (!editor) return false;
  const opening = !editor.open;
  if (opening) {
    for (const other of container.querySelectorAll?.('.roster-unit-editor[open]') ?? []) {
      if (other === editor) continue;
      other.open = false;
      other.parentElement?.querySelector?.('[data-roster-adjust-toggle]')?.setAttribute?.('aria-expanded', 'false');
    }
  }
  editor.open = opening;
  row.setAttribute?.('aria-expanded', String(editor.open));
  return true;
}

export function bindLiveCasualtyControls(container, { session } = {}) {
  if (!container?.addEventListener || !session?.dispatch) return { destroy() {} };

  let pendingMapUnitId = null;
  let pendingMapMode = null;
  let pendingMapButton = null;

  const clearPendingMap = () => {
    pendingMapUnitId = null;
    pendingMapMode = null;
    pendingMapButton = null;
  };

  const onClick = (event) => {
    const engagement = event.target?.closest?.('[data-clear-unit-engagement]');
    if (engagement && container.contains(engagement)) {
      try {
        session.dispatch({type:COMMAND_TYPES.CLEAR_UNIT_ENGAGEMENT,payload:{unitId:engagement.getAttribute('data-unit-id'),otherUnitId:engagement.getAttribute('data-other-unit-id')??null}});
      } catch(error) { showGlobalMessage(engagement,error?.message ?? String(error)); }
      return;
    }
    const resetDraft = panel => {
      for (const input of panel?.querySelectorAll?.('[data-confirm-target-wounds], [data-confirm-target-models]') ?? []) input.value = input.defaultValue;
      for (const message of panel?.querySelectorAll?.('[data-global-state-message]') ?? []) message.textContent = '';
    };
    const cancel = event.target?.closest?.('[data-cancel-target-vitals]');
    if (cancel && container.contains(cancel)) {
      const panel = cancel.closest('[data-target-correction-draft]');
      resetDraft(panel);
      if (panel) panel.open = false;
      return;
    }
    const summary = event.target?.closest?.('summary');
    const summaryPanel = summary?.closest?.('[data-target-correction-draft]');
    if (summaryPanel && container.contains(summaryPanel) && summaryPanel.open) {
      resetDraft(summaryPanel);
      return; // Native details toggle closes the draft.
    }
    const step = event.target?.closest?.('[data-target-vitals-step]');
    if (step && container.contains(step)) {
      const editor = step.closest('[data-target-vitals-editor]');
      const field = step.getAttribute('data-target-vitals-field');
      const amount = Number(step.getAttribute('data-target-vitals-step'));
      if (!['data-confirm-target-wounds','data-confirm-target-models'].includes(field) || ![-1,1].includes(amount)) return;
      const input = editor?.querySelector('['+field+']');
      if (!input || !input.value.trim() || !Number.isInteger(Number(input.value))) {
        showGlobalMessage(step,'Enter a known total before adjusting it.');
        return;
      }
      input.value = String(Math.max(Number(input.min),Math.min(Number(input.max),Number(input.value)+amount)));
      showGlobalMessage(step,'');
      return;
    }
    const confirm = event.target?.closest?.('[data-confirm-target-vitals]');
    if (confirm && container.contains(confirm)) {
      const editor=confirm.closest('[data-target-vitals-editor]');
      const panel=confirm.closest('[data-target-correction-draft]');
      const wounds=editor?.querySelector('[data-confirm-target-wounds]')?.value;
      const models=editor?.querySelector('[data-confirm-target-models]')?.value;
      try {
        if(!editor||!wounds?.trim()||!models?.trim()) throw new Error('Enter confirmed wounds and models remaining.');
        // Collapse before dispatch so synchronous redraw does not restore the open disclosure.
        if(panel) panel.open=false;
        session.dispatch({type:COMMAND_TYPES.CONFIRM_UNIT_VITALS,payload:{unitId:editor.getAttribute('data-unit-id'),wounds:Number(wounds),models:Number(models)}});
        resetDraft(panel);
      } catch(error) {
        if(panel) panel.open=true;
        showGlobalMessage(confirm,error?.message??String(error));
      }
      return;
    }
    const wound = event.target?.closest?.('[data-adjust-unit-wounds]');
    if (wound && container.contains(wound)) {
      try {
        session.dispatch({
          type: COMMAND_TYPES.ADJUST_UNIT_WOUNDS,
          payload: {
            unitId: wound.getAttribute('data-unit-id'),
            amount: Number(wound.getAttribute('data-adjust-unit-wounds'))
          }
        });
      } catch (error) {
        showGlobalMessage(wound, error?.message ?? String(error));
      }
      return;
    }

    const battleShock = event.target?.closest?.('[data-toggle-live-battle-shock]');
    if (battleShock && container.contains(battleShock)) {
      try {
        const unitId = battleShock.getAttribute('data-unit-id');
        const unit = session.getState().units?.find((item) => item.id === unitId);
        if (!unit) throw new Error('Unit not found.');
        session.dispatch({
          type: COMMAND_TYPES.SET_MANUAL_BATTLE_SHOCK,
          payload: { unitId, battleShocked: !isUnitBattleShocked(unit) }
        });
      } catch (error) {
        showGlobalMessage(battleShock, error?.message ?? String(error));
      }
      return;
    }

    const reposition = event.target?.closest?.('[data-live-map-reposition]');
    if (reposition && container.contains(reposition)) {
      pendingMapUnitId = reposition.getAttribute('data-unit-id');
      pendingMapMode = 'reposition';
      pendingMapButton = reposition;
      showGlobalMessage(reposition, 'Tap an empty point on the battlefield map.');
      return;
    }

    const reserveTransfer = event.target?.closest?.('[data-live-reserve-transfer]');
    if (reserveTransfer && container.contains(reserveTransfer)) {
      const destination = reserveTransfer.getAttribute('data-live-reserve-transfer');
      const unitId = reserveTransfer.getAttribute('data-unit-id');
      if (destination === 'battlefield') {
        pendingMapUnitId = unitId;
        pendingMapMode = 'deploy';
        pendingMapButton = reserveTransfer;
        showGlobalMessage(reserveTransfer, 'Tap an empty point on the battlefield map.');
        return;
      }
      try {
        session.dispatch({ type: COMMAND_TYPES.TRANSFER_MAP_RESERVE, payload: { unitId, destination: 'reserves' } });
        clearPendingMap();
      } catch (error) {
        showGlobalMessage(reserveTransfer, error?.message ?? String(error));
      }
      return;
    }

    const board = event.target?.closest?.('[data-battlefield-map-board]');
    if (board && pendingMapUnitId && !event.target?.closest?.('[data-map-unit-id], [data-map-objective-id]')) {
      try {
        const position = tappedBoardPosition(event, board);
        const state = session.getState();
        const unit = state.units?.find((item) => item.id === pendingMapUnitId);
        if (!unit) throw new Error('Unit not found.');
        if (pendingMapMode === 'deploy') {
          const obeliskPlacementConfirmed=pendingMapButton?.closest?.('[data-global-state-controls]')
            ?.querySelector?.('[data-obelisk-placement-confirmed]')?.checked===true;
          const tunnellingIngressConfirmed=pendingMapButton?.closest?.('[data-global-state-controls]')
            ?.querySelector?.('[data-tunnelling-ingress-confirmed]')?.checked===true;
          session.dispatch({
            type: COMMAND_TYPES.TRANSFER_MAP_RESERVE,
            payload: { unitId: unit.id, destination: 'battlefield', position, obeliskPlacementConfirmed, tunnellingIngressConfirmed }
          });
        } else {
          session.dispatch({
            type: COMMAND_TYPES.ADJUST_LIVE_MAP_POSITION,
            payload: { unitId: unit.id, playerId: unit.ownerId, moves: translatedMoves(unit, position) }
          });
        }
        clearPendingMap();
      } catch (error) {
        showGlobalMessage(pendingMapButton, error?.message ?? String(error));
      }
      return;
    }

    const undo = event.target?.closest?.('[data-undo-casualty]');
    if (undo && container.contains(undo)) {
      try {
        session.dispatch({
          type: COMMAND_TYPES.UNDO_UNIT_CASUALTY,
          payload: { unitId: undo.getAttribute('data-unit-id') }
        });
      } catch (error) {
        showError(undo, error);
      }
      return;
    }

    const simple = event.target?.closest?.('[data-record-casualty]');
    if (simple && container.contains(simple)) {
      try {
        session.dispatch({ type: COMMAND_TYPES.RECORD_UNIT_CASUALTY, payload: parseSimpleCasualty(simple) });
      } catch (error) {
        showError(simple, error);
      }
      return;
    }

    const submit = event.target?.closest?.('[data-submit-casualty]');
    if (!submit || !container.contains(submit)) return;
    const editor = submit.closest?.('[data-casualty-editor]');
    if (!editor) return;
    try {
      session.dispatch({ type: COMMAND_TYPES.RECORD_UNIT_CASUALTY, payload: parseComplexCasualty(editor) });
    } catch (error) {
      showError(submit, error);
    }
  };

  const onRosterClick = event => toggleRosterUnitAdjustment(event, container);
  container.addEventListener('click', onRosterClick, true);
  container.addEventListener('click', onClick);
  return { destroy: () => {
    container.removeEventListener('click', onRosterClick, true);
    container.removeEventListener('click', onClick);
  } };
}
