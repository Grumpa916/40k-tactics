import test from 'node:test';
import assert from 'node:assert/strict';
import { ARMY_UNIT_CATALOG } from '../../src/data/army-unit-catalog.js';
import { SPACE_MARINES_DATASHEET_DATA } from '../../src/data/space-marines-datasheet-data.js';
import { auditCatalogCombatProfiles } from '../../src/rules/catalog-combat-audit.js';

test('bundled Marine projection retains per-profile source credits', () => {
  const profiles = Object.entries(SPACE_MARINES_DATASHEET_DATA);
  assert.ok(profiles.length > 0);
  for (const [name, sheet] of profiles) {
    assert.match(sheet.sourceName, /OpenHammer.*BSData/, name);
    assert.equal(sheet.sourceUrl, 'https://github.com/EshanPrakash/openhammer-api', name);
  }
});

test('unresolved combat data stays confined to reviewed price-only entries', () => {
  const reviewed = new Set([
    'damned-legionnaires', 'corvus-blackstar', 'deathwatch-veterans',
    'decimus-kill-team', 'fortis-kill-team', 'indomitor-kill-team', 'spectrus-kill-team',
    'talonstrike-kill-team', 'watch-captain-artemis', 'watch-master'
  ].map(id => 'space-marines:' + id));
  const report = auditCatalogCombatProfiles(ARMY_UNIT_CATALOG);
  for (const finding of report.repairRequired) {
    assert.ok(reviewed.has(finding.unitId), finding.unitId);
    assert.equal(finding.field, 'datasheet', finding.unitId);
    const unit = ARMY_UNIT_CATALOG.find(u => u.id === finding.unitId);
    assert.equal(unit.verificationStatus, 'name-and-points-reference-only', finding.unitId);
  }
});

test('Deathwatch Terminators retain a separate combat profile', () => {
  const unit = ARMY_UNIT_CATALOG.find(u => u.id === 'space-marines:deathwatch-terminator-squad');
  assert.ok(unit?.datasheet?.weapons.length);
});
