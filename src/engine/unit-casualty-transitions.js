import {getRavenerModelState,RAVENER_ROLE_SLOT} from '../rules/ravener-model-state.js';
import {getLiveUnitVitals} from '../rules/live-unit-vitals.js';
import { createEvent } from '../events/event.js';
import { appendHistoryEntry } from '../state/history.js';
import { UNIT_STATUS } from '../state/unit.js';
import { getTyranidWargearRuleSet } from '../data/tyranid-wargear-rules.js';
import { getBattleRosterUnit } from '../rules/battle-unit-reference.js';
import {
  getCasualtyLoadoutState,
  normalizeCasualtySelectionName
} from '../rules/live-casualty-loadout.js';

function decrement(values, selectionName, amount = 1) {
  const key = normalizeCasualtySelectionName(selectionName);
  if (!key || !Number.isInteger(amount) || amount <= 0) return;
  const before = values[key] ?? 0;
  if (before < amount) throw new Error('Casualty loadout quantity is inconsistent for ' + selectionName + '.');
  values[key] = before - amount;
}

function cloneLiveWargear(value) {
  if (!value || typeof value !== 'object') return null;
  return {
    ...value,
    activeSelections: value.activeSelections ? { ...value.activeSelections } : undefined,
    undoSnapshot: value.undoSnapshot ? {
      ...value.undoSnapshot,
      liveWargearBefore: cloneLiveWargear(value.undoSnapshot.liveWargearBefore)
    } : null
  };
}

function reviewedPerModelSelectionKeys(ruleSet) {
  const keys = new Set();
  const add = (item) => {
    if (!item?.perModel) return;
    const key = normalizeCasualtySelectionName(item.name);
    if (key) keys.add(key);
  };
  for (const item of ruleSet?.fixed ?? []) add(item);
  for (const item of ruleSet?.optional ?? []) add(item);
  for (const slot of ruleSet?.slots ?? []) {
    if (!slot?.perModel) continue;
    for (const choice of slot.choices ?? []) add({ ...choice, perModel: slot.perModel });
  }
  return keys;
}

function explicitPerModelSelections(rosterUnit, ruleSet, currentModels, activeSelections) {
  const reviewedKeys = reviewedPerModelSelectionKeys(ruleSet);
  const values = new Map();
  for (const item of rosterUnit?.equippedWeapons ?? []) {
    const name = item?.selectionName ?? item?.name;
    const key = normalizeCasualtySelectionName(name);
    const liveQuantity = key ? activeSelections?.[key] : null;
    const rosterQuantity = Number(item?.quantity);
    const explicitlyPerModel = Number(item?.casualtyPerModel);
    // Infer one-per-model only when the live amount exactly matches every current model.
    // Mixed or partial loadouts remain unidentified and keep their selector flow.
    const perModel = Number.isInteger(explicitlyPerModel) && explicitlyPerModel > 0
      ? explicitlyPerModel
      : Number.isInteger(currentModels) && currentModels > 0 &&
        (Number.isInteger(liveQuantity) ? liveQuantity : rosterQuantity) === currentModels ? 1 : null;
    if (!Number.isInteger(perModel) || perModel <= 0) continue;
    if (!key || reviewedKeys.has(key)) continue;
    const current = values.get(key);
    if (!current || perModel > current.perModel) values.set(key, { name, perModel });
  }
  return [...values.values()];
}

export function recordUnitCasualty(state, {
  unitId,
  slotSelections = {},
  optionalSelections = {}
} = {}) {
  if (!unitId) throw new TypeError('A unit id is required to record a casualty.');
  if (!state?.battle || state.battle.status !== 'active') {
    throw new Error('Casualties can only be recorded during an active battle.');
  }
  const unit = (state.units ?? []).find((item) => item.id === unitId);
  if (!unit) throw new Error('Casualty unit not found: ' + unitId);
  if (unit.status !== UNIT_STATUS.DEPLOYED) {
    throw new Error('Only a deployed unit can record a model casualty.');
  }

  const shieldVitals=getLiveUnitVitals(state,unit);
  if(shieldVitals.stormShields?.mixed&&shieldVitals.models!=null&&shieldVitals.models<shieldVitals.startingModels&&shieldVitals.stormShields.activeShields==null)throw new Error('Surviving Terminator shield loadout is unknown; review the saved model identities before recording another casualty.');
  const casualty = getCasualtyLoadoutState(state, unit);
  if (!casualty?.canRecordCasualty) {
    throw new Error('This unit does not have another multi-model casualty to record.');
  }
  const rosterUnit = getBattleRosterUnit(state, unit);
  const ruleSet = getTyranidWargearRuleSet(rosterUnit?.datasheetId);
  const activeSelections = { ...casualty.activeSelections };
  const removedSelections = [];
  const raveners=getRavenerModelState(state,unit);
  let removedRole=null,ravenerWoundsAfter=null;
  if(raveners){
    if(!raveners.active)throw new Error('Confirm surviving Ravener model identities before recording casualties.');
    const choices=raveners.composition.filter(r=>raveners.active[r.key]>0);
    removedRole=choices.length===1?choices[0]:choices.find(r=>normalizeCasualtySelectionName(r.name)===normalizeCasualtySelectionName(slotSelections[RAVENER_ROLE_SLOT]));
    if(!removedRole)throw new Error('Choose which Ravener model was removed.');
    Object.assign(activeSelections,raveners.active);
    decrement(activeSelections,removedRole.name);
    removedSelections.push(removedRole.name);
    const cap=raveners.woundCap-removedRole.wounds;
    ravenerWoundsAfter=Math.min(cap,getLiveUnitVitals(state,unit).wounds??cap);
  } else {

  // Explicit fixed-profile loadouts can declare per-model ownership even when
  // there is no reviewed selectable-wargear rule set. This keeps acceptance
  // fixtures and imported fixed profiles model-aware without guessing globally.
  for (const item of explicitPerModelSelections(rosterUnit, ruleSet, casualty.currentModels, activeSelections)) {
    decrement(activeSelections, item.name, item.perModel);
    removedSelections.push(item.name);
  }

  // Fixed per-model equipment always leaves with the removed model.
  for (const item of ruleSet?.fixed ?? []) {
    if (!item?.perModel) continue;
    decrement(activeSelections, item.name, item.perModel);
    removedSelections.push(item.name);
  }

  // Each per-model slot loses exactly the selection carried by the removed
  // model. Homogeneous slots are automatic; mixed slots require one table-side tap.
  for (const slot of ruleSet?.slots ?? []) {
    if (!slot?.perModel) continue;
    const active = (slot.choices ?? []).filter((choice) =>
      (activeSelections[normalizeCasualtySelectionName(choice.name)] ?? 0) > 0
    );
    if (!active.length) continue;
    let chosen = active[0];
    if (active.length > 1) {
      const requested = slotSelections?.[slot.id];
      chosen = active.find((choice) => normalizeCasualtySelectionName(choice.name) === normalizeCasualtySelectionName(requested));
      if (!chosen) throw new Error('Choose which ' + slot.id + ' loadout was on the removed model.');
    }
    decrement(activeSelections, chosen.name, slot.perModel);
    removedSelections.push(chosen.name);
  }

  for (const item of ruleSet?.optional ?? []) {
    if (!item?.perModel) continue;
    const key = normalizeCasualtySelectionName(item.name);
    const quantity = activeSelections[key] ?? 0;
    if (!quantity) continue;
    const maxForCurrentModels = casualty.currentModels * item.perModel;
    const automatic = item.allOrNone || quantity >= maxForCurrentModels;
    let removed = automatic;
    if (!automatic) {
      if (!Object.hasOwn(optionalSelections ?? {}, item.name)) {
        throw new Error('Confirm whether the removed model had ' + item.name + '.');
      }
      removed = optionalSelections[item.name] === true;
    }
    if (removed) {
      decrement(activeSelections, item.name, item.perModel);
      removedSelections.push(item.name);
    }
  }

  }
  const modelsBefore = casualty.currentModels;
  const modelsAfter = modelsBefore - 1;
  const statusBefore = unit.status;
  const statusAfter = modelsAfter <= 0 ? UNIT_STATUS.DESTROYED : statusBefore;
  const shieldWoundsAfter=shieldVitals.stormShields ? Math.min(shieldVitals.wounds??Infinity,3*modelsAfter+(activeSelections['thunder hammer and storm shield']??0)) : null;
  // A homogeneous casualty changes the live wound capacity as well as
  // surviving model count. Persist the capped total rather than only
  // presenting the cap in getLiveUnitVitals: model-aware forecasts deliberately
  // reject a stale raw wound total (e.g. 10 raw / 9 surviving one-wound models).
  // Never subtract a model's full Wounds again if prior recorded damage
  // already reduced the pool. Unknown/mixed per-model wounds remain unknown.
  const uniformPerModel=Number.isInteger(shieldVitals.startingModels)&&shieldVitals.startingModels>0
    ? shieldVitals.startingWounds/shieldVitals.startingModels : null;
  const uniformWoundsAfter=!raveners&&!shieldVitals.stormShields&&
    Number.isInteger(uniformPerModel)&&uniformPerModel>0&&Number.isInteger(shieldVitals.wounds)
      ? Math.min(shieldVitals.wounds,modelsAfter*uniformPerModel) : null;
  const casualtyEventId=crypto.randomUUID();
  const undoSnapshot = {
    casualtyEventId,
    ...(raveners?{ravenerWoundsBefore:getLiveUnitVitals(state,unit).wounds,ravenerWoundsAfter}:{}),
    ...(shieldVitals.stormShields?{shieldWoundsBefore:shieldVitals.wounds,shieldWoundsAfter}:{}),
    ...(uniformWoundsAfter!==null?{
      uniformWoundsBefore:unit.wounds,uniformWoundsAfter,
      hadWounds:Object.hasOwn(unit,'wounds')
    }:{}),
    hadCurrentStrength: Object.hasOwn(unit, 'currentStrength'),
    currentStrengthBefore: unit.currentStrength,
    statusBefore,
    casualtyEventIndex:state.history.length,
    liveWargearBefore: cloneLiveWargear(unit.liveWargear)
  };
  const unitAfter = {
    ...unit,
    currentStrength: modelsAfter,
    ...(raveners?{wounds:ravenerWoundsAfter}:{}),
    ...(shieldWoundsAfter!==null?{wounds:shieldWoundsAfter}:{}),
    ...(uniformWoundsAfter!==null?{wounds:uniformWoundsAfter}:{}),
    status: statusAfter,
    liveWargear: {
      ...(unit.liveWargear ?? {}),
      source: 'tabletop-casualty-tracking',
      modelsRemaining: modelsAfter,
      activeSelections,
      undoSnapshot
    }
  };
  const event = createEvent('unit.casualty_recorded', {
    unitId,
    playerId: unit.ownerId,
    modelsBefore,
    modelsAfter,
    removedSelections,
    ...(removedRole?{modelRole:removedRole.name,woundsAfter:ravenerWoundsAfter}:{}),
    ...(shieldWoundsAfter!==null?{woundsBefore:shieldVitals.wounds,woundsAfter:shieldWoundsAfter}:{}),
    ...(uniformWoundsAfter!==null?{woundsBefore:shieldVitals.wounds,woundsAfter:uniformWoundsAfter}:{}),
    activeSelectionsAfter: activeSelections,
    statusBefore,
    statusAfter,
    round: state.battle.round ?? 0,
    turn: state.turn ?? 0,
    phase: state.phase ?? null
  });
  return appendHistoryEntry({
    ...state,
    units: state.units.map((item) => item.id === unitId ? unitAfter : item)
  }, {...event,id:casualtyEventId});
}

export function undoUnitCasualty(state, { unitId } = {}) {
  if (!unitId) throw new TypeError('A unit id is required to undo a casualty.');
  const unit = (state.units ?? []).find((item) => item.id === unitId);
  if (!unit) throw new Error('Casualty unit not found: ' + unitId);
  const snapshot = unit?.liveWargear?.undoSnapshot;
  if (!snapshot) throw new Error('No recorded casualty is available to undo for this unit.');

  const modelsBeforeUndo = unit.currentStrength;
  const restoredLiveWargear = cloneLiveWargear(snapshot.liveWargearBefore);
  const unitAfter = {
    ...unit,
    status: snapshot.statusBefore,
    ...(Number.isFinite(snapshot.ravenerWoundsBefore)&&unit.wounds===snapshot.ravenerWoundsAfter?{wounds:snapshot.ravenerWoundsBefore}:{}),
    ...(Number.isFinite(snapshot.shieldWoundsBefore)&&unit.wounds===snapshot.shieldWoundsAfter?{wounds:snapshot.shieldWoundsBefore}:{}),
    ...(Object.hasOwn(snapshot,'uniformWoundsAfter')&&unit.wounds===snapshot.uniformWoundsAfter&&snapshot.hadWounds
      ?{wounds:snapshot.uniformWoundsBefore}:{}),
    ...(restoredLiveWargear ? { liveWargear: restoredLiveWargear } : {})
  };
  if (!restoredLiveWargear) delete unitAfter.liveWargear;
  if (Object.hasOwn(snapshot,'uniformWoundsAfter')&&unit.wounds===snapshot.uniformWoundsAfter&&!snapshot.hadWounds)
    delete unitAfter.wounds;
  if (snapshot.hadCurrentStrength) unitAfter.currentStrength = snapshot.currentStrengthBefore;
  else delete unitAfter.currentStrength;

  const restored = getCasualtyLoadoutState({ ...state, units: state.units.map((item) => item.id === unitId ? unitAfter : item) }, unitAfter);
  const event = createEvent('unit.casualty_undone', {
    originalCasualtyEventId:snapshot.casualtyEventId ?? null,
    originalCasualtyEventIndex:snapshot.casualtyEventIndex ?? null,
    unitId,
    playerId: unit.ownerId,
    modelsBefore: modelsBeforeUndo,
    modelsAfter: restored?.currentModels ?? null,
    round: state.battle?.round ?? 0,
    turn: state.turn ?? 0,
    phase: state.phase ?? null
  });
  return appendHistoryEntry({
    ...state,
    units: state.units.map((item) => item.id === unitId ? unitAfter : item)
  }, event);
}
