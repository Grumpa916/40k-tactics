// Portable evidence, not a reconstructed or simulated battle. No game commands,
// storage mutation, network requests or authentication data from the cloud client.
export const BATTLE_RECORD_EXPORT_VERSION = 1;

export function createBattleRecordExport(state, now = Date.now()) {
  if(!state?.battle || !Number.isInteger(state.version) || !Array.isArray(state.history))
    throw new Error('Open a saved or active battle before exporting.');
  const exportedAt = new Date(now).toISOString();
  const id = String(state.battle.id ?? 'battle').replace(/[^a-zA-Z0-9_-]/g, '-').slice(0,64) || 'battle';
  // The state is already the JSON-serializable persistence contract. Preserve
  // the actual saved fields, including nulls, zeros, IDs and event ordering.
  const json = JSON.stringify({
    format:'40k-tactics-battle-record',
    schemaVersion:BATTLE_RECORD_EXPORT_VERSION,
    stateVersion:state.version,
    exportedAt,
    state
  },null,2);
  return {filename:'40k-tactics-'+id+'-'+exportedAt.slice(0,10)+'.json',json};
}

export function downloadBattleRecord(file, documentRef = globalThis.document) {
  if(!documentRef?.body || !globalThis.URL?.createObjectURL)
    throw new Error('Browser download is unavailable.');
  const url=URL.createObjectURL(new Blob([file.json],{type:'application/json'}));
  const link=documentRef.createElement('a');
  try {
    link.href=url;
    link.download=file.filename;
    documentRef.body.appendChild(link);
    link.click();
  } finally {
    link.remove();
    // Safari may need the blob after the synchronous click returns.
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
}
