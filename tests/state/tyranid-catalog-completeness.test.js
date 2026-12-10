import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { findArmyUnitCandidates } from '../../src/data/army-unit-catalog.js';
import { assessSavedUnitCost } from '../../src/rules/roster-rules-data-validation.js';
import { importWarhammerAppRoster } from '../../src/state/warhammer-app-roster-import.js';

const catalog = () => findArmyUnitCandidates({ faction: 'Tyranids' });

test('all Tyranid catalog entries have reviewed datasheet and points metadata', () => {
  const missing = catalog().filter((candidate) =>
    candidate.verificationStatus !== 'source-reviewed' ||
    !candidate.datasheet ||
    !candidate.datasheet.characteristics ||
    !Array.isArray(candidate.datasheet.weapons) ||
    !Array.isArray(candidate.datasheet.abilities) ||
    !Array.isArray(candidate.pointsOptions) ||
    candidate.pointsOptions.length === 0
  ).map((candidate) => ({
    id: candidate.id,
    name: candidate.name,
    status: candidate.verificationStatus,
    hasDatasheet: Boolean(candidate.datasheet),
    hasCharacteristics: Boolean(candidate.datasheet?.characteristics),
    hasWeapons: Array.isArray(candidate.datasheet?.weapons),
    hasAbilities: Array.isArray(candidate.datasheet?.abilities),
    pointsOptions: candidate.pointsOptions?.length ?? 0
  }));
  assert.deepEqual(missing, []);
  assert.equal(catalog().length, 57);
});

test('large historical Warhammer App roster has complete profile coverage and exact known December price differences', async () => {
  const text = await readFile(new URL('../fixtures/warhammer-app-large-validation-roster.txt', import.meta.url), 'utf8');
  const result = importWarhammerAppRoster({
    text,
    faction: 'Tyranids',
    name: 'Tyranid completeness audit',
    pointsLimit: 3000,
    id: 'tyranid-completeness-audit'
  });
  const candidates = new Map(catalog().map((candidate) => [candidate.name, candidate]));

  const missingProfiles = result.roster.units.filter((unit) => !candidates.get(unit.name)?.datasheet)
    .map((unit) => unit.name);
  assert.deepEqual(missingProfiles, []);

  const stalePoints = result.roster.units.filter((unit) => {
    const candidate = candidates.get(unit.name);
    return candidate && assessSavedUnitCost(candidate,unit,result.roster).status==='mismatch';
  }).map((unit) => ({ name: unit.name, models: unit.modelCount, importedPoints: unit.points, knownOptions: candidates.get(unit.name)?.pointsOptions ?? [] }));
  assert.deepEqual(stalePoints.map(u=>[u.name,u.importedPoints]).sort((a,b)=>a[0].localeCompare(b[0])),[['Broodlord',80],['Exocrine',135],['Genestealers',75],['Harpy',185],['Old One Eye',130],['Venomthropes',55]]);
  // The historical Carnifex export lists more replacement weapons than its
  // reviewed slots permit, so its paid-wargear cost is unresolved, not matched.
  const carnifex=result.roster.units.find(u=>u.name==='Carnifexes');
  assert.equal(assessSavedUnitCost(candidates.get(carnifex.name),carnifex,result.roster).status,'unverified');
  assert.ok(result.importReport.entries.some(e=>e.name==='Carnifexes'&&e.kind==='points-unverified'));
  assert.equal(carnifex.points,180);
  assert.equal(result.totalPoints,7025,'historical export total stays intact');

  const unverifiedLoadouts = result.roster.units.filter((unit) => unit.loadoutValidation?.status === 'unverified')
    .map((unit) => ({ name: unit.name, errors: unit.loadoutValidation?.errors ?? [] }));
  assert.deepEqual(unverifiedLoadouts, []);
});

test('Tyranid entries outside the large fixture keep their reviewed current costs and Legends flags', () => {
  const candidates = new Map(catalog().map((candidate) => [candidate.name, candidate]));
  const expected = [
    ['Deathleaper', 1, 80, false],
    ['Malanthrope', 1, 75, true],
    ['Barbed Hierodule', 1, 340, true],
    ['Dimachaeron', 1, 200, true],
    ['Scythed Hierodule', 1, 330, true],
    ['Sky-slasher Swarms', 3, 60, true]
  ];
  for (const [name, models, points, legends] of expected) {
    const candidate = candidates.get(name);
    assert.ok(candidate, `${name} must remain in the Tyranid catalog`);
    assert.ok(candidate.pointsOptions.some((option) => option.models === models && option.points === points), `${name} cost must remain reviewed`);
    assert.equal(Boolean(candidate.datasheet?.legends), legends, `${name} Legends status must remain correct`);
  }
});
