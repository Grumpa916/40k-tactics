import { getNecronReanimationOpportunities, getNecronReanimationSources } from '../rules/necron-reanimation.js';
import { unitDisplayName } from './map-unit-labels.js';

const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#039;');
export function renderNecronReanimationControls(state,{playerId,message=''}={}) {
 const opportunities=getNecronReanimationOpportunities(state,playerId);
 if(!opportunities.length)return '';
 const sources=getNecronReanimationSources(state,playerId);
 const options=(items,none)=>'<option value="">'+esc(none)+'</option>'+items.map(item=>'<option value="'+esc(item.id)+'">'+esc(unitDisplayName(state,item))+'</option>').join('');
 const style=new URL('./styles/necron-reanimation.css',import.meta.url).href;
 return '<link rel="stylesheet" href="'+esc(style)+'"><details class="command-tabletop-section necron-reanimation" data-view-key="necron-reanimation" open><summary>Reanimation Protocols · '+opportunities.filter(item=>!item.used).length+' to review</summary>'+
  '<p>Roll for each injured unit in your Command phase. Confirm bonuses and returned model placement at the table. This records actual wounds and model count. Expanded map squads collapse to one marker when a model returns; expand them again to position each model.</p>'+
  (message?'<p role="status">'+esc(message)+'</p>':'')+
  opportunities.map(entry=>'<form data-necron-reanimation="'+esc(entry.unitId)+'"><h3>'+esc(unitDisplayName(state,entry.unitId))+'</h3><p>'+esc(entry.vitals.wounds)+' / '+esc(entry.vitals.startingWounds)+' wounds · '+esc(entry.vitals.models??'—')+' / '+esc(entry.vitals.startingModels??'—')+' models'+(entry.used?' · Recorded':'')+'</p>'+
   (entry.used?'':entry.manualOnly?'<p>An attached model has lost wounds. Resolve this combined unit at the table and update its model and wound totals manually.</p>':
    '<label>Final D3 result<select name="roll">'+[1,2,3].map(n=>'<option value="'+n+'">'+n+'</option>').join('')+'</select></label>'+
    (entry.warrior?'<label><input type="checkbox" name="rerolled"> Warrior Reanimation dice re-rolled (including the Reanimator bonus D3, if used)</label>':'')+
    (sources.reanimators.length?'<label>Reanimator within 3″<select name="reanimatorUnitId">'+options(sources.reanimators,'None')+'</select></label><label>Additional D3<select name="reanimatorRoll">'+options([1,2,3].map(n=>({id:n,name:String(n)})),'—')+'</select></label>':'')+
    (sources.projectors.length?'<label>Equipped projector within 3″<select name="projectorUnitId">'+options(sources.projectors,'None')+'</select></label>':'')+
    (sources.reanimators.length||sources.projectors.length?'<label><input type="checkbox" name="rangeConfirmed"> I confirmed 3″ range for selected bonuses</label>':'')+
    (entry.needsLoadoutReview?'<p>Mixed or unreviewed surviving equipment: wound healing can be recorded; returning a model requires a confirmed loadout.</p>':'')+
    '<label><input type="checkbox" name="placementConfirmed"> I confirmed placement if a model returns</label><button type="submit">Record Reanimation</button>')+
   '</form>').join('')+'</details>';
}
export function readNecronReanimationForm(form,playerId) {
 const value=name=>form.querySelector('[name="'+name+'"]')?.value??'';
 const checked=name=>form.querySelector('[name="'+name+'"]')?.checked===true;
 return {playerId,unitId:form.getAttribute('data-necron-reanimation'),roll:Number(value('roll')),
  rerolled:checked('rerolled'),reanimatorUnitId:value('reanimatorUnitId')||null,
  reanimatorRoll:value('reanimatorUnitId')?Number(value('reanimatorRoll')):null,
  projectorUnitId:value('projectorUnitId')||null,rangeConfirmed:checked('rangeConfirmed'),placementConfirmed:checked('placementConfirmed')};
}
