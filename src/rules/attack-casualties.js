import { getBattleUnitDatasheet, hasInvalidWargear } from './battle-unit-reference.js';
import { getCasualtyLoadoutState } from './live-casualty-loadout.js';
import { getLiveUnitVitals } from './live-unit-vitals.js';

// Recorded damage is the number of wounds actually removed on the table.
// For uniform models with one wounded survivor, each crossed wound-capacity
// boundary costs one model. Never choose an equipment bearer or map identity.
export function attackCasualties(state, unit, woundsAfter) {
  const before = getLiveUnitVitals(state, unit);
  const { models, startingModels, startingWounds, wounds } = before;
  if (!Number.isInteger(woundsAfter) || woundsAfter <= 0 || !Number.isInteger(wounds) ||
      woundsAfter >= wounds || !Number.isInteger(models) || models <= 1 ||
      !Number.isInteger(startingModels) || models > startingModels ||
      unit.models?.length || before.stormShields?.mixed) return null;

  const sheet = getBattleUnitDatasheet(state, unit);
  const perModel = startingWounds / startingModels;
  const profileWounds = Number(sheet?.characteristics?.Wounds ?? sheet?.characteristics?.wounds ??
    unit.characteristics?.wounds ?? unit.profile?.characteristics?.wounds);
  if (!Number.isInteger(perModel) || perModel < 1 || (sheet?.modelProfiles?.length ?? 0) > 1 ||
      hasInvalidWargear(state, unit) || before.woundCap !== models * perModel ||
      (profileWounds !== perModel && !before.stormShields) ||
      Math.ceil(wounds / perModel) !== models) return null;

  const survivors = Math.ceil(woundsAfter / perModel);
  const loadout = getCasualtyLoadoutState(state, unit);
  if (loadout.requiresIdentity || loadout.currentModels !== models ||
      (unit.liveWargear?.modelsRemaining != null && unit.liveWargear.modelsRemaining !== models)) return null;
  const quantities = Object.entries(loadout.activeSelections);
  if (quantities.some(([, count]) => count !== 0 && count !== models)) return null;

  const patch = { currentStrength: survivors };
  if (unit.liveWargear && survivors !== models) {
    // Only a whole-attack undo can safely restore the earlier equipment snapshot.
    patch.liveWargear = { ...unit.liveWargear, modelsRemaining: survivors, undoSnapshot: null,
      activeSelections: Object.fromEntries(quantities.map(([key, count]) => [key, count ? survivors : 0])) };
  }
  return { patch, modelsBefore: models, modelsAfter: survivors };
}
