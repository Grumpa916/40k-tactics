import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {importWarhammerAppRoster} from '../../src/state/warhammer-app-roster-import.js';
import {assessRosterLoadoutReadiness} from '../../src/rules/roster-loadout-readiness.js';
import {validateTyranidRosterEnhancements} from '../../src/rules/tyranid-enhancements.js';
import {getUnitUpgradeCost} from '../../src/rules/custodes-unit-upgrades.js';
import {getDatasheetWeaponOptions,getEquippedWeaponReferences,getProbabilisticUnitProfile} from '../../src/rules/saved-roster-combat-profile.js';
import {ARMY_UNIT_CATALOG} from '../../src/data/army-unit-catalog.js';
const fixture=readFileSync(new URL('../fixtures/jared-funfex-dec20.txt',import.meta.url),'utf8');
const parse=text=>importWarhammerAppRoster({text,faction:'Tyranids',name:'Funfex',pointsLimit:2000,id:'funfex'});
const norm=s=>s.toLowerCase().replace(/[’']/g,"'");
test('Jared preliminary PDF transcribed into supported English text imports with exact total, weapons and attachments',()=>{
 const result=parse(fixture),r=result.roster;
 assert.equal(result.totalPoints,2000);assert.equal(r.units.length,15);
 assert.equal(result.commitBlocked,false);assert.deepEqual(result.unrecognized,[]);
 assert.equal(r.units.filter(u=>!u.attachedToBodyguardId).length,12);
 assert.deepEqual(r.detachments,['Crusher Stampede','Unending Swarm']);
 assert.equal(assessRosterLoadoutReadiness(r).battleReady,true,JSON.stringify(assessRosterLoadoutReadiness(r).units.filter(x=>x.blocking)));
 for(const [leader,body] of [['Broodlord','Genestealers'],['Hive Tyrant','Tyrant Guard'],['Old One Eye','Carnifexes']]){
  const l=r.units.find(u=>u.name===leader),b=r.units.find(u=>u.name===body);
  assert.equal(l.attachedToBodyguardId,b.id);assert.deepEqual(b.attachedLeaderIds,[l.id]);
 }
 const tyrant=r.units.find(u=>u.name==='Hive Tyrant');
 assert.equal(tyrant.isWarlord,true);assert.equal(tyrant.basePoints,195);assert.equal(getUnitUpgradeCost(tyrant),20);
 const fexes=r.units.filter(u=>u.name==='Carnifexes');
 assert.deepEqual(fexes.map(u=>[u.modelCount,u.points,u.basePoints,getUnitUpgradeCost(u)]),[[2,200,190,10],[1,100,90,10]]);
 assert.deepEqual(validateTyranidRosterEnhancements(r),[]);
 for(const [u,gun] of [[fexes[0],'Heavy venom cannon'],[fexes[1],'Stranglethorn cannon']]){
  assert.equal(u.equippedWargear.find(x=>norm(x.name)===norm(gun)).quantity,u.modelCount);
  assert.equal(u.equippedWargear.some(x=>norm(x.name)===norm(gun==='Heavy venom cannon'?'Stranglethorn cannon':'Heavy venom cannon')),false);
 }
 const tf=r.units.find(u=>u.name==='Tyrannofex');assert.ok(tf.equippedWargear.some(x=>norm(x.name)==='acid spray'));assert.ok(!tf.equippedWargear.some(x=>norm(x.name)==='rupture cannon'));
 assert.equal(new Set(r.units.filter(u=>u.name==='Exocrine').map(u=>u.id)).size,2);
});
test('imported Enhanced Senses improves BS in attack and reference options, never WS or raw datasheet',()=>{
 const r=JSON.parse(JSON.stringify(parse(fixture).roster));
 const f=r.units.find(u=>u.name==='Carnifexes'&&u.modelCount===2);
 const u={id:'fex',ownerId:'p2',name:f.name,status:'deployed',wounds:16,startingWounds:16,startingStrength:2,currentStrength:2,metadata:{rosterUnitId:f.id,modelCount:2}};
 const s={armyRosters:{p2:r},units:[u],history:[],phase:'shooting',turn:1,battle:{status:'active',round:1,activePlayerId:'p2'}};
 const gun=getDatasheetWeaponOptions(s,u,{type:'ranged'}).find(x=>norm(x.name)==='heavy venom cannon');
 assert.equal(gun.characteristics.skill,3);assert.equal(gun.characteristics.attacks,4);assert.equal(gun.characteristics.strength,12);assert.equal(gun.characteristics.damage,'D3+3');
 const melee=getDatasheetWeaponOptions(s,u,{type:'melee'}).find(x=>norm(x.name)==='carnifex scything talons');assert.equal(melee.characteristics.skill,3);
 assert.equal(getEquippedWeaponReferences(s,u).find(x=>norm(x.weapon.name)==='heavy venom cannon').weapon.skill,'3+');
 assert.equal(f.datasheet.weapons.find(x=>norm(x.name)==='heavy venom cannon').skill,'4+');
 f.unitUpgrades=[];assert.equal(getDatasheetWeaponOptions(s,u,{type:'ranged'}).find(x=>norm(x.name)==='heavy venom cannon').characteristics.skill,4);
});
test('v1.7 sourced Neurolictor Stealth keeps Cover even when exposed, without guessing an aura',()=>{
 const r=parse(fixture).roster;
 const source=r.units.find(u=>u.name==='Neurolictor');
 assert.ok(source);
 const target={id:'neurolictor',ownerId:'p2',name:source.name,status:'deployed',wounds:6,startingWounds:6,
   startingStrength:1,currentStrength:1,metadata:{rosterUnitId:source.id,modelCount:1}};
 const s={armyRosters:{p2:r},units:[target],history:[],phase:'shooting',turn:1,battle:{status:'active',round:1,activePlayerId:'p2'},shootingCoverDefault:false};
 const profile=getProbabilisticUnitProfile(s,target,{incomingAttackerId:'enemy'});
 assert.equal(profile.characteristics.stealth,true);
 assert.equal(profile.characteristics.cover,true,'Stealth is a confirmed source of Cover independently of the terrain toggle');
});
test('December published weapon anchors',()=>{
 const w=(id,name)=>ARMY_UNIT_CATALOG.find(x=>x.id==='tyranids:'+id).datasheet.weapons.find(x=>x.name===name);
 assert.equal(w('exocrine','Bio-plasmic cannon').strength,10);
 assert.equal(w('broodlord','Broodlord claws and talons').damage,3);
 assert.equal(w('genestealers','Genestealer claws and talons').strength,6);
 assert.equal(w('old-one-eye',"Old One Eye's claws and talons (strike)").skill,'2+');
 assert.equal(w('old-one-eye',"Old One Eye's claws and talons (sweep)").damage,2);
 assert.equal(w('carnifexes','Stranglethorn cannon').abilities,'Blast 2');
});
