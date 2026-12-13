import test from 'node:test';
import assert from 'node:assert/strict';
import { findArmyUnitCandidates } from '../../src/data/army-unit-catalog.js';
import { createArmyUnitEditorController } from '../../src/ui/army-unit-editor-controller.js';
import { renderWargearEditor } from '../../src/ui/army-wargear-editor.js';
import { readWargearChoiceState } from '../../src/rules/army-wargear-choices.js';
import { buildManualWargearLoadout } from '../../src/rules/wargear-loadout-validation.js';

const cases=[
 ['heavy-intercessor-squad',5,'heavy-intercessor-ranged',{'Heavy Bolt Rifle':5,'Bolt Pistol':5,'Ceramite Fists':5}],
 ['eradicator-squad-with-melta-rifles',3,'rifle',{'Melta Rifle':3,'Bolt Pistol':3,'Ceramite Fists':3}],
 ['inceptor-squad',3,'inceptor-ranged',{'Assault Bolters':3,'Ceramite Fists':3}],
 ['terminator-squad',5,'terminator-trooper-ranged',{'Storm Bolter':5,'Power Fist':5}]
];
for(const [slug,modelCount,slotId,expected] of cases){
 test('Default weapons button repairs incomplete '+slug+' draft without mutating saved unit',()=>{
  const candidate=findArmyUnitCandidates({faction:'Space Marines'}).find(c=>c.id==='space-marines:'+slug);
  assert.ok(candidate);
  const unit={...candidate,id:'unit',datasheetId:candidate.id,modelCount,
   equippedWargear:[],loadoutValidation:{status:'manual-selection-required',choicePrompt:{slotId}}};
  const before=JSON.stringify(unit);
  let redraws=0;
  const button={disabled:false,matches:s=>s==='[data-wargear-defaults]'};
  const container={querySelector:()=>null,contains:n=>n===button};
  const controller=createArmyUnitEditorController(container,{getUnit:()=>unit,getRoster:()=>({faction:'Space Marines',units:[unit]}),render:()=>redraws++});
  const draft=controller.getDraft(unit);
  assert.match(renderWargearEditor(draft),/data-wargear-defaults/);
  assert.equal(controller.handleClick({target:{closest:()=>button},preventDefault(){}}),true);
  assert.equal(redraws,1);
  const selections=readWargearChoiceState(draft,draft.builderWargearState);
  assert.deepEqual(Object.fromEntries(selections.map(s=>[s.name,s.quantity])),expected);
  const saved=buildManualWargearLoadout(unit,selections);
  assert.equal(saved.loadoutValidation.status,'rules-reviewed-valid',saved.loadoutValidation.errors.join('; '));
  assert.equal(JSON.stringify(unit),before);
 });
}
