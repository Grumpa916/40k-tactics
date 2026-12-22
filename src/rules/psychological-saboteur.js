import { getBattleRosterUnit, getBattleUnitDatasheet } from './battle-unit-reference.js';
import { getLiveUnitVitals } from './live-unit-vitals.js';
import { isUnitBattleShocked } from './unit-status-summary.js';
import { distanceBetween } from './tactical-context-utils.js';
import { getTyranidDatasheetDetails } from '../data/tyranid-datasheet-details.js';

const id = 'tyranids:neurolictor';
const reviewed = getTyranidDatasheetDetails(id).abilities.find(a => a.name === 'Psychological Saboteur (Aura)');

// Map coordinates are estimates in inches. Never treat missing positions as zero.
function points(unit) {
  const models = (unit.models ?? []).filter(m => m && !m.destroyed && m.isAlive !== false &&
    !['destroyed','reserves','embarked'].includes(m.status) && m.wounds !== 0 &&
    Number.isFinite(m.position?.x) && Number.isFinite(m.position?.y));
  return models.length ? models.map(m => m.position) : [unit.position];
}

// Store coverage on the affected formation. The firing unit may be far outside the aura.
export function saboteurOwners(state, members) {
  if (!members.some(isUnitBattleShocked)) return [];
  const enemies = members.filter(u => u.status === 'deployed' && u.wounds !== 0 && u.currentStrength !== 0);
  const locations = enemies.flatMap(points);
  const owners = new Set();
  for (const source of state.units ?? []) {
    if (!source.ownerId || source.ownerId === members[0]?.ownerId || source.status !== 'deployed' ||
        owners.has(source.ownerId) || getBattleRosterUnit(state,source)?.datasheetId !== id) continue;
    const abilities = getBattleUnitDatasheet(state,source)?.abilities ?? [];
    if (!reviewed || !abilities.some(a => a.name === reviewed.name && a.description === reviewed.description)) continue;
    const vitals = getLiveUnitVitals(state,source);
    if (!(vitals.wounds > 0) || vitals.models === 0) continue;
    if (points(source).some(p => locations.some(q => (distanceBetween(p,q) ?? Infinity) <= 12)))
      owners.add(source.ownerId);
  }
  return [...owners];
}

export function saboteurModifiers(own, enemy, {torrent = false, salvus = false} = {}) {
  return {
    penalizeHit: !torrent && !salvus && !!own?.saboteurOwners?.length,
    improveWound: !salvus && !!own?.tyranidOwner && !!enemy?.saboteurOwners?.includes(own.tyranidOwner)
  };
}
