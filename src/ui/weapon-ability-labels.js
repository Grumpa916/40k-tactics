// Passive UI only. Preserve source labels, parameters, and restrictions.
// Do not infer effects, change weapon profiles, or invoke combat calculations.
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;')
 .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#039;');
export function getWeaponAbilityLabels(weapon){
 if(!weapon)return [];
 const c=weapon.characteristics??{},labels=[];
 const add=value=>{
  if(typeof value!=='string')return;
  const text=value.trim().replace(/\s+/g,' ');
  if(text&&!labels.some(label=>label.toLowerCase()===text.toLowerCase()))labels.push(text);
 };
 const raw=[weapon.abilities,c.abilities,weapon.displayAbilities].find(value=>typeof value==='string'?value.trim().length:Array.isArray(value)?value.length:Boolean(value));
 if(typeof raw==='string')raw.split(/[,;\n]+/).forEach(add);
 else if(Array.isArray(raw))raw.forEach(item=>add(typeof item==='string'?item:item?.name));
 for(const entry of Array.isArray(c.conditionalAbilities)?c.conditionalAbilities:[])add(entry?.label);
 // A conditional raw label takes priority over an inferred bare flag.
 const has=label=>labels.some(item=>item.toLowerCase()===label.toLowerCase()||item.toLowerCase().startsWith(label.toLowerCase()+' '));
 for(const [key,label] of [
  ['assault','Assault'],['heavy','Heavy'],['pistol','Pistol'],['torrent','Torrent'],
  ['ignoresCover','Ignores Cover'],['twinLinked','Twin-linked'],['precision','Precision'],
  ['lethalHits','Lethal Hits'],['devastatingWounds','Devastating Wounds'],['psychic','Psychic'],
  ['extraAttacks','Extra Attacks'],['lance','Lance'],['hazardous','Hazardous'],
  ['indirectFire','Indirect Fire'],['oneShot','One Shot']
 ])if(c[key]===true&&!has(label))add(label);
 if(c.closeQuarters===true&&!has('Pistol')&&!has('Close-quarters'))add('Pistol');
 for(const [key,label] of [['sustainedHits','Sustained Hits'],['rapidFire','Rapid Fire'],['melta','Melta'],['cleave','Cleave']]){
  if(Number.isInteger(c[key])&&c[key]>0&&!has(label))add(label+' '+c[key]);
 }
 if(c.blast&&!has('Blast'))add(typeof c.blast==='number'?'Blast '+c.blast:'Blast');
 for(const entry of Array.isArray(c.anti)?c.anti:[]){
  if(typeof entry?.keyword==='string'&&Number.isInteger(entry.threshold))
   add('Anti-'+entry.keyword+' '+entry.threshold+'+');
 }
 return labels;
}
export function renderWeaponAbilityLabels(weapon){
 const labels=getWeaponAbilityLabels(weapon);
 if(!labels.length)return '';
 // A short qualifier, not a new combat rule. Preserve the original Cleave name.
 const shown=labels.map(label=>weapon.cleaveSingleTarget===false&&/^Cleave\s+\d+$/i.test(label)?label+' (split: off)':label);
 return '<span class="weapon-ability-labels" aria-label="Weapon abilities">'+shown.map(esc).join(' · ')+'</span>';
}
