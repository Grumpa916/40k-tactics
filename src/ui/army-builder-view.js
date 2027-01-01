import { escapeHtml as e } from './army-builder-html.js';
import { detachmentOptions, renderDetachmentChecklist } from './army-builder-options.js';
import { ARMY_UNIT_CATALOG, findArmyUnitCandidates } from '../data/army-unit-catalog.js';
import { formatRulesDataRevision } from '../data/rules-data-revisions.js';
import { assessRosterRulesData } from '../rules/roster-rules-data-validation.js';
import { assessRosterLoadoutReadiness } from '../rules/roster-loadout-readiness.js';
import { getRosterDetachmentNames, assessRosterDetachmentSelection } from '../rules/roster-detachment-selection.js';
import { summarizeRosterPoints } from '../state/army-roster-points-summary.js';
import { renderUnitDetails } from './army-unit-details.js';
import { renderRosterRows } from './army-roster-rows.js';
import { compareCatalogRoleOrder, getCatalogRoleGroup, getCatalogRoleGroups } from './army-builder-catalog-order.js';
import { unitChoiceLabel } from './army-unit-choice-label.js';
import { validateArmyRoster } from '../rules/army-roster-validation.js';
const factions=[...new Set(ARMY_UNIT_CATALOG.map(unit=>unit.faction))].sort((a,b)=>a.localeCompare(b));
const categories=['Character','Battleline','Infantry','Beast','Monster','Vehicle','Transport','Swarm'];
const PORTRAIT_PANES=['roster','catalog','detail'];

export function filterCatalog({current,unitSearch='',category='',sort='name',fits=false,includeLegends=false}) {
 const remaining=summarizeRosterPoints(current).remainingPoints;
 const search=unitSearch.trim().toLowerCase();
 const candidates=findArmyUnitCandidates({faction:current.faction});
 // Prefer matching unit names and import aliases. Only fall back to ability
 // and keyword search when no name anywhere matches the query. Otherwise an
 // Epic Hero's ability referencing Calgar can crowd Calgar out of iPad results.
 const nameMatch=u=>[u.name,...(u.importAliases??[])].some(name=>String(name).toLowerCase().includes(search));
 const namesAvailable=search&&candidates.some(u=>(includeLegends||!u.legends)&&nameMatch(u));
 return candidates.filter(u=> {
  const text=[u.name,...(u.importAliases??[]),...(u.datasheet?.keywords??u.keywords??[]),...(u.datasheet?.abilities??[]).map(a=>a.name)].join(' ').toLowerCase();
  return (includeLegends || !u.legends) && (!search||(namesAvailable?nameMatch(u):text.includes(search))) && (!category||(u.datasheet?.keywords??[]).some(k=>String(k).toLowerCase()===category.toLowerCase())) && (!fits||(remaining!=null&&u.defaultPoints!=null&&u.defaultPoints<=remaining));
 }).sort((a,b)=>sort==='points'?(a.defaultPoints??Infinity)-(b.defaultPoints??Infinity)||a.name.localeCompare(b.name):sort==='alpha'?a.name.localeCompare(b.name):compareCatalogRoleOrder(a,b));
}
function modelCountLabel(count) {
 return `${count} ${count===1?'model':'models'}`;
}
function renderCatalogUnit(u,state) {
 const size=Number.isInteger(u.defaultModelCount)?modelCountLabel(u.defaultModelCount):'size unverified';
 const price=u.defaultPoints==null?'points unverified':u.defaultPoints+' pts';
 const caution=u.legendaryProxy?' · Legendary Proxy for '+u.proxyAs+'; check event permission':u.legends?' · Legends; check event permission':!u.datasheet?' · profile unverified':'';
 return `<article class="ab-candidate"><button data-preview-unit="${e(u.id)}"><strong>${e(u.name)}${u.officialDatasheetName ? ' · '+e(u.officialDatasheetName.replace(/^Marneus Calgar /,'')) : ''}</strong><small>${e(size)} · ${e(price)}${e(caution)}</small></button><button aria-label="Add ${e(u.name)}" data-add-catalog-unit="${e(u.id)}" ${state.busy?'disabled':''}>+</button></article>`;
}
export function renderCatalogResults(state) {
 const rows=filterCatalog(state);
 if (!rows.length) return '<p class="ab-muted">0 units · costs shown for default model count</p><p>No matching catalog units. Try clearing filters or add a manual entry.</p>';
 if (state.sort==='points' || state.sort==='alpha') return `<p class="ab-muted">${rows.length} units · costs shown for default model count</p>`+rows.map(u=>renderCatalogUnit(u,state)).join('');
 const groups=getCatalogRoleGroups().map(group=>({ ...group, units:rows.filter(unit=>getCatalogRoleGroup(unit)===group.id) })).filter(group=>group.units.length);
 return `<p class="ab-muted">${rows.length} units · grouped by battlefield role</p>`+groups.map(group=>`<section class="ab-catalog-role-group" data-catalog-role-group="${e(group.id)}"><h4>${e(group.label)}</h4>${group.units.map(u=>renderCatalogUnit(u,state)).join('')}</section>`).join('');
}
function humanizeIds(text, roster) {
 let out=String(text??'');
 const units=[...(roster?.units??[])].filter(unit=>unit?.id).sort((a,b)=>String(b.id).length-String(a.id).length);
 for (const unit of units) {
  if (!out.includes(unit.id)) continue;
  const label=unit.instanceLabel||unit.name;
  if (!label || label===unit.id) continue;
  out=out.split(unit.id).join(label);
 }
 return out.replace(/References stored content on \S*-unit-\d+\S* instead of a second datasheet copy\./g,
  'References the first saved copy of this unit instead of a second datasheet copy.');
}
function renderSavedImportReport(roster) {
 const report=roster?.importReport;
 if(!report?.summary) return '';
 const summary=report.summary;
 const rows=(report.entries??[]).slice(0,8).map(entry=>`<li><strong>${e(humanizeIds(entry.name,roster))}:</strong> ${e(humanizeIds(entry.detail,roster))}</li>`).join('');
 return `<aside class="ab-import-preview"><strong>Import report</strong><p>${summary.matched} catalog-matched · ${summary.unmatched} user-entered · ${summary.deduped} shared-content reference${summary.deduped===1?'':'s'} · ${summary.unmatchedWargear} unmatched wargear · ${summary.pointsMismatches} points mismatch${summary.pointsMismatches===1?'':'es'} · ${summary.staleDatasheets} stale datasheet${summary.staleDatasheets===1?'':'s'}</p>${rows?`<ul>${rows}</ul>`:''}${report.entries?.length>8?`<p class="ab-muted">${report.entries.length-8} more import note(s) are saved on the list.</p>`:''}</aside>`;
}
function renderRulesDataStatus(roster, busy) {
 const assessment=assessRosterRulesData(roster);
 const refresh=`<button data-refresh-roster-data ${busy?'disabled':''}>Refresh imported roster data</button>`;
 if(assessment.status==='untracked') return `<p class="ab-muted"><strong>No tracked rules revision for this faction.</strong> User-entered units stay outside the catalog until you refresh.</p>${refresh}`;
 if(assessment.status==='current') return `<p class="ab-muted"><strong>Rules data current.</strong> ${e(formatRulesDataRevision(assessment.current))}</p>${refresh}`;
 return `<aside class="ab-import-preview" role="alert"><strong>Rules review needed</strong><p>${e(assessment.reasons.join(' '))}</p><p class="ab-muted">Current: ${e(formatRulesDataRevision(assessment.current))}</p><button data-revalidate-rules ${busy?'disabled':''}>Revalidate roster against current data</button>${refresh}</aside>`;
}
function renderEditorStatusBanner(roster, busy) {
 const assessment=assessRosterRulesData(roster);
 const summary=assessment.status==='review-required'?'Rules review needed':assessment.status==='current'?'Rules data current':'No tracked rules revision';
 const importNote=roster?.importReport?.summary?' · Import notes':'';
 return `<details class="ab-status-banner"><summary>${summary}${importNote}</summary>${renderRulesDataStatus(roster,busy)}${renderSavedImportReport(roster)}</details>`;
}
function unitNamedIn(roster, text) {
 const units=[...(roster?.units??[])].filter(unit=>unit?.name&&unit?.id).sort((a,b)=>b.name.length-a.name.length);
 return units.find(unit=>text.startsWith(unit.name+':'))??null;
}
function issueItem(roster, text) {
 const unit=unitNamedIn(roster, text);
 const body=e(text);
 if(!unit) return `<li>${body}</li>`;
 return `<li><button type="button" class="ab-validation-jump" data-view-unit-detail="${e(unit.id)}">${body}</button></li>`;
}
function renderEditorNotices(roster) {
 const checks=validateArmyRoster(roster);
 const loadouts=assessRosterLoadoutReadiness(roster);
 const pending=loadouts.totals['needs-confirmation'];
 const invalid=loadouts.totals.invalid;
 const blocked=loadouts.units.filter(unit=>unit.blocking);
 if(checks.status==='valid' && loadouts.battleReady) {
  const reviewed=loadouts.totals.complete;
  const coverage=loadouts.totals['not-assessed'];
  return `<p class="ab-validation ab-validation--ok"><strong>List checks passed.</strong> <strong>Loadouts Battle Ready.</strong>${reviewed?` ${reviewed} reviewed unit loadout${reviewed===1?' is':'s are'} complete.`:''}${coverage?` ${coverage} unit${coverage===1?' has':'s have'} selectable-loadout rules coverage pending; this does not block battle use.`:''}</p>`;
 }
 const tone=checks.status==='invalid'||invalid?'error':'warn';
 const title=!loadouts.battleReady
  ? `<strong>Battle assignment blocked.</strong> Loadouts need attention.${checks.status==='valid'?' List structure is valid.':''}`
  : `<strong>${checks.status==='invalid'?'List checks need attention':'List checks ready for review'}</strong>`;
 const counts=!loadouts.battleReady?`<p>${pending?`${pending} unit${pending===1?' needs':'s need'} loadout confirmation. `:''}${invalid?`${invalid} unit${invalid===1?' has':'s have'} an invalid or unresolved loadout.`:''}</p>`:'';
 const issueButton=(unit,text)=>{
  const source=roster.units?.find(item=>item.id===unit.unitId);
  const label=`<strong>${e(source ? unitChoiceLabel(source, roster.units) : unit.name)}:</strong> ${e(text)}`;
  return unit.unitId?`<li><button type="button" class="ab-validation-jump" data-view-unit-detail="${e(unit.unitId)}">${label}</button></li>`:`<li>${label}</li>`;
 };
 const loadoutItems=blocked.map(unit=>issueButton(unit,unit.reason)).join('');
 const pendingRules=loadouts.units.filter(unit=>unit.status==='not-assessed');
 const pendingItems=pendingRules.map(unit=>issueButton(unit,'Reviewed loadout rules are not available for this datasheet yet.')).join('');
 const checkItems=[...checks.issues,...checks.warnings].map(item=>issueItem(roster,item)).join('');
 const summaryCount=blocked.length?` ${blocked.length} unit${blocked.length===1?'':'s'}`:'';
 return `<details class="ab-validation ab-validation--${tone}"><summary>${title}${summaryCount}</summary>${counts}${loadoutItems?`<ul>${loadoutItems}</ul>`:''}${pendingItems?`<p class="ab-muted">These units stay pending until reviewed datasheet options exist. No choices were invented for them.</p><ul>${pendingItems}</ul>`:''}${checkItems?`<ul>${checkItems}</ul>`:''}</details>`;
}
function libraryRulesLabel(roster) {
 if(!roster) return '';
 const assessment=assessRosterRulesData(roster);
 return assessment.status==='review-required'?' · rules review needed':assessment.status==='current'?' · rules current':'';
}
function libraryLoadoutLabel(roster) {
 if(!roster) return '';
 const assessment=assessRosterLoadoutReadiness(roster);
 if(!assessment.battleReady) {
  const invalid=assessment.totals.invalid||0;
  const pending=assessment.totals['needs-confirmation']||0;
  const parts=[];
  if(invalid) parts.push(`<span class="ab-loadout-flag ab-loadout-flag--invalid">${invalid} invalid loadout${invalid===1?'':'s'}</span>`);
  if(pending) parts.push(`<span class="ab-loadout-flag ab-loadout-flag--pending">${pending===1?'1 loadout pending wargear review':pending+' loadouts pending wargear review'}</span>`);
  const other=assessment.totals.blocking-invalid-pending;
  if(other>0) parts.push(`<span class="ab-loadout-flag ab-loadout-flag--pending">${other} loadout${other===1?' needs':'s need'} attention</span>`);
  if(!parts.length) parts.push(`<span class="ab-loadout-flag ab-loadout-flag--pending">${assessment.totals.blocking} loadout${assessment.totals.blocking===1?' needs':'s need'} attention</span>`);
  return ' · '+parts.join(' · ');
 }
 if(assessment.totals.reviewed) return ' · loadouts ready';
 return assessment.totals['not-assessed']?' · <span class="ab-loadout-flag ab-loadout-flag--pending">loadout rules pending</span>':'';
}
function detachmentSummary(roster){const names=getRosterDetachmentNames(roster);return names.length?names.join(' + '):'Choose detachments';}
function searchPlaceholder(faction) {
 if(faction==='Space Marines') return 'Search e.g. Calgar, Victrix, Guilliman';
 if(faction==='Adeptus Custodes') return 'Search e.g. Trajann, Allarus, Caladius';
 return 'Search by unit name';
}
function renderCatalogSection(s, c, d, detailOpen) {
 const browser=renderCatalogBrowser(s, c, d);
 if(!detailOpen) return `<section class="ab-browser">${browser}</section>`;
 const open=Boolean(s.catalogExpanded);
 return `<section class="ab-browser${open?' is-open':''}"><button type="button" class="ab-catalog-rail" data-toggle-catalog aria-expanded="${open?'true':'false'}">Add units</button><div class="ab-catalog-body">${browser}</div></section>`;
}
function renderCatalogBrowser(s, c, d) {
 const sort=s.sort==='alpha'||s.sort==='points'?s.sort:'role';
 return `<h3>Add units</h3><div class="ab-catalog-controls"><label>Find a unit by name<input type="search" data-unit-search value="${e(s.unitSearch??'')}" placeholder="${e(searchPlaceholder(c.faction))}" aria-label="Search army catalog by unit name" autocomplete="off"></label><label>Category<select data-catalog-category aria-label="Filter catalog by category"><option value="">All categories</option>${categories.map(category=>`<option value="${e(category)}"${s.category===category?' selected':''}>${e(category)}</option>`).join('')}</select></label><label>Sort<select data-catalog-sort aria-label="Sort catalog"><option value="role"${sort==='role'?' selected':''}>Role</option><option value="alpha"${sort==='alpha'?' selected':''}>Name</option><option value="points"${sort==='points'?' selected':''}>Points</option></select></label></div><label class="ab-check"><input type="checkbox" data-catalog-fits ${s.fits?'checked':''}>Fits remaining points (known costs)</label><label class="ab-check"><input type="checkbox" data-catalog-include-legends ${s.includeLegends?'checked':''}>Include Legends and Legendary Proxies (check event eligibility)</label><div data-catalog-results>${renderCatalogResults(s)}</div><details><summary>Add manual unit</summary><form data-roster-unit><label>Name<input name="manualUnitName" required maxlength="120"></label><label>Models<input name="modelCount" type="number" min="1" value="1"></label><button ${d}>Add manual unit</button></form></details><p class="ab-muted">Catalog coverage varies by faction. Missing profiles and costs remain unknown.</p>`;
}
function renderPortraitTabs(pane, detailOpen, { unitCount = 0, rosterBadge = false } = {}) {
 const badge=rosterBadge?`<span class="ab-roster-badge" data-roster-badge>${unitCount}</span>`:'';
 const tab=(id,label,enabled=true)=>`<button type="button" data-portrait-pane="${id}" aria-pressed="${pane===id}" ${enabled?'':'disabled'}>${label}</button>`;
 return `<nav class="ab-portrait-tabs" aria-label="Army builder sections">${tab('roster',`Roster${badge}`)}${tab('detail','Unit detail',detailOpen)}${tab('catalog','Add units')}</nav>`;
}
function renderDetachmentEditor(roster, selected, disabled) {
 const assessment=assessRosterDetachmentSelection(roster.faction,selected);
 return `<section class="ab-detachment-editor" aria-label="Edit detachments"><div class="ab-toolbar"><h3>Edit detachments</h3><button type="button" class="ab-primary" data-save-detachment ${disabled}>Save detachments</button><button type="button" data-cancel-detachments ${disabled}>Cancel</button></div><p data-detachment-errors role="status">${e(assessment.issues.join(' '))}</p>${renderDetachmentChecklist(roster.faction,selected)}</section>`;
}
export function renderArmyBuilder(s) {
 const {current:c,busy,page,records,openUnitDetailId,previewId}=s,d=busy?'disabled':'';
 const initialDetachment=(faction,value)=>`<label>Initial detachment<select name="detachment" data-roster-detachment-select>${detachmentOptions(faction,value)}</select></label><p class="ab-muted">After creating the list, add additional detachments up to the 3 DP army limit.</p>`;
 let body='';
 if(page==='import') body=`<button data-builder-page="library">← My lists</button><h3>Import from other app</h3><p>Paste the shared army-list text. We’ll match unit names against the currently available faction catalog and keep the full export with the saved list for reference.</p><p class="ab-muted">Check the import preview and points against your Warhammer App list before saving. Official App English text, WTC compact text, and 40K Tactics JSON are detected automatically. Exact legal reviewed loadouts are accepted automatically. Missing, ambiguous or invalid combat-relevant equipment is flagged in the saved list and must be resolved before battle assignment. Other faction catalog coverage remains limited.</p><form data-warhammer-import class="ab-new"><label>List name<input name="rosterName" required maxlength="120" placeholder="Army list name"></label><label>Faction<select name="faction" data-warhammer-faction required><option value="">Choose faction…</option>${factions.filter(f=>findArmyUnitCandidates({faction:f}).length).map(f=>`<option>${e(f)}</option>`).join('')}<option value="__other__">Other / unlisted faction</option></select></label><label>Unlisted faction<input name="otherFaction" data-warhammer-other-faction maxlength="80" placeholder="Type a faction with no catalog"></label><label>Points limit<input name="pointsLimit" type="number" min="0" step="1" value="2000"></label><label>Paste exported list<textarea name="rosterText" data-warhammer-import-text rows="12" required placeholder="Paste the shared army list text…"></textarea></label><div data-warhammer-import-preview class="ab-import-preview">Paste the export to preview detected units.</div><label class="ab-check"><input type="checkbox" name="acknowledgeUnmatched" value="yes"> I will review user-entered units that were not in the catalog</label><button class="ab-primary" ${d}>Import &amp; Save List</button></form>`;
 else if(page==='new') body=`<button data-builder-page="library">← My lists</button><h3>Create an army list</h3><form data-roster-create class="ab-new"><label>List name<input name="rosterName" required maxlength="120" placeholder="Tournament list"></label><label>Faction<select name="faction" data-roster-create-faction required><option value="">Choose faction…</option>${factions.map(f=>`<option>${e(f)}</option>`).join('')}</select></label><div class="ab-presets">${[500,1000,1500,2000,3000].map(n=>`<button type="button" data-points-preset="${n}">${n}</button>`).join('')}</div><label>Points limit<input name="pointsLimit" type="number" min="0" step="1" value="2000"></label>${initialDetachment('',null)}<button class="ab-primary" ${d}>Create &amp; Save List</button></form>`;
 else if(page==='editor'&&c) {
 const points=summarizeRosterPoints(c);
 const editing=openUnitDetailId?(s.unitDraft??c.units.find(u=>u.id===openUnitDetailId)):null;
 const candidate=!editing?findArmyUnitCandidates({faction:c.faction}).find(u=>u.id===previewId):null;
 const detailUnit=editing||candidate||null;
 const loadouts=assessRosterLoadoutReadiness(c);
 const requested=PORTRAIT_PANES.includes(s.portraitPane)?s.portraitPane:'roster';
 const portraitPane=requested==='detail'&&!detailUnit?'roster':requested;
 const dirty=Boolean(editing&&s.unitDirty);
 const workspaceClass=`ab-workspace${detailUnit?' has-detail is-catalog-collapsed':''}${detailUnit&&s.catalogExpanded?' is-catalog-open':''}`;
 const dirtyNote=dirty?'<p class="ab-unsaved" data-unit-dirty role="status">Unsaved unit changes</p>':'';
 body=`<div class="ab-editor-chrome"><div class="ab-toolbar"><button data-builder-page="library">← My lists</button>${s.detachmentDraft==null?`<button data-roster-save ${d}>Save list</button><button data-roster-duplicate ${d}>Duplicate</button><button data-roster-export>Export JSON</button>`:''}</div><header class="ab-roster-heading"><div><h3>${e(c.name)}</h3><p>${e(c.faction)} · ${e(detachmentSummary(c))}</p>${s.detachmentDraft==null?`<button type="button" class="ab-edit-detachments" data-edit-detachments ${d}>Edit detachments</button>`:''}</div><div class="ab-heading-points">${editing?`<button type="button" class="ab-primary ab-heading-save" data-save-unit="${e(editing.id)}" ${d}>Save unit changes</button>`:''}<div><strong>${points.totalPoints} / ${e(c.pointsLimit??'—')} pts</strong><p>${points.overLimit?'Over limit by '+Math.abs(points.remainingPoints):points.limitSet?points.remainingPoints+' remaining':'No limit set'}${points.unitsWithoutPoints?' · '+points.unitsWithoutPoints+' costs unknown':''}</p></div></div></header>${dirtyNote}${renderEditorNotices(c)}${renderEditorStatusBanner(c,busy)}${s.detachmentDraft==null?renderPortraitTabs(portraitPane,Boolean(detailUnit),{unitCount:c.units.length,rosterBadge:Boolean(s.rosterBadge)}):''}</div>${s.detachmentDraft!=null?renderDetachmentEditor(c,s.detachmentDraft,d):`<div class="${workspaceClass}"><section class="ab-roster"><details><summary>List settings & detachments</summary><label>List name<input data-roster-name value="${e(c.name)}" maxlength="120"></label><button data-roster-rename ${d}>Save name</button><button type="button" data-edit-detachments ${d}>Edit detachments</button><label>Points limit<input type="number" min="0" data-roster-points-limit value="${e(c.pointsLimit??'')}"></label><button data-save-points-limit ${d}>Save points limit</button><p>All armies have a 3 DP detachment budget; faction-specific restrictions still apply.</p>${c.notes?`<details><summary>Original import / list notes</summary><pre class="ab-source-text">${e(c.notes)}</pre></details>`:""}<button data-roster-delete ${d}>Delete list</button></details><div class="ab-toolbar"><h4>${c.units.length} roster entries</h4><button data-builder-browse>+ Add units</button></div>${renderRosterRows(c.units,openUnitDetailId,c.faction)}${s.players.length?`<h4>Assign this roster to a player</h4><select data-roster-player>${s.players.map(p=>`<option value="${e(p.id)}">${e(p.name||p.id)}</option>`).join('')}</select><button data-roster-apply ${!s.canApply||!s.onApplyRoster||busy||!loadouts.battleReady?'disabled':''}>Assign roster to selected side</button>${!loadouts.battleReady?'<p class="ab-muted">Resolve the loadout items above before using this roster in a battle.</p>':''}`:''}</section>${detailUnit?`<section class="ab-detail-pane">${renderUnitDetails(detailUnit,{current:c,busy,editable:!!editing,dirty})}</section>`:''}${renderCatalogSection(s,c,d,Boolean(detailUnit))}</div>`}`;
 return `<section class="army-builder is-editor" data-portrait-pane="${portraitPane}"><p role="status" aria-live="polite">${e(s.message)}</p><fieldset ${d}><div class="ab-editor-layout">${body}</div></fieldset></section>`;
 } else body=`<div class="ab-toolbar"><button class="ab-primary" data-builder-page="new" ${d}>+ New list</button><button class="ab-primary" data-builder-page="import" ${d}>Import from other app</button></div><div class="ab-library">${[...new Set(records.map(r=>r.roster?.faction||'Other lists'))].sort().map(f=>`<section><h3>${e(f)}</h3>${records.filter(r=>(r.roster?.faction||'Other lists')===f).map(r=>`<article class="ab-list-card"><button class="ab-card-open" data-roster-load="${e(r.id)}" ${d}><strong>${e(r.name)}</strong><small>${r.roster?`${summarizeRosterPoints(r.roster).totalPoints} / ${e(r.roster.pointsLimit??'—')} pts · ${r.roster.units.length} units${libraryRulesLabel(r.roster)}${libraryLoadoutLabel(r.roster)}`: 'Open army list'} →</small><small>${e(r.roster?detachmentSummary(r.roster):'')}</small></button><button class="ab-card-delete" data-roster-delete="${e(r.id)}" aria-label="Delete ${e(r.name)}" ${d}>Delete list</button></article>`).join('')}</section>`).join('')||'<p>No saved lists yet. Create your first army list.</p>'}</div><details><summary>Import a 40K Tactics JSON list</summary><label>Paste exported roster JSON<textarea data-import-json rows="6" placeholder="Paste JSON exported from this app"></textarea></label><button data-roster-import ${d}>Import as a new list</button><p>Imports create independent copies of a 40K Tactics JSON list. Use Import from other app for Official App and compact text.</p></details>`;
 return `<section class="army-builder"><h2>Army Lists</h2><p class="ab-muted">Build and save reusable armies. Choose a saved list in battle preparation to create a separate battle copy.</p><p role="status" aria-live="polite">${e(s.message)}</p><fieldset ${d}>${body}</fieldset></section>`;
}
