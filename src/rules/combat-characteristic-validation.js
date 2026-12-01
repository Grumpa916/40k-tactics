// Pure, shared validation for catalog, saved roster and combat calculations.
// Normalize representation only: never invent a characteristic.
export function combatInteger(value, {min=0,max=Number.MAX_SAFE_INTEGER,save=false}={}) {
  const raw=typeof value==='string'?value.trim():value;
  const parsed=typeof raw==='number'?raw:typeof raw==='string' &&
    (save?/^\d+\+?$/:/^-?\d+$/).test(raw)?Number(raw.replace(/\+$/,'')):NaN;
  return Number.isSafeInteger(parsed)&&parsed>=min&&parsed<=max?parsed:null;
}
// A standalone AP dash denotes no armour penetration; do not apply this to other fields.
function combatArmourPenetration(value) {
  if(typeof value==='string' && /^[-–—]$/.test(value.trim()))return 0;
  return combatInteger(value,{max:0,min:-99});
}
export function combatDiceValue(value,{damage=false}={}) {
  const fixed=combatInteger(value,{min:damage?1:0});
  if(fixed!==null)return fixed;
  const raw=typeof value==='string'?value.trim().toUpperCase().replace(/\s+/g,''):'';
  return (damage?/^D[36](?:\+\d+)?$/:/^(?:[1-9]\d*)?D[36](?:\+\d+)?$/).test(raw)?raw:null;
}
export function inspectCombatCharacteristics({attacker={},target={},weapon={},type}={}) {
  const skillKey=type==='melee'?'weaponSkill':'ballisticSkill';
  const issues=[];
  const check=(scope,field,raw,parsed)=>{
    if(parsed===null)issues.push({scope,field,reason:raw==null||raw===''?'missing':'invalid or unsupported',value:raw??null});
    return parsed;
  };
  const explicitSkill=weapon.skill;
  const skillRaw=explicitSkill??attacker[skillKey];
  const hitTarget=weapon.torrent===true?null:check('weapon',skillKey,skillRaw,combatInteger(skillRaw,{min:2,max:6,save:true}));
  return {issues,values:{
    hitTarget,
    attacks:check('weapon','attacks',weapon.attacks,combatDiceValue(weapon.attacks)),
    strength:check('weapon','strength',weapon.strength,combatInteger(weapon.strength,{min:1})),
    damage:check('weapon','damage',weapon.damage,combatDiceValue(weapon.damage,{damage:true})),
    ap:check('weapon','ap',weapon.ap??0,combatArmourPenetration(weapon.ap??0)),
    toughness:check('target','toughness',target.toughness,combatInteger(target.toughness,{min:1})),
    save:check('target','save',target.save,combatInteger(target.save,{min:2,max:7,save:true})),
    invulnerableSave:target.invulnerableSave==null||target.invulnerableSave===''?null:check('target','invulnerableSave',target.invulnerableSave,combatInteger(target.invulnerableSave,{min:2,max:7,save:true}))
  }};
}
export function describeCombatIssues(issues) {
  return issues.map(issue=>issue.scope+' '+issue.field+' ('+issue.reason+')').join('; ');
}
