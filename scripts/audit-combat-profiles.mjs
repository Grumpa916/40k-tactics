import { ARMY_UNIT_CATALOG } from '../src/data/army-unit-catalog.js';
import { auditCatalogCombatProfiles } from '../src/rules/catalog-combat-audit.js';
const report=auditCatalogCombatProfiles(ARMY_UNIT_CATALOG);
console.log(JSON.stringify(report,null,2));
