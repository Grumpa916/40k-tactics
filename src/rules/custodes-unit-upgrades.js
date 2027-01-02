import { getNecronEnhancementNames, getNecronEnhancementCost, validateNecronEnhancements } from './necron-murdermind.js';
import { DECEMBER_FACTION_POINTS } from '../data/mfm-points-december-v17.js';
import { getAdeptusCustodesDatasheetDetails } from '../data/adeptus-custodes-datasheet-details.js';
import { ADEPTUS_CUSTODES_DETACHMENTS } from '../data/adeptus-custodes-faction-rules.js';
import { getTyranidEnhancementNames, getTyranidEnhancementCost, validateTyranidRosterEnhancements } from './tyranid-enhancements.js';
import { getSpaceMarineEnhancementNames, getSpaceMarineEnhancementCost, validateSpaceMarineEnhancements } from './space-marines-enhancements.js';
import { getRosterDetachmentNames } from './roster-detachment-selection.js';
import { validateWargearLoadout } from './wargear-loadout-validation.js';

const DETACHMENT='Might of the Moritoi';
const source=ADEPTUS_CUSTODES_DETACHMENTS.find(item=>item.name===DETACHMENT);
export const MORITOI_UPGRADES=Object.freeze((source?.enhancements??[])
  .filter(item=>['Memento Moritoi','Augury Uplink'].includes(item.name))
  .map(item=>Object.freeze({
    id:item.name.toLowerCase().replaceAll(' ','-'),
    name:item.name,
    points:item.points,
    detachment:DETACHMENT,
    description:item.description,
    restriction:'ADEPTUS CUSTODES DREADNOUGHT model only',
    maxPerArmy:1
  })));
export const THREE_DETACHMENT_UPGRADES=Object.freeze(ADEPTUS_CUSTODES_DETACHMENTS
  .filter(d=>['Auric Champions','Aquilan Shield','Honoured Companions'].includes(d.name))
  .flatMap(d=>d.enhancements.map(e=>Object.freeze({...e,id:e.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/-$/,''),
    detachment:d.name,maxPerArmy:1}))));
const byName=new Map([...MORITOI_UPGRADES,...THREE_DETACHMENT_UPGRADES].map(item=>[item.name,item]));
const byId=new Map([...byName.values()].map(item=>[item.id,item]));
export function isEligibleCustodesUpgrade(unit,def) {
  if(!def)return false;
  if(def.detachment===DETACHMENT)return isEligibleMoritoiDreadnought(unit);
  if(!String(unit?.datasheetId??'').startsWith('adeptus-custodes:'))return false;
  const sheet=getAdeptusCustodesDatasheetDetails(unit.datasheetId);
  const keys=[...(sheet?.keywords??[]),...(unit.keywords??[]),...(unit.datasheet?.keywords??[])].map(k=>String(k).toLowerCase());
  if(def.name==='Celeritous Sentries')return keys.includes('trusted sentinel');
  if(!keys.includes('character'))return false;
  return !['Superior Creation','Inspirational Exemplar','Not a Shell Wasted','Arae-Shrike'].includes(def.name)||keys.includes('infantry');
}
const lower=v=>String(v??'').toLowerCase().trim();
const clean=v=>String(v??'').trim();
export function getUnitUpgradeDefinition(nameOrId){return byName.get(nameOrId)??byId.get(nameOrId)??null;}
export function getUnitUpgradeNames(unit) {
  if (String(unit?.datasheetId??'').startsWith('necrons:')) return getNecronEnhancementNames(unit);
  if (String(unit?.datasheetId??'').startsWith('tyranids:'))
    return getTyranidEnhancementNames(unit);
  if (String(unit?.datasheetId??'').startsWith('space-marines:'))
    return getSpaceMarineEnhancementNames(unit);
  return (Array.isArray(unit?.unitUpgrades)?unit.unitUpgrades:[])
    .map(item=>typeof item==='string'?item:item?.name??item?.id)
    .filter(Boolean).map(value=>getUnitUpgradeDefinition(value)?.name??String(value));
}
export function getUnitUpgradeCost(unit) {
  if (String(unit?.datasheetId??'').startsWith('necrons:')) return getNecronEnhancementCost(unit);
  if (String(unit?.datasheetId??'').startsWith('tyranids:'))
    return getTyranidEnhancementCost(unit);
  if (String(unit?.datasheetId??'').startsWith('space-marines:'))
    return getSpaceMarineEnhancementCost(unit);
  return getUnitUpgradeNames(unit).reduce((sum,name)=>sum+(getUnitUpgradeDefinition(name)?.points??0),0);
}
export function isEligibleMoritoiDreadnought(unit) {
  const id=lower(unit?.datasheetId);
  const words=[...(unit?.datasheet?.keywords??[]),...(unit?.keywords??[])].map(lower);
  return id.startsWith('adeptus-custodes:') &&
    (words.includes('dreadnought') || /(?:contemptor|telemon|achillus|galatus|dreadnought)/.test(id)) &&
    !words.includes('epic hero');
}
export function validateRosterUnitUpgrades(roster) {
  if (lower(roster?.faction)==='necrons') return validateNecronEnhancements(roster);
  if (String(roster?.faction??'').trim().toLowerCase()==='tyranids')
    return validateTyranidRosterEnhancements(roster);
  if (String(roster?.faction??'').trim().toLowerCase()==='space marines')
    return validateSpaceMarineEnhancements(roster);
  const errors=[],units=Array.isArray(roster?.units)?roster.units:[];
  const allowed=lower(roster?.faction)==='adeptus custodes';
  const byUpgrade=new Map();
  for (const unit of units) {
    const upgrades=getUnitUpgradeNames(unit);
    if(upgrades.length>1)errors.push((unit.name??unit.id)+': only one enhancement or Upgrade may be assigned to a unit.');
    const seen=new Set();
    for (const name of upgrades) {
      const definition=getUnitUpgradeDefinition(name);
      if(!definition){errors.push((unit.name??unit.id)+': unknown Unit Upgrade '+name+'.');continue;}
      if(!allowed||!getRosterDetachmentNames(roster).includes(definition.detachment))errors.push((unit.name??unit.id)+': '+name+' requires the '+definition.detachment+' detachment.');
      if(!isEligibleCustodesUpgrade(unit,definition))errors.push((unit.name??unit.id)+': '+name+(definition.detachment===DETACHMENT?' requires an Adeptus Custodes Dreadnought.':' requires an eligible Custodes unit.'));
      if(seen.has(name))errors.push((unit.name??unit.id)+': '+name+' is selected twice.');
      seen.add(name);
      byUpgrade.set(name,(byUpgrade.get(name)??0)+1);
    }
    if(upgrades.length && Number.isFinite(unit.basePoints)){
      const expected=unit.basePoints+getUnitUpgradeCost(unit);
      if(unit.points!==expected)errors.push((unit.name??unit.id)+': total cost should be '+expected+' points including selected upgrades.');
    }
  }
  for (const [name, count] of byUpgrade) {
    const definition = getUnitUpgradeDefinition(name);
    const maxPerArmy = Number.isFinite(definition?.maxPerArmy) ? definition.maxPerArmy : Infinity;
    if (count > maxPerArmy) {
      errors.push(name+' can only be taken once per army (currently assigned '+count+' times).');
    }
  }
  return errors;
}

function publishedBasePoints(unit,totalUpgradeCost=0) {
  const options=(unit?.pointsOptions??[]).filter(item=>item?.models===unit?.modelCount&&Number.isFinite(item.points));
  // When an imported unit already costs 250 = 220 base + 30 Upgrade,
  // recover the base only when the points evidence is unambiguous.
  const match=options.filter(item=>item.points+totalUpgradeCost===unit.points);
  const unique=[...new Set(match.map(item=>item.points))];
  return unique.length===1?unique[0]:null;
}
export function setMoritoiUpgrade(roster,unitId,nameOrId) {
  const existing=roster?.units?.find(unit=>unit.id===unitId);
  if(!existing)throw new Error('Select a saved unit before assigning an upgrade.');
  const nextName=clean(nameOrId);
  const def=nextName?getUnitUpgradeDefinition(nextName):null;
  if(nextName&&!def)throw new Error('Unknown Custodes unit upgrade.');
  if (def?.maxPerArmy === 1) {
    const assignedElsewhere = (roster.units ?? []).filter(unit => unit.id !== unitId)
      .flatMap(unit => getUnitUpgradeNames(unit))
      .filter(name => name === def.name).length;
    if (assignedElsewhere >= 1) {
      throw new Error(def.name + ' can only be taken once per army.');
    }
  }
  const currentCost=getUnitUpgradeCost(existing);
  // basePoints always represents the pre-upgrade MFM/copy-order cost.
  // Reconcile older imports with already-inclusive 250/310-point totals.
  const unambiguous=def&&!existing.unitUpgrades?.length
    ? publishedBasePoints(existing,def.points):null;
  const base=Number.isFinite(existing.basePoints)
    ? existing.basePoints
    : unambiguous??(Number.isFinite(existing.points)?existing.points-currentCost:null);
  if(base===null||base<0)throw new Error('Set and verify the unit’s base points cost before assigning an upgrade.');
  const upgrade=def?[{id:def.id,name:def.name,points:def.points,detachment:def.detachment}]:[];
  const units=roster.units.map(unit=>unit.id===unitId
    ? {...unit,basePoints:base,unitUpgrades:upgrade,points:base+(def?.points??0)}
    : unit);
  const updated={...roster,units};
  const problems=validateRosterUnitUpgrades(updated);
  if(problems.length)throw new Error(problems.join(' '));
  return updated;
}
// The pre-December datasheet module remains the reviewed historical base-price
// reference. Only use it for an explicitly named Moritoi upgrade and an exact
// recorded total. Never turn a historical import into a newly priced unit.
function resolveRecordedMoritoiPrice(unit,def){
  if(!def||!isEligibleMoritoiDreadnought(unit)||!Number.isFinite(unit.points))return null;
  const currentOptions=DECEMBER_FACTION_POINTS[unit.datasheetId]?.pointsOptions??[];
  const current=publishedBasePoints({...unit,pointsOptions:currentOptions},def.points);
  const legacyOptions=getAdeptusCustodesDatasheetDetails(unit.datasheetId)?.pointsOptions??[];
  const legacy=publishedBasePoints({...unit,pointsOptions:legacyOptions},30);
  const matches=new Map();
  if(current!==null)matches.set(current+':'+def.points,{basePoints:current,upgradePoints:def.points});
  if(legacy!==null)matches.set(legacy+':30',{basePoints:legacy,upgradePoints:30});
  return matches.size===1?[...matches.values()][0]:null;
}
export function reconcileUpgradePoints(unit) {
  if(!unit?.unitUpgrades?.length)return unit;
  const names=getUnitUpgradeNames(unit);
  const def=names.length===1?getUnitUpgradeDefinition(names[0]):null;
  if(def&&isEligibleMoritoiDreadnought(unit)&&!Number.isFinite(unit.basePoints)){
    const price=resolveRecordedMoritoiPrice(unit,def);
    if(price)return {...unit,basePoints:price.basePoints,
      unitUpgrades:[{...unit.unitUpgrades[0],id:def.id,name:def.name,detachment:def.detachment,points:price.upgradePoints}]};
  }
  const cost=getUnitUpgradeCost(unit);
  const base=Number.isFinite(unit.basePoints)?unit.basePoints:publishedBasePoints(unit,cost);
  if(base===null||!Number.isFinite(base)||base<0)return unit;
  // Source total is authoritative evidence, even if current rules now differ.
  if(Number.isFinite(unit.points)&&unit.points!==base+cost)return unit;
  return {...unit,basePoints:base,points:Number.isFinite(unit.points)?unit.points:base+cost};
}
export function detectImportMoritoiUpgrade(line) {
  const normalized=clean(line).replace(/^[•◦·*]\s*/,'')
    .replace(/^\d+\s*[x×]\s*/i,'')
    .replace(/\s*\(\d+\s*(?:pts?|points?)\)\s*$/i,'')
    .replace(/\s*\(one per army\)\s*/i,'').trim();
  const def=getUnitUpgradeDefinition(normalized);
  return def?.detachment===DETACHMENT?def:null;
}


/**
 * Migrate a previously saved Warhammer App roster only when its own exported
 * unit block names the upgrade and the stored total matches a unique,
 * reviewed historical or current base+Upgrade price. Never infer from total points alone.
 */
export function hydrateLegacyCustodesUpgrades(roster) {
  if(!roster||!Array.isArray(roster.units)||
      !getRosterDetachmentNames(roster).includes(DETACHMENT))return roster;
  const units=roster.units.map(unit=>{
    if(getUnitUpgradeNames(unit).length||!isEligibleMoritoiDreadnought(unit))return unit;
    const matches=(unit.notes??'').split(/\r?\n/)
      .filter(line=>/^\s*[•◦·*]/.test(line)).map(detectImportMoritoiUpgrade).filter(Boolean);
    const names=[...new Set(matches.map(item=>item.name))];
    if(names.length!==1 || matches.length!==1)return unit;
    const def=getUnitUpgradeDefinition(names[0]);
    const price=resolveRecordedMoritoiPrice(unit,def);
    if(!price)return unit;
    const base=price.basePoints;
    const upgrade={id:def.id,name:def.name,points:price.upgradePoints,detachment:def.detachment};
    const legacyUnmatched=(unit.unmatchedWargear??[]);
    const unrelated=legacyUnmatched.filter(item=>detectImportMoritoiUpgrade(item.sourceName??'')?.name!==def.name);
    const fixed={...unit,basePoints:base,unitUpgrades:[upgrade]};
    if(unrelated.length===legacyUnmatched.length)return fixed;
    if(unrelated.length){
      return {...fixed,unmatchedWargear:unrelated};
    }
    const {unmatchedWargear,loadoutValidation,...rest}=fixed;
    const reviewed=validateWargearLoadout(rest);
    return {...rest,loadoutValidation:reviewed.status==='rules-reviewed-valid'
      ? reviewed : loadoutValidation};
  });
  return units.every((unit,index)=>unit===roster.units[index])?roster:{...roster,units};
}
