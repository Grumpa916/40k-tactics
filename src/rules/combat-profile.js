import { inspectCombatCharacteristics, describeCombatIssues } from "./combat-characteristic-validation.js";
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

  return Object.freeze({
    weaponType: weapon.type,
    weaponName: weapon.profileName ?? weapon.name ?? null,
    lance: weaponCharacteristics.lance === true,
    psychic: weaponCharacteristics.psychic === true,
    conditionalAbilities: weaponCharacteristics.conditionalAbilities ?? [],
    torrent: weaponCharacteristics.torrent === true,
    attacks: values.attacks,
    hitTarget,
    hitTargetKey,
    hitModifier: characteristics.hitModifier ?? 0,
    hitReroll: strongestReroll(weaponCharacteristics.hitReroll, attackerCharacteristics.hitReroll),
    range: Number.isFinite(weaponCharacteristics.range) ? weaponCharacteristics.range : null,
    strength: values.strength,
    toughness: values.toughness,
    woundModifier: characteristics.woundModifier ?? 0,
    woundReroll: strongestReroll(weaponCharacteristics.woundReroll, attackerCharacteristics.woundReroll),
    save: values.save,
    invulnerableSave: values.invulnerableSave,
    cover: weaponCharacteristics.ignoresCover ? false : characteristics.cover ?? false,
    saveReroll: characteristics.saveReroll ?? "none",
    saveRerollCount: characteristics.saveRerollCount ?? null,
    ap: values.ap,
    damage: values.damage,
    damageReduction: targetCharacteristics.damageReduction ?? 0,
    damagePrevention: targetCharacteristics.damagePrevention ?? 0,
    sustainedHits: characteristics.sustainedHits ?? 0,
    lethalHits: characteristics.lethalHits ?? false,
    devastatingWounds: characteristics.devastatingWounds ?? false,
    twinLinked: characteristics.twinLinked ?? false,
    blast: characteristics.blast ?? 0,
    rapidFire: characteristics.rapidFire ?? 0,
    melta: characteristics.melta ?? 0,
    anti: Array.isArray(characteristics.anti) ? characteristics.anti : [],
    precision: characteristics.precision ?? false,
    extraAttacks: characteristics.extraAttacks ?? false
  });
}
