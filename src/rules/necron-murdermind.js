import { getRosterDetachmentNames } from './roster-detachment-selection.js';

export const MURDERMIND = Object.freeze({
  id:'murdermind', name:'Murdermind', points:15, detachment:'Cursed Legion',
  sourceUrl:'https://40k-rules.warhammer-community.com/en/necrons',
  description:'Cryptek model only. The bearer gains Destroyer Cult and +3″ Move. It can Support Lokhust Destroyers, Lokhust Heavy Destroyers, Ophydian Destroyers or Skorpekh Destroyers, including alongside one eligible Leader.'
});
export const MURDERMIND_BODYGUARDS = Object.freeze([
  'lokhust-destroyers','lokhust-heavy-destroyers','ophydian-destroyers','skorpekh-destroyers'
].map(id=>'necrons:'+id));
const norm=value=>String(value??'').trim().toLowerCase();
export function isMurdermind(input) {
  return norm(typeof input==='string'?input:input?.id)==='murdermind' || norm(input?.name)==='murdermind';
}
export function hasMurdermind(unit) {
  return String(unit?.datasheetId??'').startsWith('necrons:') && (unit.unitUpgrades??[]).some(isMurdermind);
}
export function isMurdermindBearer(unit) {
  const keys=[...(unit?.datasheet?.keywords??[]),...(unit?.keywords??[])].map(norm);
  return String(unit?.datasheetId??'').startsWith('necrons:') && keys.includes('cryptek') &&
    keys.includes('character') && !keys.includes('epic hero');
}
export function hasActiveMurdermind(unit,roster) {
  return hasMurdermind(unit) && isMurdermindBearer(unit) &&
    getRosterDetachmentNames(roster).includes(MURDERMIND.detachment);
}
export function getNecronEnhancementNames(unit) {
  return (unit?.unitUpgrades??[]).map(raw=>isMurdermind(raw)?MURDERMIND.name:
    typeof raw==='string'?raw:raw?.name??raw?.id).filter(Boolean);
}
export function getNecronEnhancementCost(unit) {
  return (unit?.unitUpgrades??[]).reduce((sum,raw)=>sum+(isMurdermind(raw)?15:0),0);
}
export function validateNecronEnhancements(roster) {
  const errors=[],units=roster?.units??[];
  let copies=0;
  for(const unit of units) {
    const raw=unit.unitUpgrades??[];
    if(raw.length>1)errors.push(unit.name+': only one enhancement per unit.');
    for(const entry of raw) {
      if(!isMurdermind(entry)){errors.push(unit.name+': unverified Necron enhancement '+(typeof entry==='string'?entry:entry.name??entry.id)+'.');continue;}
      copies++;
      if(!isMurdermindBearer(unit))errors.push('Murdermind requires a non-Epic Hero Cryptek Character.');
      if(!getRosterDetachmentNames(roster).includes(MURDERMIND.detachment))errors.push('Murdermind requires Cursed Legion.');
    }
    if(raw.length && Number.isFinite(unit.basePoints) && unit.points!==unit.basePoints+getNecronEnhancementCost(unit))
      errors.push(unit.name+': points must include the 15-point Murdermind enhancement.');
    const parent=units.find(other=>other.id===unit.attachedToBodyguardId);
    if(parent && MURDERMIND_BODYGUARDS.includes(parent.datasheetId) && isMurdermindBearer(unit) && !hasActiveMurdermind(unit,roster))
      errors.push(unit.name+': detach from the Destroyers before removing Murdermind or Cursed Legion.');
  }
  if(copies>1)errors.push('Murdermind can only be taken once per army.');
  return [...new Set(errors)];
}
export function setNecronEnhancement(roster,unitId,selected,{basePoints=null}={}) {
  if(norm(roster?.faction)!=='necrons')throw new Error('A Necrons roster is required.');
  const unit=roster.units?.find(item=>item.id===unitId);
  if(!unit)throw new Error('Select a saved unit.');
  if(selected && !isMurdermind(selected))throw new Error('Choose Murdermind or None.');
  const base=basePoints??unit.basePoints??(Number.isFinite(unit.points)?unit.points-getNecronEnhancementCost(unit):null);
  if(!Number.isFinite(base)||base<0)throw new Error('Confirm the base unit price first.');
  const next={...unit,basePoints:base,points:base+(selected?15:0),unitUpgrades:selected?[{...MURDERMIND}]:[]};
  const updated={...roster,units:roster.units.map(item=>item.id===unitId?next:item)};
  const errors=validateNecronEnhancements(updated);
  if(errors.length)throw new Error(errors.join(' '));
  return updated;
}
