import {getRavenerModelState} from '../rules/ravener-model-state.js';
import { createEvent } from '../events/event.js';
import { appendHistoryEntry } from '../state/history.js';
import { UNIT_STATUS } from '../state/unit.js';
import { undoUnitCasualty } from './unit-casualty-transitions.js';
import { getLiveUnitVitals } from '../rules/live-unit-vitals.js';

function restoredStatus(state, unit) {
  if (unit.status !== UNIT_STATUS.DESTROYED) return unit.status;
  if (state.battlefieldMap?.declaredReserves?.[unit.id] === true && !unit.position) return UNIT_STATUS.RESERVES;
  return UNIT_STATUS.DEPLOYED;
}

export function adjustUnitWounds(state, { unitId, amount } = {}) {
  if (!state?.battle || state.battle.status !== 'active') {
    throw new Error('Wounds can only be adjusted during an active battle.');
  }
  if (!unitId) throw new TypeError('A unit id is required to adjust wounds.');
  if (!Number.isInteger(amount) || amount === 0) throw new TypeError('Wound adjustment must be a non-zero integer.');

  const unit = (state.units ?? []).find((item) => item.id === unitId);
  if (!unit) throw new Error('Unit not found: ' + unitId);
  if (unit.status === UNIT_STATUS.EMBARKED) throw new Error('Embarked unit wounds cannot be adjusted from the live battlefield controls.');

  const vitals = getLiveUnitVitals(state, unit);
  if (!Number.isFinite(vitals.wounds)) throw new Error('This unit does not have a tracked wound total.');

  const raveners=getRavenerModelState(state,unit);
  if(raveners&&!raveners.active)throw new Error('Ravener model identities are unresolved; confirm the surviving composition before adjusting wounds.');
  const mixedShields=vitals.stormShields?.mixed===true;
  if(mixedShields&&amount>0&&(vitals.woundCap==null||vitals.wounds+amount>vitals.woundCap))throw new Error('Undo the recorded Terminator casualty or confirm the surviving shield loadout before restoring wounds above its capacity.');
  const maximum = raveners ? raveners.woundCap : mixedShields ? vitals.woundCap : Number.isFinite(vitals.startingWounds) ? vitals.startingWounds : null;
  if(raveners&&amount>0&&vitals.wounds+amount>maximum&&raveners.count<5)throw new Error('Undo the recorded Ravener casualty before restoring wounds above the surviving models’ capacity.');
  const woundsBefore = vitals.wounds;
  const woundsAfter = Math.max(0, maximum == null ? woundsBefore + amount : Math.min(maximum, woundsBefore + amount));
  if (woundsAfter === woundsBefore) return state;

  const statusBefore = unit.status;
  const statusAfter = woundsAfter === 0 ? UNIT_STATUS.DESTROYED : restoredStatus(state, unit);
  // Restoring an incorrectly destroyed unit is a correction, not a healing
  // ability. For equal-wound models the aggregate total defines the minimum
  // surviving count. Never guess the identity of explicitly tracked casualties.
  const perModel = vitals.startingModels && maximum != null ? maximum / vitals.startingModels : null;
  const modelsBefore = vitals.models;
  let modelsAfter = modelsBefore;
  let correctedState = state, correctedUnit = unit;
  if (statusAfter === UNIT_STATUS.DESTROYED) {
    modelsAfter = 0;
  } else if (raveners) {
    modelsAfter=raveners.count;
  } else if (!mixedShields && amount > 0 && Number.isInteger(perModel) && perModel > 0 &&
      (statusBefore === UNIT_STATUS.DESTROYED || (Number.isInteger(modelsBefore) && woundsAfter > modelsBefore * perModel))) {
    const required = Math.min(vitals.startingModels, Math.ceil(woundsAfter / perModel));
    modelsAfter = statusBefore === UNIT_STATUS.DESTROYED ? required : Math.max(modelsBefore, required);
    const trackedCount = unit.liveWargear?.modelsRemaining;
    if (unit.liveWargear?.activeSelections && trackedCount !== modelsAfter) {
      if (unit.liveWargear.undoSnapshot && trackedCount === modelsAfter - 1) {
        correctedState = undoUnitCasualty(state, {unitId});
        correctedUnit = correctedState.units.find(item => item.id === unitId);
        const restored = getLiveUnitVitals(correctedState, correctedUnit);
        if (restored.models !== modelsAfter) throw new Error('Undo the recorded casualty before adjusting its wounds.');
      } else {
        throw new Error('Restore the recorded model equipment with Undo last casualty first; the app cannot guess the surviving loadout.');
      }
    }
  } else if (statusBefore === UNIT_STATUS.DESTROYED) {
    if (unit.liveWargear?.activeSelections) throw new Error('Undo the recorded casualty before restoring wounds; the surviving loadout is unknown.');
    // Older saves may track wounds but not model totals. Preserve the existing
    // wound/status correction without inventing a model count.
    modelsAfter = null;
  }
  const unitAfter = { ...correctedUnit, wounds: woundsAfter, status: statusAfter,
    ...(statusAfter !== UNIT_STATUS.DESTROYED && Number.isInteger(modelsAfter) && modelsAfter !== modelsBefore
      ? { currentStrength: modelsAfter } : {}),
    ...(statusBefore === UNIT_STATUS.DESTROYED && statusAfter !== UNIT_STATUS.DESTROYED && modelsAfter == null
      ? { currentStrength: null } : {}) };

  const event = createEvent('unit.wounds_adjusted', {
    unitId,
    playerId: unit.ownerId,
    amount: woundsAfter - woundsBefore,
    woundsBefore,
    woundsAfter,
    statusBefore,
    statusAfter,
    modelsBefore,
    modelsAfter,
    round: state.battle?.round ?? 0,
    turn: state.turn ?? 0,
    phase: state.phase ?? null,
    reason: 'Manual live-state correction'
  });

  return appendHistoryEntry({
    ...correctedState,
    units: correctedState.units.map((item) => item.id === unitId ? unitAfter : item)
  }, event);
}
