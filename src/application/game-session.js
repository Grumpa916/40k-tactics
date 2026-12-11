import { executeCommand } from "../engine/command-engine.js";
import { GAME_STATE_VERSION } from "../state/version.js";
import { describeSessionCorrection } from './session-correction.js';

// Device recovery may restore one safe correction alongside its exact saved state.
function correctionAnchor(state) {
  const last=state.history?.at(-1);
  return {version:state.version,battleId:state.battle?.id??null,phase:state.phase,turn:state.turn,
    round:state.battle?.round??null,historyLength:state.history?.length??0,lastEventId:last?.id??null,lastEventType:last?.type??null};
}
function restoreCorrection(snapshot,record) {
  if(!record||typeof record.label!=='string'||typeof record.detail!=='string'||!record.previous)return null;
  const before=record.previous;
  if(snapshot.battle?.status!=='active'||before.battle?.status!=='active'||
    before.version!==snapshot.version||before.battle?.id!==snapshot.battle?.id||
    before.phase!==snapshot.phase||before.turn!==snapshot.turn||before.battle?.round!==snapshot.battle?.round||
    !['units','players','history','objectives'].every(key=>Array.isArray(before[key]))||
    JSON.stringify(record.anchor)!==JSON.stringify(correctionAnchor(snapshot)))return null;
  try{return {previous:JSON.parse(JSON.stringify(before)),after:snapshot,label:record.label,detail:record.detail};}
  catch{return null;}
}

export function createGameSession(initialState, { commandExecutor = executeCommand } = {}) {
  if (!initialState || typeof initialState !== "object") {
    throw new TypeError("A game state is required.");
  }
  if (typeof commandExecutor !== "function") {
    throw new TypeError("A command executor function is required.");
  }

  let state = initialState;
  let correction = null;
  const subscribers = new Set();

  const notify = () => {
    for (const listener of subscribers) {
      listener(state);
    }
  };

  function rememberCorrection(previous,nextState,description,commands) {
    if(nextState===previous)return;
    if(commands.every(command=>['turn_clock.start','turn_clock.pause'].includes(command.type))&&correction?.after===previous){
      // Preserve elapsed time AND its recorded clock history, without preserving
      // later gameplay events or rolling clocks backwards on correction.
      const suffix=(nextState.history??[]).slice(previous.history?.length??0);
      correction={...correction,after:nextState,previous:{...correction.previous,timers:nextState.timers,
        history:[...(correction.previous.history??[]),...suffix]}};
      return;
    }
    correction=description?{previous,after:nextState,...description}:null;
  }

  return Object.freeze({
    getState() {
      return state;
    },

    replaceState(restoredState, { correctionSnapshot = null } = {}) {
      if (!restoredState || typeof restoredState !== "object" || Array.isArray(restoredState)) {
        throw new TypeError("A restored game-state object is required.");
      }
      if (restoredState.version !== GAME_STATE_VERSION) {
        throw new Error("Cannot restore game-state version " + restoredState.version +
          "; this app supports version " + GAME_STATE_VERSION + ".");
      }
      let snapshot;
      try {
        snapshot = JSON.parse(JSON.stringify(restoredState));
      } catch {
        throw new TypeError("The restored game state must be JSON-serializable.");
      }
      if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) {
        throw new TypeError("The restored game state must be a JSON object.");
      }
      state = snapshot;
      correction = restoreCorrection(snapshot,correctionSnapshot);
      notify();
      return state;
    },

    dispatch(command, context = {}) {
      const previous = state;
      const nextState = commandExecutor(state, command, context);
      if (!nextState || typeof nextState !== "object") {
        throw new TypeError("A command executor must return a game state.");
      }
      const description = describeSessionCorrection(command, previous);
      rememberCorrection(previous,nextState,description,[command]);
      state = nextState;
      notify();
      return state;
    },

    dispatchBatch(commands, context = {}) {
      if (!Array.isArray(commands) || commands.length === 0) {
        throw new TypeError("A non-empty command batch is required.");
      }
      const previous = state;
      let nextState = state;
      let description = null;
      for (const command of commands) {
        if (!description) description = describeSessionCorrection(command, nextState);
        const candidate = commandExecutor(nextState, command, context);
        if (!candidate || typeof candidate !== "object") {
          throw new TypeError("A command executor must return a game state.");
        }
        nextState = candidate;
      }
      rememberCorrection(previous,nextState,description,commands);
      state = nextState;
      notify();
      return state;
    },

    getLastCorrection() {
      return correction ? { label: correction.label, detail: correction.detail } : null;
    },

    getCorrectionSnapshot() {
      if(!correction||correction.after!==state||state.battle?.status!=='active'||
        correction.previous.battle?.status!=='active'||correction.previous.phase!==state.phase||
        correction.previous.turn!==state.turn||correction.previous.battle?.round!==state.battle?.round)return null;
      return {previous:correction.previous,label:correction.label,detail:correction.detail,anchor:correctionAnchor(state)};
    },

    undoLastAction() {
      if (!correction || correction.after !== state) return false;
      // Correct only the immediately preceding action; clocks never run backwards.
      state = { ...correction.previous, timers: state.timers };
      correction = null;
      notify();
      return true;
    },

    subscribe(listener) {
      if (typeof listener !== "function") {
        throw new TypeError("A session subscriber must be a function.");
      }
      subscribers.add(listener);
      return () => subscribers.delete(listener);
    }
  });
}
