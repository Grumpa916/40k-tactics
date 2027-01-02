import { MURDERMIND, isMurdermind, validateNecronEnhancements } from '../rules/necron-murdermind.js';
import { createArmyRoster } from './army-roster-library.js';
import { ARMY_UNIT_CATALOG } from '../data/army-unit-catalog.js';
import { createRulesDataRevisionStamp } from '../data/rules-data-revisions.js';
import { resolveBuilderUnitCost } from '../rules/army-builder-cost.js';
import { getUnitUpgradeCost } from '../rules/custodes-unit-upgrades.js';
import { TYRANID_ENHANCEMENTS } from '../data/tyranid-enhancements.js';
import { validateTyranidRosterEnhancements } from '../rules/tyranid-enhancements.js';
import { resolveInitialUnitPoints } from './army-roster-unit-costs.js';
import { matchWargearSelection, summarizeWargearAudit, validateWargearLoadout, buildManualWargearLoadout, normalizeWargearName, wargearNamesEquivalent } from '../rules/wargear-loadout-validation.js';
import { hydrateReviewedFixedCustodesLoadout } from '../rules/custodes-fixed-wargear.js';
import { detectImportMoritoiUpgrade, reconcileUpgradePoints } from '../rules/custodes-unit-upgrades.js';
import { getTyranidWargearRuleSet, getTyranidWargearSelections } from '../data/tyranid-wargear-rules.js';
import { getFactionDetachments } from '../data/faction-detachments.js';
import { assessSavedUnitCost } from '../rules/roster-rules-data-validation.js';
import { buildImportedRosterReport, foldDuplicateUnitContent, isUserEnteredUnit } from '../rules/imported-roster-report.js';
import { assessAlliedDetachments, classifyImportedAlliedUnit } from '../rules/allied-detachments.js';
import { importArmyRoster } from './army-roster-import.js';
import { assessImportCommitBlock, detectArmyListFormat, factionHintFromKeyword, matchKnownDetachmentNames, translateCompactRoster, unsupportedFormatMessage } from './roster-import-format.js';
export { detectArmyListFormat };

const pointsPattern = /\b(\d[\d,]*)\s*(?:pts?\.?|points?)\b/i;
const sections = /^(?:ATTACHED UNITS|CHARACTERS|BATTLELINE|OTHER DATASHEETS|DEDICATED TRANSPORTS|ALLIED UNITS)$/i;
const metadataLine = /^(?:army roster|army list|warhammer|battle forge|battle size|strike force|incursion|onslaught|total|grand total|points limit|force disposition|exported (?:from|with)|configuration|game type|primary mission|secondary|deployment|show\b|hide\b|take and hold|search and destroy|purge the foe|priority assets|linchpin|scorched earth|supply drop|hidden supplies|the ritual)\b/i;
function normalize(value) {
 return normalizeWargearName(value);
}
function getPoints(line) {
 const match = line.match(pointsPattern);
 return match ? Number(match[1].replaceAll(',', '')) : null;
}
function headerName(line) {
 return normalize(displayHeaderName(line));
}
function findCatalogUnit(candidates, name) {
 const key = normalize(name);
 return candidates.find(unit => normalize(unit.name) === key ||
  (unit.importAliases ?? []).some(alias => normalize(alias) === key)) ?? null;
}
function sanitizeNickname(value) {
 return String(value ?? '').trim().replace(/\s+/g, ' ').slice(0, 40).trim();
}
function customNameFromLine(line) {
 const match = String(line ?? '').trim().replace(/^[•◦·*]\s*/, '')
  .match(/^(?:custom name|unit nickname|nickname|unit name|named)\s*[:–-]\s*(.+)$/i);
 const nickname = match ? sanitizeNickname(match[1]) : '';
 return nickname || null;
}
function assignNickname(unit, nickname) {
 const text = sanitizeNickname(nickname);
 if (!unit || !text || normalize(text) === normalize(unit.name)) return;
 unit.nickname = text;
}
// Warmind and some Warhammer App versions put a player's label in front of
// the datasheet: "Anchor (Trajann Valoris) (265 Points)". Match the datasheet
// inside the parentheses and keep the label as a display nickname.
function splitCustomDatasheetTitle(displayName, candidates) {
 const shown = String(displayName ?? '').trim();
 if (!shown || findCatalogUnit(candidates, shown)) return { lookup: shown, nickname: '' };
 const wrapped = shown.match(/^(.*)\(([^()]*)\)\s*$/);
 if (!wrapped) return { lookup: shown, nickname: '' };
 const nickname = sanitizeNickname(wrapped[1].replace(/^\d+\s*[x×]\s*/i, ''));
 const inner = wrapped[2].replace(/^\d+\s*[x×]\s*/i, '').trim();
 if (!nickname || !inner || !findCatalogUnit(candidates, inner)) return { lookup: shown, nickname: '' };
 if (normalize(nickname) === normalize(inner)) return { lookup: inner, nickname: '' };
 return { lookup: inner, nickname };
}
function displayHeaderName(line) {
 return String(line ?? '')
  .replace(/\(\s*\d[\d,]*\s*(?:pts?\.?|points?)\s*\)/gi, '')
  .replace(/\b\d[\d,]*\s*(?:pts?\.?|points?)\b/gi, '')
  .replace(/^\s*\d+\s*[x×]\s*/i, '')
  .replace(/\s*[x×]\s*\d+\s*$/i, '')
  .replace(/\b\d+\s+models?\b/i, '')
  .replace(/[·•—–-]+\s*$/g, '')
  .replace(/\s{2,}/g, ' ')
  .trim();
}
function explicitModelCount(line) {
 const match = String(line ?? '').match(/\b(\d+)\s+models?\b/i) ?? String(line ?? '').match(/^\s*(\d+)\s*[x×]\s*/i);
 return match ? Number(match[1]) : null;
}
function isRoleHeading(line) {
 if (getPoints(line) != null || explicitModelCount(line) != null || /[a-z]/.test(line)) return false;
 return /^[A-Z0-9][A-Z0-9 /&'-]{1,40}$/.test(line);
}
function lineLooksLikeListTitle(line, lines) {
 if (getPoints(line) == null || explicitModelCount(line) != null) return false;
 return lines.map(item => item.trim()).filter(Boolean).slice(1)
  .some(item => getPoints(item) != null || sections.test(item) || /^Attached unit\s+\d+$/i.test(item));
}
function modelCount(line, candidate) {
 const match = line.match(/\b(\d+)\s+models?\b/i) ?? line.match(/^\s*(\d+)\s*[x×]\s*/i);
 return match ? Number(match[1]) : candidate.defaultModelCount ?? 1;
}
function singularModelName(value) {
 const name = normalize(value);
 if (name.endsWith('ies')) return name.slice(0, -3) + 'y';
 if (/(?:xes|ches|shes|sses|zes)$/.test(name)) return name.slice(0, -2);
 return name.endsWith('s') ? name.slice(0, -1) : name;
}
function indentation(raw) {
 return String(raw ?? '').length - String(raw ?? '').trimStart().length;
}
function nextNonblankRaw(lines, index) {
 for (let next = index + 1; next < lines.length; next += 1) {
  if (lines[next].trim()) return lines[next];
 }
 return '';
}
function parseModelGroupLine({ raw, line, current, nextRaw }) {
 const match = line.match(/^[•*]\s*(\d+)\s*[x×]\s+(.+)$/i);
 if (!match || !current) return null;
 const quantity = Number(match[1]);
 const sourceName = match[2].trim();
 if (!Number.isInteger(quantity) || quantity < 1 || quantity > 500) return null;
 // A matched combat profile is equipment, never a model-group label.
 if (matchWargearSelection({ datasheetId: current.datasheetId, datasheet: current.datasheet, sourceName })) return null;
 const nextLine = String(nextRaw ?? '').trim();
 const hasNestedEquipment = /^◦\s*/.test(nextLine) && indentation(nextRaw) > indentation(raw);
 const matchesUnitModelName = singularModelName(sourceName) === singularModelName(current.name);
 return hasNestedEquipment || matchesUnitModelName ? { quantity, sourceName } : null;
}
function addSelection(unit, match, quantity, sourceName) {
 if (!Array.isArray(unit.equippedWargear)) unit.equippedWargear = [];
 const selected = unit.equippedWargear.find(item => normalize(item.name) === normalize(match.name));
 if (selected) selected.quantity += quantity;
 else unit.equippedWargear.push({ name: match.name, quantity, sourceName, profileNames: match.profileNames.slice(), match: match.match });

 if (!Array.isArray(unit.equippedWeapons)) unit.equippedWeapons = [];
 for (const profileName of match.profileNames) {
  const existing = unit.equippedWeapons.find(item => normalize(item.name) === normalize(profileName));
  if (existing) existing.quantity += quantity;
  else unit.equippedWeapons.push({ name: profileName, quantity, sourceName, selectionName: match.name });
 }
}
function addUnmatched(unit, sourceName, quantity) {
 if (!Array.isArray(unit.unmatchedWargear)) unit.unmatchedWargear = [];
 const existing = unit.unmatchedWargear.find(item => normalize(item.sourceName) === normalize(sourceName));
 if (existing) existing.quantity += quantity;
 else unit.unmatchedWargear.push({ sourceName, quantity });
}
function captureEquipmentLine(unit, line) {
 const match = line.match(/^([•◦·*])\s*(?:(\d+)\s*[x×]\s+)?(.+)$/i);
 if (!match || !unit) return;
 const marker = match[1];
 const sourceName = match[3].trim();
 if (/^(?:Attached as:|Warlord\b)/i.test(sourceName)) return;
 const quantity = match[2] ? Number(match[2]) : 1;
 if (!Number.isInteger(quantity) || quantity < 1 || quantity > 500) return;
 const resolved = matchWargearSelection({ datasheetId: unit.datasheetId, datasheet: unit.datasheet, sourceName });
 if (resolved) { addSelection(unit, resolved, quantity, sourceName); return; }
 // Some roster exports put a weapon and its shield on one line, e.g.
 // "1x Pyrithite Spear and 1 Praesidium Shield". Split only when both
 // parts independently match reviewed selections; leave other text unmatched.
 const pair = sourceName.match(/^(.+?)\s+and\s+(\d+)\s*(?:[x×]\s*)?(.+)$/i);
 if (pair) {
  const secondQuantity = Number(pair[2]);
  const first = matchWargearSelection({ datasheetId: unit.datasheetId, datasheet: unit.datasheet, sourceName: pair[1] });
  const second = matchWargearSelection({ datasheetId: unit.datasheetId, datasheet: unit.datasheet, sourceName: pair[3] });
  if (first && second && Number.isInteger(secondQuantity) && secondQuantity > 0 && secondQuantity <= 500) {
   addSelection(unit, first, quantity, pair[1]);
   addSelection(unit, second, secondQuantity, pair[3]);
   return;
  }
 }
 // Multi-model App exports use a top-level bullet for model groups and nested
 // circles for their equipment. Single-model top-level bullets are equipment.
 // A top-level bullet on a multi-model unit is usually a model group, which
 // is handled before this. Keep a bullet that names one half of a combined
 // option, such as "Storm shield" next to "Thunder hammer", so the pair can
 // be folded into the datasheet choice instead of being dropped.
 if (marker === '◦' || marker === '·' || unit.modelCount === 1 || isCombinedOptionPart(unit, sourceName)) addUnmatched(unit, sourceName, quantity);
}
function attachSourceValidationErrors(units, sourceErrors) {
 for (const unit of units) {
  const key = normalize(unit?.name);
  if (!key) continue;
  const matching = sourceErrors.filter(error => normalize(error).includes(key));
  if (!matching.length) continue;
  unit.sourceValidationErrors = matching.slice();
  const wargearErrors = matching.filter(error => /\bwargear\b/i.test(error));
  if (wargearErrors.length) {
   unit.loadoutValidation = {
    status: 'source-invalid',
    source: 'warhammer-app-export',
    errors: wargearErrors.slice()
   };
  }
 }
}
// Some named Ultramarines have an unambiguous, mandatory fixed loadout.
// Populate their known weapons when the pasted export lists no equipment,
// rather than demanding pointless live-play keyboard confirmation. Never
// override a supplied or unmatched choice, or expand to selectable squads.
const AUTO_FIXED_REVIEWED_SPACE_MARINES=new Set([
 'space-marines:marneus-calgar','space-marines:cato-sicarius',
 'space-marines:wardens-of-ultramar','space-marines:incursor-squad',
 'space-marines:infernus-squad','space-marines:company-heroes','space-marines:ballistus-dreadnought',
 'space-marines:gladiator-lancer','space-marines:gladiator-reaper','space-marines:gladiator-valiant',
 'space-marines:storm-speeder-hailstrike','space-marines:storm-speeder-hammerstrike',
 'space-marines:storm-speeder-thunderstrike','space-marines:techmarine',
 'space-marines:captain-in-phobos-armour','space-marines:chaplain',
 'space-marines:librarian','space-marines:librarian-in-phobos-armour',
 'space-marines:ancient-in-terminator-armour','space-marines:apothecary',
 'space-marines:apothecary-biologis','space-marines:bladeguard-ancient',
 'space-marines:chaplain-on-bike','space-marines:chaplain-with-jump-pack',
 'space-marines:judiciar','space-marines:librarian-in-terminator-armour',
 'space-marines:adrax-agatone','space-marines:vulkan-hestan','space-marines:lieutenant-with-combi-weapon','space-marines:aethon-shaan','space-marines:caanok-var','space-marines:captain-titus','space-marines:chief-librarian-tigurius','space-marines:darnath-lysander','space-marines:iron-father-feirros','space-marines:kaius-konorius','space-marines:kayvaan-shrike','space-marines:korsarro-khan','space-marines:roboute-guilliman','space-marines:suboden-khan','space-marines:tor-garadon'
]);
function hydrateReviewedFixedEquipment(unit) {
 if(!AUTO_FIXED_REVIEWED_SPACE_MARINES.has(unit?.datasheetId))return;
 if(unit.equippedWargear?.length||unit.unmatchedWargear?.length||
    unit.loadoutValidation?.status==='source-invalid')return;
 const rules=getTyranidWargearRuleSet(unit.datasheetId);
 if(!rules?.fixed?.length||rules.slots?.length||rules.optional?.length)return;
 const selections=rules.fixed.map(item=>({
  name:item.name,quantity:(item.count??0)+(item.perModel??0)*unit.modelCount
 })).filter(item=>item.quantity>0);
 const built=buildManualWargearLoadout(unit,selections);
 if(built.loadoutValidation.status!=='rules-reviewed-valid')return;
 unit.equippedWargear=built.equippedWargear;
 unit.equippedWeapons=built.equippedWeapons;
 unit.loadoutValidation={...built.loadoutValidation,source:'reviewed-fixed-equipment-import'};
}
function captureTyranidUpgrade(unit, line) {
 if (!String(unit?.datasheetId??'').startsWith('tyranids:')) return false;
 const cleaned=String(line??'').trim().replace(/^[•◦·*]\s*/, '').replace(/^1\s*[x×]\s*/i,'')
   .replace(/^(?:Enhancement|Upgrade)\s*:\s*/i,'')
   .replace(/\s*\(\+?\s*\d[\d,]*\s*(?:pts?\.?|points?)\s*\)\s*$/i,'').trim();
 const def=TYRANID_ENHANCEMENTS.find(item=>item.name.toLowerCase()===cleaned.toLowerCase());
 if(!def)return false;
 if(!unit.unitUpgrades?.some(item=>item.id===def.id))
   unit.unitUpgrades=[...(unit.unitUpgrades??[]),{id:def.id,name:def.name,points:def.points,detachment:def.detachment,upgrade:def.upgrade}];
 return true;
}
function applyEnhancementLine(unit, line) {
 if(String(unit?.datasheetId??'').startsWith('necrons:')) {
   const name=String(line??'').trim().replace(/^[•◦·*]\s*/, '').replace(/^1\s*[x×]\s*/i,'')
     .replace(/^(?:Enhancement|Upgrade)\s*:\s*/i,'').replace(/\s*\(\+?\s*\d+\s*(?:pts?\.?|points?)\s*\)\s*$/i,'').trim();
   if(isMurdermind(name)) {
     if(!(unit.unitUpgrades??[]).some(isMurdermind))unit.unitUpgrades=[...(unit.unitUpgrades??[]),{...MURDERMIND}];
     return true;
   }
 }
 if(captureTyranidUpgrade(unit,line))return true;
 const match = String(line ?? '').trim().replace(/^[•◦·*]\s*/, '').match(/^Enhancement:\s*(.+)$/i);
 if (!match || !unit) return false;
 const name = match[1].replace(/\s*\(\+?\s*\d[\d,]*\s*(?:pts?\.?|points?)\s*\)\s*$/i, '').trim();
 if (!name) return false;
 unit.importedEnhancement = name;
 if (!String(unit.notes ?? '').includes(line.trim())) unit.notes += '\n' + line.trim();
 const upgrade = detectImportMoritoiUpgrade(name);
 if (upgrade && !(unit.unitUpgrades ?? []).some(item => item.name === upgrade.name)) {
  unit.unitUpgrades = [...(unit.unitUpgrades ?? []), {id: upgrade.id, name: upgrade.name, points: upgrade.points, detachment: upgrade.detachment}];
 }
 return true;
}
function combinedOptions(datasheetId) {
 return getTyranidWargearSelections(datasheetId)
  .map(selection => ({
   selection,
   parts: String(selection.name).split(/\s+and\s+/i).map(part => part.trim()).filter(Boolean)
  }))
  .filter(item => item.parts.length >= 2)
  .sort((a, b) => b.parts.length - a.parts.length || b.selection.name.length - a.selection.name.length);
}
function isCombinedOptionPart(unit, sourceName) {
 return combinedOptions(unit?.datasheetId).some(option =>
  option.parts.some(part => wargearNamesEquivalent(part, sourceName)));
}
function poolQuantity(pool, part) {
 return pool.filter(entry => entry.quantity > 0 && wargearNamesEquivalent(entry.key, part))
  .reduce((sum, entry) => sum + entry.quantity, 0);
}
function consumePool(pool, part, quantity) {
 let remaining = quantity;
 for (const entry of pool) {
  if (remaining <= 0) return;
  if (entry.quantity <= 0 || !wargearNamesEquivalent(entry.key, part)) continue;
  const used = Math.min(entry.quantity, remaining);
  entry.quantity -= used;
  remaining -= used;
 }
}
// Official App lines often split one datasheet choice across two bullets,
// for example "Thunder hammer" and "Storm shield". Fold those into the
// combined reviewed option. A line that already resolved to that option
// still consumes the sibling bullet so it is not left unmatched.
function foldSplitWargearLines(unit) {
 const options = combinedOptions(unit?.datasheetId);
 if (!options.length || !unit) return;
 const pool = (unit.unmatchedWargear ?? []).map(item => ({
  key: item.sourceName, quantity: item.quantity, sourceName: item.sourceName
 }));
 for (const gear of unit.equippedWargear ?? []) {
  const alreadyCombined = options.some(option => wargearNamesEquivalent(option.selection.name, gear.name));
  if (alreadyCombined) continue;
  const fragment = gear.sourceName || gear.name;
  if (!options.some(option => option.parts.some(part => wargearNamesEquivalent(part, fragment) || wargearNamesEquivalent(part, gear.name)))) continue;
  pool.push({ key: fragment, quantity: gear.quantity, sourceName: fragment, gear });
 }
 const namedParts = text => String(text ?? '').split(/\s+and\s+/i).map(part => part.trim()).filter(Boolean);
  const coversPart = (text, part) => namedParts(text).some(piece => wargearNamesEquivalent(piece, part));
 for (const option of options) {
  for (const gear of unit.equippedWargear ?? []) {
   if (!wargearNamesEquivalent(gear.name, option.selection.name)) continue;
   const missing = option.parts.filter(part => !coversPart(gear.sourceName, part));
   if (!missing.length || missing.length === option.parts.length) continue;
   if (missing.every(part => poolQuantity(pool, part) >= gear.quantity)) {
    for (const part of missing) consumePool(pool, part, gear.quantity);
   }
  }
  const available = option.parts.map(part => poolQuantity(pool, part));
  const quantity = available.length ? Math.min(...available) : 0;
  if (quantity < 1) continue;
  for (const part of option.parts) consumePool(pool, part, quantity);
  addSelection(unit, {
   name: option.selection.name,
   profileNames: [...(option.selection.profiles ?? [option.selection.name])],
   match: 'reviewed-rule'
  }, quantity, option.parts.join(' + '));
 }
 if (unit.equippedWargear) {
  unit.equippedWargear = unit.equippedWargear.filter(gear => {
   const entry = pool.find(item => item.gear === gear);
   if (!entry) return true;
   if (entry.quantity <= 0) return false;
   gear.quantity = entry.quantity;
   return true;
  });
 }
 const left = pool.filter(entry => !entry.gear && entry.quantity > 0);
 unit.unmatchedWargear = left.map(entry => ({ sourceName: entry.sourceName, quantity: entry.quantity }));
 const weapons = [];
 for (const gear of unit.equippedWargear ?? []) {
  const profiles = gear.profileNames?.length ? gear.profileNames : [gear.name];
  for (const profileName of profiles) {
   const existing = weapons.find(item => normalize(item.name) === normalize(profileName));
   if (existing) existing.quantity += gear.quantity;
   else weapons.push({ name: profileName, quantity: gear.quantity, sourceName: gear.sourceName, selectionName: gear.name });
  }
 }
 unit.equippedWeapons = weapons;
}
function equippedQuantity(unit, name) {
 return (unit.equippedWargear ?? []).reduce((sum, gear) =>
  wargearNamesEquivalent(gear?.name, name) ? sum + (Number.isInteger(gear.quantity) ? gear.quantity : 1) : sum, 0);
}
function slotCapacity(slot, modelCount) {
 return (slot.count ?? 0) + (slot.perModel ?? 0) * modelCount;
}
function fixedOverlap(rules, slot, modelCount) {
 const names = new Set((slot.choices ?? []).map(choice => normalize(choice.name)));
 return (rules.fixed ?? []).reduce((sum, item) => {
  if (!names.has(normalize(item.name))) return sum;
  return sum + (item.count ?? 0) + (item.perModel ?? 0) * modelCount;
 }, 0);
}
// A slot's defaultChoice is the weapon the datasheet says the model is
// equipped with, when that weapon can be replaced. Fill it only when the
// export did not name a choice for the slot and did not leave an unmatched
// line that might have been that choice.
function fillDatasheetSlotDefaults(unit) {
 if ((unit.unmatchedWargear ?? []).length) return;
 const rules = getTyranidWargearRuleSet(unit?.datasheetId);
 if (!rules?.slots?.length) return;
 const modelCount = Number.isInteger(unit.modelCount) && unit.modelCount > 0 ? unit.modelCount : 1;
 for (const slot of rules.slots) {
  if (!slot.defaultChoice) continue;
  const choice = (slot.choices ?? []).find(item => item.name === slot.defaultChoice);
  const capacity = slotCapacity(slot, modelCount);
  if (!choice || capacity <= 0) continue;
  const selected = (slot.choices ?? []).reduce((sum, item) => sum + equippedQuantity(unit, item.name), 0);
  if (selected - fixedOverlap(rules, slot, modelCount) > 0) continue;
  addSelection(unit, {
   name: choice.name,
   profileNames: [...(choice.profiles ?? [choice.name])],
   match: 'reviewed-rule'
  }, capacity, 'Datasheet default');
 }
}
// An export that lists only storm bolters omitted the Power Fist every model
// is equipped with. Replace that partial line with the legal default pair.
function applyDeathwatchImportedDefaults(unit) {
 if (unit?.datasheetId !== 'space-marines:deathwatch-terminator-squad') return;
 if ((unit.unmatchedWargear ?? []).length) return;
 const gear = unit.equippedWargear ?? [];
 if (!gear.length) return;
 const onlyBolters = gear.every(item =>
  wargearNamesEquivalent(item.name, 'Storm Bolter') || wargearNamesEquivalent(item.sourceName, 'Storm Bolter'));
 if (!onlyBolters) return;
 const quantity = gear.reduce((sum, item) => sum + (Number.isInteger(item.quantity) ? item.quantity : 1), 0);
 // Compact lists name the weapon once ("Storm bolter") instead of once per model.
 const wholeSquad = quantity === unit.modelCount || (quantity === 1 && unit.modelCount > 1);
 if (!wholeSquad) return;
 const built = buildManualWargearLoadout(unit, [{ name: 'Storm Bolter and Power Fist', quantity: unit.modelCount }]);
 if (built.loadoutValidation.status !== 'rules-reviewed-valid') return;
 unit.equippedWargear = built.equippedWargear;
 unit.equippedWeapons = built.equippedWeapons;
 unit.unmatchedWargear = [];
 unit.loadoutValidation = { ...built.loadoutValidation, source: 'datasheet-default-import' };
}
function openChoiceSlots(unit) {
 const rules = getTyranidWargearRuleSet(unit?.datasheetId);
 if (!rules?.slots?.length) return [];
 const modelCount = Number.isInteger(unit.modelCount) && unit.modelCount > 0 ? unit.modelCount : 1;
 return rules.slots.filter(slot => {
  const capacity = slotCapacity(slot, modelCount);
  if (capacity <= 0) return false;
  const selected = (slot.choices ?? []).reduce((sum, item) => sum + equippedQuantity(unit, item.name), 0);
  return selected - fixedOverlap(rules, slot, modelCount) < capacity;
 });
}
function singleChoicePrompt(unit) {
 const unmatched = unit.unmatchedWargear ?? [];
 if (unmatched.length !== 1) return null;
 const open = openChoiceSlots(unit);
 if (open.length !== 1) return null;
 const slot = open[0];
 const options = (slot.choices ?? []).map(choice => choice.name);
 if (options.length < 2) return null;
 const rejected = unmatched[0].sourceName;
 return {
  slotId: slot.id,
  rejected,
  options,
  message: `${rejected} is not an 11th-edition option. Choose ${options.join(' or ')}.`
 };
}
function fillOmittedFixedEquipment(unit) {
 const rules = getTyranidWargearRuleSet(unit?.datasheetId);
 if (!rules?.fixed?.length || !unit || isUserEnteredUnit(unit)) return;
 if (unit.loadoutValidation?.status === 'source-invalid') return;
 const modelCount = Number.isInteger(unit.modelCount) && unit.modelCount > 0 ? unit.modelCount : 1;
 for (const item of rules.fixed) {
  const expected = (item.count ?? 0) + (item.perModel ?? 0) * modelCount;
  if (expected <= 0) continue;
  const actual = (unit.equippedWargear ?? []).reduce((sum, gear) =>
    normalize(gear?.name) === normalize(item.name) ? sum + (Number.isInteger(gear.quantity) ? gear.quantity : 1) : sum, 0);
  if (actual >= expected) continue;
  addSelection(unit, {
   name: item.name,
   profileNames: [...(item.profiles ?? [item.name])],
   match: 'reviewed-rule'
  }, expected - actual, 'Reviewed fixed datasheet equipment');
 }
}
function finalizeLoadoutValidation(unit) {
 // App exports omit weapons the datasheet always equips, and sometimes the
 // printed default of a replacement slot. Fill those. Do not guess a slot
 // when the export named something that is not a legal option.
 if (unit?.equippedWargear?.length || unit?.unmatchedWargear?.length) {
  fillOmittedFixedEquipment(unit);
  fillDatasheetSlotDefaults(unit);
 }
 const reviewed = validateWargearLoadout(unit);
 const unmatched = unit.unmatchedWargear ?? [];
 if (unit.loadoutValidation?.status === 'source-invalid') {
  unit.loadoutValidation.reviewedRuleValidation = reviewed;
  if (unmatched.length) unit.loadoutValidation.unmatchedWargear = unmatched.slice();
  return;
 }
 if (!unit.equippedWargear?.length && !unmatched.length) return;
 if (unmatched.length) {
  const prompt = singleChoicePrompt(unit);
  if (prompt) {
   unit.loadoutValidation = {
    status: 'manual-selection-required',
    errors: [prompt.message],
    choicePrompt: { slotId: prompt.slotId, rejected: prompt.rejected, options: prompt.options }
   };
   return;
  }
  const unmatchedErrors = unmatched.map(item => `No combat profile matched imported wargear: ${item.quantity}x ${item.sourceName}.`);
  unit.loadoutValidation = {
   ...reviewed,
   status: reviewed.status === 'rules-reviewed-valid' ? 'unverified' : reviewed.status,
   errors: [...(reviewed.errors ?? []), ...unmatchedErrors]
  };
  return;
 }
 unit.loadoutValidation = ['reviewed-fixed-equipment-import','reviewed-fixed-custodes'].includes(unit.loadoutValidation?.source)
  ? {...reviewed,source:unit.loadoutValidation.source}
  : reviewed;
}

const NON_FACTION_LINE = /^(?:strike force|incursion|onslaught|battle size|take and hold|search and destroy|purge the foe|priority assets|linchpin|scorched earth|supply drop|hidden supplies|the ritual|deployment|configuration|show|hide|exported|attached unit|characters|battleline|other datasheets|dedicated transports|allied units|errors|detachment)\b/i;

/** Best-effort faction for an opponent paste when the player did not choose one. */
export function inferWarhammerAppFaction(text) {
 const factions = [...new Set(ARMY_UNIT_CATALOG.map(unit => unit.faction).filter(Boolean))];
 const keyword = String(text ?? '').match(/^\+\s*FACTION KEYWORD:\s*(.+)$/im);
 if (keyword) {
  const raw = keyword[1];
  const ranked = factions.filter(faction => raw.toLowerCase().includes(faction.toLowerCase()))
   .sort((a, b) => b.length - a.length);
  if (ranked.length) return ranked[0];
  if (/adeptus astartes/i.test(raw)) {
   const marines = factions.find(faction => faction.toLowerCase() === 'space marines');
   if (marines) return marines;
  }
  const hint = factionHintFromKeyword(raw);
  if (hint) return hint;
 }
 const sample = String(text ?? '').split(/\r?\n/).map(line => line.trim()).filter(Boolean).slice(0, 12);
 let best = null, bestScore = 0;
 for (const rawLine of sample) {
  const line = normalize(rawLine);
  for (const faction of factions) {
   const key = normalize(faction);
   const score = line === key ? 3 : line.startsWith(key + ' ') ? 2 : line.includes(' ' + key + ' ') ? 1 : 0;
   if (score > bestScore) { best = faction; bestScore = score; }
  }
 }
 if (best) return best;
 for (const line of sample) {
  if (getPoints(line) != null || NON_FACTION_LINE.test(line) || line.length < 3 || line.length > 40 || /\d/.test(line)) continue;
  return line;
 }
 return null;
}

/** Route a paste to JSON, Official App text, or compact text without asking the user to pick. */
export function importDetectedArmyList({text, faction, name, pointsLimit = null, id, createdAt = null, updatedAt = createdAt, createId = null} = {}) {
 const format = detectArmyListFormat(text);
 if (format === 'app-json' || format === 'json-invalid' || format === 'json-other') {
  if (format !== 'app-json') {
   const message = unsupportedFormatMessage(format);
   if (format === 'json-invalid') throw new Error(message);
   if (format === 'json-other') throw new Error(message);
  }
  const roster = importArmyRoster(text, createId ?? (() => id), createdAt);
  const totalPoints = roster.units.reduce((sum, unit) => sum + (Number(unit.points) || 0), 0);
  return {format: 'app-json', roster, unrecognized: [], warnings: [], skippedLines: [], sourceErrors: [],
   declaredPoints: null, totalPoints, commitBlocked: false, commitBlockReason: null, importReport: roster.importReport};
 }
 return importWarhammerAppRoster({text, faction, name, pointsLimit, id, createdAt, updatedAt});
}

/** Read unit blocks so model, weapon and attachment lines never become extra units. */
export function importWarhammerAppRoster({text, faction, name, pointsLimit = null, id, createdAt = null, updatedAt = createdAt} = {}) {
 if (typeof text !== 'string' || !text.trim()) throw new TypeError('Paste a Warhammer App army list first.');
 const detected = detectArmyListFormat(text);
 if (detected === 'app-json') throw new Error('This paste is a 40K Tactics JSON list. Paste it in the JSON import box, or use the Warhammer import box which accepts JSON automatically.');
 const blockedFormat = unsupportedFormatMessage(detected);
 if (blockedFormat && detected !== 'official-app' && detected !== 'compact') throw new Error(blockedFormat);
 const sourceText = text;
 let format = detected === 'compact' ? 'compact' : 'official-app';
 let compactSkipped = [];
 if (detected === 'compact') {
  const translated = translateCompactRoster(text);
  if (!translated.unitCount) throw new Error('Compact format detected, but no unit lines were recognized. Re-share from Warmind or the Warhammer App as Official App English text.');
  compactSkipped = translated.skipped;
  text = translated.text;
 }
 const selectedFaction = String(faction ?? '').trim();
 if (!selectedFaction) throw new TypeError('Choose the roster faction before importing.');
 const importKind = format === 'compact' ? 'compact-text' : 'warhammer-app-text';
 const available = ARMY_UNIT_CATALOG.filter(unit => unit.faction.toLowerCase() === selectedFaction.toLowerCase());
 const deathwatchAllies = selectedFaction.toLowerCase() === 'space marines'
  ? ARMY_UNIT_CATALOG.filter(unit => unit.faction === 'Deathwatch' || unit.id === 'space-marines:deathwatch-terminator-squad') : [];
 const matchable = [...available, ...deathwatchAllies];
 const lines = text.split(/\r?\n/);
 const firstLine = lines.find(line => line.trim())?.trim() ?? '';
 const units = [], unrecognized = [], skippedLines = [], warnings = [], sourceErrors = [];
 const groups = new Map();
 const modelGroupTotals = new Map();
 let current = null, group = null, detachment = null, inErrors = false, inUnitSection = false;
 let factionTag = selectedFaction;
 let inAlliedSection = false;
 const selectedDetachments = [];
 const knownDetachmentNames = getFactionDetachments(selectedFaction).map(item => item.name);
 let detachmentLineCount = 0;
 const fullySplitLabels = [];
 for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
  const raw = lines[lineIndex];
  const line = raw.trim();
  if (!line) continue;
  if (/^ERRORS$/i.test(line)) {
   current = null; group = null; inErrors = true;
   continue;
  }
  const groupMatch = line.match(/^Attached unit\s+(\d+)$/i);
  if (groupMatch) {
   group = groupMatch[1]; current = null; inErrors = false; inUnitSection = true;
   factionTag = selectedFaction; groups.set(group, []); continue;
  }
  if (sections.test(line)) {
   group = null; current = null; inErrors = false; inUnitSection = true;
   inAlliedSection = /^ALLIED UNITS$/i.test(line);
   factionTag = selectedFaction; continue;
  }
  if (inErrors) {
   const errorText = line.replace(/^[•◦*]\s*/, '').trim();
   if (errorText) sourceErrors.push(errorText);
   continue;
  }
 if (/^[•◦·*]/.test(line) || /^\s+/.test(raw)) {
   if (!current) { skippedLines.push(line); continue; }
   current.notes += '\n' + raw;
   if (applyEnhancementLine(current, line)) continue;
   const factionBullet = line.match(/^[•◦·*]\s*Faction\s*[:–-]\s*(.+)$/i);
   if (factionBullet) {
    current.factionTag = factionBullet[1].trim();
    if (current.dataSource) current.dataSource.factionTag = current.factionTag;
    continue;
   }
   const role = line.match(/Attached as:\s*(Leader|Support|Bodyguard)\b/i);
   if (role) current.importedAttachmentRole = role[1].toLowerCase();
   if (/^[•*]\s*Warlord$/i.test(line)) current.isWarlord = true;
   const named = customNameFromLine(line);
   if (named) { assignNickname(current, named); continue; }
   const upgrade=selectedFaction.toLowerCase()==='adeptus custodes'
     ? detectImportMoritoiUpgrade(line) : null;
   if(upgrade){
     current.unitUpgrades=[...(current.unitUpgrades??[]),
       {id:upgrade.id,name:upgrade.name,points:upgrade.points,detachment:upgrade.detachment}];
     continue;
   }

   const modelGroup = parseModelGroupLine({ raw, line, current, nextRaw: nextNonblankRaw(lines, lineIndex) });
   if (modelGroup) {
    const total = (modelGroupTotals.get(current.id) ?? 0) + modelGroup.quantity;
    modelGroupTotals.set(current.id, total);
    current.modelCount = total;
    continue;
   }

   captureEquipmentLine(current, line);
   continue;
  }
  if (/\(\d+\s+Detachment Points?\)/i.test(line) || /^(?:army )?detachment\s*[:–-]/i.test(line)) {
   const parsed = line.replace(/^(?:army )?detachment\s*[:–-]\s*/i, '').replace(/\s*\(\d+\s+Detachment Points?\)/i, '').trim();
   const matched = matchKnownDetachmentNames(parsed, knownDetachmentNames);
   detachmentLineCount += 1;
   if (matched.names.length) {
    for (const name of matched.names) if (!selectedDetachments.includes(name)) selectedDetachments.push(name);
    if (matched.fullySplit) fullySplitLabels.push(parsed);
    detachment = selectedDetachments[0] ?? parsed;
   } else detachment = parsed;
   current = null; continue;
  }
  if (/^(?:Enhancement|Upgrade):\s*\S/i.test(line)) {
   if (!applyEnhancementLine(current, line)) skippedLines.push(line);
   continue;
  }
  if (metadataLine.test(line) || /^(?:warlord|enhancements?)$/i.test(line)) { current = null; continue; }
  if (isRoleHeading(line)) {
   if (normalize(line) !== normalize(selectedFaction)) {
    group = null; inUnitSection = true; factionTag = selectedFaction;
   }
   current = null; continue;
  }
  if (line === firstLine && lineLooksLikeListTitle(line, lines)) {
   const titleName = headerName(line);
   const titleIsUnit = available.some(unit => normalize(unit.name) === titleName ||
    (unit.importAliases ?? []).some(alias => normalize(alias) === titleName));
   if (!titleIsUnit) { current = null; continue; }
  }
  if (normalize(line) === normalize(selectedFaction)) { current = null; continue; }
  const explicitFaction = line.match(/^(?:faction|ally faction|allied faction)\s*[:–-]\s*(.+)$/i);
  if (explicitFaction) {
   factionTag = explicitFaction[1].replace(/\s*\([^)]*\)\s*$/, '').trim() || factionTag;
   current = null; continue;
  }
  if (current) {
   const named = customNameFromLine(line);
   if (named) { current.notes += '\n' + line; assignNickname(current, named); continue; }
  }
  const displayed = displayHeaderName(line);
  // Match only explicitly reviewed aliases; never guess a different
  // armour variant or silently substitute a Gravis Calgar datasheet.
  const candidates = factionTag.toLowerCase() === 'deathwatch' ? matchable : available;
  const titled = splitCustomDatasheetTitle(displayed, candidates);
  const importedName = normalize(titled.lookup);
  const candidate = candidates.find(unit => normalize(unit.name) === importedName ||
    (unit.importAliases ?? []).some(alias => normalize(alias) === importedName));
  if (!candidate) {
   const shaped = Boolean(displayHeaderName(line)) && (inUnitSection || getPoints(line) != null || explicitModelCount(line) != null);
   const counted = explicitModelCount(line);
   if (!shaped || (counted != null && (!Number.isInteger(counted) || counted < 1 || counted > 500))) {
    if (getPoints(line) != null && line !== firstLine) unrecognized.push(line);
    else if (!shaped) skippedLines.push(line);
    current = null; continue;
   }
   current = {id: id + '-unit-' + (units.length + 1), name: displayHeaderName(line),
    modelCount: counted ?? 1, points: getPoints(line), pointsOptions: [], notes: line,
    datasheet: null, datasheetId: null, factionTag, importedFromAlliedSection: inAlliedSection,
    equippedWargear: [], equippedWeapons: [], unmatchedWargear: [],
    dataSource: {status: 'manual-entry', origin: 'import-unmatched', label: 'User-entered', factionTag,
     rosterImport: importKind}};
   unrecognized.push(line);
   if (titled.nickname) assignNickname(current, titled.nickname);
   units.push(current);
   if (group) groups.get(group).push(current);
   continue;
  }
  const models = modelCount(line, candidate);
  if (!Number.isInteger(models) || models < 1 || models > 500) { unrecognized.push(line); current = null; continue; }
  const usedVariantAlias=normalize(candidate.name)!==importedName &&
    (candidate.importAliases ?? []).some(alias => normalize(alias) === importedName);
  current = {id: id + '-unit-' + (units.length + 1),
   name: usedVariantAlias ? candidate.officialDatasheetName : candidate.name, modelCount: models,
   points: getPoints(line), pointsOptions: candidate.pointsOptions ?? [], notes: line, factionTag,
   importedFromAlliedSection: inAlliedSection,
   datasheet: candidate.datasheet ? structuredClone(candidate.datasheet) : null, datasheetId: candidate.id,
   dataSource: {status: candidate.verificationStatus, sourceName: candidate.sourceName, sourceUrl: candidate.sourceUrl,
    reviewedAt: candidate.reviewedAt ?? null, pointsSourceName: candidate.pointsSourceName ?? null,
    pointsSourceUrl: candidate.pointsSourceUrl ?? null, rulesDataRevisionId: candidate.rulesDataRevisionId ?? null,
    officialRulesCrossCheck: candidate.officialRulesCrossCheck ?? 'pending', rosterImport: importKind, factionTag}};
  if (titled.nickname) assignNickname(current, titled.nickname);
  units.push(current);
  if (group) groups.get(group).push(current);
 }
 if (!units.length) throw new Error('No unit lines found in the export. Check the faction and pasted text.');
 // Infer only missing costs. Current v1.7 copy/gear pricing must wait
 // until structured equipment and all roster copies have been parsed.
 const missingDecemberPrices=new Set();
 for (const unit of units) {
  if(unit.points!=null||!unit.datasheetId)continue;
  const candidate=matchable.find(c=>c.id===unit.datasheetId);
  if(candidate?.officialPointsCrossCheck==='verified-december-v1.7-base-and-listed-paid-equipment')
    missingDecemberPrices.add(unit.id);
  else unit.points=resolveInitialUnitPoints(candidate,unit.modelCount);
 }
 for (const [number, members] of groups) {
  const leaders = members.filter(u => ['leader','support'].includes(u.importedAttachmentRole));
  const bodyguards = members.filter(u => u.importedAttachmentRole === 'bodyguard');
  if (leaders.length && bodyguards.length === 1) {
   bodyguards[0].attachedLeaderIds = leaders.map(u => u.id);
   leaders.forEach(u => { u.attachedToBodyguardId = bodyguards[0].id; });
  } else warnings.push('Review Attached unit ' + number + ': leader/bodyguard pairing could not be resolved.');
 }
 attachSourceValidationErrors(units, sourceErrors);
 units.forEach(hydrateReviewedFixedEquipment);
 units.forEach((unit,index)=>{units[index]=hydrateReviewedFixedCustodesLoadout(unit);});
 units.forEach(unit => {
  if (isUserEnteredUnit(unit)) return;
  foldSplitWargearLines(unit);
  applyDeathwatchImportedDefaults(unit);
  finalizeLoadoutValidation(unit);
 });
 for(let index=0;index<units.length;index++){
   const unit=units[index],candidate=matchable.find(c=>c.id===unit.datasheetId);
   if(missingDecemberPrices.has(unit.id)){
     const unresolved=candidate?.paidWargear?.length&&
       (!(unit.equippedWargear??[]).length||(unit.unmatchedWargear??[]).length||
        ['unverified','source-invalid','rules-invalid','manual-selection-required'].includes(unit.loadoutValidation?.status));
     const price=unresolved?null:resolveBuilderUnitCost(unit,{units}).points;
     if(Number.isFinite(price)){
       const upgrades=getUnitUpgradeCost(unit);
       unit.points=price+upgrades;
       if(unit.unitUpgrades?.length)unit.basePoints=price;
     }else warnings.push(unit.name+': current cost could not be inferred; confirm model count, copy order and paid equipment.');
   }
   if(String(unit.datasheetId??'').startsWith('tyranids:')&&unit.unitUpgrades?.length){
     const base=resolveBuilderUnitCost(unit,{units}).points;
     const cost=getUnitUpgradeCost(unit);
     if(Number.isFinite(base)){
       unit.basePoints=base;
       if(Number.isFinite(unit.points)&&unit.points!==base+cost)
         warnings.push(unit.name+': exported total '+unit.points+' differs from current equipment and upgrade total '+(base+cost)+'. Review before battle.');
     }
   }
   if(unit.unitUpgrades?.length)units[index]=reconcileUpgradePoints(unit);
 }
 const manualUnits = units.filter(isUserEnteredUnit);
 if (!available.length) warnings.push(selectedFaction + ' has no reviewed catalog. Every imported unit is user-entered and unverified.');
 else if (manualUnits.length && manualUnits.length === units.length) warnings.push('No unit names matched the ' + selectedFaction + ' catalog. The list was imported as user-entered units.');
 else if (manualUnits.length) warnings.push(manualUnits.length + ' unit line(s) were not in the ' + selectedFaction + ' catalog and were kept as user-entered units.');
 warnings.push(...sourceErrors.map(error => 'Warhammer App export: ' + error));
 const declaredPoints = getPoints(firstLine);
 const totalPoints = units.reduce((sum, unit) => sum + (unit.points ?? 0), 0);
 if (declaredPoints != null && (totalPoints !== declaredPoints || units.some(u => u.points == null))) warnings.push('Imported unit costs total ' + totalPoints + ' points; export declares ' + declaredPoints + '. Review missing units and costs.');
 const commitBlockReason = assessImportCommitBlock({declaredPoints, totalPoints, format});
 for (let index = 0; index < units.length; index += 1) units[index] = classifyImportedAlliedUnit(units[index], selectedFaction);
 const alliedAssessment = assessAlliedDetachments({ faction: selectedFaction, units, detachment, detachments:selectedDetachments });
 for (const issue of alliedAssessment.issues) warnings.push(issue.message);
 const sharedUnitContent = foldDuplicateUnitContent(units);
 const importReport = buildImportedRosterReport({faction: selectedFaction, units}, {source: 'import', assessCost: assessSavedUnitCost, generatedAt: createdAt});
 const roster = createArmyRoster({id, name, faction: selectedFaction, pointsLimit, detachment,
  detachments: selectedDetachments.length ? selectedDetachments : null,
  alliedDetachments: alliedAssessment.detachments.length ? alliedAssessment.detachments : null, units,
  notes: (format === 'compact'
   ? 'Imported from compact army-list text. Original paste is preserved below for review.\n\n'
   : 'Imported from pasted Warhammer App text. Original export is preserved below for review.\n\n') + sourceText,
  rulesDataRevision: createRulesDataRevisionStamp(selectedFaction), sharedUnitContent, importReport, createdAt, updatedAt});
 if (detachmentLineCount === 1 && fullySplitLabels.length === 1) roster.detachment = fullySplitLabels[0];
 warnings.push(...validateTyranidRosterEnhancements(roster));
 if(selectedFaction.toLowerCase()==='necrons')warnings.push(...validateNecronEnhancements(roster));
 return {format, roster, unrecognized, skippedLines: [...compactSkipped, ...skippedLines], warnings, sourceErrors, wargearAudit: summarizeWargearAudit(roster), declaredPoints, totalPoints, commitBlocked: Boolean(commitBlockReason), commitBlockReason, importReport: roster.importReport};
}
