import { drawSecondaryMission, getSecondaryMissionMode } from '../rules/secondary-mission-lifecycle.js';

const normalize = value => String(value ?? '').toLowerCase().normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

// Only correct observed dictation variants of known Tactical card names.
const spokenCardAliases = new Map([
  ['assassinate', 'assassination'],
  ['attempting target', 'a tempting target'],
  ['display of mike', 'display of might']
]);

export function previewSpokenSecondaryPair(state, transcript, definitions, perspectivePlayerId) {
  if (state?.phase !== 'command') throw new Error('Record Tactical cards during Command phase.');
  const spoken = String(transcript ?? '').trim().replace(/[.!?]+$/, '');
  const explicitMine = /^(?:my|our|i drew|we drew)\b/i.test(spoken);
  const explicitOpponent = /^(?:the )?opponent(?:'s)?\b/i.test(spoken);
  const activePlayerId = state.activePlayer ?? state.battle?.activePlayerId;
  const players = state.players ?? [];
  const playerId = explicitMine ? perspectivePlayerId :
    explicitOpponent ? players.find(player => player.id !== perspectivePlayerId)?.id : activePlayerId;
  if (!playerId || playerId !== activePlayerId)
    throw new Error('Tactical cards must belong to the active player in their Command phase.');
  if (getSecondaryMissionMode(state, playerId) !== 'tactical')
    throw new Error('This voice entry is for Tactical secondary cards only.');
  const names = spoken
    .replace(/^(?:the )?(?:opponent(?:'s)?|my|our|i drew|we drew)\s*/i, '')
    .replace(/^(?:(?:secondary|secondaries)(?:\s+(?:objectives?|cards?))?|cards?|objectives?)\s*(?:drawn|were|are|was|is)?\s*/i, '')
    .replace(/^(?:drew|drawn|were|are|was|is)\s*/i, '')
    .split(/\s+and\s+|\s*,\s*/i).map(name => name.trim()).filter(Boolean);
  if (names.length !== 2) throw new Error('Say two card names, for example “Cleanse and Plunder”.');
  const catalog = (definitions ?? []).filter(item => item?.category === 'secondary')
    .filter((item, index, all) => all.findIndex(other => other.id === item.id) === index);
  const matches = names.map(name => {
    const spokenName = normalize(name);
    const exact = catalog.filter(item => normalize(item.name) === spokenName);
    const canonical = spokenCardAliases.get(spokenName);
    const found = exact.length ? exact : catalog.filter(item => normalize(item.name) === canonical);
    if (found.length !== 1) throw new Error('Could not uniquely match “' + name + '” to the secondary catalog. Use manual entry.');
    return found[0];
  });
  if (matches[0].id === matches[1].id) throw new Error('The two cards must be different.');
  const round = state.battle?.round ?? 0, turn = state.turn ?? 0;
  // Validate both draws against the existing game rules before saving either.
  const first = drawSecondaryMission(state, { definition: matches[0], playerId, round, turn });
  drawSecondaryMission(first, { definition: matches[1], playerId, round, turn });
  return { playerId, definitions: matches, round, turn, transcript: spoken };
}

/* Safari can leave a speech session open without result, error or end events.
   Keep a bounded session and detach late callbacks before restoring the UI.
   An optional preflight lets iPad Safari try its speechSynthesis audio-session reset
   before recognition, while retaining the normal path for everyone else. */
export function createSecondarySpeechCapture(Recognition, {
  onTranscript = () => {}, onFailure = () => {}, onEnded = () => {}, onStage = () => {},
  timeoutMs = 15000, preflightTimeoutMs = 4000, preflight = null,
  schedule = setTimeout, cancel = clearTimeout
} = {}) {
  let current = null;
  let preparing = false;
  let preflightCleanup = null;
  let timer = null;
  let stage = 'starting';
  function release(abort = false) {
    const session = current;
    current = null;
    preparing = false;
    if (timer !== null) { cancel(timer); timer = null; }
    const cleanup = preflightCleanup;
    preflightCleanup = null;
    try { cleanup?.(); } catch { /* The cue may already have ended. */ }
    if (!session) return;
    session.onstart = null;
    session.onaudiostart = null;
    session.onaudioend = null;
    session.onspeechstart = null;
    session.onspeechend = null;
    session.onnomatch = null;
    session.onresult = null;
    session.onerror = null;
    session.onend = null;
    if (abort) {
      try { session.abort?.(); } catch { /* Safari may already have closed it. */ }
    }
  }
  function openRecognition() {
    let session;
    try {
      session = new Recognition();
      current = session;
      stage = 'starting';
      onStage(stage);
      session.lang = 'en-US';
      session.continuous = false;
      session.interimResults = false;
      session.maxAlternatives = 1;
      session.onstart = () => {
        if (current !== session) return;
        stage = 'started'; onStage(stage);
      };
      session.onaudiostart = () => {
        if (current !== session) return;
        stage = 'audio'; onStage(stage);
      };
      session.onaudioend = () => {
        if (current !== session) return;
        stage = 'audio-ended'; onStage(stage);
      };
      session.onspeechstart = () => {
        if (current !== session) return;
        stage = 'speech'; onStage(stage);
      };
      session.onspeechend = () => {
        if (current !== session) return;
        stage = 'speech-ended'; onStage(stage);
      };
      session.onnomatch = () => {
        if (current !== session) return;
        stage = 'no-match'; onStage(stage);
      };
      session.onresult = result => {
        if (current !== session) return;
        const transcript = result.results?.[0]?.[0]?.transcript ?? '';
        // Let a successful one-shot recognition end naturally in Safari.
        release(false);
        onTranscript(transcript);
      };
      session.onerror = result => {
        if (current !== session) return;
        const lastStage = stage;
        release(false);
        onFailure('Microphone: ' + (result.error ?? 'unavailable') + ' (last stage: ' + lastStage + ').');
      };
      session.onend = () => {
        if (current !== session) return;
        release(false);
        onEnded();
      };
      session.start();
      if (current === session) timer = schedule(() => {
        if (current !== session) return;
        release(true);
        onFailure('No transcript after 15 seconds (' + stage + '). Use iPad Dictation in the text field. If Safari remains deaf, fully close and reopen Safari.');
      }, timeoutMs);
      return true;
    } catch (error) {
      const lastStage = stage;
      release(true);
      onFailure((error?.message ?? String(error)) + ' (last stage: ' + lastStage + ').');
      return false;
    }
  }
  return {
    get listening() { return preparing || current !== null; },
    start() {
      release(true);
      if (!preflight) return openRecognition();
      preparing = true;
      stage = 'preparing';
      onStage(stage);
      timer = schedule(() => {
        if (!preparing) return;
        release(true);
        onFailure('Safari audio cue stalled. Use iPad Dictation in the text field.');
      }, preflightTimeoutMs);
      try {
        const cleanup = preflight({
          ready: () => {
            if (!preparing) return;
            preparing = false;
            if (timer !== null) { cancel(timer); timer = null; }
            preflightCleanup = null;
            openRecognition();
          },
          fail: message => {
            if (!preparing) return;
            release(true);
            onFailure(message || 'Safari audio cue failed. Use iPad Dictation in the text field.');
          }
        });
        if (preparing && typeof cleanup === 'function') preflightCleanup = cleanup;
        return this.listening;
      } catch (error) {
        release(true);
        onFailure(error?.message ?? String(error));
        return false;
      }
    },
    stop() { release(true); },
    destroy() { release(true); }
  };
}
