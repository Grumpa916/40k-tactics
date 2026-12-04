import { renderUnitSizeControls } from './army-unit-size-controls.js';
import { getTyranidWargearRuleSet } from '../data/tyranid-wargear-rules.js';
import { escapeHtml as e } from './army-builder-html.js';
import { renderAttachmentControls } from './army-builder-attachments.js';
import { renderWargearEditor } from './army-wargear-editor.js';
import { renderUnitUpgradeEditor } from './army-unit-upgrade-editor.js';
import { findArmyUnitCandidates } from '../data/army-unit-catalog.js';
import { getAdeptusCustodesBaseSize, modelBaseSizeLabel } from '../data/adeptus-custodes-base-sizes.js';
import { isUserEnteredUnit, withResolvedUnitContent } from '../rules/imported-roster-report.js';
import { unitChoiceLabel } from './army-unit-choice-label.js';

function resolveUnitProfile(unit, faction = null) {
 if (unit?.datasheet || !faction) return unit;
 return findArmyUnitCandidates({ faction }).find(candidate => candidate.id === unit.datasheetId || candidate.name === unit.name) ?? unit;
}

const COMMON_ABILITY_PATTERNS = Object.freeze([
 /^Leader$/i,
 /^Deadly Demise\b/i,
 /^Shadow in the Warp$/i,
 /^Synapse$/i,
 /^Deep Strike$/i,
 /^Scouts\b/i,
 /^Infiltrators$/i,
 /^Lone Operative$/i,
 /^Stealth$/i,
 /^Fights First$/i,
 /^Feel No Pain\b/i
]);

export function isCommonAbilityName(name) {
 const normalized=String(name ?? '').trim();
 return COMMON_ABILITY_PATTERNS.some(pattern=>pattern.test(normalized));
}

/** Keep source order within each bucket while surfacing unit-specific rules first. */
export function orderAbilitiesForDisplay(abilities=[]) {
 const special=[];
 const common=[];
 for(const ability of abilities ?? []) {
  (isCommonAbilityName(ability?.name) ? common : special).push(ability);
 }
 return [...special,...common];
}

export function unitStats(unit) {
 const c=unit.datasheet?.characteristics ?? {};
 const invulnerable=c['Invulnerable save'] ?? c.invulnerableSave ?? c.invulnerable;
 const stats=[['M','Move'],['T','Toughness'],['Sv','Save'],['W','Wounds'],['Ld','Leadership'],['OC','Objective Control']];
 return '<div class="ab-stats">'+stats.map(([label,key])=>label==='Sv'
  ? `<span class="ab-save-stat"><small>${label}</small><strong>${e(c[key] ?? '—')}</strong>${invulnerable != null && invulnerable !== '' ? `<em>Inv ${e(invulnerable)}</em>` : ''}</span>`
  : `<span><small>${label}</small><strong>${e(c[key] ?? '—')}</strong></span>`).join('')+'</div>';
}
function renderIndividualModelStats(unit) {
 const models=unit.datasheet?.modelProfiles;
 if(!Array.isArray(models)||!models.length)return '';
 const headers=['Model','T','Sv','Inv','W','OC','Equipment'];
 const rows=models.map(model=>{
  const c=model.characteristics??{};
  const fields=[model.name,c.Toughness,c.Save,c['Invulnerable save']??'—',
    c.Wounds,c['Objective Control'],(model.wargear??[]).join(', ')];
  return '<tr>'+fields.map(value=>'<td>'+e(value??'—')+'</td>').join('')+'</tr>';
 }).join('');
 return '<section aria-label="Per-model characteristics and equipment">'+
   '<h4>Individual named models</h4>'+
   '<p role="note">This unit has mixed Toughness, saves and Wounds. Use each physical model’s stats when allocating damage; no whole-unit value is inferred.</p>'+
   '<div class="ab-table"><table><thead><tr>'+
   headers.map(header=>'<th>'+e(header)+'</th>').join('')+
   '</tr></thead><tbody>'+rows+'</tbody></table></div></section>';
}
export function renderUnitDetails(unit, {current=null,busy=false,editable=false,dirty=false}={}) {
 if(!unit) return '';
 unit = withResolvedUnitContent(unit, current?.units ?? []);
 const entered = isUserEnteredUnit(unit);
 if (!entered) {
  const displayUnit = resolveUnitProfile(unit, current?.faction);
  unit = { ...displayUnit, ...unit, datasheet: unit.datasheet ?? displayUnit.datasheet };
 }
 const d=busy?'disabled':'';
 const physicalBase = unit.baseSize ??
   getAdeptusCustodesBaseSize({...unit, faction:unit.faction ?? current?.faction ?? null});
 const baseSource = physicalBase?.source === 'event-guide' ? 'GW Event Companion (June 2026)' :
   physicalBase?.source === 'kit' ? 'Supplied kit base — confirm with event organiser' : '';
 const baseSourceUrl = physicalBase?.sourceUrl;
 const showBaseLink = typeof baseSourceUrl === 'string' && /^https:\/\//i.test(baseSourceUrl);
 const source=unit.dataSource?.sourceUrl ?? unit.sourceUrl;
 const safeSource=typeof source==='string' && /^https?:\/\//i.test(source);
 const weapons=unit.datasheet?.weapons ?? [];
 const abilities=orderAbilitiesForDisplay(unit.datasheet?.abilities ?? []);
 const choiceLabel=unitChoiceLabel(unit, current?.units ?? []);
 const close=editable?'<button type="button" data-close-unit-detail>Close</button>':'<button type="button" data-builder-browse>Close</button>';
 return `<section class="ab-detail">${close}${editable?`<button data-remove-unit="${e(unit.id)}" ${d}>Remove unit from list</button>`:''}<h3>${e(choiceLabel)}</h3>${dirty?'<p class="ab-unsaved" data-unit-dirty role="status">Unsaved changes. Save unit changes before leaving this unit.</p>':''}${entered?'<p class="ab-muted">User-entered · unverified</p>':''}${unitStats(unit)}
 ${physicalBase ? `<p class="ab-muted" data-unit-physical-base="${e(physicalBase.shape)}"><strong>Model base:</strong> ${e(modelBaseSizeLabel(physicalBase))} · ${e(baseSource)}${showBaseLink ? ` · <a href="${e(baseSourceUrl)}" target="_blank" rel="noopener noreferrer">Base source</a>` : ''}</p>` : ''}
 ${renderIndividualModelStats(unit)}
 ${editable?`<label>Unit nickname (optional)<input data-unit-nickname="${e(unit.id)}" maxlength="40" value="${e(unit.nickname??'')}" placeholder="e.g. Left flank"></label><p class="ab-muted">Display only. Clear to restore the generated name; datasheet and rules are unchanged.</p>${renderUnitSizeControls(unit,current)}${renderWargearEditor(unit)}${renderUnitUpgradeEditor(unit,current)}<label>Notes<textarea data-unit-notes="${e(unit.id)}" maxlength="2000">${e(unit.notes ?? '')}</textarea></label><button data-save-unit="${e(unit.id)}" ${d}>Save unit changes</button>${renderAttachmentControls(unit,current,busy)}`:`<button class="ab-primary" data-add-catalog-unit="${e(unit.id)}" ${d}>+ Add to list · ${e(unit.defaultPoints ?? 'Unknown')} pts</button>`}
 ${editable&&getTyranidWargearRuleSet(unit.datasheetId)?'<details class="ab-profile-reference"><summary>Full weapon profiles and alternate attack modes</summary>':''}
 ${['Ranged','Melee'].map(kind=>{const list=weapons.filter(w=>(String(w.range).toLowerCase()==='melee')===(kind==='Melee'));return `<h4>${kind} weapons</h4>${list.length?`<div class="ab-table"><table><thead><tr><th>Weapon</th><th>Range</th><th>A</th><th>Skill</th><th>S</th><th>AP</th><th>D</th></tr></thead><tbody>${list.map(w=>`<tr><th>${e(w.name)}${w.abilities?`<small>${e(w.abilities)}</small>`:''}</th>${['range','attacks','skill','strength','ap','damage'].map(k=>`<td>${e(w[k] ?? '—')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`:'<p>Profiles unavailable.</p>'}`}).join('')}
 ${editable&&getTyranidWargearRuleSet(unit.datasheetId)?'</details>':''}
 <h4>Abilities</h4>${abilities.map(a=>`<details><summary>${e(a.name)}</summary><p>${e(a.description)}</p></details>`).join('')||'<p>Ability text unavailable.</p>'}
 <p>${e((unit.datasheet?.keywords ?? []).join(' · '))}</p>
 ${unit.officialDatasheetName ? `<p class="ab-muted"><strong>Official datasheet identity:</strong> ${e(unit.officialDatasheetName)}. Full October Codex weapon/points verification is outstanding; older saved rosters keep their original unit ID.</p>` : ''}
 ${unit.officialComposition?.permittedModels?.length ? `<p class="ab-muted"><strong>Published unit composition:</strong> ${unit.officialComposition.permittedModels.map(n=>e(n)).join(' or ')} models (official June 2026 Faction Pack). ${e(unit.officialComposition.sourceVersion ?? '')}. Only priced sizes shown below can currently be selected automatically.</p>` : ''}
 <h4>Published model / points options</h4>${(unit.pointsOptions ?? []).map(o=>`<p>${e(o.models)} models · ${e(o.points)} pts ${e(o.condition ?? '')}</p>`).join('')||'<p>No cost options available.</p>'}
 <p class="ab-muted">Data status: ${entered ? 'User-entered · unverified. This unit was typed or imported and is not catalog data.' : e(unit.dataSource?.status ?? unit.verificationStatus ?? 'manual-entry') + '. Check current source rules; missing values are not treated as zero.'}</p>
 ${safeSource?`<p><a href="${e(source)}" target="_blank" rel="noopener noreferrer">Open datasheet source</a></p>`:''}
 </section>`;
}
