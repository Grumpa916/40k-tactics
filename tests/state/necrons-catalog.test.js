import test from 'node:test';
import assert from 'node:assert/strict';
import { NECRONS_ARMY_CATALOG } from '../../src/data/necrons-army-catalog.js';
import { getFactionDetachments } from '../../src/data/faction-detachments.js';
import { getTyranidWargearRuleSet, getTyranidWargearSelections } from '../../src/data/tyranid-wargear-rules.js';
import { getEligibleBodyguards, attachLeaderToBodyguard } from '../../src/state/leader-bodyguard-attachments.js';
import { findArmyUnitCandidates } from '../../src/data/army-unit-catalog.js';
import { resolveBuilderUnitCost } from '../../src/rules/army-builder-cost.js';
import { getRulesDataRevisionForFaction } from '../../src/data/rules-data-revisions.js';
import { createWargearChoiceState, readWargearChoiceState, chooseWargearBaseline, canSetOptionalWargear } from '../../src/rules/army-wargear-choices.js';
import { buildManualWargearLoadout, validateWargearLoadout } from '../../src/rules/wargear-loadout-validation.js';
import { renderWargearEditor } from '../../src/ui/army-wargear-editor.js';
import { createArmyUnitEditorController } from '../../src/ui/army-unit-editor-controller.js';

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
  const rules=getTyranidWargearRuleSet(c.id);assert.ok(rules,c.name);
  for(const choice of getTyranidWargearSelections(c.id))
   for(const profile of choice.profiles)assert.ok(c.datasheet.weapons.some(w=>w.name===profile),c.name+' / '+profile);
 }
 assert.ok(getTyranidWargearRuleSet('necrons:overlord'));
});
const loadout=(name,update=state=>state)=>{
 const u=unit(name,'loadout'),state=update(createWargearChoiceState(u),u);
 return buildManualWargearLoadout(u,readWargearChoiceState(u,state));
};
test('every Necron default build has a legal loadout and only its selected attack profiles',()=>{
 for(const c of NECRONS_ARMY_CATALOG){
  const u=unit(c.name,'default'),result=buildManualWargearLoadout(u,readWargearChoiceState(u,createWargearChoiceState(u)));
  assert.equal(result.loadoutValidation.status,'rules-reviewed-valid',`${c.name}: ${result.loadoutValidation.errors.join(', ')}`);
 }
 const barge=loadout('Annihilation Barge');
 assert.ok(barge.equippedWeapons.some(w=>w.name==='Gauss cannon'));
 assert.ok(!barge.equippedWeapons.some(w=>w.name==='Tesla cannon'));
 const ark=loadout('Ghost Ark');
 assert.equal(ark.equippedWeapons.find(w=>w.name==='Gauss flayer array').quantity,2);
 const vault=loadout('Tesseract Vault');
 assert.ok(!vault.equippedWeapons.some(w=>w.name==='Antimatter Meteor'));
});
test('unit-wide replacements, composite weapons, and optional equipment are enforced',()=>{
 const mono=unit('Monolith','m');
 const mixed=[{name:'Gauss flux arc',quantity:2},{name:'Death ray',quantity:2},{name:'Particle whip',quantity:1},{name:'Portal of exile',quantity:1}];
 assert.equal(validateWargearLoadout({...mono,equippedWargear:mixed}).status,'rules-invalid');
 const deathRays=loadout('Monolith',(state,u)=>chooseWargearBaseline(u,state,'arc','Death ray'));
 assert.equal(deathRays.loadoutValidation.status,'rules-reviewed-valid');
 assert.equal(deathRays.equippedWeapons.find(w=>w.name==='Death ray').quantity,4);
 assert.ok(!deathRays.equippedWeapons.some(w=>w.name==='Gauss flux arc'));
 const overlord=unit('Overlord','o');
 const defaultState=createWargearChoiceState(overlord);
 assert.equal(canSetOptionalWargear(overlord,defaultState,'Resurrection orb',1),false);
 assert.match(renderWargearEditor(overlord),/data-wargear-toggle="Resurrection orb"[^>]*disabled/);
 defaultState.optional['Resurrection orb']=1;
 assert.equal(validateWargearLoadout({...overlord,equippedWargear:readWargearChoiceState(overlord,defaultState)}).status,'rules-invalid');
 defaultState.assignments['weapons:0']='Staff of light';
 const unorb={...defaultState,optional:{...defaultState.optional,'Resurrection orb':0}};
 assert.equal(canSetOptionalWargear(overlord,unorb,'Resurrection orb',1),true);
 const orb=buildManualWargearLoadout(overlord,readWargearChoiceState(overlord,defaultState));
 assert.equal(orb.loadoutValidation.status,'rules-reviewed-valid');
 assert.ok(!orb.equippedWeapons.some(w=>w.name==='Tachyon arrow'));
 assert.ok(!orb.equippedWeapons.some(w=>w.name==='Resurrection orb'));
 assert.ok(orb.equippedWargear.some(w=>w.name==='Resurrection orb'));
});
test('Spyder beamers are equipped in pairs and Wraiths cannot carry two ranged weapons per model',()=>{
 const spyder=unit('Canoptek Spyders','s');
 const state=createWargearChoiceState(spyder);
 assert.match(renderWargearEditor(spyder),/aria-label="Add 2 Particle beamer"/);
 state.optional['Particle beamer']=1;
 assert.equal(validateWargearLoadout({...spyder,equippedWargear:readWargearChoiceState(spyder,state)}).status,'rules-invalid');
 state.optional['Particle beamer']=2;
 assert.equal(buildManualWargearLoadout(spyder,readWargearChoiceState(spyder,state)).loadoutValidation.status,'rules-reviewed-valid');
 const wraith=unit('Canoptek Wraiths','w');
 const w=createWargearChoiceState(wraith);
 w.optional['Particle caster']=wraith.modelCount;
 assert.equal(canSetOptionalWargear(wraith,w,'Transdimensional beamer',1),false);
 w.optional['Transdimensional beamer']=1;
 assert.equal(validateWargearLoadout({...wraith,equippedWargear:readWargearChoiceState(wraith,w)}).status,'rules-invalid');
});
test('Spyder touch step adds two beamers and respects the available models',()=>{
 const spyder=unit('Canoptek Spyders','touch');
 const root={contains:()=>true,querySelector:()=>null};
 const editor=createArmyUnitEditorController(root,{getUnit:()=>spyder,getRoster:()=>({units:[spyder]}),render:()=>{}});
 const button={disabled:false,matches:selector=>selector==='[data-wargear-step]',getAttribute:name=>name==='data-wargear-step'?'1':name==='data-wargear-optional'?'Particle beamer':null};
 const event={target:{closest:()=>button},preventDefault:()=>{}};
 assert.equal(editor.handleClick(event),true);
 assert.equal(editor.getDraft(spyder).builderWargearState.optional['Particle beamer'],2);
 editor.handleClick(event);
 assert.equal(editor.getDraft(spyder).builderWargearState.optional['Particle beamer'],2);
});
