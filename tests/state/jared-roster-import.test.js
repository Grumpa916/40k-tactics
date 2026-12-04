import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { importWarhammerAppRoster } from '../../src/state/warhammer-app-roster-import.js';
import { assessRosterLoadoutReadiness } from '../../src/rules/roster-loadout-readiness.js';
import { matchWargearSelection, validateWargearLoadout } from '../../src/rules/wargear-loadout-validation.js';
import { ARMY_UNIT_CATALOG } from '../../src/data/army-unit-catalog.js';
import { renderWargearEditor } from '../../src/ui/army-wargear-editor.js';
import { createWargearChoiceState } from '../../src/rules/army-wargear-choices.js';

const fixture = () => readFile(new URL('../fixtures/space-marines-official-app.txt', import.meta.url), 'utf8');

function imported(text, id = 'jared') {
  return importWarhammerAppRoster({
    text, faction: 'Space Marines', name: 'Jared', pointsLimit: 2000, id
  }).roster;
}

test('Jared official list imports at 2000 points with only the Land Speeder gun left to pick', async () => {
  const roster = imported(await fixture());
  assert.equal(roster.units.length, 14);
  assert.equal(roster.units.reduce((sum, unit) => sum + unit.points, 0), 2000);
  const ready = assessRosterLoadoutReadiness(roster);
  assert.equal(ready.totals.blocking, 1);
  assert.equal(ready.battleReady, false);
  const blocked = ready.units.filter(unit => unit.blocking);
  assert.deepEqual(blocked.map(unit => unit.name), ['Land Speeder']);
  assert.match(blocked[0].reason, /Heavy bolter is not an 11th-edition option\. Choose Onslaught Gatling Cannon or Pyrecannon\./);
  const speeder = roster.units.find(unit => unit.name === 'Land Speeder');
  assert.deepEqual(speeder.equippedWargear.map(item => item.name).sort(), ['Armoured Impact', 'Multi-melta', 'Stormfury Missile Launcher']);
  assert.equal(speeder.equippedWargear.some(item => item.name === 'Onslaught Gatling Cannon'), false);
  const editor = renderWargearEditor({ ...speeder, builderWargearState: createWargearChoiceState(speeder) });
  assert.match(editor, /One choice/);
  assert.match(editor, /One tap selects it/);
  assert.match(editor, /value="Onslaught Gatling Cannon"/);
  assert.match(editor, /value="Pyrecannon"/);
  assert.doesNotMatch(editor, /value="Onslaught Gatling Cannon"[^>]*checked/);
  assert.doesNotMatch(editor, /value="Pyrecannon"[^>]*checked/);
});

test('Guilliman sword matching ignores apostrophes and a leading The', () => {
  const guilliman = ARMY_UNIT_CATALOG.find(unit => unit.name === 'Roboute Guilliman');
  for (const sourceName of ["The Emperor's Sword", 'The Emperor’s Sword', 'Emperor’s Sword', 'Emperors Sword']) {
    const matched = matchWargearSelection({
      datasheetId: guilliman.id, datasheet: guilliman.datasheet, sourceName
    });
    assert.equal(matched?.name, 'Emperor’s Sword', sourceName);
  }
  const roster = imported(`Space Marines
CHARACTERS
1x Roboute Guilliman (415 Points)
  • 1x Hand of Dominion
  • 1x The Emperor’s Sword`, 'guilliman');
  const unit = roster.units[0];
  assert.equal(unit.loadoutValidation.status, 'rules-reviewed-valid');
  assert.deepEqual(unit.unmatchedWargear ?? [], []);
  assert.equal(unit.equippedWargear.some(item => item.name === 'Emperor’s Sword'), true);
});

test('Librarian in Phobos Armour gains the omitted Smite profile', async () => {
  const roster = imported(await fixture(), 'librarian');
  const librarian = roster.units.find(unit => unit.name === 'Librarian in Phobos Armour');
  assert.equal(librarian.loadoutValidation.status, 'rules-reviewed-valid');
  const smite = librarian.equippedWargear.find(item => item.name === 'Smite');
  assert.equal(smite?.quantity, 1);
  assert.deepEqual(smite.profileNames, ['Smite - Witchfire', 'Smite - Focused Witchfire']);
});

test('split Thunder hammer and Storm shield lines become one combined choice', () => {
  const roster = imported(`Space Marines
OTHER DATASHEETS
5x Terminator Assault Squad (195 Points)
  • 5x Thunder hammer
  • 5x Storm shield
5x Deathwatch Terminator Squad (190 Points)
  • 3x Thunder hammer
  • 3x Storm shield
  • 2x Storm bolter
  • 2x Power fist`, 'hammers');
  const assault = roster.units.find(unit => unit.name === 'Terminator Assault Squad');
  assert.equal(assault.loadoutValidation.status, 'rules-reviewed-valid');
  assert.deepEqual(assault.equippedWargear.map(item => [item.name, item.quantity]), [
    ['Thunder Hammer and Storm Shield', 5]
  ]);
  assert.deepEqual(assault.unmatchedWargear ?? [], []);
  const deathwatch = roster.units.find(unit => unit.name === 'Deathwatch Terminator Squad');
  assert.equal(deathwatch.loadoutValidation.status, 'rules-reviewed-valid');
  assert.equal(deathwatch.equippedWargear.find(item => item.name === 'Thunder Hammer and Storm Shield')?.quantity, 3);
  assert.equal(deathwatch.equippedWargear.find(item => item.name === 'Storm Bolter and Power Fist')?.quantity, 2);
  assert.equal(validateWargearLoadout(deathwatch).status, 'rules-reviewed-valid');
});

test('omitted datasheet defaults fill Scout knives, Impulsor side guns, and Caladius lastrum', async () => {
  const roster = imported(await fixture(), 'defaults');
  const scouts = roster.units.find(unit => unit.name === 'Scout Squad');
  assert.equal(scouts.loadoutValidation.status, 'rules-reviewed-valid');
  assert.equal(scouts.equippedWargear.find(item => item.name === 'Combat Knife')?.quantity, 5);
  assert.equal(scouts.equippedWargear.find(item => item.name === 'Bolt Pistol')?.quantity, 5);
  for (const impulsor of roster.units.filter(unit => unit.name === 'Impulsor')) {
    assert.equal(impulsor.loadoutValidation.status, 'rules-reviewed-valid');
    assert.equal(impulsor.equippedWargear.find(item => item.name === 'Storm Bolters')?.quantity, 1);
    assert.equal(impulsor.equippedWargear.find(item => item.name === 'Bellicatus Missile Array')?.quantity, 1);
  }
  const custodes = importWarhammerAppRoster({
    text: await readFile(new URL('../fixtures/custodes-official-app.txt', import.meta.url), 'utf8'),
    faction: 'Adeptus Custodes', name: 'Custodes', pointsLimit: 2000, id: 'custodes'
  }).roster;
  const tank = custodes.units.find(unit => unit.name === 'Caladius Grav-Tank');
  assert.equal(tank.loadoutValidation.status, 'rules-reviewed-valid');
  assert.equal(tank.equippedWargear.find(item => item.name === 'Twin Lastrum Bolt Cannon')?.quantity, 1);
  assert.equal(assessRosterLoadoutReadiness(custodes).battleReady, true);
});
