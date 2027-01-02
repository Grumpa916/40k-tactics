import { getFightEngagementState } from '../rules/fight-engagement-state.js';
import { getCombatFormationRootId } from '../rules/battle-unit-reference.js';
import { unitDisplayName } from './map-unit-labels.js';

const esc = value => String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#039;");

// Offer a correction for one recorded relationship at a time. Other engagements
// remain intact, including those of attached formations.
export function renderEngagementCorrections(state, unitIds = []) {
  if (state?.battle?.status !== 'active') return '';
  const roots = new Set(unitIds.map(id => getCombatFormationRootId(state,id)).filter(Boolean));
  const seen = new Set();
  const pairs = getFightEngagementState(state).relationships.flatMap(pair => {
    const ids = pair.unitIds.map(id => getCombatFormationRootId(state,id));
    if (!ids.every(Boolean) || ids[0] === ids[1] || !ids.some(id => roots.has(id))) return [];
    const key = [...ids].sort().join('::');
    if (seen.has(key)) return [];
    seen.add(key);
    const units = ids.map(id => state.units.find(unit => unit.id === id));
    if (units.some(unit => unit?.status !== 'deployed') || units[0].ownerId === units[1].ownerId) return [];
    const names = ids.map(id => unitDisplayName(state,id));
    return ['<details data-view-key="engagement-pair-'+esc(key)+'"><summary>Correct engagement · '+esc(names.join(' / '))+
      '</summary><p>Confirm these formations are no longer engaged on the tabletop. Other engagements will be kept.</p>'+
      '<button type="button" data-clear-unit-engagement data-unit-id="'+esc(ids[0])+'" data-other-unit-id="'+esc(ids[1])+
      '">Confirm pair is not engaged</button></details>'];
  });
  return pairs.join('');
}
