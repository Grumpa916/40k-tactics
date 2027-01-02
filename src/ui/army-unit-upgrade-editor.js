import { renderNecronEnhancementEditor } from './necron-enhancement-editor.js';
import {
  MORITOI_UPGRADES, THREE_DETACHMENT_UPGRADES, isEligibleCustodesUpgrade,
  getUnitUpgradeNames,
  isEligibleMoritoiDreadnought
} from '../rules/custodes-unit-upgrades.js';
import { getRosterDetachmentNames } from '../rules/roster-detachment-selection.js';
import { escapeHtml as e } from './army-builder-html.js';
import { renderTyranidEnhancementEditor } from './tyranid-enhancement-editor.js';
import { renderSpaceMarineEnhancementEditor } from './space-marines-enhancement-editor.js';

function renderLegacyUnitUpgradeEditor(unit,roster) {
  if(String(unit?.datasheetId??'').startsWith('tyranids:')) return renderTyranidEnhancementEditor(unit,roster);
  if(String(unit?.datasheetId??'').startsWith('space-marines:')) return renderSpaceMarineEnhancementEditor(unit,roster);
  const chosen=unit?.unitUpgradeDraft??getUnitUpgradeNames(unit)[0]??'';
  const isCustodes=String(unit?.datasheetId??'').startsWith('adeptus-custodes:');
  if(!isCustodes||(!isEligibleMoritoiDreadnought(unit)&&!chosen))return '';
  const hasDetachment=getRosterDetachmentNames(roster).includes('Might of the Moritoi');
  const otherAssignments=new Set((roster?.units??[])
    .filter(item=>item.id!==unit.id).flatMap(getUnitUpgradeNames));
  const canChoose=isEligibleMoritoiDreadnought(unit)&&hasDetachment;
  const options=MORITOI_UPGRADES.map(def=>'<option value="'+e(def.name)+'"'+
    (chosen===def.name?' selected':'')+
    (!canChoose||otherAssignments.has(def.name)?' disabled':'')+
    '>'+e(def.name)+' · +'+e(def.points)+' pts'+
    (otherAssignments.has(def.name)?' · assigned elsewhere':'')+'</option>').join('');
  const existingIssue=chosen&&!canChoose
    ?'<p role="alert">This Upgrade requires an Adeptus Custodes Dreadnought and Might of the Moritoi detachment.</p>':'';
  return '<section class="ab-unit-upgrade" aria-label="Unit upgrades">'+
    '<h4>Unit Upgrade · Might of the Moritoi</h4>'+
    '<label>Enhancement / Upgrade<select data-unit-upgrade="'+e(unit.id)+'" style="min-height:44px;width:100%">'+
      '<option value="">None</option>'+options+'</select></label>'+
    '<p class="ab-muted">Only one Upgrade per unit. Each named Upgrade can be selected once per army; both are 30 pts.</p>'+
    MORITOI_UPGRADES.map(def=>'<p class="ab-muted"><strong>'+e(def.name)+':</strong> '+e(def.description)+'</p>').join('')+
    (chosen?'<p class="ab-muted"><strong>Selected:</strong> '+e(chosen)+' (points included on Save unit changes).</p>':'')+
    existingIssue+
    (!hasDetachment?'<p class="ab-muted">Select Might of the Moritoi in Detachments to enable upgrades.</p>':'')+
    '</section>';
}

export function renderUnitUpgradeEditor(unit,roster) {
  if(String(unit?.datasheetId??'').startsWith('necrons:'))return renderNecronEnhancementEditor(unit,roster);
  if(!String(unit?.datasheetId??'').startsWith('adeptus-custodes:'))return renderLegacyUnitUpgradeEditor(unit,roster);
  const chosen=unit?.unitUpgradeDraft??getUnitUpgradeNames(unit)[0]??'';
  const isCustodes=String(unit?.datasheetId??'').startsWith('adeptus-custodes:');
  if(!isCustodes)return '';
  if(!getRosterDetachmentNames(roster).some(name=>['Auric Champions','Aquilan Shield','Honoured Companions'].includes(name)) && !THREE_DETACHMENT_UPGRADES.some(def=>def.name===chosen)) return renderLegacyUnitUpgradeEditor(unit,roster);
  const detachments=getRosterDetachmentNames(roster);
  const definitions=[...MORITOI_UPGRADES,...THREE_DETACHMENT_UPGRADES]
    .filter(def=>detachments.includes(def.detachment)&&isEligibleCustodesUpgrade(unit,def));
  if(!definitions.length&&!chosen)return renderLegacyUnitUpgradeEditor(unit,roster);
  const otherAssignments=new Set((roster?.units??[]).filter(item=>item.id!==unit.id).flatMap(getUnitUpgradeNames));
  const options=definitions.map(def=>'<option value="'+e(def.name)+'"'+(chosen===def.name?' selected':'')+
    (otherAssignments.has(def.name)?' disabled':'')+'>'+e(def.name)+' · +'+e(def.points)+' pts'+
    (otherAssignments.has(def.name)?' · assigned elsewhere':'')+'</option>').join('');
  return '<section class="ab-unit-upgrade" aria-label="Unit upgrades"><h4>Custodes enhancements and upgrades</h4>'+
    '<label>Enhancement / Upgrade<select data-unit-upgrade="'+e(unit.id)+'" style="min-height:44px;width:100%">'+
    '<option value="">None</option>'+options+'</select></label>'+
    '<p class="ab-muted">One per unit. Each named option can be assigned once per army.</p>'+
    definitions.map(def=>'<p class="ab-muted"><strong>'+e(def.name)+':</strong> '+e(def.description)+'</p>').join('')+
    (chosen?'<p class="ab-muted"><strong>Selected:</strong> '+e(chosen)+' (points included on Save unit changes).</p>':'')+
    '</section>';
}
