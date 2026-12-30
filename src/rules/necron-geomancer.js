import { getCombatFormationRoot } from './battle-unit-reference.js';
import { necronId } from './necron-reanimation.js';
import { reanimationKey } from './necron-reanimation.js';

export function getTectonicReverberationsWindow(state, playerId) {
  if (state?.battle?.status !== 'active' || state.phase !== 'movement' ||
    (state.activePlayer ?? state.battle.activePlayerId) !== playerId ||
    String(state.armyRosters?.[playerId]?.faction).toLowerCase() !== 'necrons') return null;
  const turnKey = reanimationKey(state);
  const sources = (state.units ?? []).filter(unit => unit.ownerId === playerId && unit.status === 'deployed' &&
    necronId(state, unit) === 'necrons:geomancer').map(unit => ({
      id: unit.id,
      used: (state.history ?? []).some(event => event.type === 'necrons.tectonic_reverberations_recorded' &&
        event.payload?.sourceId === unit.id && event.payload?.turnKey === turnKey)
    }));
  if (!sources.length) return null;
  const targets = (state.units ?? []).filter(unit => unit.ownerId !== playerId && unit.status === 'deployed' &&
    getCombatFormationRoot(state, unit)?.id === unit.id);
  return { turnKey, sources, targets };
}
