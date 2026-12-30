import { getGrandIllusionOpportunity, grandIllusionLocation } from '../rules/necron-grand-illusion.js';
import { unitDisplayName } from './map-unit-labels.js';
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#039;');
export function renderGrandIllusionControls(state,{message=''}={}) {
 const entry=getGrandIllusionOpportunity(state);
 if(!entry)return '';
 const status=entry.used?entry.used.declined?'Declined':`${entry.used.unitIds.length} redeployed`:entry.allPlaced?'Ready after tabletop redeployment':'Place both armies first';
 const style=new URL('./styles/necron-grand-illusion.css',import.meta.url).href;
 return '<link rel="stylesheet" href="'+esc(style)+'"><details class="necron-grand-illusion" data-view-key="necron-grand-illusion" open><summary>Grand Illusion · '+esc(status)+'</summary>'+
  '<p>After both armies deploy, the Deceiver can redeploy up to three Necron units. You may place them into Strategic Reserves even above the normal limit. Move them on the map or into reserves, then record which units used this ability.</p>'+
  (message?'<p role="status">'+esc(message)+'</p>':'')+
  (entry.used?'<p>Recorded for this battle.</p>':'<div class="necron-grand-illusion__units">'+entry.units.map(unit=>
   '<label><input type="checkbox" data-grand-illusion-unit="'+esc(unit.id)+'"><span>'+esc(unitDisplayName(state,unit))+' · '+esc(grandIllusionLocation(state,unit))+'</span></label>').join('')+'</div>'+
   '<label><input type="checkbox" data-grand-illusion-confirm> I confirmed the selected redeployments at the table</label>'+
   '<button type="button" data-grand-illusion-record'+(entry.allPlaced?'':' disabled')+'>Record selected units (or decline)</button>')+'</details>';
}
