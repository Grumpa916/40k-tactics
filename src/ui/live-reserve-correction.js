import { COMMAND_TYPES } from '../commands/game-commands.js';
import { attachmentParent } from '../rules/event-preparation.js';
import { unitDisplayName } from './map-unit-labels.js';
import { createDialogLifecycle } from './dialog-lifecycle.js';

const esc = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#039;');

export function getReserveCorrectionCandidates(state) {
  if (state?.battle?.status !== 'active') return [];
  return (state.units ?? []).filter(unit => unit.status === 'deployed' && !attachmentParent(state, unit));
}

export function renderReserveCorrection(state, { selectedId = null, message = '', canUndo = false } = {}) {
  const units = getReserveCorrectionCandidates(state);
  const selected = units.find(unit => unit.id === selectedId);
  const groups = (state.players ?? []).map(player => {
    const candidates = units.filter(unit => unit.ownerId === player.id);
    return candidates.length ? '<h3>' + esc(player.name ?? player.id) + '</h3><div class="reserve-correction__units">' +
      candidates.map(unit => '<button type="button" data-dialog-key="unit-' + esc(unit.id) +
        '" data-reserve-correction-select="' + esc(unit.id) + '" aria-pressed="' + String(unit.id === selectedId) + '">' +
        esc(unitDisplayName(state, unit)) + '</button>').join('') + '</div>' : '';
  }).join('');
  return '<section class="live-session-dialog reserve-correction" role="dialog" aria-modal="true" aria-label="Move units to reserves">' +
    '<h2>Move to reserves</h2><p>Manual correction · available in any phase. Confirm the ability and timing at the table.</p>' +
    (message ? '<p role="status">' + esc(message) + '</p>' : '') +
    (groups || '<p>No deployed units available.</p>') +
    (selected ? '<p>Move ' + esc(unitDisplayName(state, selected)) + ' and its attached models to reserves?</p>' +
      '<button type="button" data-dialog-key="confirm" data-reserve-correction-confirm>Confirm move to reserves</button>' : '') +
    '<footer class="reserve-correction__actions">' +
    (canUndo ? '<button type="button" data-dialog-key="undo" data-reserve-correction-undo>Undo last reserve move</button>' : '') +
    '<button type="button" data-dialog-key="close" data-reserve-correction-close>Close</button></footer></section>';
}

export function mountReserveCorrection(root, session, { document = root.ownerDocument } = {}) {
  const overlay = document.createElement('div');
  overlay.className = 'live-session-overlay';
  overlay.hidden = true;
  document.body.append(overlay);
  let selectedId = null, message = '', moved = false;
  const close = () => { selectedId = null; message = ''; moved = false; dialog.close(); };
  const dialog = createDialogLifecycle({ overlay, document, onDismiss: close,
    getReturnFocus: () => root.querySelector('[data-open-reserve-correction]') });
  function render() {
    if (!overlay.hidden) dialog.render(renderReserveCorrection(session.getState(), { selectedId, message, canUndo: moved && session.getLastCorrection?.()?.label === 'reserve transfer' }));
  }
  function onClick(event) {
    const opener = event.target?.closest?.('[data-open-reserve-correction]');
    if (opener && root.contains(opener)) {
      selectedId = null; message = ''; moved = false;
      dialog.rememberOpener(opener);
      dialog.render(renderReserveCorrection(session.getState()));
      return;
    }
    if (overlay.hidden) return;
    if (event.target?.closest?.('[data-reserve-correction-close]')) { close(); return; }
    if (event.target?.closest?.('[data-reserve-correction-undo]')) {
      if (moved && session.getLastCorrection?.()?.label === 'reserve transfer' && session.undoLastAction?.()) {
        message = 'Reserve move undone.'; moved = false;
      } else message = 'This move can no longer be undone.';
      render(); return;
    }
    const choice = event.target?.closest?.('[data-reserve-correction-select]');
    if (choice) {
      selectedId = choice.getAttribute('data-reserve-correction-select');
      message = ''; render(); return;
    }
    if (event.target?.closest?.('[data-reserve-correction-confirm]')) {
      try {
        const unit = getReserveCorrectionCandidates(session.getState()).find(item => item.id === selectedId);
        if (!unit) throw new Error('Select a deployed unit.');
        const name = unitDisplayName(session.getState(), unit);
        session.dispatch({ type: COMMAND_TYPES.TRANSFER_MAP_RESERVE, payload: { unitId: unit.id, destination: 'reserves' } });
        message = name + ' moved to reserves.'; moved = true;
        selectedId = null;
      } catch (error) { message = error?.message ?? String(error); }
      render();
    }
  }
  root.addEventListener('click', onClick);
  overlay.addEventListener('click', onClick);
  const unsubscribe = session.subscribe(render);
  return { destroy() { unsubscribe(); root.removeEventListener('click', onClick);
    overlay.removeEventListener('click', onClick); dialog.destroy(); overlay.remove(); } };
}
