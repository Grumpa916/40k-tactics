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
  if(datasheetId==='necrons:geomancer'&&/^tremorglaive\s*-\s*(reverberating beam|shock wave pulse)$/.test(n))return 'tremorglaive';
  if(datasheetId==='necrons:triarch-stalker'&&/^heat ray\s*-\s*(dispersed|focused)$/.test(n))return 'heat ray';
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

// A mode allocation reserves a number of identical physical weapons for the
// whole activation. Different modes share that finite pool. Repeated entries
// for one mode may log split tabletop damage but cannot enlarge its allocation.
function modeHistory(state,source,mode){
  return (state.history??[]).flatMap(e=>{
    const p=e.payload??{};
    if(e.type!=='combat.attack_resolved'||p.overwatch||p.firingDeck||
       p.round!==state.battle?.round||p.turn!==state.turn||p.phase!==state.phase||
       (p.sourceAttackerId??p.attackerId)!==source.id)return [];
    const previous=p.weaponModeKey?{key:p.weaponModeKey,profile:p.weaponModeProfile}:
      getReviewedWeaponMode(state,source,{name:String(p.weaponName??'').split(' · ').at(-1)});
    return previous?.key===mode.key?[{profile:previous.profile,quantity:p.weaponModeQuantity??null}]:[];
  });
}
export function getModeAllocationChoices(state,source,weapon){
  const mode=getReviewedWeaponMode(state,source,weapon);
  const total=weapon?.activeQuantity;
  if(!mode||weapon.quantityUncertain||!Number.isInteger(total)||total<1||weapon.firingDeck)return null;
  const history=modeHistory(state,source,mode);
  // A legacy aggregate entry has no allocation evidence. Treat it as a
  // full-pool reservation for that mode; never infer a free alternate copy.
  const reserved=new Map();
  for(const entry of history)reserved.set(entry.profile,Math.max(reserved.get(entry.profile)??0,entry.quantity??total));
  const existing=reserved.get(mode.profile);
  const other=[...reserved].filter(([profile])=>profile!==mode.profile).reduce((n,[,q])=>n+q,0);
  if(existing!==undefined)return existing+other<=total?[existing]:[];
  return Array.from({length:Math.max(0,total-other)},(_,i)=>i+1);
}
function scaleAllocatedAttacks(attacks,total,count){
  if(total===count)return attacks;
  if(Number.isInteger(attacks)&&attacks%total===0)return attacks/total*count;
  const str=String(attacks??'');
  if(/^\d+$/.test(str)&&Number(str)%total===0)return Number(str)/total*count;
  const dice=str.match(/^(\d*)D([36])(?:\+(\d+))?$/i);
  if(!dice)return null;
  const n=Number(dice[1]||1),plus=Number(dice[3]||0);
  if(n%total||plus%total)return null;
  return (n/total*count)+'D'+dice[2]+(plus?'+'+(plus/total*count):'');
}
export function allocateWeaponMode(state,source,weapon,quantity){
  const choices=getModeAllocationChoices(state,source,weapon);
  if(choices===null)return weapon;
  const total=weapon.activeQuantity;
  const selected=quantity??total;
  if(!Number.isInteger(selected)||!choices.includes(selected))throw new Error('Alternate weapon mode allocation exceeds the remaining physical weapons or conflicts with a recorded allocation.');
  const attacks=scaleAllocatedAttacks(weapon.characteristics?.attacks,total,selected);
  if(attacks==null)throw new Error('This weapon attack count cannot be divided reliably; review its allocation.');
  return {...weapon,weaponModeQuantity:selected,characteristics:{...weapon.characteristics,attacks}};
}
export function expandWeaponModeOptions(state,weapons){
  return weapons.flatMap(weapon=>{
    const source=state.units?.find(u=>u.id===weapon.sourceUnitId);
    if(!source||weapon.firingDeck)return [weapon];
    const choices=getModeAllocationChoices(state,source,weapon);
    if(choices===null)return [weapon];
    if(!choices.length)return [];
    const mode=getReviewedWeaponMode(state,source,weapon);
    const modeInfo={modeGroupKey:mode.key,modeGroupProfile:mode.profile};
    if(weapon.activeQuantity===1)return [{...weapon,...modeInfo}];
    return choices.flatMap(quantity=>{
      try{
        const allocated=allocateWeaponMode(state,source,weapon,quantity);
        return [{...allocated,...modeInfo,id:weapon.id+':mode-qty:'+quantity,
          baseWeaponId:weapon.id,profileName:weapon.profileName??weapon.name,
          name:weapon.name+' · '+quantity+'/'+weapon.activeQuantity+' weapons'}];
      }catch{return [];}
    });
  });
}
