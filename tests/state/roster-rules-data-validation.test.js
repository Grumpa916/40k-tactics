import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createArmyRoster } from '../../src/state/army-roster-library.js';
import { importWarhammerAppRoster } from '../../src/state/warhammer-app-roster-import.js';
import { findArmyUnitCandidates } from '../../src/data/army-unit-catalog.js';
import { createRulesDataRevisionStamp, getRulesDataRevisionForFaction } from '../../src/data/rules-data-revisions.js';
import { assessRosterRulesData, revalidateRosterRulesData } from '../../src/rules/roster-rules-data-validation.js';

function tyranidCandidate(id) {
  return findArmyUnitCandidates({ faction: 'Tyranids' }).find((candidate) => candidate.id === id);
}

function legacyHiveTyrant(points = 195) {
  const candidate = tyranidCandidate('tyranids:hive-tyrant');
  return createArmyRoster({
    id: 'legacy', name: 'Legacy Tyranids', faction: 'Tyranids', pointsLimit: 2000,
    units: [{
      id: 'ht', name: 'Hive Tyrant', modelCount: 1, points,
      pointsOptions: candidate.pointsOptions, datasheetId: candidate.id, datasheet: candidate.datasheet,
      equippedWargear:[{name:'Monstrous bonesword and lash whip',quantity:1},{name:'Monstrous scything talons',quantity:1}],
      dataSource: { status: candidate.verificationStatus }
    }]
  });
}

test('current Tyranid rules revision tracks faction pack, live points revision and local catalog revision separately', () => {
  const revision = getRulesDataRevisionForFaction('Tyranids');
  assert.equal(revision.edition, '11th');
  assert.equal(revision.factionRules.version, '1.3');
  assert.equal(revision.points.revision, '2026-12-09');
  assert.equal(revision.catalog.revision, '2026-12-09-points.1');
  assert.match(revision.revisionId, /gw-points-v1\.7-2026-12-09/);
});

test('legacy tracked-faction roster loads normally but requires one explicit revalidation', () => {
  const roster = legacyHiveTyrant();
  assert.equal(roster.schemaVersion, 1);
  assert.equal(roster.rulesDataRevision, null);
  const assessment = assessRosterRulesData(roster);
  assert.equal(assessment.status, 'review-required');
  assert.match(assessment.reasons[0], /predates rules-data revision tracking/i);
});

test('revalidation refreshes a compatible legacy roster and records the current revision without changing schema version', () => {
  const result = revalidateRosterRulesData(legacyHiveTyrant(), { updatedAt: '2026-10-22T23:00:00.000Z' });
  assert.equal(result.status, 'current');
  assert.deepEqual(result.issues, []);
  assert.equal(result.roster.schemaVersion, 1);
  assert.equal(result.roster.rulesDataRevision.revisionId, getRulesDataRevisionForFaction('Tyranids').revisionId);
  assert.equal(result.roster.units[0].dataSource.rulesDataRevisionId, result.roster.rulesDataRevision.revisionId);
  assert.match(result.roster.units[0].dataSource.pointsSourceName, /9 December 2026/);
  assert.equal(assessRosterRulesData(result.roster).status, 'current');
});

test('revalidation refuses to stamp a roster whose saved points do not match current catalog options', () => {
  const result = revalidateRosterRulesData(legacyHiveTyrant(999));
  assert.equal(result.status, 'review-required');
  assert.ok(result.issues.some((issue) => /expected 195 pts/i.test(issue)));
  assert.equal(result.roster.rulesDataRevision, null);
});

test('changed points or catalog revisions are surfaced instead of silently accepted', () => {
  const stamp = createRulesDataRevisionStamp('Tyranids');
  stamp.points.revision = '2026-09-30';
  stamp.catalog.revision = '2026-10-12';
  const roster = createArmyRoster({ ...legacyHiveTyrant(), rulesDataRevision: stamp });
  const assessment = assessRosterRulesData(roster);
  assert.equal(assessment.status, 'review-required');
  assert.ok(assessment.reasons.some((reason) => /Munitorum Field Manual revision changed/i.test(reason)));
  assert.ok(assessment.reasons.some((reason) => /Local reviewed catalog changed/i.test(reason)));
});

test('large historical Warhammer App Tyranid export retains costs and needs December revalidation', async () => {
  const text = await readFile(new URL('../fixtures/warhammer-app-large-validation-roster.txt', import.meta.url), 'utf8');
  const imported = importWarhammerAppRoster({ text, faction: 'Tyranids', name: 'Current fixture', pointsLimit: 3000, id: 'current' });
  assert.equal(assessRosterRulesData(imported.roster).status, 'review-required');
  assert.equal(imported.roster.rulesDataRevision.points.revision, '2026-12-09');
  const saved=imported.roster.units.map(u=>u.points);
  const revalidated = revalidateRosterRulesData(imported.roster);
  assert.equal(revalidated.status, 'review-required');
  assert.ok(revalidated.issues.some(s=>/Broodlord.*expected 85 pts/i.test(s)));
  assert.ok(revalidated.issues.some(s=>/Exocrine.*expected 145 pts/i.test(s)));
  assert.deepEqual(revalidated.roster.units.map(u=>u.points),saved);
  assert.equal(imported.totalPoints,7025);
});

test('untracked factions remain usable without pretending they have versioned rules data', () => {
  const roster = createArmyRoster({ id: 'custom', name: 'Custom', faction: 'Other / custom', units: [] });
  assert.equal(assessRosterRulesData(roster).status, 'untracked');
});
