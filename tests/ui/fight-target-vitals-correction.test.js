import test from 'node:test';
import assert from 'node:assert/strict';
import { renderCombatAttackReference } from '../../src/ui/combat-attack-reference.js';
import { confirmUnitVitals } from '../../src/engine/unit-vitals-transitions.js';
import { getLiveUnitVitals } from '../../src/rules/live-unit-vitals.js';
import { readFileSync } from 'node:fs';

const state=()=>({
  phase:'fight',turn:1,activePlayer:'p1',
  battle:{id:'fight-correction',status:'active',round:1,activePlayerId:'p1'},
  players:[{id:'p1'},{id:'p2'}],history:[],objectives:[],
  units:[
    {id:'gen',name:'Genestealers',ownerId:'p1',status:'deployed',position:{x:9,y:6}},
    {id:'allarus',name:'Allarus Custodians 2',ownerId:'p2',status:'deployed',
      position:{x:10,y:6},startingStrength:3,currentStrength:3,
      startingWounds:18,wounds:12,characteristics:{toughness:8,wounds:6,save:2}}
  ]
});
const weapon={id:'claws',name:'Genestealer claws and talons',type:'melee',
  characteristics:{attacks:40,skill:2,strength:6,ap:-2,damage:1,devastatingWounds:true}};
const markup=(s,phase='fight',targetId='allarus')=>
  renderCombatAttackReference(s,{phase,attackerId:'gen',targetId,weapons:[weapon],
    selectedWeaponId:'claws',selectableWeapons:true,allowTargetCorrection:true});

test('Fight correction draft shows confirmed totals and saves using the same casualty-aware command as Shooting',()=>{
  const s=state(),before=JSON.stringify(s),html=markup(s);
  assert.match(html,/data-target-correction-draft/);
  assert.match(html,/Wounds left/);
  assert.match(html,/Models left/);
  assert.match(html,/data-confirm-target-vitals/);
  assert.match(html,/data-cancel-target-vitals/);
  assert.match(html,/data-confirm-target-wounds[^>]*value="12"/);
  assert.match(html,/data-confirm-target-models[^>]*value="3"/);
  assert.match(html,/data-target-vitals-step="-1"/);
  assert.match(html,/data-target-vitals-step="1"/);
  assert.equal(JSON.stringify(s),before,'opening correction must not modify battle state');
  const corrected=confirmUnitVitals(s,{unitId:'allarus',wounds:12,models:2});
  const unit=corrected.units.find(x=>x.id==='allarus');
  const vitals=getLiveUnitVitals(corrected,unit);
  assert.equal(vitals.models,2);
  assert.equal(vitals.wounds,12);
  assert.equal(vitals.startingWounds,18);
  assert.match(markup(corrected),/data-confirm-target-models[^>]*value="2"/);
  assert.equal(s.units[1].currentStrength,3,'original battle must remain unchanged');
});

test('Fight correction stays absent without an eligible target, after battle ends, or when opt-in disabled',()=>{
  const s=state();
  assert.doesNotMatch(markup(s,'fight',null),/data-target-correction-draft/);
  s.battle.status='complete';
  assert.doesNotMatch(markup(s),/data-target-correction-draft/);
  s.battle.status='active';
  assert.doesNotMatch(renderCombatAttackReference(s,{phase:'fight',attackerId:'gen',
    targetId:'allarus',weapons:[weapon],selectableWeapons:true}),/data-target-correction-draft/);
  assert.match(markup(s,'shooting'),/data-confirm-target-vitals/,
    'Shooting keeps its unchanged correction surface');
});

test('Fight target correction preserves iPad tap targets and two-column draft layout',()=>{
  const css=readFileSync(new URL('../../src/ui/styles/combat-attack-reference.css',import.meta.url),'utf8');
  assert.ok(css.includes('.combat-workspace[data-combat-phase="fight"] .shoot-target-correction > summary {'));
  assert.ok(css.includes('min-height:44px'), 'tap targets are at least 44px');
  assert.ok(css.includes('.combat-workspace[data-combat-phase="fight"] .shoot-target-correction__inputs {'));
  assert.ok(css.includes('.combat-workspace[data-combat-phase="fight"] .shoot-target-correction__actions {'));
  assert.ok(css.includes('grid-template-columns:repeat(2,minmax(0,1fr))'));
});
