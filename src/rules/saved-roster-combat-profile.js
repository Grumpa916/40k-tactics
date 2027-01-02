import { isTesseractVault, ctanPowerName, getSelectedCtanPowers } from './necron-ctan-powers.js';
import { hasActiveMurdermind } from './necron-murdermind.js';
import {ravenerWeaponQuantity,getRavenerModelState} from './ravener-model-state.js';
import { weaponAbilityCharacteristics } from './weapon-ability-characteristics.js';
import { getRecordedCombatRules } from './recorded-combat-rules.js';
import { getUnitUpgradeNames } from './custodes-unit-upgrades.js';
import { getSpaceMarineEnhancementDefinitions } from './space-marines-enhancements.js';
import { getActiveSpaceMarineUnitDoctrines } from './space-marine-doctrines.js';
import { getRosterDetachmentNames } from './roster-detachment-selection.js';
import { getTyranidWargearRuleSet } from '../data/tyranid-wargear-rules.js';
import { NECRON_CTAN_DEFENSES } from '../data/necrons-army-catalog.js';
import { getLiveUnitVitals } from './live-unit-vitals.js';
import { getLiveSelectionQuantity } from './live-casualty-loadout.js';
import {
  getBattleRosterUnit,
  getBattleUnitDatasheet,
  getCombatFormationMembers,
  getCombatFormationRoot
} from "./battle-unit-reference.js";

export function parseCombatCharacteristic(value) {
  if (Number.isFinite(value)) return Number(value);
  const match = String(value ?? "").trim().match(/^(\d+(?:\.\d+)?)\s*(?:[+"″]|in)?$/i);
  return match ? Number(match[1]) : null;
}

function plusOne(value) {
  if(Number.isInteger(value))return value+1;
  const text=String(value??'').trim();
  if(/^\d+$/.test(text))return Number(text)+1;
  const m=text.match(/^D([36])(?:\+(\d+))?$/i);
  return m?'D'+m[1]+'+'+(Number(m[2]??0)+1):value;
}

function applyMementoToProfile(weapon,enabled) {
  if(!enabled||weapon.type!=='melee')return weapon;
  return {...weapon,
    unitUpgrades:['Memento Moritoi'],
    characteristics:{...weapon.characteristics,
      attacks:plusOne(weapon.characteristics.attacks),
      strength:plusOne(weapon.characteristics.strength),
      damage:plusOne(weapon.characteristics.damage)}
  };
}
function applyTrygonPrimeToProfile(weapon,enabled){
  if(!enabled||weapon.type!=='melee')return weapon;
  const c=weapon.characteristics??{};
  return {...weapon,unitUpgrades:['Trygon Prime'],characteristics:{
    ...c,
    strength:plusOne(c.strength),
    ...(Number.isInteger(c.skill)?{skill:Math.max(2,c.skill-1)}:{})
  }};
}
function applyTrygonPrimeToReference(weapon,enabled){
  if(!enabled||String(weapon?.range??'').toLowerCase()!=='melee')return weapon;
  const skill=String(weapon.skill??'').match(/^([2-6])\+$/);
  return {...weapon,
    strength:plusOne(weapon.strength),
    ...(skill?{skill:Math.max(2,Number(skill[1])-1)+'+'}:{})
  };
}
function hasEnhancedSenses(rosterUnit, upgrades) {
 return rosterUnit?.datasheetId==='tyranids:carnifexes'&&upgrades.includes('Enhanced Senses');
}
function enhancedSensesReference(weapon, enabled) {
 if(!enabled||String(weapon?.range??'').toLowerCase()==='melee')return weapon;
 const skill=String(weapon?.skill??'').match(/^([2-6])\+$/);
 return skill?{...weapon,skill:Math.max(2,Number(skill[1])-1)+'+'}:weapon;
}
function normalizeWeaponName(value) {
  return String(value ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function isInvalidLoadout(rosterUnit) {
  return ["source-invalid", "rules-invalid", "unverified"].includes(rosterUnit?.loadoutValidation?.status);
}

function isPendingManualLoadout(rosterUnit) {
  return rosterUnit?.loadoutValidation?.status === "manual-selection-required";
}

function explicitWeaponLoadout(state, unit) {
  const rosterUnit = getBattleRosterUnit(state, unit);
  if (isInvalidLoadout(rosterUnit)) return null;
  const equipped = rosterUnit?.equippedWeapons;
  if (!Array.isArray(equipped) || !equipped.length) return null;
  const loadout = new Map();
  for (const item of equipped) {
    const key = normalizeWeaponName(item?.name);
    if (!key) continue;
    const quantity = Number.isInteger(item?.quantity) && item.quantity > 0 ? item.quantity : 1;
    const current = loadout.get(key);
    loadout.set(key, { ...item, quantity: (current?.quantity ?? 0) + quantity });
  }
  return loadout.size ? loadout : null;
}

function reviewedFixedWeaponLoadout(rosterUnit, unit) {
  const ruleSet = getTyranidWargearRuleSet(rosterUnit?.datasheetId);
  const loadout = new Map();
  if (!ruleSet) return loadout;
  const modelCount = Number.isInteger(rosterUnit?.modelCount) && rosterUnit.modelCount > 0
    ? rosterUnit.modelCount
    : Number.isInteger(unit?.modelCount) && unit.modelCount > 0 ? unit.modelCount : 1;
  for (const item of ruleSet.fixed ?? []) {
    const quantity = (item.count ?? 0) + (item.perModel ?? 0) * modelCount;
    if (!Number.isInteger(quantity) || quantity <= 0) continue;
    for (const profileName of item.profiles ?? [item.name]) {
      const key = normalizeWeaponName(profileName);
      if (!key) continue;
      loadout.set(key, {
        name: profileName,
        quantity,
        selectionName: item.name,
        sourceName: 'Reviewed fixed wargear'
      });
    }
  }
  return loadout;
}

// These single-model shards have fixed equipment. A saved equipment name
// identifies the physical weapon, while the datasheet names its strike/sweep
// profiles separately. Resolve all reviewed profiles even in older rosters.
function hasFixedCtanModes(rosterUnit) {
  return ['necrons:ctan-shard-of-the-nightbringer',
    'necrons:ctan-shard-of-the-void-dragon'].includes(rosterUnit?.datasheetId);
}

function scaleAttackCount(attacks, quantity) {
  if (!Number.isInteger(quantity)) return attacks;
  if (quantity === 0) return 0;
  if (quantity === 1) return attacks;
  if (Number.isInteger(attacks) && attacks >= 0) return attacks * quantity;
  const text = String(attacks ?? "").trim();
  if (/^\d+$/.test(text)) return Number(text) * quantity;
  const dice = text.match(/^(\d*)D([36])(?:\+(\d+))?$/i);
  if (!dice) return attacks;
  const count = Number(dice[1] || 1) * quantity;
  const modifier = Number(dice[3] || 0) * quantity;
  return `${count}D${dice[2]}${modifier ? `+${modifier}` : ""}`;
}

function profileIsSelection(profileName, selection) {
  return (selection?.profiles ?? [selection?.name]).some((name) => normalizeWeaponName(name) === normalizeWeaponName(profileName));
}

function reviewedQuantityContext(rosterUnit, profileName, loadoutEntry) {
  const explicitPerModel = Number(loadoutEntry?.casualtyPerModel);
  if (Number.isInteger(explicitPerModel) && explicitPerModel > 0) {
    return { exactPerModel: true, perModel: explicitPerModel, kind: 'explicit-per-model' };
  }

  const inferredGenericPerModel = () => {
    const quantity = Number(loadoutEntry?.quantity);
    const modelCount = Number(rosterUnit?.modelCount);
    return Number.isInteger(quantity) && quantity > 0 && Number.isInteger(modelCount) &&
      modelCount > 0 && quantity === modelCount
      ? { exactPerModel: true, perModel: 1, kind: 'quantity-matches-model-count' }
      : null;
  };

  const ruleSet = getTyranidWargearRuleSet(rosterUnit?.datasheetId);
  if (!ruleSet) return inferredGenericPerModel();
  const selectionName = loadoutEntry?.selectionName ?? loadoutEntry?.name ?? profileName;
  const selectionKey = normalizeWeaponName(selectionName);

  const fixed = (ruleSet.fixed ?? []).find((item) =>
    normalizeWeaponName(item.name) === selectionKey || profileIsSelection(profileName, item)
  );
  if (fixed?.perModel) return { exactPerModel: true, perModel: fixed.perModel, kind: 'fixed-per-model' };

  const optional = (ruleSet.optional ?? []).find((item) =>
    normalizeWeaponName(item.name) === selectionKey || profileIsSelection(profileName, item)
  );
  if (optional?.perModel) {
    return {
      exactPerModel: optional.allOrNone === true,
      perModel: optional.perModel,
      kind: optional.allOrNone ? 'all-or-none-per-model' : 'optional-per-model'
    };
  }

  const slot = (ruleSet.slots ?? []).find((candidate) =>
    (candidate.choices ?? []).some((choice) =>
      normalizeWeaponName(choice.name) === selectionKey || profileIsSelection(profileName, choice)
    )
  );
  if (!slot?.perModel) return inferredGenericPerModel();

  const equippedSelections = new Set((rosterUnit?.equippedWeapons ?? [])
    .map((item) => item?.selectionName ?? item?.name)
    .filter(Boolean)
    .map(normalizeWeaponName)
    .filter((name) => (slot.choices ?? []).some((choice) => normalizeWeaponName(choice.name) === name)));
  const homogeneous = equippedSelections.size === 1;
  return {
    exactPerModel: homogeneous,
    perModel: slot.perModel,
    kind: homogeneous ? 'homogeneous-slot' : 'mixed-slot'
  };
}

function inferReviewedLegacyQuantity(rosterUnit, profileName, startingModels) {
  if (!rosterUnit || !Number.isInteger(startingModels) || startingModels < 1) return null;
  const ruleSet = getTyranidWargearRuleSet(rosterUnit.datasheetId);
  const fixed = (ruleSet?.fixed ?? []).find((item) => profileIsSelection(profileName, item));
  if (!fixed?.perModel) return null;
  return fixed.perModel * startingModels;
}

function resolveEquippedQuantity(state, unit, profileName, loadoutEntry) {
  const ravener=ravenerWeaponQuantity(state,unit,profileName);
  if(ravener)return ravener;
  const rosterUnit = getBattleRosterUnit(state, unit);
  const vitals = getLiveUnitVitals(state, unit);
  const startingModels = Number.isInteger(vitals.startingModels) ? vitals.startingModels : null;
  const currentModels = Number.isInteger(vitals.models) ? vitals.models : null;
  const explicit = loadoutEntry?.quantity ?? null;
  const inferred = explicit == null ? inferReviewedLegacyQuantity(rosterUnit, profileName, startingModels) : null;
  const startingQuantity = explicit ?? inferred ?? 1;
  const context = reviewedQuantityContext(rosterUnit, profileName, loadoutEntry);
  const selectionName = loadoutEntry?.selectionName ?? loadoutEntry?.name ?? profileName;
  const trackedQuantity = (context?.perModel || unit?.liveWargear?.source === 'emergency-disembark-confirmed') ? getLiveSelectionQuantity(state, unit, selectionName) : null;

  if (currentModels === 0) {
    return { startingQuantity, activeQuantity: 0, quantityBasis: context?.kind ?? (explicit != null ? 'explicit' : inferred != null ? 'reviewed-fixed' : 'unit-profile'), quantityUncertain: false };
  }
  if (Number.isInteger(trackedQuantity) && trackedQuantity >= 0) {
    return {
      startingQuantity,
      activeQuantity: trackedQuantity,
      quantityBasis: `tracked-${context?.kind ?? 'per-model'}`,
      quantityUncertain: false
    };
  }
  if (currentModels == null || startingModels == null || currentModels >= startingModels || !context?.perModel) {
    return { startingQuantity, activeQuantity: startingQuantity, quantityBasis: context?.kind ?? (explicit != null ? 'explicit' : inferred != null ? 'reviewed-fixed' : 'unit-profile'), quantityUncertain: false };
  }
  if (context.exactPerModel) {
    return {
      startingQuantity,
      activeQuantity: Math.min(startingQuantity, currentModels * context.perModel),
      quantityBasis: context.kind,
      quantityUncertain: false
    };
  }
  return {
    startingQuantity,
    activeQuantity: startingQuantity,
    quantityBasis: context.kind,
    quantityUncertain: true
  };
}

function withSelectedCtanPowers(state,unit,loadout) {
  if(!isTesseractVault(state,unit))return loadout;
  const result=new Map(loadout??[]);
  for(const [key,entry] of result)if(ctanPowerName(entry))result.delete(key);
  for(const name of getSelectedCtanPowers(state,unit))result.set(normalizeWeaponName(name),{name,quantity:1});
  return result;
}

// Army reference keeps confirmed equipment even when a weapon cannot activate.
// Unknown casualty identities stay unknown rather than becoming a starting count.
export function getEquippedWeaponReferences(state, unit, profiles = getBattleUnitDatasheet(state, unit)?.weapons) {
  const rosterUnit = getBattleRosterUnit(state, unit);
  if (isInvalidLoadout(rosterUnit) || isPendingManualLoadout(rosterUnit) || !Array.isArray(profiles)) return [];
  const upgrades=getUnitUpgradeNames(rosterUnit);
  const memento=upgrades.includes('Memento Moritoi');
  const trygonPrime=upgrades.includes('Trygon Prime');
  const ruleSet = getTyranidWargearRuleSet(rosterUnit?.datasheetId);
  const necronRules = String(rosterUnit?.datasheetId??'').startsWith('necrons:') && ruleSet;
  const loadout = withSelectedCtanPowers(state,unit,hasFixedCtanModes(rosterUnit) ? reviewedFixedWeaponLoadout(rosterUnit, unit) : explicitWeaponLoadout(state, unit) ??
    (ruleSet?.coverageSource === 'local-datasheet-default-weapons' || necronRules
      ? reviewedFixedWeaponLoadout(rosterUnit, unit) : null));
  const raveners=getRavenerModelState(state,unit);
  if ((!loadout || !loadout.size) && !raveners) return [];
  return profiles.flatMap(weapon => {
    const selection = loadout?.get(normalizeWeaponName(weapon?.name));
    if (!selection && !ravenerWeaponQuantity(state,unit,weapon?.name)) return [];
    const quantity = resolveEquippedQuantity(state, unit, weapon.name, selection);
    const upgradedWeapon=memento && String(weapon?.range??'').toLowerCase()==='melee'
      ? {...weapon,attacks:plusOne(weapon.attacks),strength:plusOne(weapon.strength),
        damage:plusOne(weapon.damage)} : weapon;
    return [{
      weapon:enhancedSensesReference(applyTrygonPrimeToReference(upgradedWeapon,trygonPrime),hasEnhancedSenses(rosterUnit,upgrades)),
      equippedQuantity: quantity.startingQuantity,
      activeQuantity: quantity.quantityUncertain ? null : quantity.activeQuantity,
      quantityUncertain: quantity.quantityUncertain
    }];
  });
}

export function getDatasheetWeaponOptions(state, unit, { type = null, firingDeckSingleModel = false } = {}) {
  const rosterUnit = getBattleRosterUnit(state, unit);
  if (isInvalidLoadout(rosterUnit)) return [];
  const viciousInsight = rosterUnit?.datasheetId === 'tyranids:genestealers' &&
    getRecordedCombatRules(state, unit).effects.includes('tyranid-vicious-insight');
  // A datasheet lists every alternative; none is equipped until recorded.
  if (rosterUnit?.datasheetId === 'space-marines:deathwatch-terminator-squad' &&
      !rosterUnit?.equippedWeapons?.length) return [];

  const weapons = getBattleUnitDatasheet(state, unit)?.weapons;
  if (!Array.isArray(weapons)) return [];
  const upgrades=getUnitUpgradeNames(rosterUnit);
  const memento=!firingDeckSingleModel&&upgrades.includes('Memento Moritoi');
  const trygonPrime=!firingDeckSingleModel&&upgrades.includes('Trygon Prime');
  const marineDevastator=!firingDeckSingleModel&&getActiveSpaceMarineUnitDoctrines(state,unit).includes('devastator');
  const reviewedRule = getTyranidWargearRuleSet(rosterUnit?.datasheetId);
  const derivedFixedOnly = reviewedRule?.coverageSource === 'local-datasheet-default-weapons';
  if (String(rosterUnit?.datasheetId??'').startsWith('necrons:') && !reviewedRule &&
      !rosterUnit?.equippedWeapons?.length) return [];
  // Older Necron rosters may have no recorded choices. Only expose fixed
  // equipment until the player saves a selection, never every alternative.
  const necronRules = String(rosterUnit?.datasheetId??'').startsWith('necrons:') && reviewedRule;
  const loadout = withSelectedCtanPowers(state,unit,hasFixedCtanModes(rosterUnit) || isPendingManualLoadout(rosterUnit)
    ? reviewedFixedWeaponLoadout(rosterUnit, unit)
    : explicitWeaponLoadout(state, unit) ??
      (derivedFixedOnly || necronRules ? reviewedFixedWeaponLoadout(rosterUnit, unit) : null));

  return weapons.flatMap((weapon, index) => {
    const loadoutEntry = loadout?.get(normalizeWeaponName(weapon?.name)) ?? null;
    if (loadout && !loadoutEntry && !ravenerWeaponQuantity(state,unit,weapon?.name)) return [];

    const rawRange = weapon?.range ?? weapon?.characteristics?.range;
    const isMelee = String(rawRange ?? "").trim().toLowerCase() === "melee";
    const weaponType = isMelee ? "melee" : "ranged";
    if (type && weaponType !== type) return [];

    const range = isMelee ? null : parseCombatCharacteristic(rawRange);
    if (!isMelee && range == null) return [];

    const baseSkill = parseCombatCharacteristic(weapon?.skill ?? weapon?.characteristics?.skill);
    const skill = !isMelee&&hasEnhancedSenses(rosterUnit,upgrades)&&baseSkill!=null ? Math.max(2,baseSkill-1) : baseSkill;
    const name = weapon?.name ?? `${weaponType === "melee" ? "Melee" : "Ranged"} weapon ${index + 1}`;
    const quantity = resolveEquippedQuantity(state, unit, name, loadoutEntry);
    if (quantity.activeQuantity === 0) return [];
    const attacks = weapon?.attacks ?? weapon?.characteristics?.attacks;
    return [applyTrygonPrimeToProfile(applyMementoToProfile({
      id: `datasheet:${unit.id}:${index}`,
      name,
      type: weaponType,
      equippedQuantity: quantity.startingQuantity,
      activeQuantity: quantity.activeQuantity,
      quantityBasis: quantity.quantityBasis,
      quantityUncertain: quantity.quantityUncertain,
      ...(firingDeckSingleModel ? {firingDeckSelectionKey:normalizeWeaponName(loadoutEntry?.selectionName??loadoutEntry?.name??name)} : {}),
      // Keep the exact supplied keyword text for the live weapon-effects panel.
      // Combat modifiers continue to use the separately parsed characteristics.
      abilities: weapon?.abilities ?? weapon?.characteristics?.abilities ?? '',
      characteristics: {
        ...(range == null ? {} : { range }),
        ...(firingDeckSingleModel ? {attacks:scaleAttackCount(attacks,1)} : !quantity.quantityUncertain ? { attacks: scaleAttackCount(attacks, quantity.activeQuantity) } : {}),
        strength: weapon?.strength ?? weapon?.characteristics?.strength,
        ap: weapon?.ap ?? weapon?.characteristics?.ap ?? 0,
        damage: weapon?.damage ?? weapon?.characteristics?.damage,
        ...(skill == null ? {} : { skill }),
        ...weaponAbilityCharacteristics(weapon?.abilities ?? weapon?.characteristics?.abilities),
        ...(viciousInsight ? {devastatingWounds:true} : {}),
        ...(!isMelee&&marineDevastator?{assault:true}:{})
      }
    },memento),trygonPrime)];
  });
}

export function getCombatFormationWeaponOptions(state, unit, { type = null } = {}) {
  const root = getCombatFormationRoot(state, unit);
  if (!root) return [];
  const members = getCombatFormationMembers(state, root);
  const combined = members.length > 1;
  return members.flatMap((member) => getDatasheetWeaponOptions(state, member, { type }).map((weapon) => {
    const profileName = weapon.name;
    const sourceUnitName = member.name ?? member.id;
    const displayName = combined ? `${sourceUnitName} · ${profileName}` : profileName;
    return {
      ...weapon,
      name: displayName,
      profileName,
      formationUnitId: root.id,
      sourceUnitId: member.id,
      sourceUnitName,
      displayName
    };
  }));
}

function firstCombatValue(unit, datasheet, liveKey, datasheetKeys) {
  // Blank/unknown live values are not a confirmed characteristic and must
  // not mask the saved datasheet value used by the attack calculator.
  for (const live of [unit?.characteristics?.[liveKey],unit?.profile?.characteristics?.[liveKey]]) {
    if (parseCombatCharacteristic(live) != null) return live;
  }
  for (const key of datasheetKeys) {
    const value = datasheet?.characteristics?.[key];
    if (parseCombatCharacteristic(value) != null) return value;
  }
  return null;
}

// Reviewed October v1.3 single-model Tyranid damage brackets. Use the saved
// sheet's own matching ability, not the newest catalog's rule for an old save.
// Explicit structured live/profile brackets remain authoritative.
const TYRANID_DAMAGE_BRACKETS = Object.freeze({
  'tyranids:exocrine':5,
  'tyranids:tyrannofex':5,
  'tyranids:norn-emissary':5,
  'tyranids:norn-assimilator':5,
  'tyranids:harridan':10,
  'tyranids:hierophant':10
});
function reviewedTyranidWoundBrackets(unit, datasheet, datasheetId, vitals) {
  if (unit?.characteristics?.woundBrackets != null || unit?.profile?.characteristics?.woundBrackets != null)
    return {};
  const max = TYRANID_DAMAGE_BRACKETS[datasheetId];
  if (!max || vitals.startingModels !== 1) return {};
  const expectedName = 'damaged: 1-' + max + ' wounds remaining';
  const ability = datasheet?.abilities?.find(a =>
    String(a?.name ?? '').toLowerCase().replace(/–/g, '-') === expectedName &&
    /subtract 1 from the Hit roll/i.test(a?.description ?? ''));
  return ability ? { woundBrackets:[{maxWoundsRemaining:max,hitRollModifier:-1}] } : {};
}

export function getProbabilisticUnitProfile(state, unit, {incomingAttackerId=null,shootingAttackerId=incomingAttackerId}={}) {
  if (!unit) return null;
  const datasheet = getBattleUnitDatasheet(state, unit);
  const toughness = parseCombatCharacteristic(firstCombatValue(unit, datasheet, "toughness", ["Toughness", "toughness"]));
  const save = parseCombatCharacteristic(firstCombatValue(unit, datasheet, "save", ["Save", "save"]));
  const rosterUnit=getBattleRosterUnit(state,unit);
  const murdermind=hasActiveMurdermind(rosterUnit,state?.armyRosters?.[unit?.ownerId]);
  const ctanDefense=NECRON_CTAN_DEFENSES[rosterUnit?.datasheetId??unit?.metadata?.datasheetId]??null;
  const invulnerableSave = parseCombatCharacteristic(firstCombatValue(unit, datasheet, "invulnerableSave", ["Invulnerable save", "Invulnerable Save", "invulnerableSave"])) ??
    parseCombatCharacteristic(ctanDefense?.['Invulnerable Save']);
  const ballisticSkill = parseCombatCharacteristic(firstCombatValue(unit, datasheet, "ballisticSkill", ["Ballistic Skill", "ballisticSkill"]));
  const weaponSkill = parseCombatCharacteristic(firstCombatValue(unit, datasheet, "weaponSkill", ["Weapon Skill", "weaponSkill"]));
  const upgrades=getUnitUpgradeNames(rosterUnit);
  const marineEnhancements=getSpaceMarineEnhancementDefinitions(rosterUnit);
  const redoubtableMachineSpirit=marineEnhancements.some(def=>
    def.name==='Redoubtable Machine Spirit'&&def.detachment==='Ironstorm Spearhead');
  const chosenDetachments=new Set(getRosterDetachmentNames(state?.armyRosters?.[unit?.ownerId]));
  const datasheetId=String(rosterUnit?.datasheetId??'').toLowerCase();
  const warriorId=/^tyranids:(?:tyranid-warriors-with-(?:ranged|melee)-bio-weapons|tyranid-prime-with-lash-whip|winged-tyranid-prime)$/.test(datasheetId);
  const warriorInvulnerability=chosenDetachments.has('Warrior Bioform Onslaught') && warriorId;
  const augury=upgrades.includes('Augury Uplink');
  const basicPrevention = parseCombatCharacteristic(firstCombatValue(unit, datasheet, "damagePrevention", ["Feel No Pain", "damagePrevention"])) ??
    parseCombatCharacteristic(ctanDefense?.['Feel No Pain']);
  const damageReduction=parseCombatCharacteristic(firstCombatValue(unit,datasheet,'damageReduction',['damageReduction'])) ??
    ctanDefense?.damageReduction ?? null;
  const auguryPrevention=augury?Math.min(basicPrevention??7,5):basicPrevention;
  // Adaptive Biology's 5+ protection is always active. Its conditional 4+
  // improvement requires a recorded start-of-turn check, not inferred wounds.
  const damagePrevention=upgrades.includes('Adaptive Biology')?
    Math.min(auguryPrevention??7,5):auguryPrevention;
  const upgradedInvulnerableSave=upgrades.includes('Synaptoprescience')
    ?Math.min(invulnerableSave??7,4)
    :(warriorInvulnerability||redoubtableMachineSpirit)
      ?Math.min(invulnerableSave??7,5):invulnerableSave;
  const vitals = getLiveUnitVitals(state, unit);
  const formation=getCombatFormationMembers(state,unit);
  const counts=formation.map(m=>getLiveUnitVitals(state,m).models);
  const formationCount=counts.length&&counts.every(n=>Number.isSafeInteger(n)&&n>=0)?counts.reduce((a,b)=>a+b,0):null;
  // Stealth only grants a formation Cover if every surviving member has
  // a sourced Stealth ability or explicit live marker. Never infer
  // conditional nearby auras / distances from the map.
  const survivingMembers=formation.filter(member=>member.status!=='destroyed' && member.wounds!==0);
  const hasStealth=survivingMembers.length>0 && survivingMembers.every(member=>
    member.characteristics?.stealth===true || member.profile?.characteristics?.stealth===true ||
    (getBattleUnitDatasheet(state,member)?.abilities??[]).some(a=>String(a?.name??'').trim().toLowerCase()==='stealth'));
  // Capture the first recorded pre-attack count for each target in this
  // activation. Never substitute the current count after its own casualties.
  const root=getCombatFormationRoot(state,unit);
  // Cover is a shooter/target-specific forecast assumption or override.
  // The UI's immutable view is not the persisted battle state.
  const cover = state.phase==='shooting' && shootingAttackerId
    ? (state.shootingCoverOverrides?.get?.(JSON.stringify([shootingAttackerId,root?.id??unit.id])) ?? state.shootingCoverDefault) : undefined;
  const cleaveSelectionCounts={};
  if(state.phase==='fight')for(const e of state.history??[]){
    const p=e.payload??{};
    if(e.type==='combat.attack_resolved'&&p.phase==='fight'&&p.turn===state.turn&&p.round===state.battle?.round&&
       p.attackerId===root?.id&&typeof p.targetId==='string'&&Object.hasOwn(p,'targetSelectionModels')&&
       !Object.hasOwn(cleaveSelectionCounts,p.targetId)) {
      Object.defineProperty(cleaveSelectionCounts,p.targetId,{value:p.targetSelectionModels,enumerable:true});
    }
  }
  const keywords = [...new Set([
    ...(Array.isArray(unit?.keywords) ? unit.keywords : []),
    ...(Array.isArray(unit?.profile?.keywords) ? unit.profile.keywords : []),
    ...(Array.isArray(datasheet?.keywords) ? datasheet.keywords : []),
    ...(upgrades.includes('Trygon Prime') ? ['Synapse'] : []),
    ...(murdermind?['Destroyer Cult']:[]),
    ...(chosenDetachments.has('Subterranean Assault') && rosterUnit?.subterraneanCharacter===true
      && datasheetId==='tyranids:trygon'?['Character']:[]),
    ...(chosenDetachments.has('Ambush Predators') && [
      'tyranids:lictor','tyranids:neurolictor','tyranids:deathleaper'
    ].includes(datasheetId)?['Deep Strike']:[]),
    ...(chosenDetachments.has('Warrior Bioform Onslaught') && datasheetId.startsWith('tyranids:tyranid-warriors-with-')
      ?['Battleline','Tyranid Warriors']:[])
  ].map((keyword) => String(keyword).trim()).filter(Boolean))];

  const recordedRules=getRecordedCombatRules(state, unit,{incomingAttackerId});
  const shrouded=recordedRules.effects.includes('shroud-of-the-hidden-blade');
  return {
    ...unit,
    combatRules: recordedRules,
    wounds: vitals.wounds,
    modelCount: vitals.models,
    ...(formation.length>1?{cleaveFormationModelCount:formationCount}:{}),
    cleaveSelectionCounts,
    startingModelCount: vitals.startingModels,
    keywords,
    characteristics: {
      ...(unit?.profile?.characteristics ?? {}),
      ...(unit?.characteristics ?? {}),
      ...(typeof cover==='boolean'?{cover:cover||hasStealth}:hasStealth?{cover:true}:{}),
      ...(shrouded?{stealth:true,loneOperative:true}:formation.length>1?{stealth:hasStealth}:hasStealth?{stealth:true}:{}),
      ...(shrouded?{cover:true}:{}),
      ...reviewedTyranidWoundBrackets(unit,datasheet,datasheetId,vitals),
      ...(toughness == null ? {} : { toughness }),
      ...(save == null ? {} : { save }),
      ...(damagePrevention == null ? {} : { damagePrevention }),
      ...(damageReduction == null ? {} : { damageReduction }),
      ...(upgradedInvulnerableSave == null ? {} : { invulnerableSave:upgradedInvulnerableSave }),
      ...(ballisticSkill == null ? {} : { ballisticSkill }),
      ...(weaponSkill == null ? {} : { weaponSkill })
    }
  };
}
