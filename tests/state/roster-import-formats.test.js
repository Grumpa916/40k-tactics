import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { detectArmyListFormat, importDetectedArmyList, importWarhammerAppRoster, inferWarhammerAppFaction } from '../../src/state/warhammer-app-roster-import.js';
import { formatWarhammerImportPreview } from '../../src/ui/warhammer-import-preview.js';

async function fixture(name) {
 return readFile(new URL('../fixtures/' + name, import.meta.url), 'utf8');
}

function byName(roster, name) {
 return roster.units.filter(unit => unit.name === name);
}

test('official and compact Custodes pastes share units, points, leaders, detachments and enhancements', async () => {
 const official = importWarhammerAppRoster({text: await fixture('custodes-official-app.txt'), faction: 'Adeptus Custodes', name: 'Custodes', pointsLimit: 2000, id: 'custodes-app'});
 const compact = importWarhammerAppRoster({text: await fixture('custodes-compact.txt'), faction: 'Adeptus Custodes', name: 'Custodes compact', pointsLimit: 2000, id: 'custodes-compact'});
 for (const result of [official, compact]) {
  assert.equal(result.roster.units.length, 10);
  assert.equal(result.totalPoints, 2000);
  assert.equal(result.declaredPoints, 2000);
  assert.equal(result.commitBlocked, false);
  assert.deepEqual(result.roster.detachments, ["Lions of the Emperor", "Might of the Moritoi", "Emperor's Chosen"]);
  const trajann = byName(result.roster, 'Trajann Valoris')[0];
  const led = result.roster.units.find(unit => unit.attachedLeaderIds?.includes(trajann.id));
  assert.equal(trajann.isWarlord, true);
  assert.equal(trajann.points, 265);
  assert.equal(trajann.attachedToBodyguardId, led.id);
  assert.equal(led.name, 'Allarus Custodians');
  assert.equal(led.modelCount, 3);
  assert.equal(led.points, 270);
  assert.match(led.notes, /Castellan Axe/);
  assert.match(led.notes, /Vexilla/);
  assert.equal(byName(result.roster, 'Allarus Custodians').length, 2);
  assert.equal(byName(result.roster, 'Allarus Custodians').filter(unit => !unit.attachedLeaderIds).length, 1);
  const telemon = byName(result.roster, 'Telemon Heavy Dreadnought')[0];
  const galatus = byName(result.roster, 'Contemptor-Galatus Dreadnought')[0];
  assert.equal(telemon.points, 310);
  assert.equal(galatus.points, 250);
  assert.ok(telemon.unitUpgrades.some(item => item.name === 'Augury Uplink'));
  assert.ok(galatus.unitUpgrades.some(item => item.name === 'Memento Moritoi'));
  assert.deepEqual(byName(result.roster, 'Prosecutor Squad').map(unit => unit.points), [45, 45]);
  assert.equal(byName(result.roster, 'Witchseeker Squad')[0].modelCount, 5);
  assert.equal(byName(result.roster, 'Witchseeker Squad')[0].points, 60);
  assert.equal(byName(result.roster, 'Caladius Grav-Tank')[0].points, 230);
  assert.equal(byName(result.roster, 'Venatari with Kinetic Destroyers')[0].points, 255);
  assert.equal(byName(result.roster, 'Venatari with Kinetic Destroyers')[0].modelCount, 3);
  assert.ok(result.skippedLines.some(line => /spare dice/i.test(line)));
 }
 assert.equal(official.format, 'official-app');
 assert.equal(compact.format, 'compact');
 assert.equal(inferWarhammerAppFaction(await fixture('custodes-compact.txt')), 'Adeptus Custodes');
});

test('official and compact Space Marine pastes share units, points, leaders and detachments', async () => {
 const official = importWarhammerAppRoster({text: await fixture('space-marines-official-app.txt'), faction: 'Space Marines', name: 'Marines', pointsLimit: 2000, id: 'sm-app'});
 const compact = importWarhammerAppRoster({text: await fixture('space-marines-compact.txt'), faction: 'Space Marines', name: 'Marines compact', pointsLimit: 2000, id: 'sm-compact'});
 for (const result of [official, compact]) {
  assert.equal(result.roster.units.length, 14);
  assert.equal(result.totalPoints, 2000);
  assert.equal(result.declaredPoints, 2000);
  assert.equal(result.commitBlocked, false);
  assert.deepEqual(result.roster.detachments, ['Assault Brethren', 'Terminator Storm Force', 'Deathwatch Support']);
  const guilliman = byName(result.roster, 'Roboute Guilliman')[0];
  const calgar = byName(result.roster, 'Marneus Calgar')[0];
  const led = result.roster.units.find(unit => unit.attachedLeaderIds?.includes(calgar.id));
  assert.equal(guilliman.isWarlord, true);
  assert.equal(guilliman.points, 415);
  assert.equal(guilliman.attachedToBodyguardId ?? null, null);
  assert.equal(calgar.points, 180);
  assert.equal(calgar.attachedToBodyguardId, led.id);
  assert.equal(led.name, 'Terminator Assault Squad');
  assert.equal(led.modelCount, 5);
  assert.equal(led.points, 195);
  assert.match(led.notes, /thunder hammer/i);
  assert.equal(byName(result.roster, 'Librarian in Phobos Armour')[0].points, 75);
  assert.deepEqual(byName(result.roster, 'Eradicator Squad with Melta Rifles').map(unit => unit.points), [100, 100]);
  assert.equal(byName(result.roster, 'Inceptor Squad')[0].points, 130);
  assert.equal(byName(result.roster, 'Scout Squad')[0].points, 65);
  assert.deepEqual(byName(result.roster, 'Impulsor').map(unit => unit.points), [70, 70]);
  assert.match(byName(result.roster, 'Impulsor')[0].notes, /Bellicatus/);
  assert.equal(byName(result.roster, 'Land Speeder')[0].points, 105);
  assert.deepEqual(byName(result.roster, 'Deathwatch Terminator Squad').map(unit => unit.points), [190, 190]);
  assert.equal(byName(result.roster, 'Heavy Intercessor Squad')[0].points, 115);
 }
});

test('compact junk and large point gaps are rejected or blocked with a cause', async () => {
 const bad = await fixture('bad-paste-compact.txt');
 assert.equal(detectArmyListFormat(bad), 'compact');
 assert.throws(() => importWarhammerAppRoster({text: bad, faction: 'Adeptus Custodes', name: 'Bad', id: 'bad'}), /compact format detected/i);
 assert.throws(() => importWarhammerAppRoster({text: bad, faction: 'Adeptus Custodes', name: 'Bad', id: 'bad'}), /Official App English/i);
 const skewed = importWarhammerAppRoster({
  text: 'Example (2,000 Points)\nAdeptus Custodes\nCHARACTERS\nTrajann Valoris (265 Points)\nAllarus Custodians (270 Points)\nUnlisted Brick (4000 Points)',
  faction: 'Adeptus Custodes', name: 'Skewed', id: 'skewed'
 });
 assert.equal(skewed.commitBlocked, true);
 assert.match(skewed.commitBlockReason, /2000|2,000|stated/i);
 assert.match(skewed.commitBlockReason, /Official App English/i);
 assert.equal(skewed.totalPoints, 4535);
});

test('non-English, ListForge, New Recruit and Warmind-native pastes explain what to export instead', () => {
 assert.throws(() => importWarhammerAppRoster({
  text: 'Adeptus Custodes\nTaille de la bataille : Force de frappe (2 000 points)\nPERSONNAGES\nTrajann Valoris (265 points)',
  faction: 'Adeptus Custodes', name: 'French', id: 'fr'
 }), /English/i);
 assert.throws(() => importWarhammerAppRoster({
  text: 'ListForge roster\nhttps://listforge.club/list/abc\nTrajann Valoris 265',
  faction: 'Adeptus Custodes', name: 'Forge', id: 'forge'
 }), /ListForge/i);
 assert.throws(() => importWarhammerAppRoster({
  text: '++ Army Roster (Imperium - Adeptus Custodes) [2000pts] ++\n+ HQ +\nTrajann Valoris [265pts]',
  faction: 'Adeptus Custodes', name: 'BS', id: 'bs'
 }), /New Recruit|WTC compact/i);
 assert.throws(() => importWarhammerAppRoster({
  text: 'Warmind list\nhttps://warmind.online/lists/xyz\nAdeptus Custodes — 2000 pts',
  faction: 'Adeptus Custodes', name: 'Warmind', id: 'warmind'
 }), /Warmind/i);
});

test('non-bulleted Enhancement lines are kept and format detection routes JSON', () => {
 const parsed = importWarhammerAppRoster({
  text: 'Adeptus Custodes\nOTHER DATASHEETS\nContemptor-Galatus Dreadnought (250 Points)\nEnhancement: Memento Moritoi\n  • 1x Warblade',
  faction: 'Adeptus Custodes', name: 'Enhancement', id: 'enh'
 });
 const galatus = parsed.roster.units[0];
 assert.equal(galatus.importedEnhancement, 'Memento Moritoi');
 assert.ok(galatus.unitUpgrades.some(item => item.name === 'Memento Moritoi'));
 assert.match(galatus.notes, /Enhancement: Memento Moritoi/);
 const json = JSON.stringify({schemaVersion: 1, id: 'old', name: 'Saved', faction: 'Tyranids', units: [{id: 'u', name: 'Termagants', modelCount: 10, points: 60}]});
 assert.equal(detectArmyListFormat(json), 'app-json');
 let n = 0;
 const detected = importDetectedArmyList({text: json, createId: () => 'id-' + (++n), createdAt: 'now'});
 assert.equal(detected.format, 'app-json');
 assert.equal(detected.roster.units[0].name, 'Termagants');
 assert.equal(detected.roster.units[0].points, 60);
});

test('import preview lists points, wargear, the attached leader, totals and skipped lines', async () => {
 const parsed = importWarhammerAppRoster({text: await fixture('custodes-official-app.txt'), faction: 'Adeptus Custodes', name: 'Preview', id: 'preview'});
 const html = formatWarhammerImportPreview(parsed);
 assert.match(html, /2000 parsed \/ 2000 stated/);
 assert.match(html, /Trajann Valoris/);
 assert.match(html, /265/);
 assert.match(html, /leads Allarus Custodians|led by Trajann Valoris/);
 assert.match(html, /Castellan Axe|Vexilla/);
 assert.match(html, /Augury Uplink/);
 assert.match(html, /Skipped lines/);
 assert.match(html, /bring spare dice/);
 assert.match(html, /Lions of the Emperor/);
});

function custodesPaste(body, total = 265) {
 return `Host (${total} Points)\n\nAdeptus Custodes\nLions of the Emperor (1 Detachment Point)\n\nCHARACTERS\n\n${body}\n`;
}

test('custom unit names become nicknames without changing the matched datasheet', () => {
 const parenthetical = importWarhammerAppRoster({
  text: custodesPaste('1x Anchor (Trajann Valoris) (265 Points)\n  • Warlord'),
  faction: 'Adeptus Custodes', name: 'Named', pointsLimit: 265, id: 'named'
 });
 const trajann = parenthetical.roster.units[0];
 assert.equal(trajann.name, 'Trajann Valoris');
 assert.equal(trajann.nickname, 'Anchor');
 assert.equal(trajann.datasheetId, 'adeptus-custodes:trajann-valoris');
 assert.equal(trajann.isWarlord, true);
 assert.equal(parenthetical.unrecognized.length, 0);
 assert.equal((trajann.unmatchedWargear ?? []).some(item => /anchor/i.test(item.sourceName)), false);

 const lined = importWarhammerAppRoster({
  text: custodesPaste('1x Trajann Valoris (265 Points)\n  • Custom name: The Captain-General\n  • Warlord'),
  faction: 'Adeptus Custodes', name: 'Lined', pointsLimit: 265, id: 'lined'
 });
 const linedTrajann = lined.roster.units[0];
 assert.equal(linedTrajann.name, 'Trajann Valoris');
 assert.equal(linedTrajann.nickname, 'The Captain-General');
 assert.equal((linedTrajann.unmatchedWargear ?? []).length, 0);

 const compact = importWarhammerAppRoster({
  text: '+++++++++++++++++++++++++++++++++++++++++++++++\n+ FACTION KEYWORD: Imperium - Adeptus Custodes\n+ DETACHMENT: Lions of the Emperor\n+ TOTAL ARMY POINTS: 265pts\n+\n+ WARLORD: Char1: Trajann Valoris\n+++++++++++++++++++++++++++++++++++++++++++++++\n\nChar1: 1x Anchor (Trajann Valoris) (265 pts)\n',
  faction: 'Adeptus Custodes', name: 'Compact named', pointsLimit: 265, id: 'compact-named'
 });
 assert.equal(compact.format, 'compact');
 assert.equal(compact.roster.units[0].name, 'Trajann Valoris');
 assert.equal(compact.roster.units[0].nickname, 'Anchor');
 assert.equal(compact.roster.units[0].datasheetId, 'adeptus-custodes:trajann-valoris');

 const compactLine = importWarhammerAppRoster({
  text: '+++++++++++++++++++++++++++++++++++++++++++++++\n+ FACTION KEYWORD: Imperium - Adeptus Custodes\n+ DETACHMENT: Lions of the Emperor\n+ TOTAL ARMY POINTS: 265pts\n+++++++++++++++++++++++++++++++++++++++++++++++\n\nChar1: 1x Trajann Valoris (265 pts)\nCustom name: The Captain-General\n',
  faction: 'Adeptus Custodes', name: 'Compact line', pointsLimit: 265, id: 'compact-line'
 });
 assert.equal(compactLine.roster.units[0].nickname, 'The Captain-General');
 assert.equal(compactLine.roster.units[0].name, 'Trajann Valoris');

 const longName = 'North-west objective holder with a very long label';
 const truncated = importWarhammerAppRoster({
  text: custodesPaste(`1x Trajann Valoris (265 Points)\n  • Unit nickname: ${longName}`),
  faction: 'Adeptus Custodes', name: 'Long', pointsLimit: 265, id: 'long-name'
 });
 assert.equal(truncated.roster.units[0].nickname, longName.slice(0, 40).trim());

 const plain = importWarhammerAppRoster({
  text: custodesPaste('1x Trajann Valoris (265 Points)'),
  faction: 'Adeptus Custodes', name: 'Plain', pointsLimit: 265, id: 'plain'
 });
 assert.equal(plain.roster.units[0].nickname, undefined);

 const unknown = importWarhammerAppRoster({
  text: custodesPaste('1x Anchor (Not A Datasheet) (10 Points)', 10),
  faction: 'Adeptus Custodes', name: 'Unknown', pointsLimit: 10, id: 'unknown-name'
 });
 assert.equal(unknown.roster.units[0].datasheetId, null);
 assert.equal(unknown.roster.units[0].nickname, undefined);
 assert.match(unknown.roster.units[0].name, /Anchor \(Not A Datasheet\)/);
});
