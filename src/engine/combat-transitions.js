import { isTesseractVault, ctanPowerName, getSelectedCtanPowers } from '../rules/necron-ctan-powers.js';
import { attackCasualties } from '../rules/attack-casualties.js';
import { getReviewedWeaponMode, getAlternateWeaponModeBlock, allocateWeaponMode } from '../rules/alternate-weapon-mode.js';
import { getPendingEmergencyDisembarks } from '../rules/emergency-disembark.js';
import { getAttackReviewSnapshot } from '../rules/review-context-snapshot.js';
import { getProbabilisticUnitProfile, getDatasheetWeaponOptions } from '../rules/saved-roster-combat-profile.js';
import { getShootingEngagementContext } from '../rules/shooting-engagement-rules.js';
import { getCombatFormationWeaponOptions } from '../rules/saved-roster-combat-profile.js';
import { getCombatFormationRoot } from '../rules/battle-unit-reference.js';
import { getLiveUnitVitals } from '../rules/live-unit-vitals.js';
import { captureConferredEffectsOnDestruction } from '../rules/recorded-combat-rules.js';
import { validatePrecisionAllocation } from '../rules/precision-allocation.js';
import { isCombatActivationFinished } from "../rules/combat-activation-state.js";
import { UNIT_STATUS } from "../state/unit.js";
import { createEvent } from "../events/event.js";
import { appendHistoryEntry } from "../state/history.js";
import { isMeleeWeapon } from "../rules/weapon-rules.js";
import { resolveAttack } from "../rules/attack-resolution.js";
import { buildAttackProfile } from "../rules/combat-profile.js";
import { getDamageOutcomeDistribution } from "../rules/damage-outcome-distribution.js";
import { isFallBackActionRestricted } from "../rules/fall-back-permissions.js";
import { weaponIsHazardous, getFiringDeckWeaponOptions, getPendingFiringDeckHazardous, firingDeckHazardsResolved, isFiringDeckPassengerShootingRestricted } from "../rules/firing-deck.js";

function wasActivatedToShootThisTurn(state, unitId) {
  const history = Array.isArray(state?.history) ? state.history : [];
  return history.some((event) =>
    event?.type === "shooting.unit_activated" &&
    event?.payload?.unitId === unitId &&
    event?.payload?.round === state?.battle?.round &&
    event?.payload?.turn === state?.turn &&
    (event?.payload?.actionType ?? "shoot") === "shoot"
  );
}

function wasActivatedToFightThisTurn(state, unitId) {
  const history = Array.isArray(state?.history) ? state.history : [];
  return history.some((event) =>
    event?.type === "fight.unit_activated" &&
    event?.payload?.unitId === unitId &&
    event?.payload?.round === state?.battle?.round &&
    event?.payload?.turn === state?.turn &&
    (event?.payload?.actionType ?? "fight") === "fight"
  );
}

export function resolveUnitAttack(state, {
  attackerId,
  targetId,
  allocationTargetId = null,
  weapon,
  combinedResult = false,
  actualDamage = null,
  firingDeckSelectionConfirmed=false,
  targetCover,
  targetCoverAssumed=false,
  random
} = {}) {
  if (getPendingEmergencyDisembarks(state).length) throw new Error('Resolve pending Emergency Disembark before continuing attacks or finishing the activation.');
  if (!attackerId || !targetId) throw new TypeError("Attacker and target unit ids are required.");
  if (targetCover!==undefined && (typeof targetCover!=='boolean'||state.phase!=='shooting'||combinedResult||actualDamage===null))
    throw new Error('Cover context is for a manual ranged attack only.');
  if(typeof targetCoverAssumed!=='boolean'||(targetCoverAssumed&&targetCover!==true))
    throw new Error('An assumed cover context requires an in-cover forecast.');
  if (typeof combinedResult !== 'boolean') throw new TypeError('Combined result flag must be boolean.');
  if (combinedResult === true) {
    if (weapon || allocationTargetId || firingDeckSelectionConfirmed || !Number.isInteger(actualDamage) || actualDamage < 0)
      throw new Error('Total damage requires a confirmed non-negative result, without a weapon, Precision allocation or Firing Deck selection.');
  } else if (!weapon) throw new TypeError("A weapon profile is required.");
  if(state.phase==='shooting'&&getPendingFiringDeckHazardous(state).some(pending=>pending.transportId!==attackerId)) throw new Error('Resolve the previous transport’s Firing Deck Hazardous results first.');
  if(state.phase==='shooting'&&firingDeckHazardsResolved(state,attackerId)) throw new Error('All attacks must precede Firing Deck Hazardous resolution. Finish this unit.');
  if (isCombatActivationFinished(state, attackerId)) throw new Error("This unit has finished its activation for this phase and turn.");
  if (attackerId === targetId) throw new Error("Attacker and target must be different units.");
  if (!state.battle || state.battle.status !== "active") throw new Error("Battle must be active.");
  if (state.phase !== "shooting" && state.phase !== "fight") {
    throw new Error("Attacks may only be resolved in shooting or fight.");
  }
  if(state.phase==='shooting'&&isFiringDeckPassengerShootingRestricted(state,attackerId)) throw new Error('Passenger cannot shoot independently this turn after Firing Deck.');
  if (state.phase === "shooting" && isFallBackActionRestricted(state, attackerId)) {
    throw new Error("A unit that Fell Back cannot shoot this turn.");
  }
  if (state.phase === "shooting" && !wasActivatedToShootThisTurn(state, attackerId)) {
    throw new Error("Shooting attack requires the unit to be activated first.");
  }
  if (state.phase === "fight" && !wasActivatedToFightThisTurn(state, attackerId)) {
    throw new Error("Fight attack requires the unit to be activated first.");
  }
  if (!combinedResult && state.phase === "shooting" && isMeleeWeapon(weapon)) {
    throw new Error("Shooting attacks require a ranged weapon.");
  }
  if (!combinedResult && state.phase === "fight" && !isMeleeWeapon(weapon)) {
    throw new Error("Fight attacks require a melee weapon.");
  }

  const attacker = state.units.find((unit) => unit.id === attackerId);
  const target = state.units.find((unit) => unit.id === targetId);
  if (!attacker || !target) throw new Error("Attacker and target units must exist.");
  if (attacker.status !== UNIT_STATUS.DEPLOYED || target.status !== UNIT_STATUS.DEPLOYED) {
    throw new Error("Attacker and target units must be deployed.");
  }

  if (combinedResult) {
    if (attacker.ownerId === target.ownerId || getCombatFormationRoot(state,attacker)?.id !== attackerId || getCombatFormationRoot(state,target)?.id !== targetId)
      throw new Error('Choose opposing deployed combat formations for total damage.');
    if (state.phase === 'shooting') {
      const options = getCombatFormationWeaponOptions(state,attacker,{type:'ranged'});
      // Check known engagement restrictions even when the exact weapon is unknown.
      // A permissive Close-Quarters probe checks restrictions common to all guns,
      // while confirmed weapon options also enforce their specific restrictions.
      const legal = options.length ? options.some(w=>getShootingEngagementContext(state,{attackerId,targetId,weapon:w}).eligible)
        : getShootingEngagementContext(state,{attackerId,targetId,weapon:{type:'ranged',characteristics:{closeQuarters:true}}}).eligible;
      if (!legal) throw new Error('No eligible shooting attack against this target in the recorded engagement. Review the tabletop state.');
    }
  }
  const firingDeckShot = state.phase === "shooting" && weapon?.firingDeck === true;
  const sourceAttacker = firingDeckShot ? attacker : weapon?.sourceUnitId
    ? state.units.find((unit) => unit.id === weapon.sourceUnitId)
    : attacker;
  if (firingDeckShot) {
    if(firingDeckSelectionConfirmed!==true) throw new Error('Confirm this model and its selected weapon on the tabletop.');
    const selected = getFiringDeckWeaponOptions(state,attacker).find(option=>option.id===weapon.id&&
      option.firingDeckPassengerId===weapon.firingDeckPassengerId&&option.firingDeckModelId===weapon.firingDeckModelId);
    if(!selected) throw new Error("Choose an eligible unused Firing Deck model and weapon within capacity.");
    if(weapon.hazardousBearerId && weapon.hazardousBearerId!==attacker.id) throw new Error("Firing Deck Hazardous damage belongs to the transport.");
    // Rebuild from the current legal option rather than trust supplied statistics.
    weapon=selected;
  } else {
    if (!sourceAttacker || sourceAttacker.status !== UNIT_STATUS.DEPLOYED) {
      throw new Error("The selected weapon source must be deployed.");
    }
    if (sourceAttacker.ownerId !== attacker.ownerId || getCombatFormationRoot(state, sourceAttacker)?.id !== attacker.id) {
      throw new Error("The selected weapon does not belong to this combat formation.");
    }
  }

  if(!combinedResult && isTesseractVault(state,sourceAttacker) && ctanPowerName(weapon) &&
     !getSelectedCtanPowers(state,sourceAttacker).includes(ctanPowerName(weapon)))
    throw new Error('Select this C’tan power before recording the Vault’s attacks.');

  const mode = combinedResult || firingDeckShot ? null : getReviewedWeaponMode(state,sourceAttacker,weapon);
  const modeBlock = combinedResult || firingDeckShot ? null : getAlternateWeaponModeBlock(state,sourceAttacker,weapon);
  if(modeBlock) throw new Error(modeBlock);
  if(mode){
    const canonical=getDatasheetWeaponOptions(state,sourceAttacker,{type:mode.type}).find(w=>w.name.toLowerCase()===mode.profile);
    if(canonical&&!canonical.quantityUncertain&&Number.isInteger(canonical.activeQuantity)){
      const allocated=allocateWeaponMode(state,sourceAttacker,canonical,weapon.weaponModeQuantity);
      weapon={...weapon,...allocated,id:weapon.id,name:weapon.name,profileName:canonical.name};
    } else if(weapon.weaponModeQuantity!=null) throw new Error('Confirm the surviving weapon quantity before allocating alternate modes.');
  }

  // Fight target legality is confirmed on the physical tabletop. Recorded Charge
  // engagements remain tactical/history context and must not hard-lock execution.
  const allocationTarget = validatePrecisionAllocation(state, { targetId, allocationTargetId, weapon });
  const damageTarget = allocationTarget ?? target;
  if (damageTarget.status !== UNIT_STATUS.DEPLOYED) {
    throw new Error("The selected damage allocation target must be deployed.");
  }

  if (actualDamage !== null && (!Number.isInteger(actualDamage) || actualDamage < 0)) {
    throw new TypeError("Actual damage must be a non-negative integer.");
  }
  let profile = null;
  let result = null;
  let expectedDamage = null;
  let reviewSnapshot = null;
  if (!combinedResult) try {
    const attackerProfile = getProbabilisticUnitProfile(state, sourceAttacker);
    const baseTarget = getProbabilisticUnitProfile(state, target,{incomingAttackerId:attackerId});
    const targetProfile = typeof targetCover==='boolean'
      ? {...baseTarget,characteristics:{...baseTarget.characteristics,cover:targetCover}} : baseTarget;
    profile = buildAttackProfile({
      attacker: attackerProfile,
      target: targetProfile,
      weapon
    });
    if (actualDamage === null) result = resolveAttack({ ...profile, random });
    const forecast = getDamageOutcomeDistribution({ attacker: attackerProfile, target: targetProfile, weapon });
    expectedDamage = forecast.expectedDamage;
    reviewSnapshot = getAttackReviewSnapshot(forecast,targetProfile,allocationTarget?.id);
  } catch (error) {
    // Live battles deliberately allow incomplete saved-roster profiles. When the
    // player supplies actual damage, preserve that authoritative table result
    // instead of blocking the event because baseline probability data is missing.
    if (actualDamage === null) throw error;
  }
  const recordedDamage = actualDamage ?? result.damage.totalDamage;
  const previousWounds = getLiveUnitVitals(state, damageTarget).wounds;
  const tracksWounds = Number.isFinite(previousWounds) && previousWounds >= 0;
  const nextWounds = tracksWounds
    ? Math.max(0, previousWounds - recordedDamage)
    : previousWounds;
  const casualties = actualDamage != null ? attackCasualties(state, damageTarget, nextWounds) : null;
  const previousStatus = damageTarget.status;
  const nextStatus = tracksWounds && nextWounds === 0
    ? UNIT_STATUS.DESTROYED
    : previousStatus;
  // Retain the pre-resolution formation count even for combined damage so
  // subsequent Cleave weapon forecasts can reuse the selection snapshot.
  const targetProfileForCount=state.phase==='fight'?getProbabilisticUnitProfile(state,target):null;
  const targetSelectionModels=targetProfileForCount?(Object.hasOwn(targetProfileForCount,'cleaveFormationModelCount')
    ?targetProfileForCount.cleaveFormationModelCount:targetProfileForCount.modelCount):null;
  const deferredAttachedEffects=nextStatus===UNIT_STATUS.DESTROYED&&previousStatus!==UNIT_STATUS.DESTROYED
    ?captureConferredEffectsOnDestruction(state,damageTarget):[];
  const event = createEvent("combat.attack_resolved", {
    ...(deferredAttachedEffects.length?{deferredAttachedEffects}:{}),
    attackerId,
    sourceAttackerId: sourceAttacker.id,
    sourceAttackerName: sourceAttacker.name ?? sourceAttacker.id,
    targetId,
    ...(state.phase==='fight'?{targetSelectionModels:targetSelectionModels??null}:{}),
    allocationTargetId: allocationTarget?.id ?? null,
    allocationTargetName: allocationTarget ? (allocationTarget.name ?? allocationTarget.id) : null,
    weaponId: combinedResult ? null : weapon.id,
    weaponName: combinedResult ? "Combined / unspecified weapons" : weapon.name ?? weapon.id,
    ...(combinedResult?{recordingMode:"combined",tabletopConfirmed:true}:{}),
    ...(mode ? {weaponModeKey:mode.key,weaponModeProfile:mode.profile,weaponModeQuantity:weapon.weaponModeQuantity??null}:{}),
    phase: state.phase,
    round: state.battle.round,
    turn: state.turn,
    profile,
    result,
    expectedDamage,
    ...(typeof targetCover==='boolean'?{targetCover,...(targetCoverAssumed?{targetCoverAssumed:true}:{})}:{}),
    reviewSnapshot,
    actualDamage: recordedDamage,
    firingDeck: firingDeckShot,
    hazardousWeapon: combinedResult ? null : weaponIsHazardous(weapon),
    hazardousBearerId: firingDeckShot && weaponIsHazardous(weapon) ? attacker.id : null,
    ...(firingDeckShot?{firingDeckPassengerId:weapon.firingDeckPassengerId,firingDeckModelId:weapon.firingDeckModelId,firingDeckSelectionKey:weapon.firingDeckSelectionKey,firingDeckSelectionConfirmed:true}:{}),
    stateDelta: {
      target: {
        unitId: damageTarget.id,
        ...(casualties ? { modelsBefore: casualties.modelsBefore, modelsAfter: casualties.modelsAfter } : {}),
        woundsBefore: previousWounds,
        woundsAfter: nextWounds,
        statusBefore: previousStatus,
        statusAfter: nextStatus
      }
    }
  });

  return appendHistoryEntry({
    ...state,
    units: state.units.map((unit) =>
      unit.id === damageTarget.id ? { ...unit, ...casualties?.patch, wounds: nextWounds, status: nextStatus } : unit
    )
  }, event);
}
