import { hasActiveMurdermind } from './necron-murdermind.js';
import { ARMY_UNIT_CATALOG } from "../data/army-unit-catalog.js";
import { isUserEnteredUnit, withResolvedUnitContent } from "./imported-roster-report.js";
import { getNecronPinnedStatus } from './necron-pinned-status.js';

function normalizeWeaponName(value) {
  return String(value ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function catalogDatasheetFor({ datasheetId = null, name = null, faction = null } = {}) {
  if (datasheetId) {
    const catalogUnit = ARMY_UNIT_CATALOG.find(item => item?.id === datasheetId);
    if (catalogUnit?.datasheet) return catalogUnit.datasheet;
  }
  const unitName = String(name ?? "").trim().toLowerCase();
  if (!unitName) return null;
  const rosterFaction = String(faction ?? "").trim().toLowerCase();
  const catalogUnit = ARMY_UNIT_CATALOG.find(item =>
    String(item?.name ?? "").trim().toLowerCase() === unitName &&
    (!rosterFaction || String(item?.faction ?? "").trim().toLowerCase() === rosterFaction)
  );
  return catalogUnit?.datasheet ?? null;
}

// Old roster snapshots can contain a truthy name-only datasheet with no core
// statistics. Only fill missing characteristics from an exact reviewed catalog
// identity. Never replace a confirmed saved characteristic or loadout.
const characteristicKey = key => String(key).replace(/[^a-z]/gi,'').toLowerCase();
const knownCharacteristic = value => value != null && String(value).trim() !== '' && !/^(unknown|—|-)$/i.test(String(value).trim());
function hasCoreCharacteristics(saved) {
  const keys=new Set(Object.entries(saved?.characteristics??{}).filter(([,value])=>knownCharacteristic(value)).map(([key])=>characteristicKey(key)));
  return ['toughness','save','wounds'].every(key=>keys.has(key));
}
function fillMissingCatalogCharacteristics(saved, catalog) {
  if (!catalog?.characteristics) return saved;
  if (!saved) return catalog;
  const existing = saved.characteristics ?? {};
  const labels = new Map(Object.entries(existing).filter(([,value])=>knownCharacteristic(value)).map(([key])=>[characteristicKey(key),key]));
  if (['toughness','save','wounds'].every(key=>labels.has(key))) return saved;
  const characteristics = {...existing};
  for (const [key,value] of Object.entries(catalog.characteristics)) {
    if (!labels.has(characteristicKey(key)) && knownCharacteristic(value)) {
      for (const oldKey of Object.keys(characteristics)) {
        if (characteristicKey(oldKey)===characteristicKey(key)) delete characteristics[oldKey];
      }
      characteristics[key]=value;
    }
  }
  return {...saved,characteristics};
}
function exactCatalogDatasheetFor(id, faction) {
  if (!id) return null;
  const matches=ARMY_UNIT_CATALOG.filter(item=>item.id===id &&
    (!faction || String(item.faction).trim().toLowerCase()===String(faction).trim().toLowerCase()) &&
    item.datasheet?.characteristics);
  return matches.length===1?matches[0].datasheet:null;
}

export function getBattleRosterUnit(state, unit) {
  const roster = state?.armyRosters?.[unit?.ownerId];
  const rosterUnit = roster?.units?.find(item => item.id === unit?.metadata?.rosterUnitId) ?? null;
  if (!rosterUnit) return null;
  const resolved = withResolvedUnitContent(rosterUnit, roster?.units ?? []);
  if (isUserEnteredUnit(resolved)) return resolved;
  if (resolved.datasheet) {
    // Limit partial-sheet recovery to the two reviewed named-character
    // legacy cases. A missing save on other snapshots is not evidence that
    // a current catalog value is valid for that battle.
    const id=resolved.datasheetId ?? unit?.metadata?.datasheetId;
    if (!['space-marines:roboute-guilliman','space-marines:kaius-konorius'].includes(id) ||
        hasCoreCharacteristics(resolved.datasheet)) return resolved;
    const catalog=exactCatalogDatasheetFor(id,roster?.faction);
    const datasheet=fillMissingCatalogCharacteristics(resolved.datasheet,catalog);
    return datasheet===resolved.datasheet?resolved:{...resolved,datasheet};
  }
  const datasheet = catalogDatasheetFor({
    datasheetId: resolved.datasheetId ?? unit?.metadata?.datasheetId,
    name: resolved.name ?? unit?.name,
    faction: roster?.faction
  });
  return datasheet ? { ...resolved, datasheet } : resolved;
}

function findBattleUnitForRosterId(state, ownerId, rosterUnitId) {
  if (!rosterUnitId) return null;
  return (state?.units ?? []).find((unit) =>
    unit?.ownerId === ownerId &&
    (unit?.metadata?.rosterUnitId === rosterUnitId || unit?.id === rosterUnitId)
  ) ?? null;
}

/**
 * Attached Leaders and their Bodyguard are one unit for normal combat activation.
 * The Bodyguard battle unit is the stable formation root while it remains deployed.
 * If the Bodyguard is destroyed or otherwise absent, a surviving Leader becomes its
 * own combat unit, matching the tabletop split after the Bodyguard is gone.
 */
export function getCombatFormationRoot(state, unit) {
  if (!unit) return null;
  const rosterUnit = getBattleRosterUnit(state, unit);
  const parentId = rosterUnit?.attachedToBodyguardId;
  if (!parentId) return unit;
  const parent = findBattleUnitForRosterId(state, unit.ownerId, parentId);
  return parent?.status === "deployed" ? parent : unit;
}

export function getCombatFormationMembers(state, unit) {
  const root = getCombatFormationRoot(state, unit);
  if (!root) return [];
  const rosterRoot = getBattleRosterUnit(state, root);
  const rosterUnits = state?.armyRosters?.[root.ownerId]?.units ?? [];
  const leaderIds = new Set([
    ...(Array.isArray(rosterRoot?.attachedLeaderIds) ? rosterRoot.attachedLeaderIds : []),
    ...rosterUnits.filter((item) => item?.attachedToBodyguardId === rosterRoot?.id).map((item) => item.id)
  ]);
  const members = [root];
  for (const leaderId of leaderIds) {
    const leader = findBattleUnitForRosterId(state, root.ownerId, leaderId);
    if (leader?.status === "deployed" && leader.id !== root.id) members.push(leader);
  }
  return members;
}

export function getCombatFormationRootId(state, unitOrId) {
  const unit = typeof unitOrId === "string"
    ? (state?.units ?? []).find((item) => item?.id === unitOrId)
    : unitOrId;
  return getCombatFormationRoot(state, unit)?.id ?? (typeof unitOrId === "string" ? unitOrId : null);
}

export function isAttachedCombatMember(state, unit) {
  const root = getCombatFormationRoot(state, unit);
  return Boolean(root && unit && root.id !== unit.id);
}

export function hasSourceInvalidWargear(state, unit) {
  return getBattleRosterUnit(state, unit)?.loadoutValidation?.status === "source-invalid";
}

export function hasInvalidWargear(state, unit) {
  return ["source-invalid", "rules-invalid", "manual-selection-required", "unverified"].includes(getBattleRosterUnit(state, unit)?.loadoutValidation?.status);
}

// Saved battle roster data can fill missing live profiles, including older saves.
// Older in-progress battles can lack the embedded roster snapshot, so fall back to
// the reviewed unit catalog using the battle unit's stable datasheet ID or name.
export function getBattleUnitDatasheet(state, unit) {
  const rosterUnit = getBattleRosterUnit(state, unit);
  if (rosterUnit?.datasheet) return rosterUnit.datasheet;

  return catalogDatasheetFor({
    datasheetId: unit?.metadata?.datasheetId,
    name: unit?.name,
    faction: state?.armyRosters?.[unit?.ownerId]?.faction
  });
}

export function getBattleUnitMovement(state, unit, model = {}) {
  const raw = model.profile?.characteristics?.movement ?? model.characteristics?.movement ?? model.movement ??
    unit.profile?.characteristics?.movement ?? unit.characteristics?.movement ?? unit.movement ??
    getBattleUnitDatasheet(state, unit)?.characteristics?.movement ?? getBattleUnitDatasheet(state, unit)?.characteristics?.Move;
  const match = typeof raw === 'string' ? raw.match(/^\s*(\d+(?:\.\d+)?)\s*(?:["″]|in)?\s*$/i) : null;
  const value = typeof raw === 'number' ? raw : match ? Number(match[1]) : NaN;
  if (!Number.isFinite(value) || value < 0) return null;
  const bonus=hasActiveMurdermind(getBattleRosterUnit(state,unit),state?.armyRosters?.[unit?.ownerId])?3:0;
  return getNecronPinnedStatus(state, unit?.id) ? Math.max(1, value + bonus - 2) : value + bonus;
}

// Missing/unresolved weapon data remains unknown; it never means no ranged weapons.
// A valid explicit loadout is authoritative for candidate eligibility. Unresolved,
// invalid, or unverified loadouts cannot be used to infer Shooting eligibility.
export function hasConfirmedNoRangedWeapons(state, unit) {
  const datasheetWeapons = unit?.profile?.weapons ?? unit?.weapons ?? getBattleUnitDatasheet(state, unit)?.weapons;
  if (!Array.isArray(datasheetWeapons) || datasheetWeapons.length === 0) return false;

  const rosterUnit = getBattleRosterUnit(state, unit);
  if (["source-invalid", "rules-invalid", "manual-selection-required", "unverified"].includes(rosterUnit?.loadoutValidation?.status)) return false;

  const equipped = Array.isArray(rosterUnit?.equippedWeapons) ? rosterUnit.equippedWeapons : null;
  let weapons = datasheetWeapons;
  if (equipped?.length) {
    const selected = new Set(equipped.map(item => normalizeWeaponName(item?.name)).filter(Boolean));
    const matched = datasheetWeapons.filter(weapon => selected.has(normalizeWeaponName(weapon?.name)));
    if (!matched.length) return false;
    weapons = matched;
  }

  return weapons.every(weapon => weapon?.type === 'melee' || String(weapon?.range ?? weapon?.characteristics?.range ?? '').trim().toLowerCase() === 'melee');
}

export function hasConfirmedNoRangedWeaponsForFormation(state, unit) {
  const members = getCombatFormationMembers(state, unit);
  return members.length > 0 && members.every((member) => hasConfirmedNoRangedWeapons(state, member));
}
