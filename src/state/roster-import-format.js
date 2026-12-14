/** Detect pasted army lists and turn WTC compact text into Official App lines. */

const NON_ENGLISH = /taille de la bataille|personnages|seigneur de guerre|export[eé] avec|force de frappe|unit[eé]s li[eé]es|kampfgr[oö](?:ss|ß)e|charaktere|kriegsherr|exportiert mit|andere datenbl[aä]tter|tama[nñ]o de batalla|personajes|se[nñ]or de la guerra|exportado con|dimensione della battaglia|personaggi|signore della guerra|esportato con/i;

export function detachmentKey(value) {
 return String(value ?? '').normalize('NFKD').replace(/[\u2018\u2019\u02bc]/g, "'").toLowerCase().replace(/\s+/g, ' ').trim();
}

/** Known detachment names found inside one Official App detachment line. */
export function matchKnownDetachmentNames(parsed, knownNames) {
 const parts = String(parsed ?? '').split(/\s*(?:\/|,|&)\s*|\s+and\s+/i).map(name => name.trim()).filter(Boolean);
 const byKey = new Map((knownNames ?? []).map(name => [detachmentKey(name), name]));
 const names = [];
 for (const part of parts) {
  const hit = byKey.get(detachmentKey(part));
  if (hit && !names.includes(hit)) names.push(hit);
 }
 return {names, fullySplit: parts.length > 1 && names.length === parts.length, parts};
}

function looksLikeCompact(text) {
 if (/^\+\s*FACTION KEYWORD:/im.test(text)) return true;
 const hasChar = /^Char\d+:/im.test(text);
 const hasWith = /^\d+\s+with\s+\S/im.test(text);
 const hasUnit = /^(?:Char\d+:\s*)?\d+\s*[x×]\s+.+\(\s*\d[\d,]*\s*pts?\b/im.test(text);
 return hasUnit && (hasChar || hasWith);
}

function looksLikeWarmindNative(text) {
 const head = String(text).split(/\r?\n/).slice(0, 20).join('\n');
 if (!/warmind\.online|^warmind\b|shared from warmind/im.test(head)) return false;
 if (/^(?:CHARACTERS|ATTACHED UNITS|BATTLELINE|OTHER DATASHEETS)/im.test(text)) return false;
 if (/^\+\s*FACTION KEYWORD:/im.test(text) || /Exported with App Version/i.test(text)) return false;
 return true;
}

export function detectArmyListFormat(text) {
 const raw = String(text ?? '').trim();
 if (!raw) return 'empty';
 if (raw.startsWith('{') || raw.startsWith('[')) {
  try {
   const value = JSON.parse(raw);
   if (value && typeof value === 'object' && (value.schemaVersion != null || Array.isArray(value.units))) return 'app-json';
   return 'json-other';
  } catch {
   return 'json-invalid';
  }
 }
 if (looksLikeCompact(raw)) return 'compact';
 if (NON_ENGLISH.test(raw)) return 'non-english';
 if (/listforge\.club|\blistforge\b/i.test(raw)) return 'listforge';
 if (/^\s*\+\+/m.test(raw) || /newrecruit\.eu|exported from new recruit/i.test(raw)) return 'new-recruit';
 if (looksLikeWarmindNative(raw)) return 'warmind-native';
 return 'official-app';
}

export function unsupportedFormatMessage(format) {
 if (format === 'non-english') return 'This paste looks like a non-English Warhammer App list. Switch the app language to English, then share it again as Official App English text.';
 if (format === 'listforge') return 'ListForge text was detected. Re-share from Warmind or the Warhammer App as Official App English text, or export WTC compact text (the list that starts with + FACTION KEYWORD).';
 if (format === 'new-recruit') return 'This looks like a New Recruit or BattleScribe roster, not WTC compact text. Export it as WTC compact (+ FACTION KEYWORD), or re-share from Warmind or the Warhammer App as Official App English text.';
 if (format === 'warmind-native') return 'This looks like a Warmind summary, not Official App text. In Warmind, share the list as Official App English text.';
 if (format === 'json-invalid') return 'This looks like JSON, but it could not be read. Paste a 40K Tactics schemaVersion 1 list or an Official App text export.';
 if (format === 'json-other') return 'This JSON is not a 40K Tactics roster (schemaVersion 1). Paste an Official App English text export or a list exported from this app.';
 if (format === 'empty') return 'Paste a Warhammer App army list first.';
 return null;
}

export function factionHintFromKeyword(value) {
 const parts = String(value ?? '').split(/\s+-\s+/).map(part => part.trim()).filter(Boolean);
 return parts.at(-1) || String(value ?? '').trim();
}

export function assessImportCommitBlock({declaredPoints, totalPoints, format} = {}) {
 if (declaredPoints == null || totalPoints == null) return null;
 const diff = Math.abs(totalPoints - declaredPoints);
 if (!diff) return null;
 const ratio = declaredPoints > 0 ? diff / declaredPoints : 1;
 if (!(diff > 100 || ratio > 0.10)) return null;
 const cause = format === 'compact'
  ? 'Compact format was read, but the parsed total does not match the stated total.'
  : 'Parsed points differ greatly from the stated total. A compact paste, a non-English export, or dropped lines often causes this.';
 return cause + ' Imported units total ' + totalPoints + ' points; the list states ' + declaredPoints +
  ' (' + diff + ' points, ' + Math.round(ratio * 100) + '% apart). Re-share from Warmind or the Warhammer App as Official App English text.';
}

function formatPoints(value) {
 return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + ' Points';
}

function splitGearList(text) {
 return String(text ?? '').split(/\s*(?:,|&)\s*/).map(part => part.trim()).filter(Boolean);
}

function addGearToken(unit, token, fallbackQty = 1) {
 const text = String(token ?? '').trim();
 if (!text || /^warlord$/i.test(text)) {
  if (/^warlord$/i.test(text)) unit.warlord = true;
  return;
 }
 const match = text.match(/^(?:(\d+)\s*[x×]\s+)?(.+)$/);
 const name = (match?.[2] ?? text).trim();
 if (/^warlord$/i.test(name)) { unit.warlord = true; return; }
 const qty = match?.[1] ? Number(match[1]) : fallbackQty;
 if (Number.isInteger(qty) && qty > 0) unit.wargear.push({qty, name});
}

function addWithLine(unit, qty, list) {
 for (const token of splitGearList(list)) addGearToken(unit, token, qty);
}

function addDetachmentNames(target, raw) {
 const cleaned = String(raw ?? '').replace(/\s*\([^)]*\)\s*$/, '').trim();
 if (!cleaned || cleaned === '—' || cleaned === '-') return;
 for (const part of cleaned.split(/\s*(?:\/|,|&)\s*|\s+and\s+/i)) {
  const name = part.trim();
  if (name && name !== '—' && !target.includes(name)) target.push(name);
 }
}

function leaderIndex(units, spec) {
 const text = String(spec ?? '').trim();
 const char = text.match(/Char\s*(\d+)/i);
 if (char) {
  const label = 'char' + char[1];
  const index = units.findIndex(unit => String(unit.charLabel ?? '').toLowerCase() === label);
  if (index >= 0) return index;
 }
 const name = text.replace(/^Char\d+\s*:\s*/i, '').replace(/\s*\([^)]*\)\s*$/, '').trim().toLowerCase();
 return units.findIndex(unit => unit.name.toLowerCase() === name);
}

function emitUnit(unit, role) {
 const lines = [unit.models + 'x ' + unit.name + ' (' + unit.points + ' Points)'];
 if (unit.warlord) lines.push('  • Warlord');
 if (role === 'leader') lines.push('  • Attached as: Leader (Character)');
 if (role === 'bodyguard') lines.push('  • Attached as: Bodyguard');
 if (unit.nickname) lines.push('  • Custom name: ' + unit.nickname);
 if (unit.enhancement) lines.push('Enhancement: ' + unit.enhancement);
 for (const gear of unit.wargear) lines.push('  • ' + gear.qty + 'x ' + gear.name);
 return lines.join('\n');
}

const UNIT_LINE = /^(?:(Char\d+):\s*)?(\d+)\s*[x×]\s+(.+?)\s*\(\s*(\d[\d,]*)\s*pts?\.?\s*\)\s*(?::\s*(.*))?$/i;

/**
 * Rewrite a WTC compact / full paste into Official App text the existing parser understands.
 * Returns unitCount 0 when the header is compact but no unit lines were recognized.
 */
export function translateCompactRoster(text) {
 const lines = String(text ?? '').split(/\r?\n/);
 const detachments = [];
 const skipped = [];
 const units = [];
 let declared = null;
 let factionHint = null;
 let forceDisposition = null;
 let warlordSpec = null;
 let current = null;
 let seenUnit = false;
 for (const raw of lines) {
  const line = raw.trim();
  if (!line || /^\++\s*$/.test(line)) continue;
  if (line.startsWith('+')) {
   const faction = line.match(/^\+\s*FACTION KEYWORD:\s*(.+)$/i);
   const detachment = line.match(/^\+\s*DETACHMENT:\s*(.+)$/i);
   const disposition = line.match(/^\+\s*FORCE DISPOSITION:\s*(.+)$/i);
   const total = line.match(/^\+\s*TOTAL ARMY POINTS:\s*(\d[\d,]*)/i);
   const limit = line.match(/^\+\s*POINTS LIMIT:\s*(\d[\d,]*)/i);
   const warlord = line.match(/^\+\s*WARLORD:\s*(.+)$/i);
   if (faction) factionHint = factionHintFromKeyword(faction[1]);
   else if (detachment) addDetachmentNames(detachments, detachment[1]);
   else if (disposition) forceDisposition = disposition[1].trim();
   else if (total) declared = Number(total[1].replaceAll(',', ''));
   else if (limit && declared == null) declared = Number(limit[1].replaceAll(',', ''));
   else if (warlord) warlordSpec = warlord[1].trim();
   continue;
  }
  if (!seenUnit && line.startsWith('&')) continue;
  if (/^(?:CHARACTER|CHARACTERS|BATTLELINE|OTHER DATASHEETS|DEDICATED TRANSPORTS|ALLIED UNITS|ATTACHED UNITS)$/i.test(line)) continue;
  const enhancement = line.match(/^(?:Enhancement|Upgrade):\s*(.+)$/i);
  if (enhancement && current) {
   current.enhancement = enhancement[1].replace(/\s*\(\+?\s*\d[\d,]*\s*pts?\.?\s*\)\s*$/i, '').trim();
   continue;
  }
  const led = line.match(/^Led by:\s*(.+)$/i);
  if (led && current) { current.ledBy = led[1].trim(); continue; }
  const withLine = line.match(/^(\d+)\s+with\s+(.+)$/i);
  if (withLine && current) { addWithLine(current, Number(withLine[1]), withLine[2]); continue; }
  const bullet = line.match(/^[•◦*]\s*(?:(\d+)\s*[x×]\s+)?(.+)$/);
  if (bullet && current) {
   const rest = bullet[2].trim();
   const nested = rest.match(/^(\d+)\s+with\s+(.+)$/i);
   if (nested) addWithLine(current, Number(nested[1]), nested[2]);
   else {
    const inline = rest.match(/^([^:]+):\s*(.+)$/);
    if (inline && !/^\d/.test(rest)) addWithLine(current, bullet[1] ? Number(bullet[1]) : 1, inline[2]);
    else addGearToken(current, rest, bullet[1] ? Number(bullet[1]) : 1);
   }
   continue;
  }
  const named = line.match(/^(?:custom name|unit nickname|nickname|unit name|named)\s*[:–-]\s*(.+)$/i);
  if (named && current) {
   current.nickname = named[1].trim().replace(/\s+/g, ' ').slice(0, 40);
   continue;
  }
  const unit = line.match(UNIT_LINE);
  if (unit) {
   seenUnit = true;
   current = {
    charLabel: unit[1] || null,
    models: Number(unit[2]),
    name: unit[3].trim(),
    points: Number(unit[4].replaceAll(',', '')),
    wargear: [],
    warlord: false,
    enhancement: null,
    ledBy: null
   };
   if (unit[5]) for (const token of splitGearList(unit[5])) addGearToken(current, token, 1);
   units.push(current);
   continue;
  }
  skipped.push(line);
 }
 if (warlordSpec) {
  const index = leaderIndex(units, warlordSpec);
  if (index >= 0) units[index].warlord = true;
 }
 const bodyguardsOf = new Map();
 units.forEach((unit, index) => {
  if (!unit.ledBy) return;
  const leader = leaderIndex(units, unit.ledBy);
  if (leader < 0 || leader === index) return;
  if (!bodyguardsOf.has(leader)) bodyguardsOf.set(leader, []);
  bodyguardsOf.get(leader).push(index);
 });
 const emitted = new Set();
 const body = [];
 let group = 0;
 function emitAttached(leaderIdx) {
  if (emitted.has(leaderIdx)) return;
  group += 1;
  body.push('ATTACHED UNITS', '', 'Attached unit ' + group, '', emitUnit(units[leaderIdx], 'leader'), '');
  for (const bodyguard of bodyguardsOf.get(leaderIdx) ?? []) {
   body.push(emitUnit(units[bodyguard], 'bodyguard'), '');
   emitted.add(bodyguard);
  }
  emitted.add(leaderIdx);
 }
 for (let index = 0; index < units.length; index += 1) {
  if (emitted.has(index)) continue;
  if (bodyguardsOf.has(index)) { emitAttached(index); continue; }
  const owning = [...bodyguardsOf.entries()].find(([, list]) => list.includes(index));
  if (owning) { emitAttached(owning[0]); continue; }
  body.push(emitUnit(units[index], null), '');
  emitted.add(index);
 }
 const stated = declared ?? units.reduce((sum, unit) => sum + unit.points, 0);
 const header = ['Imported list (' + formatPoints(stated) + ')'];
 if (factionHint) header.push(factionHint);
 for (const name of detachments) header.push(name + ' (1 Detachment Point)');
 if (forceDisposition) header.push('Force Disposition: ' + forceDisposition);
 header.push('');
 return {text: header.concat(body).join('\n'), skipped, unitCount: units.length, factionHint, declaredPoints: declared};
}
