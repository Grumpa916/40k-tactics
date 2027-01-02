import { getBattleRosterUnit } from './battle-unit-reference.js';
import { getLiveUnitVitals } from './live-unit-vitals.js';
import { isCombatActivationFinished } from './combat-activation-state.js';

export const CTAN_POWER_NAMES = Object.freeze(['Antimatter Meteor','Cosmic Fire','Time’s Arrow']);
const norm=value=>String(value??'').trim().toLowerCase().replace(/[’‘]/g,"'");
export function ctanPowerName(weapon) {
  const name=typeof weapon==='string'?weapon:weapon?.profileName??weapon?.name;
  return CTAN_POWER_NAMES.find(power=>norm(power)===norm(name))??null;
}
export function isTesseractVault(state,unit) {
  return (getBattleRosterUnit(state,unit)?.datasheetId??unit?.metadata?.datasheetId)==='necrons:tesseract-vault';
}
const current=(state,p)=>p?.round===state.battle?.round&&p.turn===state.turn&&p.phase==='shooting';
export function getCtanPowerWindow(state,unit) {
  if(!unit||!isTesseractVault(state,unit)||unit.status!=='deployed'||state.battle?.status!=='active'||
     state.phase!=='shooting'||(state.activePlayer??state.battle.activePlayerId)!==unit.ownerId)return null;
  const history=state.history??[];
  const selection=history.findLast(e=>e.type==='necrons.ctan_powers_selected'&&e.payload?.unitId===unit.id&&current(state,e.payload))?.payload;
  const wounds=getLiveUnitVitals(state,unit).wounds;
  const limit=Number.isFinite(wounds)&&wounds>=1&&wounds<=8?1:2;
  const activated=history.some(e=>e.type==='shooting.unit_activated'&&e.payload?.unitId===unit.id&&
    e.payload.round===state.battle.round&&e.payload.turn===state.turn&&(e.payload.actionType??'shoot')==='shoot');
  const shot=history.some(e=>e.type==='combat.attack_resolved'&&current(state,e.payload)&&
    (e.payload.sourceAttackerId??e.payload.attackerId)===unit.id);
  const finished=isCombatActivationFinished(state,unit,'shooting');
  return {unitId:unit.id,selected:selection?.powers??[],limit,wounds,shot,canSelect:activated&&!shot&&!finished};
}
export function getSelectedCtanPowers(state,unit) {
  return getCtanPowerWindow(state,unit)?.selected??[];
}
