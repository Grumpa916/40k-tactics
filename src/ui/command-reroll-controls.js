import { COMMAND_TYPES } from '../commands/game-commands.js';
import { getCommandRerollBlock, hasCombatHazardRerollWindow } from '../engine/command-reroll-transitions.js';
import { combatDiceValue } from '../rules/combat-characteristic-validation.js';
import { rulesContextKey } from '../rules/rules-phase-window.js';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels={hit:'Hit',wound:'Wound',damage:'Damage',save:'Save',attacks:'Number of attacks',hazard:'Hazard',advance:'Advance',charge:'Charge (both dice)'};

// A fixed characteristic is not a dice roll. Torrent does not make Hit rolls.
export function commandRerollAttackTypes(weapon) {
  const c=weapon?.characteristics??{};
  const types=c.torrent===true?['wound']:['hit','wound'];
  if(typeof combatDiceValue(c.damage,{damage:true})==='string') types.push('damage');
  if(typeof combatDiceValue(c.attacks)==='string') types.push('attacks');
  if(c.hazardous===true||c.hazard===true||/\bhazardous\b/i.test(String(weapon?.keywords??c.keywords??''))) types.push('hazard');
  return types;
}

export function renderCommandRerollControl(state,{unitId,rollTypes=[],label='',hazardWindow=false,hazardContext=null}={}) {
  const unit=state.units?.find(u=>u.id===unitId);
  if(!unit||!rollTypes.length||state.battle?.status!=='active') return '';
  const permitted=rollTypes.filter(rollType=>!getCommandRerollBlock(state,{unitId,rollType,hazardContext}));
  const reason=getCommandRerollBlock(state,{unitId})??(!permitted.length?getCommandRerollBlock(state,{unitId,rollType:rollTypes[0],hazardContext}):null);
  const title='Command Re-roll · 1 CP'+(label?' · '+label:'');
  // Charge has exactly one roll type (both dice). Checking once records that
  // the legal tabletop re-roll has already happened, using the existing ledger.
  if(state.phase==='charge'&&rollTypes.length===1&&rollTypes[0]==='charge') {
    const used=(state.history??[]).some(event=>event.type==='core.command_reroll_used'&&event.payload?.unitId===unitId&&
      event.payload?.rollType==='charge'&&event.payload?.contextKey===rulesContextKey(state));
    return `<div data-command-reroll-root data-unit-id="${esc(unitId)}"><label style="display:flex;align-items:center;gap:8px;min-height:44px"><input type="checkbox" data-command-reroll-charge data-command-reroll-use${used?' checked':''}${used||reason?' disabled':''}> ${esc(used?'Command Re-roll used · 1 CP':title)}</label>${reason&&!used?`<small role="status">${esc(reason)}</small>`:''}</div>`;
  }
  if(reason) return `<div data-command-reroll-root data-unit-id="${esc(unitId)}"${hazardContext?` data-hazard-context="${esc(hazardContext)}"`:""}><button type="button" disabled title="${esc(reason)}">${esc(title)}</button><small role="status">${esc(reason)}</small></div>`;
  return `<details data-command-reroll-root data-unit-id="${esc(unitId)}"${hazardContext?` data-hazard-context="${esc(hazardContext)}"`:""}><summary style="min-height:44px;display:flex;align-items:center;cursor:pointer">${esc(title)}</summary><label>Roll for ${esc(unit.name??unitId)}<select data-command-reroll-type>${permitted.map(t=>`<option value="${esc(t)}">${esc(labels[t])}</option>`).join('')}</select></label><label><input type="checkbox" data-command-reroll-confirm> ${hazardContext==='desperate-escape' ? 'Engaged unit chose Desperate Escape; just rolled a hazard die before moving, and it has not already been re-rolled.' : hazardWindow ? 'All attacks are resolved; just made a legal Hazardous roll and it has not already been re-rolled.' : 'Just rolled a legal roll; it has not already been re-rolled.'}</label><button type="button" data-command-reroll-use>Spend 1 CP · record re-roll</button><small>Record the final result separately.</small></details>`;
}
export function renderCombatHazardRerollControl(state,unitId) {
  return hasCombatHazardRerollWindow(state,unitId) ? renderCommandRerollControl(state,{unitId,rollTypes:['hazard'],label:'After all attacks · Hazardous',hazardWindow:true}) : '';
}
export function commandRerollControlCommand(event) {
  const button=event.target?.closest?.('[data-command-reroll-use]');
  if(!button) return null;
  const root=button.closest('[data-command-reroll-root]');
  const unitId=root?.getAttribute('data-unit-id');
  if(button.hasAttribute?.('data-command-reroll-charge')) {
    if(!button.checked||button.disabled)return null;
    return {type:COMMAND_TYPES.RECORD_COMMAND_REROLL,payload:{unitId,rollType:'charge',timingConfirmed:true,notRerolledConfirmed:true,legalRollConfirmed:true}};
  }
  if(!root?.querySelector('[data-command-reroll-confirm]')?.checked) throw new Error('Confirm this roll is legal and has not already been re-rolled.');
  const hazardContext=root.hasAttribute?.('data-hazard-context')?root.getAttribute('data-hazard-context'):null;
  return {type:COMMAND_TYPES.RECORD_COMMAND_REROLL,payload:{unitId,...(hazardContext?{hazardContext}:{}),rollType:root.querySelector('[data-command-reroll-type]')?.value,timingConfirmed:true,notRerolledConfirmed:true,legalRollConfirmed:true,...(root.querySelector('[data-command-reroll-type]')?.value==='hazard'?{hazardWindowConfirmed:true}:{})}};
}
export function bindCommandRerollControls(container,session,onError) {
  container.querySelectorAll?.('[data-command-reroll-use]').forEach(button=>button.addEventListener('click',event=>{
    try { const command=commandRerollControlCommand(event); if(command)session.dispatch(command); }
    catch(error){onError(error?.message??String(error));}
  }));
}
