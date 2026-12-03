import { getTyranidWargearSelections } from '../data/tyranid-wargear-rules.js';
import { getBattleRosterUnit, getBattleUnitDatasheet } from './battle-unit-reference.js';
import { getLiveUnitVitals } from './live-unit-vitals.js';

const norm=value=>String(value??'').trim().toLowerCase().replace(/[–—]/g,'-');
// A combined equipment choice may contain several independent weapons.
// Only reviewed groups with an explicit alternate-mode suffix (or the
// Blade Champion's named styles) establish an exclusive physical weapon.
function modeBase(name,datasheetId){
  const n=norm(name);
  if(datasheetId==='adeptus-custodes:blade-champion'&&/^vaultswords\s*-\s*(behemor|hurricanis|victus)$/.test(n))return 'vaultswords';
  const match=n.match(/^(.*?)\s*(?:\(\s*(standard|supercharge|frag|krak|icarus|strike|sweep|witchfire|focused witchfire|neuroparasite|neuroblast|neurolance|infernus|purgatus|damnatus|hunter)\s*\)|\s+-\s+(standard|supercharge|frag|krak|icarus|strike|sweep|witchfire|focused witchfire|neuroparasite|neuroblast|neurolance|infernus|purgatus|damnatus|hunter))$/);
  return match?.[1]?.trim()??null;
}

export function getReviewedWeaponMode(state,unit,weapon){
  const roster=getBattleRosterUnit(state,unit);
  const id=roster?.datasheetId??unit?.metadata?.datasheetId;
  const name=weapon?.profileName??weapon?.name;
  const key=modeBase(name,id);
  if(!key||!id)return null;
  const profiles=getBattleUnitDatasheet(state,unit)?.weapons??[];
  const sameType=p=>String(p.range??p.characteristics?.range).toLowerCase()==='melee' ? 'melee':'ranged';
  const match=profiles.find(p=>norm(p.name)===norm(name));
  if(!match)return null;
  const siblings=profiles.filter(p=>modeBase(p.name,id)===key&&sameType(p)===sameType(match));
  if(siblings.length<2)return null;
  const selections=getTyranidWargearSelections(id);
  if(!selections.some(s=>siblings.every(p=>(s.profiles??[]).some(n=>norm(n)===norm(p.name)))))return null;
  return {key,profile:norm(match.name),type:sameType(match)};
}

// Enforce the unambiguous one-physical-weapon case. Multiple equipped copies
// can legally select different modes per model. The aggregate attack UI does
// not yet capture such allocation, so never invent a per-model restriction.
export function getAlternateWeaponModeBlock(state,source,weapon){
  const mode=getReviewedWeaponMode(state,source,weapon);
  if(!mode)return null;
  const roster=getBattleRosterUnit(state,source);
  const equipped=(roster?.equippedWeapons??[]).find(w=>norm(w.name)===mode.profile);
  const quantity=equipped?.quantity??weapon?.activeQuantity;
  const vitals=getLiveUnitVitals(state,source);
  if(quantity!==1 && !(quantity==null&&vitals.startingModels===1&&
    getTyranidWargearSelections(roster?.datasheetId??source?.metadata?.datasheetId).some(s=>
      (s.profiles??[]).some(n=>norm(n)===mode.profile))))return null;
  // For new and older saved events, re-resolve the original profile name from
  // the same source member. Firing Deck has its own per-model use restriction.
  for(const event of state.history??[]){
    const p=event.payload??{};
    if(event.type!=='combat.attack_resolved'||p.firingDeck||p.overwatch||
      p.round!==state.battle?.round||p.turn!==state.turn||p.phase!==state.phase||
      (p.sourceAttackerId??p.attackerId)!==source.id)continue;
    const previous=p.weaponModeKey?{key:p.weaponModeKey,profile:p.weaponModeProfile}:
      getReviewedWeaponMode(state,source,{name:String(p.weaponName??'').split(' · ').at(-1)});
    if(previous?.key===mode.key&&previous.profile!==mode.profile)
      return 'An alternate profile of this weapon has already been used this phase. Choose the recorded mode or a different weapon.';
  }
  return null;
}
