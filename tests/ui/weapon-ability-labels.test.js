import test from 'node:test';
import assert from 'node:assert/strict';
import {getWeaponAbilityLabels,renderWeaponAbilityLabels} from '../../src/ui/weapon-ability-labels.js';
test('raw labels preserve conditions, numbers and unknown names without inference',()=>{
 const w={abilities:'Sustained Hits 1 vs non-Monster/Vehicle, Lethal Hits vs Psyker, Cleave 2, Unknown <tag>',characteristics:{sustainedHits:1,lethalHits:true,cleave:2,conditionalAbilities:[{label:'Sustained Hits 1 vs non-Monster/Vehicle'}]}};
 assert.deepEqual(getWeaponAbilityLabels(w),['Sustained Hits 1 vs non-Monster/Vehicle','Lethal Hits vs Psyker','Cleave 2','Unknown <tag>']);
 assert.match(renderWeaponAbilityLabels(w),/Unknown &lt;tag&gt;/);
 assert.doesNotMatch(renderWeaponAbilityLabels(w),/<tag>/);
});
test('structured and legacy display-only flags, no missing weapon invention',()=>{
 const c={heavy:true,hazardous:true,twinLinked:true,lance:true,extraAttacks:true,cleave:1,sustainedHits:2,anti:[{keyword:'vehicle',threshold:4}]};
 assert.deepEqual(getWeaponAbilityLabels({characteristics:c}),['Heavy','Twin-linked','Extra Attacks','Lance','Hazardous','Sustained Hits 2','Cleave 1','Anti-vehicle 4+']);
 assert.deepEqual(getWeaponAbilityLabels({displayAbilities:[{name:'Psychic'},'Blast 2','psychic']}),['Psychic','Blast 2']);
 assert.equal(renderWeaponAbilityLabels({characteristics:{}}),'');
});
