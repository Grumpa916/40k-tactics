import { getLordOfStormWindow } from '../rules/necron-lord-of-storm.js';
import { getLiveUnitVitals } from '../rules/live-unit-vitals.js';
import { unitDisplayName } from './map-unit-labels.js';
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#039;');
const numberOptions=(min,max,selected)=>Array.from({length:max-min+1},(_,index)=>index+min).map(n=>'<option value="'+n+'"'+(n===selected?' selected':'')+'>'+n+'</option>').join('');
export function renderLordOfStormControls(state,{playerId,message=''}={}) {
 const window=getLordOfStormWindow(state,playerId);
 if(!window)return '';
 const style=new URL('./styles/necron-reanimation.css',import.meta.url).href;
 const used=window.started,remaining=used?.targetIds.filter(id=>!window.resolvedIds.has(id)).length??0;
 return '<link rel="stylesheet" href="'+esc(style)+'"><details class="command-tabletop-section necron-reanimation" data-view-key="necron-lord-of-storm"'+(used&&remaining?' open':'')+'><summary>Lord of the Storm · '+(used?remaining?remaining+' targets to resolve':'Resolved':'end of Command')+'</summary>'+
  '<p>Once per battle, at the end of your Command phase: roll a D6 for every enemy unit within 12″ of Imotekh. A 2–5 causes D3 mortal wounds; a 6 causes D3+3. Record actual wounds after defenses.</p>'+
  (message?'<p role="status">'+esc(message)+'</p>':'')+
  (!used?'<form data-necron-lord-start="'+esc(window.sourceId)+'"><h3>'+esc(unitDisplayName(state,window.sourceId))+'</h3>'+
   '<div class="necron-reanimation__targets">'+window.targets.map(unit=>'<label><input type="checkbox" name="targetId" value="'+esc(unit.id)+'"> '+esc(unitDisplayName(state,unit))+'</label>').join('')+'</div>'+
   '<label><input type="checkbox" name="rangeConfirmed"> Selected units are within 12″</label>'+
   '<label><input type="checkbox" name="phaseEndConfirmed"> End of my Command phase confirmed</label><button type="submit">Begin storm rolls</button></form>':
   window.targets.map(unit=>{
    const id=unit.id,recorded=window.resolvedIds.has(id),vitals=getLiveUnitVitals(state,unit);
    return '<form data-necron-lord-target="'+esc(id)+'" data-necron-lord-source="'+esc(window.sourceId)+'"><h3>'+esc(unitDisplayName(state,unit))+'</h3>'+
      (recorded?'<p>Result recorded.</p>':
       '<p>'+esc(vitals.wounds??'—')+' wounds · '+esc(vitals.models??'—')+' models now</p>'+
       '<label>D6 result<select name="roll">'+numberOptions(1,6,1)+'</select></label>'+
       '<label>D3 if D6 is 2+<select name="damageRoll">'+numberOptions(1,3,1)+'</select></label>'+
       '<label>Actual wounds lost after defenses<select name="actualWounds">'+numberOptions(0,6,0)+'</select></label>'+
       '<label>Models remaining<select name="modelsAfter">'+(Number.isInteger(vitals.models)?numberOptions(0,vitals.models,vitals.models):'<option value="">Confirm target status first</option>')+'</select></label>'+
       '<label><input type="checkbox" name="modelsConfirmed"> Wounds and models confirmed at the table</label><button type="submit">Record target result</button>')+'</form>';
   }).join(''))+'</details>';
}
export function readLordOfStormStart(form,playerId) {
 return {playerId,sourceId:form.getAttribute('data-necron-lord-start'),
  targetIds:Array.from(form.querySelectorAll('[name="targetId"]:checked')).map(input=>input.value),
  rangeConfirmed:form.querySelector('[name="rangeConfirmed"]')?.checked===true,
  phaseEndConfirmed:form.querySelector('[name="phaseEndConfirmed"]')?.checked===true};
}
export function readLordOfStormTarget(form,playerId) {
 const value=name=>form.querySelector('[name="'+name+'"]')?.value??'';
 const roll=Number(value('roll'));
 return {playerId,sourceId:form.getAttribute('data-necron-lord-source'),targetId:form.getAttribute('data-necron-lord-target'),
  roll,damageRoll:roll===1?null:Number(value('damageRoll')),actualWounds:Number(value('actualWounds')),
  modelsAfter:value('modelsAfter')===''?null:Number(value('modelsAfter')),
  modelsConfirmed:form.querySelector('[name="modelsConfirmed"]')?.checked===true};
}
