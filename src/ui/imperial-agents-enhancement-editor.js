import { IMPERIAL_AGENTS_ENHANCEMENTS } from '../data/imperial-agents-enhancements.js';
import { getImperialAgentsEnhancementNames, isEligibleImperialAgentsEnhancementBearer } from '../rules/imperial-agents-enhancements.js';
import { getRosterDetachmentNames } from '../rules/roster-detachment-selection.js';
import { escapeHtml as e } from './army-builder-html.js';

export function renderImperialAgentsEnhancementEditor(unit, roster) {
  if (!String(unit?.datasheetId ?? '').startsWith('imperial-agents:')) return '';
  const detachments = new Set(getRosterDetachmentNames(roster));
  const selected = unit?.unitUpgradeDraft ?? getImperialAgentsEnhancementNames(unit)[0] ?? '';
  const taken = new Set((roster?.units ?? []).filter(other => other.id !== unit.id).flatMap(getImperialAgentsEnhancementNames));
  const eligible = IMPERIAL_AGENTS_ENHANCEMENTS.filter(def => detachments.has(def.detachment) &&
    (isEligibleImperialAgentsEnhancementBearer(unit, def) || selected === def.name));
  if (!eligible.length && !selected) return '';
  const choices = eligible.map(def => {
    const blocked = taken.has(def.name) && selected !== def.name;
    return '<option value="' + e(def.name) + '"' + (selected === def.name ? ' selected' : '') + (blocked ? ' disabled' : '') + '>' +
      e(def.name) + ' · +' + def.points + ' pts' + (blocked ? ' · assigned elsewhere' : '') + '</option>';
  }).join('');
  const active = eligible.find(def => def.name === selected);
  return '<section class="ab-unit-upgrade" aria-label="Imperial Agents enhancements">' +
    '<h4>Imperial Agents enhancements</h4>' +
    '<label>Enhancement<select data-unit-upgrade="' + e(unit.id) + '" style="min-height:44px;width:100%">' +
      '<option value="">None</option>' + choices + '</select></label>' +
    (active ? '<p class="ab-muted"><strong>' + e(active.name) + ':</strong> ' + e(active.description) + '</p>' : '') +
    '<p class="ab-muted">One enhancement per unit. Named enhancements are unique. Epic Heroes can take an enhancement only when it names that model. Points are added when the unit is saved. Veiled Blade assassin costs that were derived from the detachment unit price are marked in the description.</p>' +
    (selected && !active ? '<p role="alert">Review the existing enhancement. Its detachment may no longer be selected.</p>' : '') +
    '</section>';
}
