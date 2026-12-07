import { unitDisplayName } from './map-unit-labels.js';
import { getBattleRosterUnit, getBattleUnitDatasheet } from '../rules/battle-unit-reference.js';
import { getArmyUnitDisplayGroup } from './army-unit-display-groups.js';
import { getLiveUnitVitals } from '../rules/live-unit-vitals.js';
import { groupWeaponCards, weaponAllocationQuantity } from './weapon-mode-card-groups.js';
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
  return `<div class="combat-attack-reference__member"><strong>${esc(unitDisplayName(state,unit))}</strong>
    <dl>${stat('T', characteristic(profile, ['toughness', 'T']))}
    ${stat('Save', characteristic(profile, ['save', 'sv', 'armourSave', 'armorSave']), { save:true })}
    ${stat('Invulnerable', characteristic(profile, ['invulnerableSave', 'invulnerable', 'invSave', 'inSv']), { save:true })}
    ${stat('W', characteristic(profile, ['wounds', 'W']))}
    ${stat('FNP', Number.isInteger(fnp) && fnp >= 2 && fnp <= 6 ? fnp : null, { save:true })}
    ${stat('Remaining', vitals.wounds)}
    ${stat('Models', vitals.models)}</dl></div>`;
}

function weaponCard(weapon, selectedId, phase, selectable = false) {
  const c = weapon.characteristics ?? {};
  const skill = characteristic(c, ['skill', phase === 'fight' ? 'weaponSkill' : 'ballisticSkill', phase === 'fight' ? 'WS' : 'BS']);
  const selected = weapon.id === selectedId;
  const rawRange = characteristic(c, ['range', 'R']);
  const range = rawRange != null && /^\d+(?:\.\d+)?$/.test(String(rawRange).trim())
    ? `${String(rawRange).trim()}″` : rawRange;
  const body = `<strong>${esc(weapon.name ?? weapon.id)}${weapon.characteristics?.extraAttacks ? ' · Extra Attacks' : ''}${selected ? ' · Selected' : ''}</strong>
    <dl>${phase === 'shooting' ? stat('Range', range) : ''}${stat('A', characteristic(c, ['attacks', 'A']))}
    ${stat(phase === 'fight' ? 'WS' : 'BS', skill, { save:true })}
    ${stat('S', characteristic(c, ['strength', 'S']))}
    ${stat('AP', characteristic(c, ['ap', 'armourPenetration']))}
    ${stat('D', characteristic(c, ['damage', 'D']))}</dl>`;
  const classes = `combat-attack-reference__weapon${selected ? ' is-selected' : ''}`;
  if (selectable) {
    // Buttons contain phrasing content rather than a definition list. Preserve
    // the visible stat names, and keep one native tap target per weapon.
    const stats = body.replaceAll('<dl>', '<span class="combat-attack-reference__stats">').replaceAll('</dl>', '</span>')
      .replaceAll('<div>', '<span>').replaceAll('</div>', '</span>')
      .replaceAll('<dt>', '<span class="combat-attack-reference__stat-label">').replaceAll('</dt>', '</span>')
      .replaceAll('<dd>', '<span class="combat-attack-reference__stat-value">').replaceAll('</dd>', '</span>');
    return `<button type="button" class="${classes}" ${phase === 'fight' ? 'data-fight-weapon-choice' : 'data-shoot-weapon-choice'}="${esc(weapon.id)}" aria-pressed="${String(selected)}">${stats}</button>`;
  }
  return `<div class="${classes}">${body}</div>`;

}

function modeCard(group,phase,interactive){
  const attr=phase==='fight'?'data-fight-weapon-choice':'data-shoot-weapon-choice';
  const chosen=group.selectedProfile,current=group.selected,preview=group.preview;
  const label=chosen?.label??group.profiles[0].label;
  const button=(weapon,text,pressed=false)=>`<button type="button" ${attr}="${esc(weapon.id)}" aria-pressed="${String(pressed)}">${esc(text)}</button>`;
  const profiles=interactive?'<div class="combat-mode-card__options" role="group" aria-label="Weapon profile">'+group.profiles.map(profile=>
    button(profile.selected??profile.default,profile.label,!!profile.selected)).join('')+'</div>':
    '<small>Available profiles: '+esc(group.profiles.map(p=>p.label).join(' · '))+'</small>';
  const counts=interactive&&chosen?'<details class="combat-mode-card__quantity" data-view-key="'+esc('weapon-quantity:'+group.key)+'"><summary>Weapons allocated · '+esc(weaponAllocationQuantity(current))+' of '+esc(group.equipped)+'</summary><div class="combat-mode-card__options" role="group" aria-label="Weapon quantity">'+chosen.options.slice().reverse().map(w=>w.id===current.id?
    '<span class="combat-mode-card__current" aria-label="Selected quantity '+esc(weaponAllocationQuantity(w))+'">'+esc(weaponAllocationQuantity(w))+'</span>':button(w,String(weaponAllocationQuantity(w))+(weaponAllocationQuantity(w)===group.equipped?' · All':''))).join('')+'</div></details>':'';
  const ref=weaponCard({...preview,name:label+' · '+weaponAllocationQuantity(preview)+'/'+group.equipped+' weapons'+(current?'':' · Preview')},current?.id,phase,false);
  return `<section class="combat-mode-card${current?' is-selected':''}" data-weapon-mode-group="${esc(group.key)}"><strong>${esc(group.title)}</strong><small>${esc(group.equipped)} equipped weapons</small>${profiles}${counts}${ref}${interactive&&!current?'<small>Choose a profile; defaults to its maximum available quantity.</small>':''}</section>`;
}

// The active weapon options already account for the saved loadout. This view
// displays their characteristics without inferring rolls or changing the game.
export function renderCombatAttackReference(state, { phase, attackerId, targetId, weapons = [], selectedWeaponId, selectableWeapons = false } = {}) {
  const interactive = selectableWeapons && ['shooting','fight'].includes(phase);
  if (!attackerId || !['shooting', 'fight'].includes(phase) || (!targetId && !interactive)) return '';
  const target = (state?.units ?? []).find(unit => unit.id === targetId);
  if (!target && !interactive) return '';
  const members = target ? (getArmyUnitDisplayGroup(state, targetId)?.members ?? [target]) : [];
  // In Shooting only, keep the selected profile beside the target at the top.
  // Preserve the weapon chooser order and the relative order of other cards.
  const selected = weapons.find(weapon => weapon.id === selectedWeaponId);
  const referenceWeapons = phase === 'shooting' && selected && !interactive
    ? [selected, ...weapons.filter(weapon => weapon.id !== selectedWeaponId)] : weapons;
  const groups=groupWeaponCards(referenceWeapons,selectedWeaponId);
  const stylesheet = new URL('./styles/combat-attack-reference.css', import.meta.url).href;
  return `<link rel="stylesheet" href="${esc(stylesheet)}"><section class="combat-attack-reference" aria-label="Attack and target profiles">
    <h2>Attack reference</h2><div class="combat-attack-reference__columns">
      <div><h3>${phase === 'fight' ? 'Melee weapons' : 'Available ranged weapons'}</h3>
        ${groups.length ? groups.map(group => group.kind==='mode'?modeCard(group,phase,interactive):weaponCard(group.weapon, selectedWeaponId, phase, interactive)).join('') : '<p>No confirmed weapon profile available.</p>'}</div>
      <div><h3>${target ? 'Target · '+esc(unitDisplayName(state,target)) : 'Target · Choose a unit'}</h3>${!target ? '<small>Select an eligible target on the map or above.</small>' : ''}
        ${members.map(member => targetMember(state, member)).join('')}
        ${members.length > 1 ? '<small>Attached models retain their own profiles; confirm wound allocation on the tabletop.</small>' : ''}</div>
    </div></section>`;
}

