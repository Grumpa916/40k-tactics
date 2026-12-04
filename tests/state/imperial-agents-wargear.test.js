import test from 'node:test';
import assert from 'node:assert/strict';
import {IMPERIAL_AGENTS_SISTERS_CATALOG as catalog} from '../../src/data/imperial-agents-sisters-catalog.js';
import {getTyranidWargearRuleSet,getTyranidWargearSelections} from '../../src/data/tyranid-wargear-rules.js';
import {createWargearChoiceState,chooseWargear,readWargearChoiceState,checkWargearChoice} from '../../src/rules/army-wargear-choices.js';
import {buildManualWargearLoadout,validateWargearLoadout} from '../../src/rules/wargear-loadout-validation.js';
import {renderWargearEditor} from '../../src/ui/army-wargear-editor.js';
import {resolveBuilderUnitCost} from '../../src/rules/army-builder-cost.js';
import {importWarhammerAppRoster} from '../../src/state/warhammer-app-roster-import.js';
import {assessRosterLoadoutReadiness} from '../../src/rules/roster-loadout-readiness.js';
const u=slug=>{const c=catalog.find(x=>x.id==='imperial-agents:'+slug);return {id:slug,datasheetId:c.id,name:c.name,modelCount:c.defaultModelCount,points:c.defaultPoints,datasheet:structuredClone(c.datasheet)}};
const build=(unit,state)=>buildManualWargearLoadout(unit,readWargearChoiceState(unit,state));
const n=(items,name)=>items.find(x=>x.name===name)?.quantity??0;
test('all four have legal defaults, shared editor and reviewed profile mappings',()=>{
 for(const c of catalog){
  const unit=u(c.id.split(':')[1]);assert.ok(getTyranidWargearRuleSet(c.id));
  const built=build(unit,createWargearChoiceState(unit));assert.equal(built.loadoutValidation.status,'rules-reviewed-valid',JSON.stringify(built.loadoutValidation));
  const profiles=new Set(c.datasheet.weapons.map(w=>w.name));
  for(const s of getTyranidWargearSelections(c.id))for(const p of s.profiles)assert.ok(profiles.has(p),p);
  assert.match(renderWargearEditor(unit),/Selected wargear/);
  assert.equal(assessRosterLoadoutReadiness({units:[{...unit,...built}]}).battleReady,false);
 }
});
test('Sisters replacement slots and extra melee restrictions; reload preserves mixed selections',()=>{
 const unit=u('sisters-of-battle-squad');let st=createWargearChoiceState(unit);
 st=chooseWargear(unit,st,'sister-superior-ranged:0','Plasma pistol');
 st=chooseWargear(unit,st,'battle-sister-special:0','Meltagun');
 st=chooseWargear(unit,st,'battle-sister-heavy-or-special:0','Multi-melta');
 st.optional['Power weapon']=1;st.optional['Simulacrum Imperialis']=1;
 const b=build(unit,st);assert.equal(b.loadoutValidation.status,'rules-reviewed-valid');
 assert.equal(n(b.equippedWeapons,'Boltgun'),7);assert.equal(n(b.equippedWeapons,'Bolt pistol'),10);
 assert.equal(n(b.equippedWeapons,'Close combat weapon'),10);assert.equal(n(b.equippedWeapons,'Plasma pistol - standard'),1);assert.equal(n(b.equippedWeapons,'Plasma pistol - supercharge'),1);
 assert.equal(n(b.equippedWeapons,'Simulacrum Imperialis'),0);
 const reload=createWargearChoiceState({...unit,...b,wargearSlotAssignments:st.assignments});
 assert.deepEqual(reload.assignments,st.assignments);assert.equal(reload.needsReview,false);
 assert.match(checkWargearChoice(unit,st,'battle-sister-special:0','Multi-melta'),/Not an option/);
 st.optional['Chainsword']=1;assert.equal(build(unit,st).loadoutValidation.status,'rules-invalid');
});
test('Superior second pistol is distinct from ten mandatory pistols; no excessive special weapons',()=>{
 const unit=u('sisters-of-battle-squad');let st=createWargearChoiceState(unit);
 st=chooseWargear(unit,st,'sister-superior-ranged:0','Bolt pistol');
 st=chooseWargear(unit,st,'battle-sister-special:0','Meltagun');
 st=chooseWargear(unit,st,'battle-sister-heavy-or-special:0','Meltagun');
 const b=build(unit,st);assert.equal(n(b.equippedWeapons,'Bolt pistol'),11);assert.equal(n(b.equippedWeapons,'Meltagun'),2);
 assert.deepEqual(createWargearChoiceState({...unit,...b,wargearSlotAssignments:st.assignments}).assignments,st.assignments);
 const invalid={...unit,...b,equippedWargear:b.equippedWargear.map(x=>x.name==='Meltagun'?{...x,quantity:3}:x)};
 assert.equal(validateWargearLoadout(invalid).status,'rules-invalid');
});
test('Immolator turret replaces rather than adds; missile count and surcharge',()=>{
 const unit=u('sisters-of-battle-immolator');let st=createWargearChoiceState(unit);
 st=chooseWargear(unit,st,'turret-weapon:0','Twin multi-melta');st.optional['Hunter-killer missile']=1;
 const b=build(unit,st);assert.equal(b.loadoutValidation.status,'rules-reviewed-valid');assert.equal(n(b.equippedWeapons,'Immolation flamers'),0);assert.equal(n(b.equippedWeapons,'Twin multi-melta'),1);
 assert.equal(resolveBuilderUnitCost(unit,{units:[unit]},readWargearChoiceState(unit,st)).points,120);
 st.optional['Hunter-killer missile']=2;assert.equal(build(unit,st).loadoutValidation.status,'rules-invalid');
 const rhino=u('imperial-rhino');const rs=createWargearChoiceState(rhino);rs.optional['Hunter-killer missile']=1;assert.equal(build(rhino,rs).loadoutValidation.status,'rules-reviewed-valid');
});
test('Priest selects a complete pair or vindictor; both profiles retained across phases',()=>{
 const unit=u('ministorum-priest');let st=createWargearChoiceState(unit);
 const base=build(unit,st);assert.equal(n(base.equippedWeapons,'Zealot’s vindictor - ranged'),1);assert.equal(n(base.equippedWeapons,'Zealot’s vindictor - melee'),1);
 st=chooseWargear(unit,st,'priest-loadout:0','Holy pistol and Power weapon');const b=build(unit,st);
 assert.equal(b.loadoutValidation.status,'rules-reviewed-valid');assert.equal(n(b.equippedWeapons,'Holy pistol'),1);assert.equal(n(b.equippedWeapons,'Power weapon'),1);assert.equal(b.equippedWeapons.length,2);
});
test('text import folds Priest pair once and flags single component',()=>{
 const parse=gear=>importWarhammerAppRoster({text:'Example (40 Points)\nAdeptus Custodes\nStrike Force (2000 Points)\nALLIED UNITS\nMinistorum Priest (40 Points)\n'+gear,faction:'Adeptus Custodes',name:'Priest',id:'priest',pointsLimit:2000}).roster.units[0];
 const both=parse('• 1x Holy pistol\n• 1x Power weapon');assert.equal(both.loadoutValidation.status,'rules-reviewed-valid');assert.equal(n(both.equippedWeapons,'Holy pistol'),1);assert.equal(n(both.equippedWeapons,'Power weapon'),1);
 const partial=parse('• 1x Holy pistol');assert.notEqual(partial.loadoutValidation.status,'rules-reviewed-valid');
});
test('allied export without gear is explicitly pending review',()=>{
 const r=importWarhammerAppRoster({text:'Example (110 Points)\nAdeptus Custodes\nStrike Force (2000 Points)\nALLIED UNITS\nSisters of Battle Squad (110 Points)',faction:'Adeptus Custodes',name:'Sisters',id:'s',pointsLimit:2000});
 assert.equal(r.roster.units[0].loadoutValidation.status,'manual-selection-required');
});
