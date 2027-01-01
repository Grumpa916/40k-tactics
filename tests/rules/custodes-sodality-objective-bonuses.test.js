import test from 'node:test';
import assert from 'node:assert/strict';
import { custodesReminderState } from '../helpers/custodes-reminder-state.js';
import { ADEPTUS_CUSTODES_DATASHEET_DETAILS as sheets } from '../../src/data/adeptus-custodes-datasheet-details.js';
import { getRecordedCombatRules } from '../../src/rules/recorded-combat-rules.js';
import { getProbabilisticUnitProfile, getDatasheetWeaponOptions } from '../../src/rules/saved-roster-combat-profile.js';
import { resolveAttackContext } from '../../src/rules/resolved-attack-context.js';
import { applyRecordedCombatEffects } from '../../src/rules/contextual-datasheet-effects.js';
import { getExpectedDamage } from '../../src/rules/expected-damage.js';

function fixture(sheet, {attackerX=20, targetX=40, objectives=[{id:'o1',position:{x:20,y:20}}]}={}) {
  const state=structuredClone(custodesReminderState({phase:'shooting',activePlayer:'p1'}));
  const attacker=state.units.find(u=>u.id==='sentinel');
  const target=state.units.find(u=>u.id==='marine');
  const roster=state.armyRosters.p1.units.find(u=>u.id==='r-sentinel');
  roster.datasheet=structuredClone(sheets['adeptus-custodes:'+sheet]);
  roster.datasheetId='adeptus-custodes:'+sheet;
  attacker.position={x:attackerX,y:20};
  target.position={x:targetX,y:20};
  state.objectives=objectives;
  return {state,attacker,target,roster};
}

function forecast({state,attacker,target}, type='ranged', keywords=['Infantry']) {
  const source=getProbabilisticUnitProfile(state,attacker);
  const weapon=getDatasheetWeaponOptions(state,attacker,{type})[0];
  const defender={...getProbabilisticUnitProfile(state,target),keywords,
    characteristics:{toughness:5,save:3},combatRules:getRecordedCombatRules(state,target)};
  assert.ok(weapon);
  return resolveAttackContext({attacker:source,target:defender,weapon}).profile;
}

for(const [sheet,field,rule] of [
  ['custodian-guard-sodality','sustainedHits','Impenetrable Defence'],
  ['sentinel-guard-sodality','lethalHits','Stand Vigil']
]) {
  for(const type of ['ranged','melee']) {
    test(sheet+' '+type+' applies on either side of an objective',()=>{
      for(const positions of [{attackerX:20,targetX:40},{attackerX:40,targetX:20}]) {
        const profile=forecast(fixture(sheet,positions),type);
        assert.ok(profile[field]);
        assert.ok(profile.appliedRules.some(label=>label.includes(rule)&&label.includes('estimated')));
      }
    });
    test(sheet+' '+type+' excludes monsters, vehicles and unconfirmed locations',()=>{
      for(const keyword of ['Monster','Vehicle']) {
        const profile=forecast(fixture(sheet),type,[keyword]);
        assert.ok(!profile[field]);
      }
      for(const positions of [{attackerX:40,targetX:50},{objectives:[]},
        {objectives:[{id:'unknown',position:null}]}]) {
        assert.ok(!forecast(fixture(sheet,positions),type)[field]);
      }
    });
  }
  test(sheet+' rejects a stale saved rule with the same name',()=>{
    const f=fixture(sheet);
    f.roster.datasheet.abilities.find(a=>a.name===rule).description='An older rule.';
    assert.ok(!forecast(f)[field]);
  });
}

test('Sustained Hits does not stack and Stand Vigil preserves existing Lethal Hits',()=>{
  const profile={weaponType:'melee',strength:8,toughness:5,ap:-2,sustainedHits:2,lethalHits:true};
  const target={keywords:['Infantry'],combatRules:{objectiveRangeEstimate:'estimated-within'}};
  const apply=effects=>applyRecordedCombatEffects({attacker:{combatRules:{effects}},target,profile});
  assert.equal(apply(['impenetrable-defence']).sustainedHits,2);
  assert.equal(apply(['stand-vigil']).lethalHits,true);
});

for (const sheet of ['custodian-guard-sodality','sentinel-guard-sodality']) {
  test(sheet+' objective bonus increases the actual damage forecast',()=>{
    const {state,attacker,target}=fixture(sheet);
    const source=getProbabilisticUnitProfile(state,attacker);
    const defender={...getProbabilisticUnitProfile(state,target),keywords:['Infantry'],
      characteristics:{toughness:5,save:3},combatRules:getRecordedCombatRules(state,target)};
    for (const type of ['ranged','melee']) {
      const weapon=getDatasheetWeaponOptions(state,attacker,{type})[0];
      const active=getExpectedDamage({attacker:source,target:defender,weapon}).expectedDamage;
      const inactive=getExpectedDamage({attacker:{...source,combatRules:{...source.combatRules,
        objectiveRangeEstimate:'estimated-outside'}},target:defender,weapon}).expectedDamage;
      assert.ok(active>inactive, type+' should improve');
    }
  });
}
