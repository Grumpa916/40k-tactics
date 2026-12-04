import test from 'node:test';
import assert from 'node:assert/strict';
import {findArmyUnitCandidates,findRosterUnitCandidates} from '../../src/data/army-unit-catalog.js';
import {filterCatalog} from '../../src/ui/army-builder-view.js';
import {importWarhammerAppRoster} from '../../src/state/warhammer-app-roster-import.js';
import {validateArmyRoster} from '../../src/rules/army-roster-validation.js';
import {assessRosterLoadoutReadiness} from '../../src/rules/roster-loadout-readiness.js';
import {resolveBuilderUnitCost} from '../../src/rules/army-builder-cost.js';
import {assessSavedUnitCost} from '../../src/rules/roster-rules-data-validation.js';
import {assessAssignedAgents} from '../../src/rules/assigned-agents.js';
const faction='Adeptus Custodes';
const allies=()=>findRosterUnitCandidates({faction}).filter(u=>u.allyCategory);
const make=(slug,models=1,id=slug)=>({id,name:slug,datasheetId:'imperial-agents:'+slug,modelCount:models,points:65});
test('roster-only catalog exposure is limited to Custodes',()=>{
 assert.equal(allies().length,4);
 assert.equal(findArmyUnitCandidates({faction}).some(u=>u.allyCategory),false);
 assert.equal(findRosterUnitCandidates({faction:'Space Marines'}).some(u=>u.allyCategory),false);
 assert.equal(findRosterUnitCandidates({faction:'Tyranids'}).some(u=>u.allyCategory),false);
 assert.equal(filterCatalog({current:{faction,pointsLimit:2000,units:[]},unitSearch:'Immolator'})[0].id,'imperial-agents:sisters-of-battle-immolator');
});
test('compact allied list imports exact identities and keeps roster-only gate',()=>{
 const text=['+ FACTION KEYWORD: Imperium - Adeptus Custodes','+ TOTAL ARMY POINTS: 335pts','10x Battle Sisters Squad (110 pts)','1x Immolator (120 pts)','1x Imperial Rhino (65 pts)','1x Ministorum Priest (40 pts)'].join('\n');
 const r=importWarhammerAppRoster({text,faction,name:'Allies',id:'allies',pointsLimit:2000});
 assert.equal(r.roster.units.length,4);assert.equal(r.totalPoints,335);
 assert.ok(r.roster.units.every(u=>u.datasheetId?.startsWith('imperial-agents:')&&u.alliedFaction==='Imperial Agents'));
 assert.ok(r.roster.units.every(u=>!u.datasheet.keywords.includes('Adeptus Custodes')));
 assert.equal(assessRosterLoadoutReadiness(r.roster).battleReady,false);
 assert.equal(r.commitBlocked,false);
});
test('official-app allied section matches and rejects two requisitioned units at 2000',()=>{
 const r=importWarhammerAppRoster({text:'Example (220 Points)\nAdeptus Custodes\nStrike Force (2000 Points)\nALLIED UNITS\nSisters of Battle Squad (110 Points)\nSisters of Battle Squad (110 Points)',faction,name:'Cap',id:'cap',pointsLimit:2000});
 assert.equal(r.roster.units.length,2);assert.ok(r.commitBlocked);assert.match(r.commitBlockReason,/requisitioned limit/);
 assert.ok(validateArmyRoster(r.roster).issues.some(x=>x.includes('requisitioned limit')));
});
test('transport pricing includes reviewed upgrade and copy order',()=>{
 const a=make('sisters-of-battle-immolator');a.points=120;a.equippedWargear=[{name:'Twin multi-melta',quantity:1}];
 assert.equal(resolveBuilderUnitCost(a,{units:[a]}).points,120);
 const peers=[0,1,2].map(i=>({...a,id:'earlier'+i}));
 assert.equal(resolveBuilderUnitCost(a,{units:[...peers,a]}).points,130);
 assert.equal(resolveBuilderUnitCost(a,{units:[a]},[{name:'Twin multi-melta',quantity:2}]).points,null);
 assert.equal(assessSavedUnitCost(allies().find(x=>x.id===a.datasheetId),a,{units:[a]}).status,'unverified');
 const rhino=make('imperial-rhino');
 assert.equal(resolveBuilderUnitCost(rhino,{units:[0,1,2].map(i=>({...rhino,id:'r'+i}))}).points,75);
});
test('unknown battle size is reviewed, known non-Imperium and unknown Agents rejected',()=>{
 const a=make('ministorum-priest');
 assert.ok(assessAssignedAgents({faction,units:[a]}).warnings.some(x=>x.includes('battle size')));
 assert.ok(assessAssignedAgents({faction,pointsLimit:2000,units:[a,{name:'Alien',datasheet:{keywords:['Xenos']}}]}).issues.some(x=>x.includes('Imperium')));
 assert.ok(assessAssignedAgents({faction,pointsLimit:2000,units:[{name:'Unknown',alliedFaction:'Imperial Agents'}]}).issues.length);
});
