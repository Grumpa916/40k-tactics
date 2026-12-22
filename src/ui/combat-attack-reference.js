import { saboteurModifiers } from '../rules/psychological-saboteur.js';
import { swallowWholeApplies } from '../rules/resolved-attack-context.js';
import { unitDisplayName } from './map-unit-labels.js';
import { getBattleUnitDatasheet } from '../rules/battle-unit-reference.js';
import { getArmyUnitDisplayGroup } from './army-unit-display-groups.js';
import { getLiveUnitVitals } from '../rules/live-unit-vitals.js';
import { getProbabilisticUnitProfile } from '../rules/saved-roster-combat-profile.js';
import { groupWeaponCards, weaponAllocationQuantity } from './weapon-mode-card-groups.js';
import { getRecordedCombatRules } from '../rules/recorded-combat-rules.js';
import { renderRosterUnitQuickAdjust } from './selected-unit-quick-adjust.js';
import { isUnitBattleShocked } from '../rules/unit-status-summary.js';
import { getTargetDefenseReminders } from '../rules/battle-rules-reminders.js';
import { renderFightTargetRuleStatus } from './fight-target-rule-status.js';
import { renderWeaponAbilityLabels } from './weapon-ability-labels.js';

function compactRuleList(rows, label) {
  if (!rows.length) return '';
  return '<ul class="combat-attack-reference__reminders" aria-label="'+esc(label)+'">'+
    rows.map(([title,effect])=>'<li><strong>'+esc(title)+'</strong> · '+esc(effect)+'</li>').join('')+'</ul>';
}

// Read-only; one set of reminders for the selected attack, not one reroll
// budget per weapon. Use the actual selected source for attached profiles.
function attackReminders(state, phase, attackerId, target, weapon) {
  if (state.phase!==phase || state.battle?.status!=='active' || weapon?.firingDeck) return '';
  const attacker=state.units?.find(u=>u.id===attackerId && u.status==='deployed');
  const source=state.units?.find(u=>u.id===(weapon?.sourceUnitId??attackerId) && u.status==='deployed');
  if (!attacker || !source || attacker.ownerId!==source.ownerId) return '';
  const rules=getRecordedCombatRules(state,source), effects=new Set(rules.effects), rows=[];
  const add=(id,title,effect)=>{if(effects.has(id)) rows.push([title,effect]);};
  if (weapon && target) {
    const aura = saboteurModifiers(rules, getRecordedCombatRules(state,target), {
      torrent: weapon.characteristics?.torrent, salvus: phase === 'shooting' && effects.has('katah-salvus')
    });
    if (aura.improveWound) rows.push(['Psychological Saboteur','+1 to Wound vs Battle-shocked target. Confirm 12″ aura.']);
    if (aura.penalizeHit) rows.push(['Psychological Saboteur','−1 to Hit while Battle-shocked. Confirm 12″ aura.']);
  }
  add('magna-imperator','Magna Imperator','Re-roll one Hit and one Wound roll per activation (shared across weapons).');
  add('captain-general-aura','Captain-General','Re-roll Hit and Wound rolls of 1. Confirm 6″ aura at the table.');
  if(effects.has('moritoi-hit-ones')) rows.push(['Moritoi Ancients',effects.has('moritoi-wound-ones')?'Re-roll Hit and Wound rolls of 1.':'Re-roll Hit rolls of 1.']);
  if(phase==='shooting') {
    add('katah-salvus','Salvus active','Ignore BS, Hit and Wound roll modifiers.');
    add('strike-from-skies','Strike from the Skies','Re-roll Hit rolls.');
  }
  if(phase==='fight') {
    add('tyranid-synapse-melee-strength','Synapse active','+1 Strength to melee attacks.');
    const keys=[...(target?.keywords??[]),...(target?.profile?.keywords??[]),...(target?getBattleUnitDatasheet(state,target)?.keywords??[]:[])].map(k=>String(k).trim().toLowerCase()).filter(Boolean);
    if (weapon && swallowWholeApplies(getBattleUnitDatasheet(state,source) ?? source, weapon.profileName ?? weapon.name, keys)) {
      rows.push(['Swallow Whole active','Every successful unmodified Wound roll triggers Devastating Wounds.']);
    }
    const mv=keys.includes('monster')||keys.includes('vehicle');
    if(mv) add('katah-rendax','Rendax active','Lethal Hits applies to melee attacks against this target. Critical Hits automatically wound.');
    else if(!target) add('katah-rendax','Rendax active','Choose a target to check Monster/Vehicle eligibility.');
    else if(!keys.length) add('katah-rendax','Rendax active','Confirm target keywords. Lethal Hits is not assumed.');
    else add('katah-rendax','Rendax · not applicable','Selected target is not a Monster or Vehicle. No Rendax Lethal Hits.');
    if(!mv) add('katah-dacatarai','Dacatarai active',keys.length?'Re-roll melee Hit rolls of 1 against non-Monster/Vehicle targets.':'Re-roll melee Hit rolls of 1 only against non-Monster/Vehicle targets. Confirm target keywords.');
    if(rules.chargedThisTurn) {
      add('quicksilver-execution','Quicksilver Execution','Sustained Hits 1 after charging.');
      add('death-blow','Death Blow','Improve AP by 1 after charging.');
    }
    if(weapon && String(weapon.profileName??weapon.name).replace(/[’‘]/g,"'").toLowerCase()==="watcher's axe")
      add('moment-shackle-attacks','Moment Shackle active','+3 Watcher’s Axe attacks for Trajann this phase.');
  }
  return compactRuleList(rows,'Attack reminders')+
    (phase==='fight'?renderFightTargetRuleStatus(state,{attackerId:source.id,targetId:target?.id}):'');
}

function defenseReminders(state,phase,attackerId,member,weapon,defenseReview=null) {
  if(!weapon || state.phase!==phase || state.battle?.status!=='active') return '';
  const entries=defenseReview?defenseReview.inlineEntries(member.id):
    getTargetDefenseReminders(state,{targetUnitId:member.id,attackerId,weapon,phase})
      .filter(entry=>!['personal-fnp','ap-zero'].includes(entry.id));
  const rows=entries.map(entry=>[entry.title,entry.effect]);
  return compactRuleList(rows,'Target defense reminders for '+member.name);
}

const esc = value => String(value ?? '—').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#039;');
const key = value => String(value).replace(/[^a-z]/gi, '').toLowerCase();

function characteristic(profile, names) {
  if (!profile || typeof profile !== 'object') return null;
  const entries = Object.entries(profile);
  for (const name of names) {
    const match = entries.find(([label]) => key(label) === key(name));
    if (match && match[1] != null && !/^(?:\s*|unknown|—|-)$/i.test(String(match[1]).trim())) return match[1];
  }
  return null;
}

function stat(label, value, { save = false } = {}) {
  const raw = value == null || value === '' ? '—' : String(value);
  const shown = save && /^[1-6]$/.test(raw) ? raw + '+' : raw;
  return `<div><dt>${esc(label)}</dt><dd>${esc(shown)}</dd></div>`;
}

const remainingText = (value, initial) => (Number.isInteger(value)?String(value):'Unknown') + (Number.isInteger(initial)?' / '+initial:'');

function targetMember(state, unit, liveVitals = false) {
  const saved = getBattleUnitDatasheet(state, unit)?.characteristics;
  // A partial live or saved profile should not hide the other known fields.
  // Match the live combat-profile precedence, with reviewed sheet fallback.
  const value = names => characteristic(unit.characteristics,names) ??
    characteristic(unit.profile?.characteristics,names) ?? characteristic(saved,names);
  const vitals = getLiveUnitVitals(state, unit);
  // Display the same recorded protection used by damage forecasts: persistent
  // datasheet FNP plus roster upgrades such as Augury Uplink. The old badge
  // read only native ability text, leaving an upgraded Telemon at “FNP —”.
  // Use the strongest verified protection; never infer an unrecorded modifier.
  const forecastFnp = getProbabilisticUnitProfile(state, unit)?.characteristics?.damagePrevention;
  const nativeFnp = getRecordedCombatRules(state, unit).feelNoPain;
  const availableFnps = [forecastFnp, nativeFnp].filter(value =>
    Number.isInteger(value) && value >= 2 && value <= 6);
  const fnp = availableFnps.length ? Math.min(...availableFnps) : null;
  return `<div class="combat-attack-reference__member"><strong>${esc(unitDisplayName(state,unit))}</strong>
    <dl>${stat('T', value(['toughness', 'T']))}
    ${stat('Save', value(['save', 'sv', 'armourSave', 'armorSave']), { save:true })}
    ${stat('Invulnerable', value(['invulnerableSave', 'invulnerable', 'invSave', 'inSv']), { save:true })}
    ${stat('W', value(['wounds', 'W']))}
    ${stat('FNP', Number.isInteger(fnp) && fnp >= 2 && fnp <= 6 ? fnp : null, { save:true })}
    ${liveVitals ? stat('Battle-shock',isUnitBattleShocked(unit)?'On':'Off') : stat('Remaining', vitals.wounds)+stat('Models', vitals.models)}</dl>
    ${liveVitals ? `<div class="combat-attack-reference__live-vitals"><div><small>Wounds left</small><strong>${esc(remainingText(vitals.wounds,vitals.startingWounds))}</strong></div><div><small>Models left</small><strong>${esc(remainingText(vitals.models,vitals.startingModels))}</strong></div></div>${vitals.models==null&&Number.isInteger(vitals.startingModels)&&vitals.startingModels>1?'<small>Surviving models not confirmed. Use Correct target status to enter the tabletop count.</small>':''}` : ''}</div>`;
}

function targetCorrection(state, members, targetId) {
  if(state.battle?.status!=='active') return '';
  const editable=members.filter(unit=>unit.status==='deployed');
  if(!editable.length) return '';
  const sheet=new URL('./styles/selected-unit-quick-adjust.css',import.meta.url).href;
  const canConfirm = v => Number.isInteger(v.startingModels)&&Number.isInteger(v.startingWounds)&&v.startingModels>0&&v.startingWounds>0;
  const cancelButton = '<button type="button" data-cancel-target-vitals>Cancel correction</button>';
  const field=(attr,label,value,max)=>'<div><label>'+label+'<input type="number" inputmode="numeric" min="1" max="'+max+'" step="1" '+attr+' value="'+esc(Number.isInteger(value)&&value>0?value:'')+'" placeholder="Unknown"></label>'+
    '<div class="unit-quick-adjust__buttons"><button type="button" data-target-vitals-step="-1" data-target-vitals-field="'+attr+'" aria-label="Decrease draft '+label+'">−</button><button type="button" data-target-vitals-step="1" data-target-vitals-field="'+attr+'" aria-label="Increase draft '+label+'">+</button></div></div>';
  return '<link rel="stylesheet" href="'+esc(sheet)+'"><details class="shoot-target-correction" data-target-correction-draft data-view-key="target-correction-'+esc(targetId)+'"><summary>Correct target status</summary>'+
    '<small>Draft only. Changes are saved only when you select Confirm correction. Closing discards unconfirmed edits.</small>'+
    editable.map(unit=>{
      const v=getLiveUnitVitals(state,unit);
      const direct=canConfirm(v);
      return '<div class="unit-quick-adjust"><strong>'+esc(unitDisplayName(state,unit))+'</strong>'+
        (direct?'<div data-target-vitals-editor data-global-state-controls data-unit-id="'+esc(unit.id)+'"><small>Confirm exact totals (living unit). For mixed equipment use the separate live adjustments below.</small><div class="shoot-target-correction__inputs">'+
        field('data-confirm-target-wounds','Wounds left',v.wounds,v.startingWounds)+field('data-confirm-target-models','Models left',v.models,v.startingModels)+'</div><div class="shoot-target-correction__actions"><button type="button" data-confirm-target-vitals>Confirm correction</button>'+cancelButton+'</div><span data-global-state-message role="status"></span></div>':'<small>Starting totals unavailable; use separate live adjustments below.</small>')+'</div>';
    }).join('')+(editable.some(unit=>canConfirm(getLiveUnitVitals(state,unit)))?'':cancelButton)+'</details>'+
    '<details class="shoot-target-correction" data-view-key="target-live-adjustments-'+esc(targetId)+'"><summary>Live adjustments · apply immediately</summary><small>These separate controls change battle state immediately. Use them for equipment-aware casualties, Battle-shock, or wound adjustments outside the draft.</small>'+
    editable.map(unit=>'<div class="unit-quick-adjust"><strong>'+esc(unitDisplayName(state,unit))+'</strong>'+
      renderRosterUnitQuickAdjust(state,unit,{confirmedVitalsOnly:true}).replaceAll('data-view-key="','data-view-key="target-')+'</div>').join('')+'</details>';
}

// Quantity variants reserve the same physical weapon profile. Distinct
// profiles/sources still have distinct base IDs.
export function fightWeaponRecordingKey(id) {
  return typeof id==='string' && id ? id.replace(/:mode-qty:\d+$/, '') : null;
}
const recordedBadge='<span class="combat-attack-reference__recorded">✓ Recorded</span>';

function weaponCard(weapon, selectedId, phase, selectable = false, recorded = false) {
  const c = weapon.characteristics ?? {};
  const skill = characteristic(c, ['skill', phase === 'fight' ? 'weaponSkill' : 'ballisticSkill', phase === 'fight' ? 'WS' : 'BS']);
  const selected = weapon.id === selectedId;
  const rawRange = characteristic(c, ['range', 'R']);
  const range = rawRange != null && /^\d+(?:\.\d+)?$/.test(String(rawRange).trim())
    ? `${String(rawRange).trim()}″` : rawRange;
  const body = `<strong>${esc(weapon.name ?? weapon.id)}${selected ? ' · Selected' : ''}${recorded?recordedBadge:''}</strong>
    <dl>${phase === 'shooting' ? stat('Range', range) : ''}${stat('A', characteristic(c, ['attacks', 'A']))}
    ${stat(phase === 'fight' ? 'WS' : 'BS', skill, { save:true })}
    ${stat('S', characteristic(c, ['strength', 'S']))}
    ${stat('AP', characteristic(c, ['ap', 'armourPenetration']))}
    ${stat('D', characteristic(c, ['damage', 'D']))}</dl>${renderWeaponAbilityLabels(weapon)}`;
  const classes = `combat-attack-reference__weapon${selected ? ' is-selected' : ''}${recorded ? ' is-recorded' : ''}`;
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

function modeCard(group,phase,interactive,isRecorded=()=>false){
  const attr=phase==='fight'?'data-fight-weapon-choice':'data-shoot-weapon-choice';
  const chosen=group.selectedProfile,current=group.selected,preview=group.preview;
  const label=chosen?.label??group.profiles[0].label;
  const button=(weapon,text,pressed=false,recorded=false)=>`<button type="button" ${attr}="${esc(weapon.id)}" aria-pressed="${String(pressed)}"${recorded?' class="is-recorded"':''}>${esc(text)}${recorded?recordedBadge:''}</button>`;
  const profiles=interactive?'<div class="combat-mode-card__options" role="group" aria-label="Weapon profile">'+group.profiles.map(profile=>
    button(profile.selected??profile.default,profile.label,!!profile.selected,profile.options.some(isRecorded))).join('')+'</div>':
    '<small>Available profiles: '+esc(group.profiles.map(p=>p.label).join(' · '))+'</small>';
  const counts=interactive&&chosen?'<details class="combat-mode-card__quantity" data-view-key="'+esc('weapon-quantity:'+group.key)+'"><summary>Weapons allocated · '+esc(weaponAllocationQuantity(current))+' of '+esc(group.equipped)+'</summary><div class="combat-mode-card__options" role="group" aria-label="Weapon quantity">'+chosen.options.slice().reverse().map(w=>w.id===current.id?
    '<span class="combat-mode-card__current" aria-label="Selected quantity '+esc(weaponAllocationQuantity(w))+'">'+esc(weaponAllocationQuantity(w))+'</span>':button(w,String(weaponAllocationQuantity(w))+(weaponAllocationQuantity(w)===group.equipped?' · All':''))).join('')+'</div></details>':'';
  const ref=weaponCard({...preview,name:label+' · '+weaponAllocationQuantity(preview)+'/'+group.equipped+' weapons'+(current?'':' · Preview')},current?.id,phase,false,isRecorded(preview));
  return `<section class="combat-mode-card${current?' is-selected':''}" data-weapon-mode-group="${esc(group.key)}"><strong>${esc(group.title)}</strong><small>${esc(group.equipped)} equipped weapons</small>${profiles}${counts}${ref}${interactive&&!current?'<small>Choose a profile; defaults to its maximum available quantity.</small>':''}</section>`;
}

// The active weapon options already account for the saved loadout. This view
// displays their characteristics without inferring rolls or changing the game.
export function renderCombatAttackReference(state, { phase, attackerId, targetId, weapons = [], selectedWeaponId, selectableWeapons = false, allowTargetCorrection = false, shootingControls = '', defenseReview = null, recordedWeaponIds = new Set(), combinedDamageRecorded = false } = {}) {
  const interactive = selectableWeapons && ['shooting','fight'].includes(phase);
  if (!attackerId || !['shooting', 'fight'].includes(phase) || (!targetId && !interactive)) return '';
  const target = (state?.units ?? []).find(unit => unit.id === targetId);
  if (!target && !interactive) return '';
  const members = target ? (getArmyUnitDisplayGroup(state, targetId)?.members ?? [target]) : [];
  // Keep the selected Fight group first, beside the target. Preserve the
  // relative order of the remaining cards and the existing Shooting chooser.
  const selected = weapons.find(weapon => weapon.id === selectedWeaponId);
  const referenceWeapons = phase === 'shooting' && selected && !interactive
    ? [selected, ...weapons.filter(weapon => weapon.id !== selectedWeaponId)] : weapons;
  const groups=groupWeaponCards(referenceWeapons,selectedWeaponId);
  const stylesheet = new URL('./styles/combat-attack-reference.css?v=fight-target-status-dec19', import.meta.url).href;
  const isRecorded=weapon=>phase==='fight'&&recordedWeaponIds.has(fightWeaponRecordingKey(weapon.id));
  const groupCard=group=>group.kind==='mode'?modeCard(group,phase,interactive,isRecorded):weaponCard(group.weapon,selectedWeaponId,phase,interactive,isRecorded(group.weapon));
  const targetTitle=target?'Target · '+esc(unitDisplayName(state,target)):'Target · Choose a unit';
  const targetCards=`${!target?'<small>Select an eligible target on the map or above.</small>':''}
    ${members.map(member=>targetMember(state,member,phase==='shooting'&&interactive)+defenseReminders(state,phase,attackerId,member,selected,defenseReview)).join('')}
    ${members.length>1?'<small>Attached models retain their own profiles; confirm wound allocation on the tabletop.</small>':''}`;
  const reminders=attackReminders(state,phase,attackerId,target,selected);
  if(phase==='fight'){
    const selectedGroup=selected&&groups.find(group=>(group.kind==='mode'?group.selected?.id:group.weapon.id)===selectedWeaponId);
    const ordered=selectedGroup?[selectedGroup,...groups.filter(group=>group!==selectedGroup)]:groups;
    const [first,...remaining]=ordered;
    return `<link rel="stylesheet" href="${esc(stylesheet)}"><section class="combat-attack-reference" aria-label="Attack and target profiles">
      <h2>Attack reference</h2>${combinedDamageRecorded?'<small class="fight-reference__combined-recorded">Combined damage recorded · individual weapons not identified.</small>':''}<div class="combat-attack-reference__columns combat-attack-reference__columns--fight">
        <h3 class="fight-reference__weapon-heading">Melee weapons</h3>
        <h3 class="fight-reference__target-heading">${targetTitle}</h3>
        <div class="fight-reference__weapons">${first?groupCard(first):'<p>No confirmed weapon profile available.</p>'}
          ${reminders}${remaining.map(groupCard).join('')}</div>
        <div class="fight-reference__target">${targetCards}</div>
      </div>${allowTargetCorrection&&interactive&&target?targetCorrection(state,members,targetId):''}</section>`;
  }
  return `<link rel="stylesheet" href="${esc(stylesheet)}"><section class="combat-attack-reference" aria-label="Attack and target profiles">
    <h2>Attack reference</h2><div class="combat-attack-reference__columns">
      <div><h3>${phase === 'fight' ? 'Melee weapons' : 'Available ranged weapons'}</h3>
        ${reminders}
        ${groups.length ? groups.map(groupCard).join('') : '<p>No confirmed weapon profile available.</p>'}</div>
      <div><h3>${targetTitle}</h3>${targetCards}</div>
    </div>${phase==='shooting'&&interactive&&shootingControls?`<div class="shoot-reference-controls">${shootingControls}</div>`:''}${allowTargetCorrection&&phase==='shooting'&&interactive&&target?targetCorrection(state,members,targetId):''}</section>`;
}

