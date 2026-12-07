import { unitDisplayName } from './map-unit-labels.js';
import { COMMAND_TYPES } from '../commands/game-commands.js';
import { getPendingFiringDeckHazardous } from '../rules/firing-deck.js';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function renderFiringDeckHazardControls(state,transportId){
 const pending=getPendingFiringDeckHazardous(state,transportId)[0];
 if(!transportId||!pending)return '';
 const transport=state.units.find(unit=>unit.id===transportId);
 return '<details open data-firing-deck-hazard-root="'+esc(transportId)+'"><summary>Resolve Firing Deck Hazardous · '+esc(unitDisplayName(state,transport??transportId))+'</summary>'+
 '<p>After all attacks, roll '+pending.rollCount+' Firing Deck hazard '+(pending.rollCount===1?'die':'dice')+'. A failed die causes 3 mortal wounds to the transport before prevention. Complete any other Hazardous rolls at the same tabletop timing.</p>'+
 '<label>Failed dice after any re-roll<input type="number" min="0" max="'+pending.rollCount+'" step="1" data-firing-deck-failures></label>'+
 '<label>Actual Firing Deck wounds lost<input type="number" min="0" max="'+pending.rollCount*3+'" step="1" data-firing-deck-damage></label>'+
 '<label><input type="checkbox" data-firing-deck-timing> All attacks and physical hazard results confirmed</label>'+
 '<button type="button" data-firing-deck-resolve style="min-height:44px">Record Hazardous</button><p role="alert" data-firing-deck-error></p></details>';
}
export function firingDeckHazardCommand(root){
 const read=selector=>{
  const raw=root.querySelector(selector)?.value;
  if(raw==null||String(raw).trim()==='')throw new Error('Enter both final failed dice and actual wounds lost, including zero.');
  const n=Number(raw);
  if(!Number.isInteger(n)||n<0)throw new Error('Enter a non-negative integer.');
  return n;
 };
 const transportId=root.getAttribute('data-firing-deck-hazard-root');
 return {type:COMMAND_TYPES.RESOLVE_FIRING_DECK_HAZARDOUS,payload:{transportId,bearerId:transportId,
  failedRolls:read('[data-firing-deck-failures]'),mortalWounds:read('[data-firing-deck-damage]'),
  timingConfirmed:root.querySelector('[data-firing-deck-timing]')?.checked===true}};
}
