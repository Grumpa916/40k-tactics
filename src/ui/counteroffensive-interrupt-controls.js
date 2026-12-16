import { unitDisplayName } from './map-unit-labels.js';
import { COMMAND_TYPES } from '../commands/game-commands.js';
import { getCounteroffensiveAvailability, getCounteroffensiveOffer } from '../rules/counteroffensive-interrupt.js';
import { getPendingCounteroffensive, getRecordedStratagemUses } from '../rules/stratagem-use-state.js';
import { rulesContextKey } from '../rules/rules-phase-window.js';
import { isCombatActivationFinished } from '../rules/combat-activation-state.js';
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const style=()=>'<link rel="stylesheet" href="'+esc(new URL('./styles/counteroffensive-interrupt.css?v=fight-type-1',import.meta.url).href)+'">';

// Regular Fight never needs a choice. A compact, optional disclosure is
// always discoverable; it records the same interrupt for EITHER army.
export function renderCounteroffensiveInterrupt(state,{attackerId=null}={}) {
  if(state.phase!=='fight'||state.battle?.status!=='active')return '';
  const pending=getPendingCounteroffensive(state);
  if(pending)return style()+'<section class="fight-type-active" role="status"><strong>Counteroffensive active · 2 CP spent</strong><small>Fight next: '+esc(unitDisplayName(state,pending.unitId))+'</small></section>';
  const recorded=attackerId&&!isCombatActivationFinished(state,attackerId,'fight')&&
    getRecordedStratagemUses(state).some(use=>use.stratagemId==='counteroffensive'&&use.unitId===attackerId&&use.contextKey===rulesContextKey(state));
  if(recorded)return style()+'<section class="fight-type-active" role="status"><strong>Fight type · Counter-offensive recorded</strong><small>2 CP already spent</small></section>';
  const {offer,reason}=getCounteroffensiveAvailability(state);
  const army=offer?(state.players??[]).find(player=>player.id===offer.playerId):null;
  const selected=offer?.units.find(unit=>unit.id===attackerId);
  const ordered=selected?[selected,...offer.units.filter(unit=>unit.id!==selected.id)]:(offer?.units??[]);
  return style()+'<details class="fight-type" data-view-key="fight-type" data-fight-type>'+
    '<summary><span>Fight type · <strong>Regular Fight</strong></span>'+(offer?'<small class="fight-type__available">Counter-offensive available</small>':'')+'</summary>'+
    '<div class="counteroffensive-interrupt" role="region" aria-label="Fight type options"'+(offer?' data-counteroffensive-key="'+esc(offer.triggerKey)+'"':'')+'>'+
    (offer?'<strong>Counter-offensive · 2 CP · '+esc(army?.name??offer.playerId)+'</strong><small>'+esc(unitDisplayName(state,offer.enemyUnitId))+' finished fighting. Choose the reacting unit; tapping records the use and spends 2 CP.</small>'+
      '<div class="counteroffensive-interrupt__units">'+ordered.map(unit=>'<button type="button" data-counteroffensive-use="'+esc(unit.id)+'" data-counteroffensive-trigger="'+esc(offer.triggerKey)+'">'+(unit.id===attackerId?'Use for selected fighter · ':'Fight next · ')+esc(unitDisplayName(state,unit))+'</button>').join('')+'</div>'
      :'<strong>Counter-offensive unavailable</strong><small role="status">'+esc(reason)+'</small>')+
    '</div></details>';
}
export function counteroffensiveInterruptCommand(state,button) {
  const triggerKey=button.getAttribute('data-counteroffensive-trigger');
  const offer=getCounteroffensiveOffer(state);
  if(!offer||offer.triggerKey!==triggerKey)throw new Error('Counteroffensive is no longer available for this activation.');
  const unitId=button.getAttribute('data-counteroffensive-use');
  if(unitId&&!offer.units.some(unit=>unit.id===unitId))throw new Error('Choose an eligible reacting unit.');
  return unitId?{type:COMMAND_TYPES.RECORD_COUNTEROFFENSIVE,payload:{triggerKey,unitId,eligibleConfirmed:true}}:
    {type:COMMAND_TYPES.DECLINE_COUNTEROFFENSIVE,payload:{triggerKey}};
}
