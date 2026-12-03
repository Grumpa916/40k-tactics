import {getBattleRosterUnit,getBattleUnitDatasheet} from './battle-unit-reference.js';

export const RAVENER_ROLE_SLOT='ravener-model-role';
const roles=Object.freeze([
  Object.freeze({key:'ravener prime',name:'Ravener Prime',count:1,wounds:6,weapons:['Prime claws and talons']}),
  Object.freeze({key:'ravener with venom bolt',name:'Ravener with Venom bolt',count:1,wounds:3,weapons:['Venom bolt','Ravener heavy claws and talons']}),
  Object.freeze({key:'ordinary ravener',name:'Ordinary Ravener',count:3,wounds:3,weapons:['Ravener heavy claws and talons']})
]);
export function getReviewedRavenerComposition(state,unit){
  const roster=getBattleRosterUnit(state,unit);
  if((roster?.datasheetId??unit?.metadata?.datasheetId)!=='tyranids:hyperadapted-raveners')return null;
  const sheet=getBattleUnitDatasheet(state,unit);
  if(Number(roster?.modelCount??unit.startingStrength??unit.metadata?.modelCount)!==5 ||
     !sheet?.modelProfiles?.some(p=>p.name==='Ravener Prime'&&Number(p.Wounds)===6) ||
     !sheet.modelProfiles.some(p=>p.name==='Raveners'&&Number(p.Wounds)===3) ||
     !roles.every(r=>r.weapons.every(n=>sheet.weapons?.some(w=>w.name===n))))return null;
  return roles;
}
export function getRavenerModelState(state,unit){
  const composition=getReviewedRavenerComposition(state,unit);
  if(!composition)return null;
  const stored=unit.liveWargear?.activeSelections;
  const priorDamage=(state.history??[]).some(e=>e.type==='combat.attack_resolved'&&(e.payload?.allocationTargetId??e.payload?.targetId)===unit.id);
  const count=unit.currentStrength??unit.liveWargear?.modelsRemaining??unit.metadata?.currentModelCount??(priorDamage?null:5);
  let active=null;
  if(composition.every(r=>Number.isInteger(stored?.[r.key])&&stored[r.key]>=0&&stored[r.key]<=r.count)&&
    composition.reduce((sum,r)=>sum+stored[r.key],0)===count)
    active=Object.fromEntries(composition.map(r=>[r.key,stored[r.key]]));
  else if(count===5&&!stored)active=Object.fromEntries(composition.map(r=>[r.key,r.count]));
  const max=active?composition.reduce((sum,r)=>sum+active[r.key]*r.wounds,0):null;
  return {composition,active,count,woundCap:max,startingWounds:18};
}
export function ravenerWeaponQuantity(state,unit,weaponName){
  const modelState=getRavenerModelState(state,unit);
  if(!modelState)return null;
  const matching=modelState.composition.filter(r=>r.weapons.includes(weaponName));
  if(!matching.length)return null;
  const startingQuantity=matching.reduce((n,r)=>n+r.count,0);
  return {startingQuantity,activeQuantity:unit.status==='destroyed'?0:
    modelState.active?matching.reduce((n,r)=>n+modelState.active[r.key],0):startingQuantity,
    quantityBasis:'reviewed-ravener-model-role',quantityUncertain:unit.status!=='destroyed'&&!modelState.active};
}
