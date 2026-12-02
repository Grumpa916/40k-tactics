import { getCommandRerollBlock } from '../engine/command-reroll-transitions.js';
import { COMMAND_TYPES } from '../commands/game-commands.js';
import { getOverwatchOffer } from '../rules/overwatch-interrupt.js';
import { unitDisplayLabels } from './map-unit-labels.js';

const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#039;');

export function renderOverwatchInterrupt(state, { mapPick = false, reviewOpen = false } = {}) {
  const offer=getOverwatchOffer(state);
  if(!offer) return '';
  const labels=unitDisplayLabels(state.units??[],state);
  const label=unit=>esc(labels.get(unit.id)??unit.name??unit.id);
  return '<section class="overwatch-interrupt" data-overwatch-interrupt data-overwatch-key="'+esc(offer.triggerKey)+'">'+
    '<link rel="stylesheet" href="'+esc(new URL('./styles/overwatch-interrupt.css?v=movement-map-pick-2',import.meta.url).href)+'">'+
    '<details class="overwatch-interrupt-menu" data-overwatch-menu'+(reviewOpen?' open':'')+'><summary>Fire Overwatch · 1 CP</summary><div class="overwatch-interrupt-panel">'+
    '<p>At the end of this Movement phase, the reacting player may spend 1 CP to snap shoot one visible eligible enemy unit within 24″. Rolled hits require unmodified 6s and are not critical hits; hit re-rolls are not allowed. Resolve applicable automatic-hit rules on the table.</p>'+
    (mapPick ? '<p data-overwatch-map-help>Tap an eligible reacting unit on the map to fill Firing unit, or a moving army unit to fill Target. Use the dropdowns or map-pick buttons if a marker is covered.</p>' : '')+
    '<label>Firing unit<select data-overwatch-unit>'+offer.firingUnits.map(unit=>'<option value="'+esc(unit.id)+'">'+label(unit)+'</option>').join('')+'</select></label>'+
    (mapPick ? '<button type="button" data-overwatch-pick-role="unit">Pick firing unit on map</button>' : '')+
    '<label>Target<select data-overwatch-target>'+offer.targets.map(unit=>'<option value="'+esc(unit.id)+'">'+label(unit)+'</option>').join('')+'</select></label>'+
    (mapPick ? '<button type="button" data-overwatch-pick-role="target">Pick target on map</button><button type="button" data-overwatch-close>Close without recording</button>' : '')+
    (offer.targets.some(unit=>!getCommandRerollBlock(state,{unitId:unit.id,rollType:'save',snapShooting:true})) ? '<label><input type="checkbox" data-overwatch-defender-reroll> Defender used Command Re-roll · 1 CP. Confirm the selected target just made a legal save roll and it had not already been re-rolled. Record final damage after the new roll.</label>' : '<small>Command Re-roll unavailable for the eligible defending units.</small>')+
    '<label>Actual wounds lost by target<input type="number" min="0" step="1" value="0" inputmode="numeric" data-overwatch-damage></label>'+
    '<label><input type="checkbox" data-overwatch-timing> Opponent has finished Movement</label>'+
    '<label><input type="checkbox" data-overwatch-eligible> Firing unit is unengaged; target is visible, eligible and within 24″ on the table</label>'+
    '<button type="button" data-overwatch-use '+(offer.cpAvailable?'':'disabled')+'>Spend 1 CP · record Overwatch</button>'+
    '<button type="button" data-overwatch-decline>Decline Overwatch</button>'+ 
    '<small>Record the tabletop result. Any entered damage updates the target’s wounds; no damage estimate is applied.</small></div></details></section>';
}
export function overwatchInterruptCommand(event) {
  const use=event.target?.closest?.('[data-overwatch-use]');
  const decline=event.target?.closest?.('[data-overwatch-decline]');
  const root=(use??decline)?.closest?.('[data-overwatch-interrupt]');
  if(!root)return null;
  const triggerKey=root.getAttribute('data-overwatch-key');
  if(decline)return {type:COMMAND_TYPES.DECLINE_OVERWATCH,payload:{triggerKey}};
  const eligible=root.querySelector('[data-overwatch-eligible]')?.checked===true;
  return {type:COMMAND_TYPES.RECORD_OVERWATCH,payload:{
    triggerKey,firingUnitId:root.querySelector('[data-overwatch-unit]')?.value,
    targetUnitId:root.querySelector('[data-overwatch-target]')?.value,
    ...(root.querySelector('[data-overwatch-defender-reroll]')?.checked===true ? {defenderRerollConfirmed:true} : {}),
    actualDamage:Number(root.querySelector('[data-overwatch-damage]')?.value),
    timingConfirmed:root.querySelector('[data-overwatch-timing]')?.checked===true,
    inRangeConfirmed:eligible,visibilityConfirmed:eligible,unengagedConfirmed:eligible
  }};
}

/* The offer's dropdown candidates, not map color or army perspective, decide
   which field a tapped unit belongs to. Explicit map-pick mode takes priority. */
export function isOverwatchMapPicking(root) {
  return Boolean(root && (root.hasAttribute('data-overwatch-pick') ||
    (root.querySelector('[data-overwatch-menu]')?.open && root.querySelector('[data-overwatch-pick-role]'))));
}

export function applyOverwatchMapPick(root, unitIds) {
  if (!root) return false;
  const explicitRole = root.getAttribute('data-overwatch-pick');
  const roles = explicitRole === 'unit' || explicitRole === 'target' ? [explicitRole] :
    isOverwatchMapPicking(root) ? ['unit','target'] : [];
  let field, id;
  for (const role of roles) {
    const candidate = root.querySelector(role === 'unit' ? '[data-overwatch-unit]' : '[data-overwatch-target]');
    const match = unitIds.find(id => id && Array.from(candidate?.options ?? []).some(option => option.value === id));
    if (match) { field = candidate; id = match; break; }
  }
  const summary = root.querySelector('summary');
  if (!id) {
    if (explicitRole) summary?.setAttribute('data-overwatch-pick-hint', 'Not eligible · choose another or tap to cancel');
    return false;
  }
  if (field.value !== id) {
    const eligibility = root.querySelector('[data-overwatch-eligible]');
    if (eligibility) eligibility.checked = false;
    const reroll = root.querySelector('[data-overwatch-defender-reroll]');
    if (reroll) reroll.checked = false;
  }
  field.value = id;
  root.removeAttribute('data-overwatch-pick');
  summary?.removeAttribute('data-overwatch-pick-hint');
  return true;
}
