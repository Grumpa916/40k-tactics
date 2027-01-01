import { getNecronReanimationOpportunities, getNecronReanimationSources } from '../rules/necron-reanimation.js';
import { unitDisplayName } from './map-unit-labels.js';

const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#039;");
const options=(state,items,none)=>'<option value="">'+esc(none)+'</option>'+items.map(item=>
 '<option value="'+esc(item.id)+'">'+esc(unitDisplayName(state,item))+'</option>').join('');

// Only the selected unit gets a form. Selecting a unit updates this small
// editor in place without rebuilding the battlefield or the Command screen.
export function renderNecronReanimationEditor(state,entry,playerId) {
 if(!entry||entry.used)return '';
 if(entry.manualOnly)return '<p role="status">An attached model has lost wounds. Resolve allocation at the table and update the combined unit manually.</p>';
 const sources=getNecronReanimationSources(state,playerId),v=entry.vitals;
 const hasBonuses=sources.reanimators.length||sources.projectors.length;
 return '<form data-necron-reanimation="'+esc(entry.unitId)+'" class="necron-reanimation__editor"'+
  ' data-wounds="'+esc(v.wounds)+'" data-starting-wounds="'+esc(v.startingWounds)+'"'+
  ' data-models="'+esc(v.models)+'" data-starting-models="'+esc(v.startingModels)+'"'+
  ' data-can-restore="'+String(entry.canRestoreModels)+'">'+
  '<fieldset class="necron-reanimation__roll"><legend>Final D3 roll</legend>'+
  [1,2,3].map(n=>'<label><input type="radio" name="roll" value="'+n+'" required><span>'+n+'</span></label>').join('')+'</fieldset>'+
  (entry.warrior?'<label class="necron-reanimation__check"><input type="checkbox" name="rerolled"> Warrior re-roll used</label>':'')+
  (hasBonuses?'<details class="necron-reanimation__bonuses"><summary>Optional bonuses</summary>'+
   (sources.reanimators.length?'<label>Reanimator within 3″<select name="reanimatorUnitId">'+options(state,sources.reanimators,'None')+'</select></label>'+
    '<label>Bonus D3<select name="reanimatorRoll" disabled><option value="">Choose roll</option><option>1</option><option>2</option><option>3</option></select></label>':'')+
   (sources.projectors.length?'<label>Nanoscarab projector within 3″<select name="projectorUnitId">'+options(state,sources.projectors,'None')+'</select></label>':'')+
   '</details><label class="necron-reanimation__check" data-necron-range hidden><input type="checkbox" name="rangeConfirmed"> Selected bonuses are in range</label>':'')+
  (entry.needsLoadoutReview?'<p>Mixed or unreviewed surviving equipment requires a confirmed loadout before returning a model.</p>':'')+
  '<p data-necron-preview aria-live="polite">Choose the final roll.</p>'+
  '<label class="necron-reanimation__check" data-necron-placement hidden><input type="checkbox" name="placementConfirmed"> Returned models placed legally</label>'+
  '<p data-necron-warning role="status" hidden></p><p data-necron-error role="alert" hidden></p>'+
  '<button type="submit" data-necron-record disabled>Record Reanimation</button></form>';
}

export function renderNecronReanimationControls(state,{playerId,message='',selectedUnitId=null,opportunities=null}={}) {
 const entries=opportunities??getNecronReanimationOpportunities(state,playerId);
 if(!entries.length)return '';
 const pending=entries.filter(entry=>!entry.used),selected=pending.find(entry=>entry.unitId===selectedUnitId);
 const style=new URL('./styles/necron-reanimation.css',import.meta.url).href;
 return '<link rel="stylesheet" href="'+esc(style)+'"><details class="command-tabletop-section necron-reanimation" data-view-key="necron-reanimation" open><summary>Reanimation Protocols · '+pending.length+' to resolve</summary>'+
  (message?'<p role="status">'+esc(message)+'</p>':'')+
  (pending.length?'<div class="necron-reanimation__units" aria-label="Units to reanimate">'+pending.map(entry=>
   '<button type="button" data-necron-reanimation-select="'+esc(entry.unitId)+'" aria-pressed="'+String(entry===selected)+'">'+
   esc(unitDisplayName(state,entry.unitId))+' <small>'+esc(entry.vitals.wounds)+' / '+esc(entry.vitals.startingWounds)+' W</small></button>').join('')+'</div>'+
   '<div data-necron-reanimation-editor>'+renderNecronReanimationEditor(state,selected,playerId)+'</div>':
   '<p>All injured units have been recorded.</p>')+'</details>';
}

// Match the engine's wound and model calculation for the selected result.
// Unknown counts stay unknown and are validated by the engine at submission.
export function getNecronReanimationPreview({wounds,startingWounds,models,startingModels,canRestore},healing) {
 if(!Number.isFinite(healing)||healing<1||![wounds,startingWounds].every(Number.isFinite))return null;
 const afterWounds=Math.min(startingWounds,wounds+healing);
 const perModel=startingWounds/startingModels;
 const afterModels=Number.isInteger(perModel)&&perModel>0&&Number.isInteger(models)
  ?Math.min(startingModels,Math.max(models,Math.ceil(afterWounds/perModel))):models;
 const returnsModels=Number.isInteger(models)&&Number.isInteger(afterModels)&&afterModels>models;
 return {afterWounds,afterModels,returnsModels,needsLoadoutReview:returnsModels&&!canRestore};
}

export function updateNecronReanimationForm(form) {
 if(!form)return;
 const field=name=>form.querySelector('[name="'+name+'"]');
 const roll=Number(form.querySelector('[name="roll"]:checked')?.value??0);
 const reanimator=!!field('reanimatorUnitId')?.value,projector=!!field('projectorUnitId')?.value;
 const bonus=field('reanimatorRoll');
 if(bonus){bonus.disabled=!reanimator;bonus.required=reanimator;if(!reanimator)bonus.value='';}
 const toggle=(selector,shown)=>{
  const box=form.querySelector(selector);
  if(!box)return;
  box.hidden=!shown;
  const check=box.querySelector('input');
  if(check){check.required=shown;if(!shown)check.checked=false;}
 };
 toggle('[data-necron-range]',reanimator||projector);
 const number=name=>{const value=form.getAttribute('data-'+name);return value==null||value===''?null:Number(value);};
 const preview=roll&&(!reanimator||Number(bonus?.value)>0)?getNecronReanimationPreview({
  wounds:number('wounds'),startingWounds:number('starting-wounds'),models:number('models'),
  startingModels:number('starting-models'),canRestore:form.getAttribute('data-can-restore')==='true'
 },roll+(reanimator?Number(bonus.value):0)+(projector?1:0)):null;
 const placement=!!preview?.returnsModels&&!preview?.needsLoadoutReview;
 toggle('[data-necron-placement]',placement);
 const output=form.querySelector('[data-necron-preview]');
 if(output)output.textContent=preview?'After Reanimation · '+preview.afterWounds+' wounds'+
   (Number.isInteger(preview.afterModels)?' · '+preview.afterModels+' models':''):'Choose the final roll and any bonus dice.';
 const warning=form.querySelector('[data-necron-warning]');
 if(warning){warning.hidden=!preview?.needsLoadoutReview;warning.textContent=preview?.needsLoadoutReview?
   'Returning a model requires a confirmed loadout. Review surviving equipment before recording.':'';}
 const button=form.querySelector('[data-necron-record]');
 if(button)button.disabled=!preview||preview.needsLoadoutReview;
 const error=form.querySelector('[data-necron-error]');
 if(error){error.hidden=true;error.textContent='';}
}

export function readNecronReanimationForm(form,playerId) {
 const value=name=>form.querySelector('[name="'+name+'"]')?.value??'';
 const checked=name=>form.querySelector('[name="'+name+'"]')?.checked===true;
 return {playerId,unitId:form.getAttribute('data-necron-reanimation'),roll:Number(form.querySelector('[name="roll"]:checked')?.value??0),
  rerolled:checked('rerolled'),reanimatorUnitId:value('reanimatorUnitId')||null,
  reanimatorRoll:value('reanimatorUnitId')?Number(value('reanimatorRoll')):null,
  projectorUnitId:value('projectorUnitId')||null,rangeConfirmed:checked('rangeConfirmed'),placementConfirmed:checked('placementConfirmed')};
}
