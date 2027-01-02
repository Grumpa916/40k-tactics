import { CTAN_POWER_NAMES, getCtanPowerWindow } from '../rules/necron-ctan-powers.js';
import { COMMAND_TYPES } from '../commands/game-commands.js';
import { escapeHtml as e } from './army-builder-html.js';

export function renderCtanPowerControls(state,unitId) {
  const unit=state.units?.find(u=>u.id===unitId),window=getCtanPowerWindow(state,unit);
  if(!window)return '';
  return '<section class="ctan-power-controls" aria-label="C’tan powers"><strong>C’tan powers · choose up to '+window.limit+'</strong>'+
    (window.limit===1?'<p>1–8 wounds remaining · one power available.</p>':'')+
    '<div style="display:flex;flex-wrap:wrap;gap:8px">'+CTAN_POWER_NAMES.map(name=>{
      const selected=window.selected.includes(name),disabled=!window.canSelect||(!selected&&window.selected.length>=window.limit);
      return '<button type="button" style="min-height:44px" data-ctan-power="'+e(name)+'" data-ctan-vault="'+e(unitId)+'" aria-pressed="'+selected+'"'+(disabled?' disabled':'')+'>'+e(name)+'</button>';
    }).join('')+'</div><p>'+(window.canSelect?'Tap to select or remove a power. Choices save immediately and lock after the first recorded attack.':
      window.shot?'Power choices are locked for this Shooting phase.':'Choose Shoot to select powers.')+
    (window.selected.length?'':' No powers selected.')+'</p></section>';
}
export function bindCtanPowerControls(container,session,onError) {
  container.querySelectorAll('[data-ctan-power]').forEach(button=>button.addEventListener('click',()=>{
    try {
      const state=session.getState(),unitId=button.getAttribute('data-ctan-vault');
      const unit=state.units.find(u=>u.id===unitId),window=getCtanPowerWindow(state,unit);
      const name=button.getAttribute('data-ctan-power');
      const powers=window?.selected.includes(name)?window.selected.filter(p=>p!==name):[...(window?.selected??[]),name];
      session.dispatch({type:COMMAND_TYPES.SELECT_NECRON_CTAN_POWERS,payload:{playerId:unit?.ownerId,unitId,powers}});
    } catch(error) {onError(error.message);}
  }));
}
