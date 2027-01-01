import test from 'node:test';
import assert from 'node:assert/strict';
import { NECRONS_ARMY_CATALOG } from '../../src/data/necrons-army-catalog.js';
import { getNecronsWargearRuleSet } from '../../src/data/necrons-wargear-rules.js';
import { getDatasheetWeaponOptions, getEquippedWeaponReferences } from '../../src/rules/saved-roster-combat-profile.js';
import { buildManualWargearLoadout } from '../../src/rules/wargear-loadout-validation.js';

function fixture(id) {
 const c=NECRONS_ARMY_CATALOG.find(item=>item.id==='necrons:'+id);
 assert.ok(c);
 const roster={id:'r',name:c.name,datasheetId:c.id,datasheet:c.datasheet,modelCount:c.defaultModelCount};
 const unit={id:'u',ownerId:'p',status:'deployed',modelCount:roster.modelCount,
  metadata:{rosterUnitId:'r',datasheetId:c.id}};
 const state={phase:'shooting',history:[],units:[unit],armyRosters:{p:{faction:'Necrons',units:[roster]}}};
 return {roster,unit,state};
}
test('legacy fixed Necron equipment remains available as confirmed references',()=>{
 const {state,unit}=fixture('geomancer');
 assert.ok(getEquippedWeaponReferences(state,unit).length>0);
 assert.ok(getDatasheetWeaponOptions(state,unit).some(w=>w.name.includes('Tremorglaive')));
});
test('legacy unselected alternatives never become simultaneous attacks',()=>{
 const {state,unit,roster}=fixture('monolith');
 const names=()=>getDatasheetWeaponOptions(state,unit).map(w=>w.name);
 assert.ok(names().includes('Particle whip'));
 assert.ok(!names().includes('Death ray')&&!names().includes('Gauss flux arc'));
 const selected=buildManualWargearLoadout(roster,[
  {name:'Particle whip',quantity:1},{name:'Portal of exile',quantity:1},{name:'Death ray',quantity:4}
 ]);
 assert.equal(selected.loadoutValidation.status,'rules-reviewed-valid');
 Object.assign(roster,selected);
 assert.ok(names().includes('Death ray'));
 assert.ok(!names().includes('Gauss flux arc'));
});
test('C’tan fixed-profile provenance survives the catalog integration',()=>{
 for(const id of ['ctan-shard-of-the-nightbringer','ctan-shard-of-the-void-dragon']){
  const rule=getNecronsWargearRuleSet('necrons:'+id);
  assert.equal(rule.coverageSource,'local-datasheet-default-weapons');
  assert.equal(rule.reviewedAt,'2026-12-31');
  assert.match(rule.sourceUrl,/warhammer-community/);
  const {state,unit}=fixture(id);
  assert.ok(getEquippedWeaponReferences(state,unit).length>1);
 }
});
