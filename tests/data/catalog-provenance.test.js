import test from 'node:test';
import assert from 'node:assert/strict';
import { ARMY_UNIT_CATALOG } from '../../src/data/army-unit-catalog.js';
import { auditCatalogCombatProfiles } from '../../src/rules/catalog-combat-audit.js';

test('unresolved combat data stays confined to reviewed price-only entries',()=>{
  const reviewed = new Set(['damned-legionnaires','corvus-blackstar','deathwatch-veterans',
    'decimus-kill-team','fortis-kill-team','indomitor-kill-team','spectrus-kill-team',
    'talonstrike-kill-team','watch-captain-artemis','watch-master'].map(id=>'space-marines:'+id));
  for(const finding of auditCatalogCombatProfiles(ARMY_UNIT_CATALOG).repairRequired){
    assert.ok(reviewed.has(finding.unitId),finding.unitId);
    assert.equal(finding.field,'datasheet');
    const unit = ARMY_UNIT_CATALOG.find(u=>u.id===finding.unitId);
    assert.equal(unit.verificationStatus,'name-and-points-reference-only');
  }
  assert.ok(ARMY_UNIT_CATALOG.find(u=>u.id==='space-marines:deathwatch-terminator-squad')?.datasheet?.weapons.length);
});
