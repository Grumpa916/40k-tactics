const PHASE_NAMES = Object.freeze({
  command: "command",
  movement: "movement",
  shooting: "shooting",
  charge: "charge",
  fight: "fight"
});

function normalize(value) {
  return String(value ?? "").trim().toLowerCase();
}

function phaseMatchesTiming(timing, phase) {
  const name = PHASE_NAMES[normalize(phase)];
  return Boolean(name && new RegExp(`\\b${name}\\b`).test(timing));
}

function turnMatchesTiming(timing, phase, isYourTurn) {
  if (isYourTurn == null || /\beither turn\b|\bany phase\b/.test(timing)) return true;

  // “Opponent Shooting or Fight phase” means the opponent's Shooting phase,
  // plus either player's Fight phase.
  if (normalize(phase) === "fight" && /\bopponent\b/.test(timing) &&
      /\bshooting\b.*\bor\b.*\bfight\b/.test(timing)) return true;

  if (/\bopponent\b/.test(timing)) return !isYourTurn;
  if (/\byour\b/.test(timing)) return isYourTurn;
  return true;
}

export function isStratagemTimingRelevant(stratagem, phase, { isYourTurn } = {}) {
  // Honoured Interred modifies friendly attacks, not incoming shooting.
  if (normalize(stratagem?.name) === "honoured interred" && normalize(phase) === "shooting" && isYourTurn === false) return false;
  const timing = normalize(stratagem?.timing);
  const phaseName = normalize(phase);
  // start_turn/end_turn are app workflow steps, not rules phases. A stratagem
  // timed for "any phase" is only relevant during a real battle phase.
  if (!PHASE_NAMES[phaseName]) return false;
  const explicitPhases = Array.isArray(stratagem?.phases) ? stratagem.phases.map(normalize) : [];
  const phaseMatches = explicitPhases.length
    ? explicitPhases.includes(phaseName)
    : timing.includes("any phase") || phaseMatchesTiming(timing, phaseName);

  return phaseMatches && turnMatchesTiming(timing, phaseName, isYourTurn);
}
