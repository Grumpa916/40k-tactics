import { createEvent } from '../events/event.js';
import { appendHistoryEntry } from '../state/history.js';
import { ctanPowerName, getCtanPowerWindow } from '../rules/necron-ctan-powers.js';

export function selectCtanPowers(state,{playerId,unitId,powers=[]}={}) {
  const unit=state.units?.find(u=>u.id===unitId);
  const window=getCtanPowerWindow(state,unit);
  if(!window||unit.ownerId!==playerId||!window.canSelect)
    throw new Error('Choose C’tan powers after selecting the Vault to Shoot and before its first recorded attack.');
  if(!Array.isArray(powers)||powers.some(p=>typeof p!=='string'||!ctanPowerName(p)))
    throw new Error('Choose only the Tesseract Vault’s C’tan powers.');
  const selected=powers.map(ctanPowerName);
  if(new Set(selected).size!==selected.length||selected.length>window.limit)
    throw new Error('Choose up to '+window.limit+' different C’tan powers'+(window.limit===1?' while the Vault has 1–8 wounds.':'.'));
  return appendHistoryEntry(state,createEvent('necrons.ctan_powers_selected',{
    playerId,unitId,powers:selected,selectionLimit:window.limit,wounds:window.wounds,
    round:state.battle.round,turn:state.turn,phase:'shooting'
  }));
}
