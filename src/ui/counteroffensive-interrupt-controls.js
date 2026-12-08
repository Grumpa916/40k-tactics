import { unitDisplayName } from './map-unit-labels.js';
import { COMMAND_TYPES } from '../commands/game-commands.js';
import { getCounteroffensiveOffer } from '../rules/counteroffensive-interrupt.js';
import { getPendingCounteroffensive } from '../rules/stratagem-use-state.js';
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export function renderCounteroffensiveInterrupt(state,{viewingPlayerId=null}={}) {
  const pending=getPendingCounteroffensive(state);
  if(pending)return '<section class="combat-workspace__card" role="status"><strong>Counteroffensive active · 2 CP spent</strong><p>Fight next: '+esc(unitDisplayName(state,pending.unitId))+'</p></section>';
  const offer=getCounteroffensiveOffer(state);
  if(!offer || viewingPlayerId && offer.playerId!==viewingPlayerId)return '';
  return '<link rel="stylesheet" href="'+esc(new URL('./styles/counteroffensive-interrupt.css?v=direct-unit-1',import.meta.url).href)+'"><section class="counteroffensive-interrupt" role="region" aria-label="Counteroffensive" data-counteroffensive-key="'+esc(offer.triggerKey)+'"><strong>Counteroffensive · 2 CP</strong><small>'+esc(unitDisplayName(state,offer.enemyUnitId))+' finished fighting. Tap a unit to spend 2 CP and fight next.</small>'+
    '<div class="counteroffensive-interrupt__units">'+offer.units.map(unit=>'<button type="button" data-counteroffensive-use="'+esc(unit.id)+'" data-counteroffensive-trigger="'+esc(offer.triggerKey)+'">Fight next · '+esc(unitDisplayName(state,unit))+'</button>').join('')+'</div>'+
    '<small>Tap confirms enemy attacks are resolved and your chosen unit is eligible at the table. Otherwise continue normally.</small>'+
    '<button type="button" data-counteroffensive-decline data-counteroffensive-trigger="'+esc(offer.triggerKey)+'">Dismiss · Continue Fight</button></section>';
}
export function counteroffensiveInterruptCommand(state,button,{viewingPlayerId=null}={}) {
  const triggerKey=button.getAttribute('data-counteroffensive-trigger');
  const offer=getCounteroffensiveOffer(state);
  if(!offer||offer.triggerKey!==triggerKey||(viewingPlayerId&&offer.playerId!==viewingPlayerId))throw new Error('Counteroffensive is no longer available for this player and activation.');
  const unitId=button.getAttribute('data-counteroffensive-use');
  return unitId?{type:COMMAND_TYPES.RECORD_COUNTEROFFENSIVE,payload:{triggerKey,unitId,eligibleConfirmed:true}}:
    {type:COMMAND_TYPES.DECLINE_COUNTEROFFENSIVE,payload:{triggerKey}};
}
