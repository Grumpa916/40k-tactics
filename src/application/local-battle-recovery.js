import { GAME_STATE_VERSION } from '../state/version.js';
import { getTurnClockElapsedMs } from '../state/turn-clock.js';
import { TURN_STEPS } from '../state/turn.js';

export function diagnoseRecoveryRecord(record) {
  const state = record?.state;
  const reasons = [];
  if (record?.schemaVersion !== 1) reasons.push('schemaVersion: expected 1, found ' + String(record?.schemaVersion));
  if (state?.version !== GAME_STATE_VERSION) reasons.push('state.version: expected ' + GAME_STATE_VERSION + ', found ' + String(state?.version));
  for (const field of ['units', 'players', 'history', 'objectives']) {
    if (!Array.isArray(state?.[field])) reasons.push('state.' + field + ': expected array');
  }
  if (!['setup', 'deployment', 'end_battle_round', 'complete', ...TURN_STEPS].includes(state?.phase)) reasons.push('state.phase: unsupported ' + String(state?.phase));
  return reasons;
}

export function validateRecoveryRecord(record) {
  return diagnoseRecoveryRecord(record).length === 0;
}

export function createRecoveryRecord(state, now = Date.now(), correctionSnapshot = null) {
  const snapshot = structuredClone(state);
  const clock = snapshot.timers?.turnClock;
  if (clock?.running) {
    clock.elapsedMsByPlayer = { ...clock.elapsedMsByPlayer };
    if (clock.activePlayerId) clock.elapsedMsByPlayer[clock.activePlayerId] = getTurnClockElapsedMs(state, clock.activePlayerId, now);
    clock.running = false;
    clock.startedAtMs = null;
  }
  return { schemaVersion: 1, revision: globalThis.crypto?.randomUUID?.() ?? String(now) + '-' + Math.random(), savedAt: new Date(now).toISOString(), state: snapshot, ...(correctionSnapshot ? { correctionSnapshot: structuredClone(correctionSnapshot) } : {}) };
}

// Subscribe independently of UI rendering. Coalesce changes while a write is in flight.
export function createLocalBattleRecovery({
  session,
  store,
  onChange = () => {},
  now = Date.now,
  emergencyStorage = null,
  emergencyKey = '40k-tactics-external-reference-recovery'
}) {
  const readEmergency = () => {
    try { const record = JSON.parse(emergencyStorage?.getItem(emergencyKey) ?? 'null'); return validateRecoveryRecord(record) ? record : null; }
    catch { return null; }
  };
  const clearEmergency = () => { try { emergencyStorage?.removeItem(emergencyKey); } catch { /* Device storage may be unavailable. */ } };
  let status = { mode: 'loading', message: 'Checking device recovery…' };
  let pending = null, writing = null, enabled = false, destroyed = false, dirtyBeforeReady = false;
  let expectedRevision = null, ownedEmergencyRevision = null;
  let rejectedRecords = null;
  const publish = next => { status = { ...status, ...next }; if (!destroyed) onChange(status); };
  async function drain() {
    while (pending) {
      const {record, emergencyRevision} = pending; pending = null;
      try {
        await store.save(record, { expectedRevision });
        expectedRevision = record.revision;
        // Clear only the backup captured with this write. A later external
        // reference or another window may have created a different backup.
        if (emergencyRevision && readEmergency()?.revision === emergencyRevision) {
          clearEmergency();
          if(ownedEmergencyRevision===emergencyRevision)ownedEmergencyRevision=null;
        }
        publish({ mode: pending ? 'saving' : 'saved', conflict: false, savedAt: record.savedAt, message: pending ? 'Saving on device…' : 'Saved on this device' });
      } catch (error) {
        publish({ mode: 'error', conflict: error.code === 'RECOVERY_CONFLICT', message: 'Device save failed: ' + error.message });
        // Retry the latest state on the next accepted action; never claim it was saved.
      }
    }
  }
  function startWrite() {
    if (writing || !pending) return;
    writing = drain().finally(() => {
      writing = null;
      // A change can arrive after drain's last iteration but before this
      // completion callback. Start that pending write rather than stranding it.
      startWrite();
    });
  }
  function save(record = null) {
    if (destroyed) return;
    if (!enabled) { if (status.mode === 'loading') dirtyBeforeReady = true; return; }
    try { pending = {record:record??createRecoveryRecord(session.getState(), now(), session.getCorrectionSnapshot?.()),emergencyRevision:ownedEmergencyRevision}; }
    catch (error) { publish({ mode: 'error', message: 'Device save failed: ' + error.message }); return; }
    publish({ mode: 'saving', message: 'Saving on device…' });
    startWrite();
  }
  const unsubscribe = session.subscribe(() => save());
  const ready = (async () => {
    try {
      const records = await store.load();
      expectedRevision = records.latest?.revision ?? records.latest?.savedAt ?? null;
      const stored = [records.latest, records.previous].find(validateRecoveryRecord);
      const emergency = readEmergency();
      const record = emergency && (!stored || emergency.savedAt >= stored.savedAt) ? emergency : stored;
      if (record) publish({ mode: 'resume', record, message: 'A saved battle is available on this device.' });
      else if (records.latest || records.previous) {
        rejectedRecords = structuredClone({ latest: records.latest ?? null, previous: records.previous ?? null });
        publish({ mode: 'incompatible', message: 'The saved recovery file cannot be loaded. It has been preserved. ' + [ ['Latest', records.latest], ['Previous', records.previous] ].filter(([, value]) => value).map(([label, value]) => label + ': ' + diagnoseRecoveryRecord(value).join('; ')).join(' | ') });
      } else {
        enabled = true;
        publish({ mode: 'ready', message: 'Device recovery ready' });
        if (dirtyBeforeReady) save();
      }
    } catch (error) {
      publish({ mode: 'error', message: 'Device recovery unavailable: ' + error.message });
      // Allow subsequent writes to retry without preventing gameplay.
      enabled = true;
    }
    return status;
  })();
  return {
    ready,
    getStatus: () => status,
    exportDiagnostics() {
      if (status.mode !== 'incompatible' || !rejectedRecords) return null;
      return JSON.stringify({ format: '40k-tactics-recovery-diagnostics', schemaVersion: 1,
        expectedGameStateVersion: GAME_STATE_VERSION,
        records: Object.fromEntries(Object.entries(rejectedRecords).map(([slot, record]) => [slot,
          record == null ? null : { reasons: diagnoseRecoveryRecord(record), record }])) }, null, 2);
    },
    save,
    saveForExternalReference() {
      if (status.mode === 'resume' || status.mode === 'incompatible') return;
      let record=null;
      try {
        record=createRecoveryRecord(session.getState(),now(),session.getCorrectionSnapshot?.());
        if(emergencyStorage){
          emergencyStorage.setItem(emergencyKey,JSON.stringify(record));
          ownedEmergencyRevision=record.revision;
        }
      } catch { /* IndexedDB recovery remains available if synchronous storage fails. */ }
      save(record);
    },
    async flush() { save(); while (writing) await writing; },
    async useThisWindow() {
      while (writing) await writing;
      try {
        const records = await store.load();
        expectedRevision = records.latest?.revision ?? records.latest?.savedAt ?? null;
        enabled = true; save();
      } catch (error) { publish({ mode: 'error', message: 'Device recovery unavailable: ' + error.message }); }
    },
    resume() {
      if (status.mode !== 'resume' || !validateRecoveryRecord(status.record)) return false;
      // Enable only after replacement so no fresh setup can overwrite the recovery slot.
      if(readEmergency()?.revision===status.record.revision)ownedEmergencyRevision=status.record.revision;
      session.replaceState(structuredClone(status.record.state),{correctionSnapshot:status.record.correctionSnapshot??null});
      enabled = true; save(); return true;
    },
    startFresh() { rejectedRecords = null; clearEmergency(); ownedEmergencyRevision=null; enabled = true; publish({ mode: 'ready', record: null, message: 'New session · previous recovery retained until your next action' }); },
    destroy() { destroyed = true; unsubscribe(); }
  };
}
