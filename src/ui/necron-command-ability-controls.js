import { getCanoptekSwarmOpportunities } from '../rules/necron-command-abilities.js';
import { unitDisplayName } from './map-unit-labels.js';
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#039;');
export function renderNecronCommandAbilities(state,{playerId,message=''}={}) {
 const entries=getCanoptekSwarmOpportunities(state,playerId);
 if(!entries.length)return '';
 const style=new URL('./styles/necron-reanimation.css',import.meta.url).href;
 return '<link rel="stylesheet" href="'+esc(style)+'"><details class="command-tabletop-section necron-reanimation" data-view-key="necron-canoptek-swarm" open><summary>Canoptek Swarm · '+entries.filter(entry=>!entry.used).length+' Spyders ready</summary>'+
  '<p>Each Spyder unit can return one destroyed Scarab model per surviving Spyder model to one Scarab Swarm within 6″. Confirm range and placement; expanded map markers collapse when models return.</p>'+
  (message?'<p role="status">'+esc(message)+'</p>':'')+
  entries.map(entry=>'<form data-necron-canoptek-swarm="'+esc(entry.unitId)+'"><h3>'+esc(unitDisplayName(state,entry.unitId))+'</h3><p>'+esc(entry.models)+' surviving Spyder model(s)'+(entry.used?' · Recorded':'')+'</p>'+
   (entry.used?'':'<label>Scarab Swarm<select name="targetId">'+entry.targets.map(target=>'<option value="'+esc(target.unitId)+'">'+esc(unitDisplayName(state,target.unitId))+' · '+esc(target.missingModels)+' missing</option>').join('')+'</select></label>'+
   '<label><input type="checkbox" name="rangeConfirmed"> Within 6″ at the table</label><label><input type="checkbox" name="placementConfirmed"> Returned models placed legally</label><button type="submit">Return Scarabs</button>')+'</form>').join('')+'</details>';
}
export function readCanoptekSwarmForm(form,playerId) {
 return {playerId,spyderId:form.getAttribute('data-necron-canoptek-swarm'),targetId:form.querySelector('[name="targetId"]')?.value,
  rangeConfirmed:form.querySelector('[name="rangeConfirmed"]')?.checked===true,
  placementConfirmed:form.querySelector('[name="placementConfirmed"]')?.checked===true};
}
