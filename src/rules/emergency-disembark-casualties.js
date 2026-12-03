import { getCasualtyLoadoutState } from './live-casualty-loadout.js';

// Map identities and weapon quantities are separate tabletop observations.
// Do not infer weapon ownership from a map marker or aggregate wound total.
export function getEmergencyCasualtyDetails(state, unit) {
  const models = Array.isArray(unit.models) ? unit.models : [];
  const loadout = getCasualtyLoadoutState(state, unit);
  const selections = Object.entries(loadout?.activeSelections ?? {}).map(([key, quantity]) => ({
    key, quantity, name: loadout?.selectionNames?.[key] ?? key
  }));
  return { models, selections };
}

export function confirmEmergencyCasualties(state, unit, before, remainingModels, {
  removedModelIds = [], survivingSelections = null
} = {}) {
  const { models, selections } = getEmergencyCasualtyDetails(state, unit);
  const losses = before.models - remainingModels;
  if (!Array.isArray(removedModelIds) || new Set(removedModelIds).size !== removedModelIds.length)
    throw new Error('Choose distinct tracked model casualties.');
  const trackedIds = new Set(models.map(model => model.id));
  if (models.length && (trackedIds.size !== models.length || trackedIds.has(undefined) || trackedIds.has(null)))
    throw new Error('Tracked model identities must be unique and known.');
  if (remainingModels && models.length && models.length !== before.models)
    throw new Error('Tracked map model count differs from the confirmed passenger count.');
  if (removedModelIds.some(id => !trackedIds.has(id)))
    throw new Error('Choose casualties belonging to this passenger.');
  if (remainingModels && removedModelIds.length !== (models.length ? losses : 0))
    throw new Error('Select exactly the tracked models lost during Emergency Disembark.');
  if (remainingModels === 0) {
    return { models: [], selections: Object.fromEntries(selections.map(({key}) => [key, 0])), changed: true };
  }
  let quantities = null;
  if (losses && selections.length) {
    if (!survivingSelections || typeof survivingSelections !== 'object' || Array.isArray(survivingSelections))
      throw new Error('Confirm surviving wargear quantities for the passenger.');
    const known = new Set(selections.map(({key}) => key));
    if (Object.keys(survivingSelections).some(key => !known.has(key)))
      throw new Error('Surviving wargear contains an unknown selection.');
    quantities = {};
    for (const {key, quantity} of selections) {
      const count = survivingSelections[key];
      if (!Number.isInteger(count) || count < 0 || count > quantity)
        throw new Error('Enter a valid surviving quantity for ' + key + '.');
      quantities[key] = count;
    }
  }
  return {models: models.filter(model => !removedModelIds.includes(model.id)), selections: quantities, changed: losses > 0};
}

export function applyEmergencyCasualtyDetails(unit, details, remainingModels) {
  const next = {...unit, ...(details.changed && Array.isArray(unit.models) ? {models:details.models} : {})};
  if (details.changed && details.selections !== null) {
    next.liveWargear = {...unit.liveWargear, source:'emergency-disembark-confirmed',
      modelsRemaining:remainingModels, activeSelections:details.selections, undoSnapshot:null};
  }
  return next;
}
