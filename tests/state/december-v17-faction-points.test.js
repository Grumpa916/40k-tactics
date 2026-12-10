import test from 'node:test';
import assert from 'node:assert/strict';
import {DECEMBER_FACTION_POINTS,decemberPriceFor} from '../../src/data/mfm-points-december-v17.js';
import {ARMY_UNIT_CATALOG} from '../../src/data/army-unit-catalog.js';
import {resolveBuilderUnitCost} from '../../src/rules/army-builder-cost.js';
import {assessRosterRulesData,assessSavedUnitCost,revalidateRosterRulesData} from '../../src/rules/roster-rules-data-validation.js';
import {getRulesDataRevisionForFaction} from '../../src/data/rules-data-revisions.js';
import {getFactionDetachments} from '../../src/data/faction-detachments.js';
import {importWarhammerAppRoster} from '../../src/state/warhammer-app-roster-import.js';
import {getUnitUpgradeDefinition,hydrateLegacyCustodesUpgrades,reconcileUpgradePoints} from '../../src/rules/custodes-unit-upgrades.js';
import {getTyranidEnhancementDefinition,isEligibleTyranidEnhancementBearer} from '../../src/rules/tyranid-enhancements.js';
import {assessAlliedDetachments} from '../../src/rules/allied-detachments.js';
const candidate=id=>{const c=ARMY_UNIT_CATALOG.find(x=>x.id===id);assert.ok(c,id);return c;};
const unit=(id,n,models,gear=[])=>({id:n,datasheetId:id,modelCount:models,equippedWargear:gear});
const cost=(u,units=[u])=>resolveBuilderUnitCost(u,{units}).points;
const gear=(name,quantity)=>({name,quantity});
test('every published base-price row is represented in the unified catalog, without duplicate IDs',()=>{
 assert.equal(Object.keys(DECEMBER_FACTION_POINTS).length,179);
 assert.equal(new Set(ARMY_UNIT_CATALOG.map(c=>c.id)).size,ARMY_UNIT_CATALOG.length);
 for(const row of Object.values(DECEMBER_FACTION_POINTS)){
   const c=ARMY_UNIT_CATALOG.find(c=>c.id===row.id||c.name===row.name);
   assert.ok(c,row.name);
   assert.equal(c.officialPointsCrossCheck,'verified-december-v1.7-base-and-listed-paid-equipment',row.name);
   assert.deepEqual(c.pointsOptions,row.pointsOptions,row.name);
   assert.equal(c.pointsSourceUrl,row.sourceUrl);
 }
});
test('Custodes v1.7 base tiers, unchanged Allarus and revised upgrades',()=>{
 const allarus='adeptus-custodes:allarus-custodians',a=unit(allarus,'a',3),b=unit(allarus,'b',2),c=unit(allarus,'c',3);
 assert.deepEqual([a,b,c].map(u=>cost(u,[a,b,c])),[270,180,300]);
 const telemon='adeptus-custodes:telemon-heavy-dreadnought',ts=[1,2,3].map(i=>unit(telemon,'t'+i,1));
 assert.deepEqual(ts.map(u=>cost(u,ts)),[290,290,320]);
 assert.equal(candidate('adeptus-custodes:trajann-valoris').defaultPoints,280);
 assert.equal(candidate('adeptus-custodes:pallas-grav-attack').defaultPoints,125);
 assert.equal(getUnitUpgradeDefinition('Augury Uplink').points,40);
 assert.equal(cost(unit('adeptus-custodes:shield-captain','s',1,[gear('Praesidium Shield',1)])),215);
});
test('Space Marines and Deathwatch paid weapon counts and copy prices',()=>{
 const a='space-marines:aggressor-squad',as=[1,2,3].map(i=>unit(a,'a'+i,6));
 assert.deepEqual(as.map(u=>cost(u,as)),[190,190,190]);
 const d=unit('space-marines:deathwatch-terminator-squad','d',10,[gear('Thunder Hammer and Storm Shield',10)]);
 assert.equal(cost(d),500);
 const m=unit(d.datasheetId,'m',5,[gear('Thunder Hammer and Storm Shield',1),gear('Storm Bolter and Chainfist',1),gear('Plasma Cannon and Power Fist',1),gear('Cyclone Missile Launcher and Storm Bolter and Power Fist',1),gear('Storm Bolter and Power Fist',1)]);
 assert.equal(cost(m),225);
 const imp=unit('space-marines:impulsor','i',1,[gear('Bellicatus Missile Array',1)]);
 assert.equal(cost(imp),95);
 assert.equal(cost({...imp,equippedWargear:[gear('Bellicatus Missile Array',1),gear('Shield Dome',1)]}),null);
 assert.equal(cost(unit('space-marines:terminator-squad','t',10,[gear('Chainfist',2),gear('Cyclone Missile Launcher and Storm Bolter',2)])),430);
});
test('Tyranids exact copy tiers and paid guns',()=>{
 const id='tyranids:screamer-killer',s=[1,2,3].map(i=>unit(id,'s'+i,1));
 assert.deepEqual(s.map(u=>cost(u,s)),[125,125,135]);
 assert.equal(cost(unit('tyranids:tyrannofex','t',1,[gear('Rupture cannon',1)])),190);
 assert.equal(cost(unit('tyranids:carnifexes','c',2,[gear('Heavy venom cannon',2)])),190);
 assert.equal(cost(unit('tyranids:hive-tyrant','h',1,[gear('Heavy venom cannon',1)])),205);
 assert.equal(getFactionDetachments('Tyranids').find(x=>x.name==='Unending Swarm').detachmentPoints,1);
 const enhanced=getTyranidEnhancementDefinition('Enhanced Senses');
 assert.equal(enhanced.points,10);
 assert.equal(enhanced.upgrade,true);
 assert.equal(isEligibleTyranidEnhancementBearer({datasheetId:'tyranids:carnifexes'},enhanced),true);
 assert.equal(isEligibleTyranidEnhancementBearer({datasheetId:'tyranids:hive-tyrant',keywords:['Monster','Character']},enhanced),false);
});
test('old saved roster totals remain unchanged and obsolete pricing is flagged',()=>{
 const c=candidate('adeptus-custodes:trajann-valoris'),u={...unit(c.id,'t',1),points:265},r={faction:'Adeptus Custodes',units:[u]};
 const before=JSON.stringify(r);
 assert.equal(assessSavedUnitCost(c,u,r).status,'mismatch');
 assert.equal(JSON.stringify(r),before);
 const current=getRulesDataRevisionForFaction(r.faction);
 assert.equal(current.points.revision,'2026-12-09');
 const saved={...current,points:{...current.points,revision:'2026-10-14'}};
 assert.equal(assessRosterRulesData({...r,rulesDataRevision:saved}).status,'review-required');
 const dw=candidate('space-marines:deathwatch-terminator-squad');
 assert.equal(assessSavedUnitCost(dw,{...unit(dw.id,'d',5),points:190},{units:[]}).status,'unverified');
});
test('official Deathwatch Support limits known chapter allies by category not total points',()=>{
 const kt={...unit('space-marines:deathwatch-terminator-squad','t',10),points:500,alliedFaction:'Deathwatch'};
 const ch={...unit('space-marines:watch-master','w',1),points:105,alliedFaction:'Deathwatch'};
 const r={faction:'Space Marines',detachments:['Deathwatch Support'],units:[kt,ch]};
 assert.deepEqual(assessAlliedDetachments(r).issues,[]);
 assert.ok(assessAlliedDetachments({...r,units:[kt,ch,{...kt,id:'t2'}]}).issues.some(x=>x.code==='allied-kill-team-cap'));
 assert.ok(assessAlliedDetachments({...r,units:[kt,ch,{...ch,id:'w2'}]}).issues.some(x=>x.code==='allied-character-cap'));
 assert.ok(assessAlliedDetachments({...r,faction:'Adeptus Custodes'}).issues.some(x=>x.code==='allied-detachment-required'));
});

test('price-less December imports use actual copy order, not a repeated first-copy default',()=>{
 const imported=importWarhammerAppRoster({text:'Adeptus Custodes\nOTHER DATASHEETS\nTelemon Heavy Dreadnought\nTelemon Heavy Dreadnought\nTelemon Heavy Dreadnought',faction:'Adeptus Custodes',id:'dec-copy-import',name:'Copy prices'});
 assert.deepEqual(imported.roster.units.map(u=>u.points),[290,290,320]);
});
test('paid gear is inferred only from confirmed equipment and old explicit totals remain review-required',()=>{
 const old=importWarhammerAppRoster({text:'Space Marines\nOTHER DATASHEETS\nDeathwatch Terminator Squad (380 Points)\n  • 10x Thunder Hammer and Storm Shield',faction:'Space Marines',id:'old-shield',name:'Old'});
 assert.equal(old.roster.units[0].points,380);
 assert.equal(assessRosterRulesData(old.roster).status,'review-required');
 const before=JSON.stringify(old.roster);
 const review=revalidateRosterRulesData(old.roster);
 assert.equal(review.status,'review-required');
 assert.equal(review.roster.units[0].points,380);
 assert.equal(JSON.stringify(old.roster),before);
 const current=importWarhammerAppRoster({text:'Space Marines\nOTHER DATASHEETS\n10x Deathwatch Terminator Squad\n  • 10x Thunder Hammer and Storm Shield',faction:'Space Marines',id:'new-shield',name:'New'});
 assert.equal(current.roster.units[0].points,500);
});
test('explicit historical Moritoi record survives hydration/import without adopting December cost',()=>{
 const d={id:'t',name:'Telemon Heavy Dreadnought',datasheetId:'adeptus-custodes:telemon-heavy-dreadnought',modelCount:1,points:310,
   notes:'Telemon Heavy Dreadnought (310 Points)\n  • 1x Augury Uplink'};
 const r={faction:'Adeptus Custodes',detachments:['Might of the Moritoi'],units:[d]};
 const before=JSON.stringify(r),h=hydrateLegacyCustodesUpgrades(r);
 assert.equal(h.units[0].points,310);
 assert.equal(h.units[0].basePoints,280);
 assert.equal(h.units[0].unitUpgrades[0].points,30);
 assert.equal(JSON.stringify(r),before);
 const imported=reconcileUpgradePoints({...d,unitUpgrades:[{name:'Augury Uplink',points:40}]});
 assert.equal(imported.points,310);
 assert.equal(imported.unitUpgrades[0].points,30);
 assert.equal(assessSavedUnitCost(candidate(d.datasheetId),imported,{units:[imported]}).status,'mismatch');
});
