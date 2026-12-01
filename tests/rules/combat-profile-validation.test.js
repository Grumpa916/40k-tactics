import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAttackProfile } from '../../src/rules/combat-profile.js';
import { getDamageOutcomeDistribution } from '../../src/rules/damage-outcome-distribution.js';
import { inspectAttackDamageForecast } from '../../src/rules/attack-damage-forecast.js';
import { renderIncomingDamageForecast } from '../../src/ui/incoming-damage-forecast-view.js';
import { ARMY_UNIT_CATALOG } from '../../src/data/army-unit-catalog.js';
import { auditCatalogCombatProfiles } from '../../src/rules/catalog-combat-audit.js';
import { getCombatFormationWeaponOptions } from '../../src/rules/saved-roster-combat-profile.js';

const attacker={id:'mc',name:'Calgar',ownerId:'p2',status:'deployed',characteristics:{}};
const target={id:'pr1',name:'Prosecutor Squad 1',ownerId:'p1',status:'deployed',characteristics:{toughness:'3',save:'3+'}};
const weapon={id:'gauntlets',name:'Gauntlets of Ultramar',type:'ranged',characteristics:{attacks:'4',skill:'2+',strength:'5',ap:'-2',damage:'2',twinLinked:true}};
const state={phase:'shooting',units:[attacker,target],history:[],battle:{status:'active',round:5},turn:2,activePlayer:'p2',armyRosters:{}};
test('text-valued Calgar stats are normalized and give identical numeric damage forecasts',()=>{
  const profile=buildAttackProfile({attacker,target,weapon});
  assert.equal(profile.attacks,4);assert.equal(profile.hitTarget,2);assert.equal(profile.strength,5);
  assert.equal(profile.save,3);assert.equal(profile.ap,-2);
  const numeric={...weapon,characteristics:{...weapon.characteristics,attacks:4,skill:2,strength:5,ap:-2,damage:2}};
  assert.deepEqual(getDamageOutcomeDistribution({attacker,target,weapon}),getDamageOutcomeDistribution({attacker,target,weapon:numeric}));
  const result=inspectAttackDamageForecast(state,{attackerId:'mc',targetId:'pr1',weapon});
  assert.ok(Number.isFinite(result.forecast?.expectedDamage),result.reason);
});
test('missing or unsupported fields name the relevant weapon and target, without changing state',()=>{
  const invalid={...weapon,characteristics:{...weapon.characteristics,attacks:'?',damage:null}};
  const before=JSON.stringify(state);
  const result=inspectAttackDamageForecast(state,{attackerId:'mc',targetId:'pr1',weapon:invalid});
  assert.equal(result.forecast,null);
  assert.match(result.reason,/Calgar.*Gauntlets.*Prosecutor Squad 1.*attacks.*damage/);
  assert.match(renderIncomingDamageForecast(state,{attackerId:'mc',targetId:'pr1',weapon:invalid}),/attacks.*damage/);
  assert.equal(JSON.stringify(state),before);
});
test('catalog Calgar weapon can be resolved from saved roster data',()=>{
  const candidate=ARMY_UNIT_CATALOG.find(u=>u.id==='space-marines:marneus-calgar');
  assert.ok(candidate?.datasheet);
  const live={...attacker,metadata:{rosterUnitId:'calgar'}};
  const battle={...state,units:[live,target],armyRosters:{p2:{faction:'Space Marines',units:[{id:'calgar',datasheetId:candidate.id,datasheet:candidate.datasheet,modelCount:1,equippedWeapons:[{name:'Gauntlets of Ultramar',quantity:1}]}]}}};
  const option=getCombatFormationWeaponOptions(battle,live,{type:'ranged'}).find(w=>w.profileName==='Gauntlets of Ultramar');
  assert.ok(option);
  const result=inspectAttackDamageForecast(battle,{attackerId:'mc',targetId:'pr1',weapon:option});
  assert.ok(Number.isFinite(result.forecast?.expectedDamage),result.reason);
});
test('catalog inventory checks all factions and reports actionable gaps instead of inventing values',t=>{
  const report=auditCatalogCombatProfiles(ARMY_UNIT_CATALOG);
  assert.equal(Object.values(report.factions).reduce((n,x)=>n+x.units,0),ARMY_UNIT_CATALOG.length);
  assert.ok(report.factions['Adeptus Custodes'].weapons>0);
  assert.ok(report.factions['Space Marines'].weapons>0);
  assert.ok(report.factions.Tyranids.weapons>0);
  t.diagnostic(JSON.stringify(report));
  const sample=auditCatalogCombatProfiles([{id:'missing',name:'Missing',faction:'Test',datasheet:{characteristics:{Toughness:4,Save:'3+',Wounds:2},weapons:[{name:'Gun',range:'18"',skill:'3+',attacks:'?',strength:4,damage:1}]}}]);
  assert.ok(sample.issues.some(i=>i.weapon==='Gun'&&i.field==='attacks'));
  assert.ok(sample.issues.some(i=>i.weapon==='Gun'&&i.field==='ap'));
});

test('catalog audit keeps intentional exceptions distinct from genuine repair items',()=>{
  const report=auditCatalogCombatProfiles(ARMY_UNIT_CATALOG);
  const category=(id,field)=>report.classified.find(i=>i.unitId===id&&i.field===field)?.category;
  assert.equal(category('space-marines:drop-pod','weapons'),'intentionally-weaponless');
  assert.equal(category('tyranids:spore-mines','weapons'),'intentionally-weaponless');
  assert.equal(category('tyranids:mucolid-spores','weapons'),'intentionally-weaponless');
  assert.equal(category('space-marines:wardens-of-ultramar','toughness'),'manual-model-allocation');
  assert.equal(category('tyranids:hyperadapted-raveners','wounds'),'manual-model-allocation');
  assert.equal(category('space-marines:carab-culln-the-risen','datasheet'),'reference-only');
  assert.ok(report.repairRequired.some(i=>i.unitId==='tyranids:the-red-terror'&&i.field==='ap'));
  const missing=auditCatalogCombatProfiles([{id:'unknown',name:'Unknown',faction:'Test',datasheet:{characteristics:{Toughness:4,Save:'3+',Wounds:1},weapons:[]}}]);
  assert.ok(missing.repairRequired.some(i=>i.field==='weapons'));
  const bad=auditCatalogCombatProfiles([{id:'tyranids:hyperadapted-raveners',name:'Raveners',faction:'Test',datasheet:{characteristics:{Toughness:5,Save:'4+'},modelProfiles:[{Wounds:3},{}],weapons:[]}}]);
  assert.ok(bad.repairRequired.some(i=>i.field==='wounds'));
});
