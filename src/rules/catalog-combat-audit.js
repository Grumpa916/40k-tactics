import { inspectCombatCharacteristics,combatInteger } from './combat-characteristic-validation.js';
import { weaponAbilityCharacteristics } from './weapon-ability-characteristics.js';

// Explicit exceptions are based on the reviewed catalog's weaponless Drop Pod
// and Floating Death spore profiles. Other empty weapon lists remain gaps.
const weaponlessIds=new Set(['space-marines:drop-pod','tyranids:mucolid-spores','tyranids:spore-mines']);
function reviewedException(unit,field) {
  const sheet=unit.datasheet;
  if(field==='datasheet'&&!sheet&&(unit.legends===true||unit.legendaryProxy===true)&&
    ['legends-name-only-unverified','legendary-proxy-reference-only'].includes(unit.verificationStatus))
    return 'reference-only';
  if(field==='weapons'&&weaponlessIds.has(unit.id)&&Array.isArray(sheet?.weapons)&&!sheet.weapons.length)
    return 'intentionally-weaponless';
  if(['toughness','save','wounds'].includes(field)&&
    Array.isArray(sheet?.modelProfiles)&&sheet.modelProfiles.length>1&&
    (sheet.modelSpecificStatline===true||unit.id==='tyranids:hyperadapted-raveners')) {
    // A model-specific exception is allowed only when EVERY model profile
    // supplies the corresponding valid value. Do not average mixed stats.
    const key={toughness:'Toughness',save:'Save',wounds:'Wounds'}[field];
    const valid=sheet.modelProfiles.every(model=>{
      const c=model.characteristics??model;
      return combatInteger(c[key]??c[field],field==='save'?{min:2,max:7,save:true}:{min:1})!==null;
    });
    if(valid)return 'manual-model-allocation';
  }
  return 'repair-required';
}

// Read-only audit of raw catalog records (not an assertion of official rules accuracy).
export function auditCatalogCombatProfiles(catalog) {
  const factions={};
  const issues=[];
  const classified=[];
  for(const unit of catalog) {
    const group=factions[unit.faction]??={units:0,weapons:0,unitsWithIssues:0};
    group.units++;
    const before=issues.length;
    const flag=(scope,field,reason,weapon=null)=>{
      const issue={faction:unit.faction,unitId:unit.id,name:unit.name,weapon,scope,field,reason};
      issues.push(issue);
      classified.push({...issue,category:scope==='unit'?reviewedException(unit,field):'repair-required'});
    };
    const sheet=unit.datasheet;
    if(!sheet)flag('unit','datasheet','missing');
    else {
      const c=sheet.characteristics??{};
      const toughness=c.Toughness??c.toughness??c.T;
      const save=c.Save??c.save??c.Sv;
      if(combatInteger(toughness,{min:1})===null)flag('unit','toughness','missing or invalid');
      if(combatInteger(save,{min:2,max:7,save:true})===null)flag('unit','save','missing or invalid');
      if(combatInteger(c.Wounds??c.wounds??c.W,{min:1})===null)flag('unit','wounds','missing or invalid');
      if(!Array.isArray(sheet.weapons)||!sheet.weapons.length)flag('unit','weapons','no catalog weapon profiles; verify whether intentional');
      for(const weapon of sheet.weapons??[]) {
        group.weapons++;
        const p={...weapon,...weapon.characteristics};
        const type=String(p.range??'').trim().toLowerCase()==='melee'||weapon.type==='melee'?'melee':'ranged';
        const w={...p,...weaponAbilityCharacteristics(p.abilities)};
        if(type==='ranged'&&(!/^\d+(?:\.\d+)?\s*(?:["″]|in)?$/i.test(String(p.range??'').trim())||Number.parseFloat(p.range)<=0))flag('weapon','range','missing or unsupported',weapon.name);
        if(p.ap==null||p.ap==='')flag('weapon','ap','missing',weapon.name);
        // Known dummy target is used only to validate weapon fields independently.
        const result=inspectCombatCharacteristics({attacker:{ballisticSkill:c['Ballistic Skill']??c.ballisticSkill,weaponSkill:c['Weapon Skill']??c.weaponSkill},target:{toughness:4,save:3},weapon:w,type});
        for(const issue of result.issues)flag(issue.scope,issue.field,issue.reason,weapon.name);
      }
    }
    if(issues.length>before)group.unitsWithIssues++;
  }
  const categories={};
  for(const issue of classified) {
    const bucket=categories[issue.category]??={findings:0,unitIds:[]};
    bucket.findings++;
    if(!bucket.unitIds.includes(issue.unitId))bucket.unitIds.push(issue.unitId);
  }
  return {factions,issues,categories,classified,
    repairRequired:classified.filter(issue=>issue.category==='repair-required')};

}
