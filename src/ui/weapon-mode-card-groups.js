// Presentation only: retain exact engine-provided legal allocation IDs.
const quantity=w=>w.weaponModeQuantity??w.activeQuantity??1;
const titleCase=s=>s.replace(/\b\w/g,c=>c.toUpperCase());
export function groupWeaponCards(weapons=[],selectedId=null){
 const groups=[],index=new Map();
 for(const weapon of weapons){
  if(!weapon.modeGroupKey||!weapon.modeGroupProfile||!weapon.sourceUnitId||weapon.firingDeck||weapon.quantityUncertain){
   groups.push({kind:'weapon',weapon});continue;
  }
  const key=JSON.stringify([weapon.sourceUnitId,weapon.type,weapon.modeGroupKey]);
  let group=index.get(key);
  if(!group){
   const prefix=weapon.name?.includes(' · '+(weapon.profileName??''))?weapon.sourceUnitName+' · ':'';
   group={kind:'mode',key,title:prefix+titleCase(weapon.modeGroupKey),profiles:[],equipped:weapon.activeQuantity};
   index.set(key,group);groups.push(group);
  }
  let profile=group.profiles.find(p=>p.key===weapon.modeGroupProfile);
  if(!profile){
   const raw=weapon.profileName??weapon.name;
   const suffix=String(raw).replace(/^.*?\s+-\s+/,'').replace(/^.*?\s*\(([^()]*)\)$/,'$1');
   profile={key:weapon.modeGroupProfile,label:suffix,options:[]};group.profiles.push(profile);
  }
  profile.options.push(weapon);
 }
 for(const group of groups.filter(g=>g.kind==='mode')){
  for(const profile of group.profiles){
   profile.options.sort((a,b)=>quantity(b)-quantity(a));
   profile.selected=profile.options.find(w=>w.id===selectedId)??null;
   profile.default=profile.options[0];
  }
  group.selectedProfile=group.profiles.find(p=>p.selected)??null;
  group.selected=group.selectedProfile?.selected??null;
  group.preview=group.selected??group.profiles[0].default;
 }
 return groups;
}
export const weaponAllocationQuantity=quantity;
