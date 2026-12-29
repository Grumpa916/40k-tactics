import { createLocalBattleRecovery } from '../application/local-battle-recovery.js';
import { getCombatDataReadiness } from '../rules/combat-data-readiness.js';
import { getGameToolsUndoOptions, applyGameToolsUndo } from './game-tools-undo.js';
import { createDialogLifecycle } from './dialog-lifecycle.js';
import { mountReserveCorrection } from './live-reserve-correction.js';

const esc = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
export function mountLiveSessionTools({
  root,
  session,
  store,
  onRetryCloud = () => {},
  document = root.ownerDocument,
  window = globalThis.window,
  recoveryEmergencyKey = undefined,
  downloadDiagnostics = (json) => {
    const url = window.URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url; link.download = '40k-tactics-recovery-diagnostics.json';
    try { document.body.append(link); link.click(); }
    finally { link.remove(); window.setTimeout(() => window.URL.revokeObjectURL(url), 60000); }
  }
}) {
  const overlay = document.createElement('div');
  overlay.className = 'live-session-overlay'; overlay.hidden = true; document.body.append(overlay);
  const reserveCorrection = mountReserveCorrection(root, session, { document });
  let details = false, cloudMessage = 'Cloud connecting…', recovery, exportMessage = '';
  const dismiss = () => { if (['resume', 'incompatible'].includes(recovery?.getStatus().mode)) return; details = false; dialog.close(); };
  const dialog = createDialogLifecycle({ overlay, document, onDismiss: dismiss,
    getReturnFocus: () => root.querySelector('.prototype-phase-menu > summary') });
  let reportState = null, report = null, undoMessage = '';
  function refresh(status = recovery?.getStatus()) {
    if (!status) return;
    let tools = root.querySelector('[data-live-session-tools]');
    const target = root.querySelector('.prototype-phase-menu > div') ?? root.querySelector('.battle-shell');
    if (!tools && target) { tools = document.createElement('div'); tools.setAttribute('data-live-session-tools', ''); target.append(tools); }
    const options = getGameToolsUndoOptions(session);
    const blocked=['resume','incompatible','loading'].includes(status.mode);
    const selected=tools?.querySelector?.('[data-game-tools-undo-choice]')?.value;
    const chosen=options.find(o=>o.id===selected)??options[0];
    const summary = root.querySelector('.prototype-phase-menu > summary');
    if (summary) {
      summary.textContent = status.mode === 'saved' ? '●' : status.mode === 'error' ? '!' : '⋯';
      summary.setAttribute('aria-label', 'Game tools. ' + status.message);
      summary.setAttribute('title', status.message);
    }
    if (tools) tools.innerHTML = '<button type="button" data-live-tools-open>Game Tools</button>' +
      (options.length>1&&!blocked?'<label>Action to correct<select data-game-tools-undo-choice aria-label="Action to undo">'+
        options.map(o=>'<option value="'+esc(o.id)+'"'+(o.id===chosen?.id?' selected':'')+'>'+esc(o.id==='latest'?'Last: '+o.detail:o.detail)+'</option>').join('')+'</select></label>':'')+
      '<button type="button" data-live-undo data-undo-default="'+esc(chosen?.id??'')+'" title="'+esc(chosen&&!blocked?chosen.detail:'No safe correction available')+'"'+
      (!chosen||blocked?' disabled':'')+'>'+esc(options.length>1&&!blocked?'Undo selected action':chosen&&!blocked?'Undo '+chosen.label:'Undo last action')+'</button>'+
      (undoMessage?'<small role="status">'+esc(undoMessage)+'</small>':'');
    const resume = status.mode === 'resume';
    if (!(resume || details || status.mode === 'incompatible')) { dialog.close(); return; }
    const state = session.getState();
    if (reportState !== state) { report = getCombatDataReadiness(state); reportState = state; }
    const html = '<section class="live-session-dialog" role="dialog" aria-modal="true" aria-label="Battle recovery and data"><h2>' +
      (resume ? (status.record.state.phase === 'complete' ? 'Open completed battle?' : 'Resume saved battle?') : 'Game Tools') + '</h2><p>' + esc(status.message) + '</p>' +
      (status.savedAt || status.record?.savedAt ? '<p>Last device save: ' + esc(new Date(status.savedAt ?? status.record.savedAt).toLocaleString()) + '</p>' : '') +
      (resume ? '<p>Round ' + esc(status.record.state.battle?.round ?? 0) + ' · ' + esc(status.record.state.phase) + '. The restored clock will be paused.</p><button type="button" data-dialog-key="resume" data-live-resume>' + (status.record.state.phase === 'complete' ? 'Open completed battle' : 'Resume battle') + '</button><button type="button" data-dialog-key="new" data-live-new>Use new session</button>' :
      '<p>' + esc(cloudMessage) + ' · Device saves and cloud saves are separate.</p><button type="button" data-dialog-key="retry-cloud" data-live-retry-cloud>Retry cloud connection</button><h3>Combat data check</h3>' +
      (report.ready ? '<p>No missing fields found by the baseline checks. Special rules and tabletop modifiers still need confirmation.</p>' :
      '<p>These items can limit Advisor estimates. Recording actual results remains available.</p><ul>' + report.issues.map(i => '<li>' + esc(i.name) + ': ' + esc(i.detail) + '</li>').join('') + '</ul>') +
      '<p>Undo is available from the top Game Tools dropdown.</p>' +
      (status.mode === 'incompatible' ? '<p>Automatic device saving is paused until you choose Use new session. Export a local copy of the rejected battle records for troubleshooting. This includes battle data; share only with someone you trust.</p><button type="button" data-dialog-key="export-recovery" data-live-export-recovery>Export recovery diagnostics</button>' + (exportMessage ? '<p role="status">' + esc(exportMessage) + '</p>' : '') + '<button type="button" data-dialog-key="new" data-live-new>Use new session</button>' : status.conflict ? '<button type="button" data-dialog-key="use-window" data-live-use-window>Use this window for device recovery</button>' : '<button type="button" data-dialog-key="save" data-live-save>Save on device now</button>') + (status.mode === 'incompatible' ? '' : '<button type="button" data-dialog-key="close" data-live-close>Close</button>')) + '</section>';
    dialog.render(html, { canDismiss: !resume && status.mode !== 'incompatible' });
  }
  let emergencyStorage = null;
  try { emergencyStorage = window?.localStorage ?? null; } catch { /* Safari can deny local storage. */ }
  recovery = createLocalBattleRecovery({ session, store, onChange: refresh, emergencyStorage, emergencyKey: recoveryEmergencyKey });
  const unsubscribe = session.subscribe(() => refresh());
  const click = event => {
    if (event.target.closest?.('a[href][target="_blank"]')?.textContent?.trim() === 'Rule reference') recovery.saveForExternalReference();
    const opener = event.target.closest?.('[data-live-tools-open]');
    if (opener) { dialog.rememberOpener(opener); details = true; refresh(); }
    if (event.target.closest?.('[data-live-close]')) dismiss();
    if (event.target.closest?.('[data-live-resume]')) { recovery.resume(); details = false; refresh(); }
    if (event.target.closest?.('[data-live-new]')) { recovery.startFresh(); details = false; refresh(); }
    if (event.target.closest?.('[data-live-export-recovery]')) {
      try {
        const json = recovery.exportDiagnostics();
        if (!json) throw new Error('No rejected recovery records available');
        downloadDiagnostics(json);
        exportMessage = 'Export requested. Check your downloads or Files app.';
      } catch (error) { exportMessage = 'Export failed: ' + error.message; }
      refresh();
    }
    if (event.target.closest?.('[data-live-save]')) recovery.save();
    if (event.target.closest?.('[data-live-use-window]')) void recovery.useThisWindow();
    const undo=event.target.closest?.('[data-live-undo]');
    if(undo&&!undo.disabled){
      const selected=root.querySelector('[data-live-session-tools]')?.querySelector('[data-game-tools-undo-choice]')?.value;
      const id=selected||undo.getAttribute('data-undo-default');
      try {
        if(['resume','incompatible','loading'].includes(recovery.getStatus().mode))throw new Error('Resume the saved battle first.');
        undoMessage=''; applyGameToolsUndo(session,id);undoMessage='Correction applied.';
      }catch(error){undoMessage=error?.message??String(error);}
      refresh();
    }
    if (event.target.closest?.('[data-live-retry-cloud]')) onRetryCloud();
  };
  root.addEventListener('click', click); overlay.addEventListener('click', click);
  const flush = () => { if (document.visibilityState === 'hidden') recovery.save(); };
  document.addEventListener('visibilitychange', flush); const saveOnPageHide = () => recovery.save(); window?.addEventListener('pagehide', saveOnPageHide);
  return {
    recovery,
    refresh,
    setCloudStatus(message) { cloudMessage = message; refresh(); },
    destroy() { reserveCorrection.destroy(); recovery.destroy(); unsubscribe(); dialog.destroy(); overlay.removeEventListener('click', click); overlay.remove(); root.removeEventListener('click', click); document.removeEventListener('visibilitychange', flush); window?.removeEventListener('pagehide', saveOnPageHide); }
  };
}
