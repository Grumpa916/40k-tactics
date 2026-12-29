import test from 'node:test';
import assert from 'node:assert/strict';
import { NECRONS_ARMY_CATALOG } from '../../src/data/necrons-army-catalog.js';
import { getFactionDetachments } from '../../src/data/faction-detachments.js';
import { getTyranidWargearRuleSet, getTyranidWargearSelections } from '../../src/data/tyranid-wargear-rules.js';
import { getEligibleBodyguards, attachLeaderToBodyguard } from '../../src/state/leader-bodyguard-attachments.js';
import { findArmyUnitCandidates } from '../../src/data/army-unit-catalog.js';
import { resolveBuilderUnitCost } from '../../src/rules/army-builder-cost.js';
import { getRulesDataRevisionForFaction } from '../../src/data/rules-data-revisions.js';

const unit=(name,id)=>{const c=findArmyUnitCandidates({faction:'Necrons',query:name})[0];return {...c,id,datasheetId:c.id,modelCount:c.defaultModelCount,points:c.defaultPoints};};
test('Necron catalog has distinct priced entries and twelve current detachments',()=>{
 assert.equal(NECRONS_ARMY_CATALOG.length,52);
 assert.equal(new Set(NECRONS_ARMY_CATALOG.map(c=>c.id)).size,52);
 assert.equal(getFactionDetachments('Necrons').length,12);
 assert.equal(getRulesDataRevisionForFaction('Necrons').factionRules.version,'1.4');
 for(const c of NECRONS_ARMY_CATALOG){assert.ok(c.pointsOptions.length);assert.ok(c.datasheet);assert.ok(c.pointsSourceUrl.startsWith('https://40k-rules.'));}
});
test('Necron tier prices resolve by copy and size',()=>{
 const a=unit('Canoptek Wraiths','a'),b=unit('Canoptek Wraiths','b');
 assert.equal(resolveBuilderUnitCost(a,{units:[a,b]}).points,95);
 assert.equal(resolveBuilderUnitCost(b,{units:[a,b]}).points,115);
 assert.equal(unit('Necron Warriors','w').defaultPoints,80);
});
test('Necron leader and support may join the same eligible bodyguard',()=>{
 const warriors=unit('Necron Warriors','w'),lord=unit('Overlord','l'),chrono=unit('Chronomancer','s'),other=unit('Plasmancer','s2');
 let roster={units:[warriors,lord,chrono,other]};
 roster=attachLeaderToBodyguard(roster,'l','w');
 roster=attachLeaderToBodyguard(roster,'s','w');
 assert.equal(getEligibleBodyguards(roster.units?roster:{},'s2').length,0);
 assert.equal(roster.units[0].attachedLeaderIds.length,2);
});
test('reviewed Necron weapon choices map to actual reference profiles',()=>{
 for(const c of NECRONS_ARMY_CATALOG){
  const rules=getTyranidWargearRuleSet(c.id);if(!rules)continue;
  for(const choice of getTyranidWargearSelections(c.id))
   for(const profile of choice.profiles)assert.ok(c.datasheet.weapons.some(w=>w.name===profile),c.name+' / '+profile);
 }
 assert.equal(getTyranidWargearRuleSet('necrons:overlord'),null);
});
