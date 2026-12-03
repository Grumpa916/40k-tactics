import { escapeHtml as e } from './army-builder-html.js';
import { unitStats } from './army-unit-details.js';
import { renderCompactLeaderAttach } from './army-builder-attachments.js';
import { findArmyUnitCandidates } from '../data/army-unit-catalog.js';
import { loadoutReadinessLabel } from '../rules/roster-loadout-readiness.js';
import { getUnitUpgradeNames } from '../rules/custodes-unit-upgrades.js';
import { isUserEnteredUnit, withResolvedUnitContent } from '../rules/imported-roster-report.js';

function resolveRosterUnit(unit, faction = null, units = []) {
 const shared = withResolvedUnitContent(unit, units);
 if (shared?.datasheet || isUserEnteredUnit(shared) || !faction) return shared;
 const candidate = findArmyUnitCandidates({ faction }).find(item => item.id === shared.datasheetId || item.name === shared.name);
 if (!candidate) return shared;
 return { ...candidate, ...shared, datasheet: shared.datasheet ?? candidate.datasheet };
}

/** Group saved attachment IDs for display without changing the roster or stat lines. */
export function renderRosterRows(units, selectedId, faction = null) {
 const byId = new Map(units.map(unit => [unit.id, unit]));
 const leadersByBodyguard = new Map();
 for (const unit of units) {
  const bodyguard = byId.get(unit.attachedToBodyguardId);
  if (!bodyguard || bodyguard.id === unit.id || bodyguard.attachedToBodyguardId) continue;
  if (!leadersByBodyguard.has(bodyguard.id)) leadersByBodyguard.set(bodyguard.id, []);
  leadersByBodyguard.get(bodyguard.id).push(unit);
 }
 const rendered = new Set();
 let groupNumber = 0;
 function row(rawUnit, role = '') {
  const unit = resolveRosterUnit(rawUnit, faction, units);
  const models = unit.modelCount ?? 1;
  const entered = isUserEnteredUnit(unit);
  const shownName = unit.nickname ? unit.nickname + ' · ' + (unit.instanceLabel || unit.name) : unit.instanceLabel || unit.name;
  const pointsText = unit.points == null ? (entered ? 'costs unknown' : 'Unknown') : unit.points;
  const loadoutLabel = loadoutReadinessLabel(unit);
  const selectedEquipment=(unit.equippedWargear??[])
    .filter(item=>item?.name && Number(item.quantity)>0)
    .map(item=>Number(item.quantity)+'× '+item.name).join(' · ');
  // Show the actually saved equipment, not every alternative weapon on the
  // datasheet. This same snapshot is used by live combat and saved battles.
  const equipmentLine=selectedEquipment && loadoutLabel==='Loadout ready'
    ? '<small class="ab-roster-equipment" aria-label="Equipped wargear">'+e(selectedEquipment)+'</small>' : '';
  const upgrades=getUnitUpgradeNames(unit);
  const upgradeLine=upgrades.length?'<small class="ab-roster-equipment" aria-label="Unit Upgrade">'+
    e(upgrades.join(' · '))+' · upgrade included</small>':'';
  const tone=loadoutLabel==='Loadout invalid'?' is-loadout-invalid':loadoutLabel==='Loadout needs confirmation'?' is-loadout-pending':'';
  const open=`<button type="button" class="ab-roster-row${unit.id === selectedId ? ' is-selected' : ''}${tone}" data-view-unit-detail="${e(unit.id)}">${role ? `<span class="ab-unit-role">${e(role)}</span>` : ''}<strong>${e(shownName)}</strong><small>${e(models)} ${models === 1 ? 'model' : 'models'} · ${e(pointsText)} pts${entered ? ' · User-entered' : ''}${unit.attachedToBodyguardId && !role ? ' · Attachment needs review' : ''} · ${e(loadoutLabel)}</small>${equipmentLine}${upgradeLine}${unitStats(unit)}</button>`;
  const attach=role==='Bodyguard'?'':renderCompactLeaderAttach(unit,{units});
  const remove=`<button type="button" class="ab-row-remove" data-remove-unit="${e(unit.id)}" aria-label="Remove ${e(shownName)}">Remove</button>`;
  return `<div class="ab-roster-entry${tone}">${open}<div class="ab-roster-actions">${attach}${remove}</div></div>`;
 }
 return units.map(unit => {
  if (rendered.has(unit.id)) return '';
  const bodyguard = byId.get(unit.attachedToBodyguardId) ?? unit;
  const leaders = leadersByBodyguard.get(bodyguard.id);
  if (!leaders?.length) { rendered.add(unit.id); return row(unit); }
  const members = [...leaders, bodyguard];
  members.forEach(member => rendered.add(member.id));
  const models = members.every(member => Number.isFinite(member.modelCount)) ? members.reduce((sum, member) => sum + member.modelCount, 0) : 'Unknown';
  const points = members.every(member => Number.isFinite(member.points)) ? members.reduce((sum, member) => sum + member.points, 0) : 'Unknown';
  return `<section class="ab-attached-unit" aria-label="Attached unit ${++groupNumber}"><header><strong>Attached unit ${groupNumber}</strong><small>${e(models)} models · ${e(points)} pts combined</small></header>${leaders.map(leader => row(leader, 'Leader')).join('')}${row(bodyguard, 'Bodyguard')}</section>`;
 }).join('') || '<p>Your list is empty. Add units from the browser.</p>';
}
