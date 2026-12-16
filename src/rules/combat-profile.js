import { inspectCombatCharacteristics, describeCombatIssues, combatInteger } from "./combat-characteristic-validation.js";
import { strongestReroll } from "./attack-roll-probabilities.js";

export function buildAttackProfile({ attacker, target, weapon } = {}) {
  if (!attacker || !(attacker.characteristics ?? attacker.profile?.characteristics)) throw new TypeError("An attacker unit profile is required.");
  if (!target || !(target.characteristics ?? target.profile?.characteristics)) throw new TypeError("A target unit profile is required.");
  if (!weapon || !weapon.characteristics) throw new TypeError("A weapon profile is required.");

  const attackerCharacteristics = attacker.characteristics ?? attacker.profile.characteristics;
  const targetCharacteristics = target.characteristics ?? target.profile.characteristics;
  const weaponCharacteristics = weapon.characteristics;

  const hitTargetKey = weapon.type === "melee" ? "weaponSkill" : "ballisticSkill";
  const {issues,values}=inspectCombatCharacteristics({
    attacker:attackerCharacteristics,target:targetCharacteristics,weapon:weaponCharacteristics,type:weapon.type
  });
  if (issues.length) throw new Error("Attack profile: "+describeCombatIssues(issues));
  const characteristics = {...targetCharacteristics,...weaponCharacteristics};
  const hitTarget=values.hitTarget;
  const optionalInteger=(value,field,{min=-99,max=99,save=false}={})=>{
    if(value==null||value==='')return 0;
    const parsed=combatInteger(value,{min,max,save});
    if(parsed===null)throw new RangeError('Invalid combat modifier: '+field);
    return parsed;
  };

  // The attack count has already been scaled by the live weapon adapter.
  // Only per-weapon additive attack bonuses need the number of weapons in
  // this specific pool, not the original equipped or full formation count.
  // Firing Deck is one borrowed weapon per selected option.
  const selectedQuantity=weapon.firingDeck?1:(weapon.weaponModeQuantity??weapon.activeQuantity??1);
  const weaponCount=!weapon.quantityUncertain&&Number.isInteger(selectedQuantity)&&selectedQuantity>0
    ?selectedQuantity:1;

  return Object.freeze({
    weaponCount,
    weaponType: weapon.type,
    weaponName: weapon.profileName ?? weapon.name ?? null,
    lance: weaponCharacteristics.lance === true,
    psychic: weaponCharacteristics.psychic === true,
    conditionalAbilities: weaponCharacteristics.conditionalAbilities ?? [],
    torrent: weaponCharacteristics.torrent === true,
    attacks: values.attacks,
    hitTarget,
    hitTargetKey,
    hitModifier: optionalInteger(characteristics.hitModifier,'Hit modifier'),
    hitReroll: strongestReroll(weaponCharacteristics.hitReroll, attackerCharacteristics.hitReroll),
    range: Number.isFinite(weaponCharacteristics.range) ? weaponCharacteristics.range : null,
    strength: values.strength,
    toughness: values.toughness,
    woundModifier: optionalInteger(characteristics.woundModifier,'Wound modifier'),
    woundReroll: strongestReroll(weaponCharacteristics.woundReroll, attackerCharacteristics.woundReroll),
    save: values.save,
    invulnerableSave: values.invulnerableSave,
    // December 2026 Core v1.7: Ignores Cover has no effect on a unit
    // with Stealth. Stealth itself confers Benefit of Cover.
    cover: weapon.type==='ranged' &&
      (characteristics.cover===true || targetCharacteristics.stealth===true) &&
      (weaponCharacteristics.ignoresCover!==true || targetCharacteristics.stealth===true),
    saveModifier: optionalInteger(targetCharacteristics.saveModifier??weaponCharacteristics.saveModifier,'Save modifier'),
    saveReroll: characteristics.saveReroll ?? "none",
    saveRerollCount: characteristics.saveRerollCount ?? null,
    ap: values.ap,
    damage: values.damage,
    damageReduction: optionalInteger(targetCharacteristics.damageReduction,'Damage reduction',{min:0}),
    damagePrevention: optionalInteger(targetCharacteristics.damagePrevention,'Feel No Pain',{min:0,max:7,save:true}),
    sustainedHits: characteristics.sustainedHits ?? 0,
    lethalHits: characteristics.lethalHits ?? false,
    devastatingWounds: characteristics.devastatingWounds ?? false,
    twinLinked: characteristics.twinLinked ?? false,
    blast: characteristics.blast ?? 0,
    cleave: weaponCharacteristics.cleave ?? 0,
    // A single-weapon/target estimate assumes its entire pool is directed
    // there unless the caller explicitly marks split or unconfirmed targeting.
    cleaveSingleTarget: weapon.cleaveSingleTarget === undefined ? true : weapon.cleaveSingleTarget === true,
    cleaveWeaponCount: weapon.quantityUncertain ? null : (weapon.weaponModeQuantity ?? weapon.activeQuantity ?? 1),
    cleaveSelectionModelCount: Object.hasOwn(target,'cleaveSelectionModelCount') ? target.cleaveSelectionModelCount :
      Object.hasOwn(attacker.cleaveSelectionCounts??{},target.id) ? attacker.cleaveSelectionCounts[target.id] :
      Object.hasOwn(target,'cleaveFormationModelCount') ? target.cleaveFormationModelCount : target.modelCount,
    rapidFire: characteristics.rapidFire ?? 0,
    melta: characteristics.melta ?? 0,
    anti: Array.isArray(characteristics.anti) ? characteristics.anti : [],
    precision: characteristics.precision ?? false,
    extraAttacks: characteristics.extraAttacks ?? false
  });
}
