import { buildAttackProfile } from './combat-profile.js';
import { getContextualWeaponProfile } from './contextual-weapon-abilities.js';
import { getWoundBracketModifiers } from './wound-bracket.js';

// Threshold conventions: positive modifiers worsen the required roll.
// Preserve the established forecast arithmetic; tabletop adjudication remains authoritative.
export function targetAfterModifier(target, modifier = 0) {
  const cappedModifier = Math.min(1, Math.max(-1, modifier));
  return Math.min(6, Math.max(2, target + cappedModifier));
}

export function woundTarget(strength, toughness) {
  if (strength >= toughness * 2) return 2;
  if (strength > toughness) return 3;
  if (strength === toughness) return 4;
  if (strength * 2 <= toughness) return 6;
  return 5;
}

export function resolveSaveTargets(profile, saveModifier = profile.saveModifier ?? 0) {
  const armour = Math.min(7, Math.max(2, profile.save + (-profile.ap) +
    Math.min(1, Math.max(-1, saveModifier))));
  const invulnerable = profile.invulnerableSave;
  const best = invulnerable !== null && invulnerable < armour ? invulnerable : armour;
  return Object.freeze({ armour, invulnerable, best });
}

export function saveFailureProbability(profile, saveModifier = profile.saveModifier ?? 0) {
  const { best: target } = resolveSaveTargets(profile, saveModifier);
  const failure = target > 6 ? 1 : (target - 1) / 6;
  if (target > 6) return 1;
  if (profile.saveRerollCount !== null) return failure;
  if (profile.saveReroll === "failed") return failure * failure;
  if (profile.saveReroll === "ones") return Math.max(0, failure - (1 / 6) + (failure / 6));
  return failure;
}

// Resolve the same inputs once for scalar and allocation/distribution forecasts.
// Keep the contextual skill characteristic separate from the effective dice target.
// Base here means normalized input, not necessarily the original printed datasheet.
export function resolveAttackContext({ attacker, target, weapon, attackerRemainingWounds = attacker?.wounds } = {}) {
  const baseProfile = buildAttackProfile({ attacker, target, weapon });
  const profile = getContextualWeaponProfile({ attacker, target, profile: baseProfile });
  const woundBracket = getWoundBracketModifiers(attacker, { remainingWounds: attackerRemainingWounds });
  const bracketHitModifier = profile.ignoreHitModifiers ? 0 : woundBracket.hitModifier;
  const hitModifier = profile.hitModifier + bracketHitModifier;
  const rolls = Object.freeze({
    hit: profile.torrent ? null : targetAfterModifier(profile.hitTarget, hitModifier),
    wound: targetAfterModifier(woundTarget(profile.strength, profile.toughness), profile.woundModifier),
    save: resolveSaveTargets(profile)
  });
  const modifierChanges=[...(profile.modifierChanges??[])];
  if(bracketHitModifier) modifierChanges.push(Object.freeze({
    field:'hitModifier',before:profile.hitModifier,after:hitModifier,source:'Damaged profile: recorded remaining wounds'
  }));
  return Object.freeze({ baseProfile, profile, hitModifier, bracketHitModifier, woundBracket, rolls,
    modifierChanges:Object.freeze(modifierChanges) });
}
