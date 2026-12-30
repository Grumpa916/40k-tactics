import { getResurrectionOrbOpportunities } from '../rules/necron-resurrection-orb.js';
import { getNecronReanimationSources } from '../rules/necron-reanimation.js';
import { unitDisplayName } from './map-unit-labels.js';
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#039;');
const choices=(state,units,label)=>'<option value="">'+esc(label)+'</option>'+units.map(unit=>'<option value="'+esc(unit.id)+'">'+esc(typeof unit.id==='number'?unit.name:unitDisplayName(state,unit))+'</option>').join('');
export function renderResurrectionOrbControls(state,{playerId,message=''}={}) {
 const opportunities=getResurrectionOrbOpportunities(state,playerId);
 if(!opportunities.length)return '';
 const sources=getNecronReanimationSources(state,playerId);
 const style=new URL('./styles/necron-reanimation.css',import.meta.url).href;
 return '<link rel="stylesheet" href="'+esc(style)+'"><details class="necron-reanimation" data-view-key="necron-resurrection-orb"><summary>Resurrection Orb · end of any phase</summary>'+
  '<p>One unit may resurrect per turn; each Orb bearer can use this ability once per battle. Confirm phase end, range, dice and returned model placement at the table.</p>'+
  (message?'<p role="status">'+esc(message)+'</p>':'')+
  opportunities.map(entry=>'<form data-necron-orb="'+esc(entry.sourceId)+'"><h3>'+esc(unitDisplayName(state,entry.sourceId))+'</h3>'+
   (entry.turnUsed?'<p>An Orb has already resurrected a unit this turn.</p>':
   '<label>Injured unit<select name="targetId">'+entry.targets.map(target=>'<option value="'+esc(target.unitId)+'">'+esc(unitDisplayName(state,target.unitId))+' · '+esc(target.missing)+' wounds to restore</option>').join('')+'</select></label>'+
   '<label>Final D6<select name="roll">'+[1,2,3,4,5,6].map(n=>'<option value="'+n+'">'+n+'</option>').join('')+'</select></label>'+
   (entry.targets.some(target=>target.warrior)?'<label><input type="checkbox" name="rerolled"> Warrior dice re-rolled (including bonus D3, if used)</label>':'')+
   (entry.barge?'<label><input type="checkbox" name="rangeConfirmed"> Barge target within 6″</label>':'')+
   (sources.reanimators.length?'<label>Reanimator within 3″<select name="reanimatorUnitId">'+choices(state,sources.reanimators,'None')+'</select></label><label>Bonus D3<select name="reanimatorRoll">'+choices(state,[1,2,3].map(n=>({id:n,name:n})),'—')+'</select></label>':'')+
   (sources.projectors.length?'<label>Equipped projector within 3″<select name="projectorUnitId">'+choices(state,sources.projectors,'None')+'</select></label>':'')+
   (sources.reanimators.length||sources.projectors.length?'<label><input type="checkbox" name="bonusRangeConfirmed"> Confirm 3″ range for selected bonuses</label>':'')+
   '<label><input type="checkbox" name="phaseEndConfirmed"> The current phase has ended</label>'+
   '<label><input type="checkbox" name="placementConfirmed"> Returned models placed legally, if any</label><button type="submit">Record Orb</button>')+'</form>').join('')+'</details>';
}
export function readResurrectionOrbForm(form,playerId) {
 const value=name=>form.querySelector('[name="'+name+'"]')?.value??'';
 const checked=name=>form.querySelector('[name="'+name+'"]')?.checked===true;
 return {playerId,sourceId:form.getAttribute('data-necron-orb'),targetId:value('targetId'),roll:Number(value('roll')),
  rerolled:checked('rerolled'),reanimatorUnitId:value('reanimatorUnitId')||null,
  reanimatorRoll:value('reanimatorUnitId')?Number(value('reanimatorRoll')):null,
  projectorUnitId:value('projectorUnitId')||null,rangeConfirmed:checked('rangeConfirmed'),
  bonusRangeConfirmed:checked('bonusRangeConfirmed'),phaseEndConfirmed:checked('phaseEndConfirmed'),placementConfirmed:checked('placementConfirmed')};
}
