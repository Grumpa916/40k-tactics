import { unitDisplayName } from './map-unit-labels.js';
import { COMMAND_TYPES } from '../commands/game-commands.js';
import { getCounteroffensiveOffer } from '../rules/counteroffensive-interrupt.js';
import { getPendingCounteroffensive } from '../rules/stratagem-use-state.js';
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export function renderCounteroffensiveInterrupt(state) {
  const pending=getPendingCounteroffensive(state);
  if(pending) return '<section class="combat-workspace__card" role="status"><strong>Counteroffensive active · 2 CP spent</strong><p>Fight next: '+esc(state.units.find(unit=>unit.id===pending.unitId)?.name??pending.unitId)+'</p></section>';
  const offer=getCounteroffensiveOffer(state);
  if(!offer) return '';
  return '<link rel="stylesheet" href="'+esc(new URL('./styles/counteroffensive-interrupt.css?v=1',import.meta.url).href)+'"><section class="counteroffensive-interrupt" role="dialog" aria-label="Counteroffensive" data-counteroffensive-key="'+esc(offer.triggerKey)+'"><strong>Counteroffensive · 2 CP</strong><p>'+esc(unitDisplayName(state,offer.enemyUnitId))+' finished fighting. Select an eligible reacting unit to fight next, or dismiss if not using the stratagem.</p>'+
    '<label>Reacting unit<select data-counteroffensive-unit>'+offer.units.map(unit=>'<option value="'+esc(unit.id)+'">'+esc(unitDisplayName(state,unit))+'</option>').join('')+'</select></label>'+
    '<label><input type="checkbox" data-counteroffensive-confirm> Enemy attacks resolved; this unit is eligible to fight on the table</label>'+
    '<button type="button" data-counteroffensive-use>Spend 2 CP · Counteroffensive</button><button type="button" data-counteroffensive-decline>Dismiss · Continue Fight</button></section>';
}
export function counteroffensiveInterruptCommand(event) {
  const use=event.target?.closest?.('[data-counteroffensive-use]');
  const decline=event.target?.closest?.('[data-counteroffensive-decline]');
  const root=(use??decline)?.closest?.('[data-counteroffensive-key]');
  if(!root) return null;
  const triggerKey=root.getAttribute('data-counteroffensive-key');
  return decline?{type:COMMAND_TYPES.DECLINE_COUNTEROFFENSIVE,payload:{triggerKey}}:{type:COMMAND_TYPES.RECORD_COUNTEROFFENSIVE,payload:{triggerKey,unitId:root.querySelector('[data-counteroffensive-unit]')?.value,eligibleConfirmed:root.querySelector('[data-counteroffensive-confirm]')?.checked===true}};
}
