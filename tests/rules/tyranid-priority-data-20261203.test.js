import test from 'node:test';
import assert from 'node:assert/strict';
import {BASE_ARMY_UNIT_CATALOG,findArmyUnitCandidates} from '../../src/data/army-unit-catalog.js';
import {getProbabilisticUnitProfile,getDatasheetWeaponOptions} from '../../src/rules/saved-roster-combat-profile.js';
import {getExpectedDamage} from '../../src/rules/expected-damage.js';
import {getDamageOutcomeDistribution} from '../../src/rules/damage-outcome-distribution.js';
import {getWoundBracketModifiers} from '../../src/rules/wound-bracket.js';
import {adjustUnitWounds} from '../../src/engine/unit-vitals-transitions.js';
import {resolveBuilderUnitCost} from '../../src/rules/army-builder-cost.js';
import {auditIndependentFirstCopyPoints} from '../../src/rules/mfm-points-independent-audit.js';

const rows=[
 ['exocrine',10,14,'3+',145,155,3,5],
 ['tyrannofex',12,16,'2+',170,180,3,5],
 ['norn-emissary',11,16,'2+',250,280,2,5],
 ['norn-assimilator',11,16,'2+',250,290,2,5],
 ['harridan',10,30,'3+',610,660,2,10],
 ['hierophant',14,30,'2+',810,910,2,10]
];
const catalog=findArmyUnitCandidates({faction:'Tyranids'});
const find=id=>catalog.find(x=>x.id==='tyranids:'+id);
function fixture(id,wounds){
 const entry=find(id);
 const saved={...entry,id:'roster',datasheetId:entry.id,modelCount:1};
 const live={id:'a',ownerId:'p1',name:entry.name,status:'deployed',startingStrength:1,currentStrength:1,
   startingWounds:entry.datasheet.characteristics.Wounds,wounds,metadata:{rosterUnitId:'roster',modelCount:1},position:{x:10,y:10}};
 return {battle:{status:'active',round:1,activePlayerId:'p1'},activePlayer:'p1',phase:'shooting',turn:1,
   players:[{id:'p1'},{id:'p2'}],armyRosters:{p1:{faction:'Tyranids',units:[saved]}},units:[live],history:[]};
}
const profile=s=>getProbabilisticUnitProfile(s,s.units[0]);
const target={id:'t',keywords:['Vehicle'],modelCount:1,characteristics:{toughness:8,save:3}};
const gun={id:'test',name:'Controlled test weapon',type:'ranged',characteristics:{range:24,attacks:6,skill:3,strength:9,ap:-2,damage:2}};
const forecast=(s,weapon=gun)=>({attacker:profile(s),target,weapon});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' != '+b);

test('Historical November benchmark remains intact; priority large-monster prices use December v1.7 tiers',()=>{
 const audit=auditIndependentFirstCopyPoints('Tyranids',BASE_ARMY_UNIT_CATALOG.filter(x=>x.faction==='Tyranids'));
 assert.equal(audit.matched,57);assert.equal(audit.GWPrimaryRowsChecked,0);
 for(const [id,t,w,save,base,higher,ordinal] of rows){
   const u=find(id),c=u.datasheet.characteristics;
   assert.deepEqual([c.Toughness,c.Wounds,c.Save],[t,w,save],id);
   const selections=id==='tyrannofex'?[{name:'Fleshborer hive',quantity:1}]:[];
   const units=Array.from({length:ordinal},(_,i)=>({...u,id:'u'+i,datasheetId:u.id,modelCount:1,equippedWargear:selections}));
   assert.deepEqual(units.map(x=>resolveBuilderUnitCost(x,{units}).points),[...Array(ordinal-1).fill(base),higher],id);
   if(id==='tyrannofex')for(const [name,premium] of [['Acid spray',10],['Rupture cannon',20]])
     assert.equal(resolveBuilderUnitCost(units.at(-1),{units},[{name,quantity:1}]).points,higher+premium);
 }
});

test('reviewed single-model damage brackets lower hit probability and both forecast means, then recover on corrected wounds and reload',()=>{
 for(const [id,,,,,,,max] of rows){
   const healthy=fixture(id,max+1),damaged=fixture(id,max);
   assert.equal(getWoundBracketModifiers(profile(healthy)).hitModifier,0,id);
   assert.equal(getWoundBracketModifiers(profile(damaged)).hitModifier,1,id);
   const original=JSON.stringify(damaged);
   const h=getExpectedDamage(forecast(healthy)),d=getExpectedDamage(forecast(damaged));
   near(h.hitProbability,2/3);near(d.hitProbability,1/2);
   near(d.expectedDamage,h.expectedDamage*3/4);
   near(getDamageOutcomeDistribution(forecast(damaged)).expectedDamage,d.expectedDamage);
   const restored=adjustUnitWounds(JSON.parse(original),{unitId:'a',amount:1});
   near(getExpectedDamage(forecast(restored)).expectedDamage,h.expectedDamage);
   assert.equal(JSON.stringify(damaged),original);
 }
});

test('damage bracket does not affect Torrent and does not guess absent saved rules or multi-model thresholds',()=>{
 const s=fixture('tyrannofex',5),full=fixture('tyrannofex',6);
 const torrent={...gun,characteristics:{...gun.characteristics,torrent:true}};
 near(getExpectedDamage(forecast(s,torrent)).expectedDamage,getExpectedDamage(forecast(full,torrent)).expectedDamage);
 const saved=s.armyRosters.p1.units[0];
 saved.datasheet={...saved.datasheet,abilities:saved.datasheet.abilities.filter(a=>!a.name.startsWith('Damaged'))};
 assert.equal(getWoundBracketModifiers(profile(s)).hitModifier,0);
 const multi=fixture('exocrine',5);multi.units[0].startingStrength=2;
 assert.equal(getWoundBracketModifiers(profile(multi)).hitModifier,0);
 const explicit=fixture('exocrine',5);
 explicit.units[0].characteristics={woundBrackets:[{maxWoundsRemaining:3,hitRollModifier:-1}]};
 assert.equal(getWoundBracketModifiers(profile(explicit)).hitModifier,0);
});

test('reviewed Exocrine, Tyrannofex and Norn weapon anchors remain unchanged',()=>{
 const weapon=(id,name)=>find(id).datasheet.weapons.find(w=>w.name===name);
 assert.equal(weapon('exocrine','Bio-plasmic cannon').strength,10);
 assert.equal(weapon('tyrannofex','Rupture cannon').damage,'D6+6');
 assert.equal(weapon('norn-emissary','Psychic Tendril (neurolance)').strength,12);
 assert.equal(weapon('norn-assimilator','Toxinjector Harpoon (ranged)').damage,'D6+1');
});
