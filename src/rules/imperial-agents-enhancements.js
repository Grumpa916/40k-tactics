import { IMPERIAL_AGENTS_ENHANCEMENTS, IMPERIAL_AGENTS_ENHANCEMENTS_BY_NAME } from '../data/imperial-agents-enhancements.js';
import { getRosterDetachmentNames } from './roster-detachment-selection.js';
import { resolveBuilderUnitCost } from './army-builder-cost.js';

const norm = value => String(value ?? '').trim().toLowerCase();
const keywords = unit => [...(unit?.datasheet?.keywords ?? []), ...(unit?.keywords ?? [])].map(norm);
const has = (unit, word) => keywords(unit).includes(norm(word));
const epic = unit => has(unit, 'epic hero');

export function getImperialAgentsEnhancementDefinition(nameOrId) {
  const key = String(nameOrId ?? '').trim();
  return IMPERIAL_AGENTS_ENHANCEMENTS_BY_NAME[key]
    ?? IMPERIAL_AGENTS_ENHANCEMENTS.find(item => item.id === key)
    ?? null;
}

export function getImperialAgentsEnhancementNames(unit) {
  return (Array.isArray(unit?.unitUpgrades) ? unit.unitUpgrades : [])
    .map(item => typeof item === 'string' ? item : item?.name ?? item?.id)
    .map(value => getImperialAgentsEnhancementDefinition(value)?.name ?? String(value ?? ''))
    .filter(Boolean);
}

export function getImperialAgentsEnhancementCost(unit) {
  return getImperialAgentsEnhancementNames(unit)
    .reduce((sum, name) => sum + (getImperialAgentsEnhancementDefinition(name)?.points ?? 0), 0);
}

export function isEligibleImperialAgentsEnhancementBearer(unit, enhancement) {
  const def = typeof enhancement === 'string' ? getImperialAgentsEnhancementDefinition(enhancement) : enhancement;
  if (!def || !String(unit?.datasheetId ?? '').startsWith('imperial-agents:')) return false;
  if (def.datasheetId) return unit.datasheetId === def.datasheetId;
  if (epic(unit) || !has(unit, 'character')) return false;
  if (def.bearer === 'Watch Master') return unit.datasheetId === 'imperial-agents:watch-master';
  if (def.bearer === 'Inquisitor') return has(unit, 'inquisitor');
  if (def.bearer === 'Inquisitor or Ministorum Priest') return has(unit, 'inquisitor') || has(unit, 'ministorum priest');
  if (def.bearer === 'Voidfarers Character') return has(unit, 'voidfarers');
  if (def.bearer === 'Agents of the Imperium Character') return has(unit, 'agents of the imperium');
  return false;
}

export function validateImperialAgentsRosterEnhancements(roster) {
  const errors = [];
  const units = Array.isArray(roster?.units) ? roster.units : [];
  const selected = getRosterDetachmentNames(roster);
  const byName = new Map();
  const enhanced = new Set();
  let counted = 0;
  for (const unit of units) {
    const assigned = getImperialAgentsEnhancementNames(unit);
    if (assigned.length > 1) errors.push((unit.name ?? unit.id) + ': a unit cannot have more than one Enhancement.');
    if (assigned.length) enhanced.add(unit.id);
    for (const name of assigned) {
      const def = getImperialAgentsEnhancementDefinition(name);
      if (!def) { errors.push((unit.name ?? unit.id) + ': unknown Imperial Agents enhancement ' + name + '.'); continue; }
      if (!selected.includes(def.detachment)) errors.push((unit.name ?? unit.id) + ': ' + def.name + ' requires ' + def.detachment + '.');
      if (!isEligibleImperialAgentsEnhancementBearer(unit, def)) errors.push((unit.name ?? unit.id) + ': ineligible bearer for ' + def.name + '.');
      byName.set(def.name, (byName.get(def.name) ?? 0) + 1);
    }
    const cost = getImperialAgentsEnhancementCost(unit);
    if (assigned.length && Number.isFinite(unit.basePoints) && Number.isFinite(unit.points) && unit.points !== unit.basePoints + cost) {
      errors.push((unit.name ?? unit.id) + ': saved points must include ' + cost + ' enhancement points.');
    }
  }
  for (const [name, count] of byName) {
    if (count > 1) errors.push(name + ': maximum 1 per army.');
    counted += count;
  }
  const limit = Number(roster?.pointsLimit) > 0 && Number(roster.pointsLimit) <= 1000 ? 2 : 4;
  if (counted > limit) errors.push('Enhancement count ' + counted + ' exceeds ' + limit + ' for this battle size.');
  for (const unit of units) {
    if (!enhanced.has(unit.id)) continue;
    const links = [unit.attachedToBodyguardId, ...(unit.attachedLeaderIds ?? [])].filter(Boolean);
    for (const other of links) if (enhanced.has(other)) errors.push((unit.name ?? unit.id) + ': an attached unit cannot have two Enhancements.');
  }
  return [...new Set(errors)];
}

export function setImperialAgentsEnhancement(roster, unitId, nameOrId, options = {}) {
  if (norm(roster?.faction) !== 'imperial agents') throw new Error('An Imperial Agents army is required.');
  const selected = String(nameOrId ?? '').trim();
  const def = selected ? getImperialAgentsEnhancementDefinition(selected) : null;
  if (selected && !def) throw new Error('Unknown Imperial Agents enhancement.');
  const original = (roster?.units ?? []).find(unit => unit.id === unitId);
  if (!original) throw new Error('Select a roster unit before assigning an enhancement.');
  const explicitBase = Number.isFinite(options.basePoints) ? options.basePoints : null;
  const calculated = resolveBuilderUnitCost(original, roster, original.equippedWargear ?? []);
  const oldCost = getImperialAgentsEnhancementCost(original);
  const base = explicitBase ?? calculated.points ?? (Number.isFinite(original.basePoints)
    ? original.basePoints
    : Number.isFinite(original.points) ? original.points - oldCost : null);
  if (base == null || !Number.isFinite(base) || base < 0) throw new Error('Confirm this unit base price before assigning its enhancement.');
  const replacement = {
    ...original,
    basePoints: base,
    points: base + (def?.points ?? 0),
    unitUpgrades: def ? [{ id: def.id, name: def.name, points: def.points, detachment: def.detachment }] : []
  };
  const next = { ...roster, units: roster.units.map(unit => unit.id === unitId ? replacement : unit) };
  const errors = validateImperialAgentsRosterEnhancements(next);
  if (errors.length) throw new Error(errors.join(' '));
  return next;
}
