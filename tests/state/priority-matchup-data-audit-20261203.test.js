import test from 'node:test';
import assert from 'node:assert/strict';
import { findArmyUnitCandidates } from '../../src/data/army-unit-catalog.js';
import { resolveBuilderUnitCost, getBuilderModelCounts } from '../../src/rules/army-builder-cost.js';
import { getRulesDataRevisionForFaction } from '../../src/data/rules-data-revisions.js';

const unit=(faction,name,id=name,models=null)=>{
  const candidate=findArmyUnitCandidates({faction}).find(u=>u.name===name);
  assert.ok(candidate,'Missing '+name);
  return {...candidate,id,datasheetId:candidate.id,modelCount:models??candidate.defaultModelCount};
};
const custodes=(name,id,models)=>unit('Adeptus Custodes',name,id,models);
const marine=(name,id,models)=>unit('Space Marines',name,id,models);
const cost=(u,units,selections=[])=>resolveBuilderUnitCost(u,{units},selections).points;
const stats=(u,keys)=>keys.map(key=>String(u.datasheet.characteristics[key]));
const weapon=(u,name)=>{const w=u.datasheet.weapons.find(x=>x.name===name);assert.ok(w,name);return w;};
const fields=(w,keys)=>keys.map(key=>String(w[key]));

test('October 14 v1.6 secondary comparisons: Allarus copy tier applies to either legal size and mixed squad sizes',()=>{
  // Cross-checked 2026-12-03 against CustoBuilder's MFM extraction notes,
  // Praetorium mfm-1-6 datasheet and BSData MFM v1.6 changelog search result.
  // This is not direct official MFM row certification.
  for(const size of [2,3]){
    const units=[1,2,3].map(n=>custodes('Allarus Custodians','a'+n,size));
    assert.deepEqual(getBuilderModelCounts(units[0]),[2,3]);
    const base=size===2?180:270;
    assert.deepEqual(units.map(u=>cost(u,units)),[base,base,base+30]);
  }
  const mixed=[custodes('Allarus Custodians','a1',2),custodes('Allarus Custodians','a2',3),custodes('Allarus Custodians','a3',2)];
  assert.deepEqual(mixed.map(u=>cost(u,mixed)),[180,270,210]);
  const revision=getRulesDataRevisionForFaction('Adeptus Custodes');
  assert.equal(revision.catalog.revision,'2026-12-03.1');
  assert.equal(revision.points.officialOctoberPriceRowsCertified,0);
});

test('priority Custodes base price rows and copy tiers match reviewed October secondary references',()=>{
  const rows=[
    ['Trajann Valoris',1,[265]],
    ['Telemon Heavy Dreadnought',1,[280,310,310]],
    ['Contemptor-Achillus Dreadnought',1,[230,230,260]],
    ['Contemptor-Galatus Dreadnought',1,[220,220,250]],
    ['Venatari with Verutum Lances',3,[270,270,300]],
    ['Prosecutor Squad',4,[45,45]],
    ['Prosecutor Squad',5,[50,50]],
    ['Prosecutor Squad',9,[80,80]],
    ['Prosecutor Squad',10,[90,90]],
    ['Witchseeker Squad',4,[55,55]],
    ['Witchseeker Squad',5,[60,60]],
    ['Witchseeker Squad',9,[100,100]],
    ['Witchseeker Squad',10,[110,110]]
  ];
  for(const [name,size,expected] of rows){
    const units=expected.map((_,i)=>custodes(name,'unit'+i,size));
    assert.deepEqual(units.map(u=>cost(u,units)),expected,name+' '+size);
  }
});

test('Allarus anti-vehicle weapons and official Telemon toughness/wounds baseline',()=>{
  const allarus=custodes('Allarus Custodians','a',3);
  assert.deepEqual(stats(allarus,['Toughness','Wounds','Save']),['8','6','2+']);
  assert.deepEqual(fields(weapon(allarus,'Castellan Axe'),['attacks','skill','strength','ap','damage']),['3','2+','10','-2','4']);
  assert.deepEqual(fields(weapon(allarus,'Castellan Axe (ranged)'),['range','attacks','skill','strength','ap','damage']),['24"','2','2+','5','-1','2']);
  const telemon=custodes('Telemon Heavy Dreadnought','t',1);
  assert.deepEqual(stats(telemon,['Toughness','Wounds']),['11','14']);
  assert.match(weapon(telemon,'Dual Caestus Fists').abilities,/Twin-linked/i);
});

test('priority Marine transport and anti-armour rows match the dated secondary references',()=>{
  const i=marine('Impulsor','i',1);
  assert.deepEqual(stats(i,['Move','Toughness','Save','Wounds','Objective Control']),['12"','9','3+','11','2']);
  const transports=[1,2,3,4].map(n=>marine('Impulsor','i'+n,1));
  assert.deepEqual(transports.map(u=>cost(u,transports)),[70,70,70,80]);
  const e=marine('Eradicator Squad with Melta Rifles','e',3);
  assert.deepEqual(stats(e,['Move','Toughness','Save','Wounds','Objective Control']),['5"','6','3+','3','1']);
  assert.deepEqual(fields(weapon(e,'Melta Rifle'),['range','attacks','skill','strength','ap','damage']),['18"','1','3+','10','-3','D3+2']);
  assert.deepEqual(fields(weapon(e,'Melta Rifle - Hunter'),['range','attacks','skill','strength','ap','damage']),['18"','1','2+','12','-3','D3+2']);
  const p=marine('Inceptor Squad','p',3);
  assert.deepEqual(stats(p,['Move','Toughness','Save','Wounds','Objective Control']),['10"','6','3+','3','1']);
  assert.deepEqual(fields(weapon(p,'Plasma Exterminators - Supercharge'),['range','attacks','skill','strength','ap','damage']),['18"','2','3+','8','-3','3']);
  for(const [name,base] of [['Eradicator Squad with Melta Rifles',100],['Inceptor Squad',130]]){
    for(const size of [3,6]){
      const units=[1,2,3].map(n=>marine(name,'m'+n,size));
      const first=base*size/3;
      assert.deepEqual(units.map(u=>cost(u,units)),[first,first,first+20],name);
    }
  }
});
