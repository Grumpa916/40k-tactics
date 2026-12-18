import {getRavenerModelState} from '../rules/ravener-model-state.js';
import { createEvent } from '../events/event.js';
import { appendHistoryEntry } from '../state/history.js';
import { UNIT_STATUS } from '../state/unit.js';
import { recordUnitCasualty, undoUnitCasualty } from './unit-casualty-transitions.js';
import { getCasualtyLoadoutState } from '../rules/live-casualty-loadout.js';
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


// Explicit tabletop correction, not combat damage. Reuse equipment-aware
// casualty transitions; never guess a mixed surviving loadout.
export function confirmUnitVitals(state, { unitId, wounds, models } = {}) {
  if(state?.battle?.status!=='active') throw new Error('Corrections require an active battle.');
  const unit=state.units?.find(item=>item.id===unitId);
  if(!unit||unit.status!==UNIT_STATUS.DEPLOYED) throw new Error('Select a living deployed unit.');
  const before=getLiveUnitVitals(state,unit);
  if(!Number.isInteger(wounds)||!Number.isInteger(models)||models<1||wounds<1||
      !Number.isInteger(before.startingModels)||!Number.isInteger(before.startingWounds)||
      models>before.startingModels||wounds>before.startingWounds) throw new Error('Confirm valid positive wounds and model totals within starting strength.');
  const perModel=before.startingWounds/before.startingModels;
  if(getRavenerModelState(state,unit)||before.stormShields?.mixed||!Number.isInteger(perModel)||perModel<1)
    throw new Error('Mixed wound profiles require the equipment-aware casualty and wound controls.');
  if(wounds<models||wounds>models*perModel) throw new Error('Remaining wounds do not fit the confirmed surviving model count.');
  let next=state,current=unit;
  let casualty=getCasualtyLoadoutState(next,current);
  if(!Number.isInteger(casualty.currentModels)) throw new Error('Surviving composition is unknown.');
  if(models!==casualty.currentModels&&casualty.requiresIdentity) throw new Error('Choose the removed model equipment using the casualty controls first.');
  // An older save with no confirmed count may use its starting loadout as the
  // baseline only if no separate surviving equipment record contradicts it.
  if(before.models==null&&unit.liveWargear?.activeSelections&&
     unit.liveWargear.modelsRemaining!==models) throw new Error('Confirm surviving equipment before changing the unknown model count.');
  while(casualty.currentModels>models) {
    if(casualty.requiresIdentity) throw new Error('Choose the removed model equipment using the casualty controls first.');
    next=recordUnitCasualty(next,{unitId});
    current=next.units.find(item=>item.id===unitId);
    casualty=getCasualtyLoadoutState(next,current);
  }
  while(casualty.currentModels<models) {
    if(!casualty.canUndo) throw new Error('Restore the removed model equipment with Undo last casualty before increasing the model count.');
    next=undoUnitCasualty(next,{unitId});
    current=next.units.find(item=>item.id===unitId);
    casualty=getCasualtyLoadoutState(next,current);
    if(!Number.isInteger(casualty.currentModels)) throw new Error('Restored composition is unknown.');
  }
  // The displayed vitals may be clamped to the surviving model cap while
  // the saved raw unit.wounds is stale. Reaffirming the visible values is a
  // real correction in that case, not a no-op.
  if(before.wounds===wounds&&before.models===models&&next===state&&
      unit.wounds===wounds&&unit.currentStrength===models) return state;
  const unitAfter={...current,wounds,currentStrength:models,status:UNIT_STATUS.DEPLOYED};
  return appendHistoryEntry({...next,units:next.units.map(item=>item.id===unitId?unitAfter:item)},createEvent('unit.wounds_adjusted',{
    unitId,playerId:unit.ownerId,amount:Number.isFinite(before.wounds)?wounds-before.wounds:null,
    woundsBefore:before.wounds,woundsAfter:wounds,modelsBefore:before.models,modelsAfter:models,
    statusBefore:unit.status,statusAfter:unitAfter.status,round:state.battle.round??0,turn:state.turn??0,phase:state.phase??null,
    reason:'Manual live-state correction',confirmedTotals:true
  }));
}
