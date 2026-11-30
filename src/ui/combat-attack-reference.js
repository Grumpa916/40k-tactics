import { getBattleRosterUnit, getBattleUnitDatasheet } from '../rules/battle-unit-reference.js';
import { getArmyUnitDisplayGroup } from './army-unit-display-groups.js';
import { getLiveUnitVitals } from '../rules/live-unit-vitals.js';
import { getRecordedCombatRules } from '../rules/recorded-combat-rules.js';

const esc = value => String(value ?? '—').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#039;');
const key = value => String(value).replace(/[^a-z]/gi, '').toLowerCase();

function characteristic(profile, names) {
  if (!profile || typeof profile !== 'object') return null;
  const entries = Object.entries(profile);
  for (const name of names) {
    const match = entries.find(([label]) => key(label) === key(name));
    if (match && match[1] !== '' && match[1] != null) return match[1];
  }
  return null;
}

function stat(label, value, { save = false } = {}) {
  const raw = value == null || value === '' ? '—' : String(value);
  const shown = save && /^[1-6]$/.test(raw) ? raw + '+' : raw;
  return `<div><dt>${esc(label)}</dt><dd>${esc(shown)}</dd></div>`;
}

function targetMember(state, unit) {
  const roster = getBattleRosterUnit(state, unit);
  const saved = roster?.datasheet?.characteristics;
  const battle = unit.profile?.characteristics ?? unit.characteristics;
  const profile = saved && Object.keys(saved).length ? saved
    : battle && Object.keys(battle).length ? battle : getBattleUnitDatasheet(state, unit)?.characteristics;
  const vitals = getLiveUnitVitals(state, unit);
  const fnp = getRecordedCombatRules(state, unit).feelNoPain;
  return `<div class="combat-attack-reference__member"><strong>${esc(unit.name ?? unit.id)}</strong>
    <dl>${stat('T', characteristic(profile, ['toughness', 'T']))}
    ${stat('Save', characteristic(profile, ['save', 'sv', 'armourSave', 'armorSave']), { save:true })}
    ${stat('Invulnerable', characteristic(profile, ['invulnerableSave', 'invulnerable', 'invSave', 'inSv']), { save:true })}
    ${stat('W', characteristic(profile, ['wounds', 'W']))}
    ${stat('FNP', Number.isInteger(fnp) && fnp >= 2 && fnp <= 6 ? fnp : null, { save:true })}
    ${stat('Remaining', vitals.wounds)}
    ${stat('Models', vitals.models)}</dl></div>`;
}

function weaponCard(weapon, selectedId, phase) {
  const c = weapon.characteristics ?? {};
  const skill = characteristic(c, ['skill', phase === 'fight' ? 'weaponSkill' : 'ballisticSkill', phase === 'fight' ? 'WS' : 'BS']);
  const selected = weapon.id === selectedId;
  const rawRange = characteristic(c, ['range', 'R']);
  const range = rawRange != null && /^\d+(?:\.\d+)?$/.test(String(rawRange).trim())
    ? `${String(rawRange).trim()}″` : rawRange;
  return `<div class="combat-attack-reference__weapon${selected ? ' is-selected' : ''}">
    <strong>${esc(weapon.name ?? weapon.id)}${selected ? ' · Selected' : ''}</strong>
    <dl>${phase === 'shooting' ? stat('Range', range) : ''}${stat('A', characteristic(c, ['attacks', 'A']))}
    ${stat(phase === 'fight' ? 'WS' : 'BS', skill, { save:true })}
    ${stat('S', characteristic(c, ['strength', 'S']))}
    ${stat('AP', characteristic(c, ['ap', 'armourPenetration']))}
    ${stat('D', characteristic(c, ['damage', 'D']))}</dl></div>`;
}

// The active weapon options already account for the saved loadout. This view
// displays their characteristics without inferring rolls or changing the game.
export function renderCombatAttackReference(state, { phase, attackerId, targetId, weapons = [], selectedWeaponId } = {}) {
  if (!attackerId || !targetId || !['shooting', 'fight'].includes(phase)) return '';
  const target = (state?.units ?? []).find(unit => unit.id === targetId);
  if (!target) return '';
  const members = getArmyUnitDisplayGroup(state, targetId)?.members ?? [target];
  // In Shooting only, keep the selected profile beside the target at the top.
  // Preserve the weapon chooser order and the relative order of other cards.
  const selected = weapons.find(weapon => weapon.id === selectedWeaponId);
  const referenceWeapons = phase === 'shooting' && selected
    ? [selected, ...weapons.filter(weapon => weapon.id !== selectedWeaponId)] : weapons;
  const stylesheet = new URL('./styles/combat-attack-reference.css', import.meta.url).href;
  return `<link rel="stylesheet" href="${esc(stylesheet)}"><section class="combat-attack-reference" aria-label="Attack and target profiles">
    <h2>Attack reference</h2><div class="combat-attack-reference__columns">
      <div><h3>Available ${phase === 'fight' ? 'melee' : 'ranged'} weapons</h3>
        ${referenceWeapons.length ? referenceWeapons.map(weapon => weaponCard(weapon, selectedWeaponId, phase)).join('') : '<p>No confirmed weapon profile available.</p>'}</div>
      <div><h3>Target · ${esc(target.name ?? target.id)}</h3>
        ${members.map(member => targetMember(state, member)).join('')}
        ${members.length > 1 ? '<small>Attached models retain their own profiles; confirm wound allocation on the tabletop.</small>' : ''}</div>
    </div></section>`;
}

