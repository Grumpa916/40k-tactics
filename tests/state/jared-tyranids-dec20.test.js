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

test('P0-2C C-02B: attached Old One Eye grants full Hit re-rolls to two Enhanced Senses Carnifexes in Shooting',async()=>{
  const {getShootingTargetPriorities}=await import('../../src/rules/tactical-shooting-targets.js');
  const {getExpectedDamage}=await import('../../src/rules/expected-damage.js');
  const {getRecordedCombatRules}=await import('../../src/rules/recorded-combat-rules.js');
  const r=parse(fixture).roster;
  const body=r.units.find(u=>u.name==='Carnifexes'&&u.modelCount===2);
  const solo=r.units.find(u=>u.name==='Carnifexes'&&u.modelCount===1);
  const leader=r.units.find(u=>u.name==='Old One Eye');
  assert.equal(leader.attachedToBodyguardId,body.id);
  const tele=ARMY_UNIT_CATALOG.find(u=>u.id==='adeptus-custodes:telemon-heavy-dreadnought');
  assert.ok(tele?.datasheet);
  const make=(id,ownerId,name,rosterId,models,per,x)=>({id,ownerId,name,status:'deployed',
    position:{x,y:5},metadata:{rosterUnitId:rosterId,modelCount:models},
    startingStrength:models,currentStrength:models,startingWounds:models*per,wounds:models*per});
  const state={phase:'shooting',turn:1,activePlayer:'p1',battle:{status:'active',round:1,activePlayerId:'p1'},
    players:[{id:'p1'},{id:'p2'}],history:[],objectives:[],
    armyRosters:{p1:r,p2:{faction:'Adeptus Custodes',detachments:['Might of the Moritoi'],units:[
      {id:'r-tele',name:'Telemon Heavy Dreadnought',modelCount:1,
        datasheetId:tele.id,datasheet:tele.datasheet,unitUpgrades:[{name:'Augury Uplink'}]}
    ]}},
    units:[make('duo','p1','Carnifexes',body.id,2,8,2),
      make('eye','p1','Old One Eye',leader.id,1,9,3),
      make('solo','p1','Carnifexes',solo.id,1,8,25),
      make('tele','p2','Telemon Heavy Dreadnought','r-tele',1,14,15)]};
  const duel=state.units[0],gun=getDatasheetWeaponOptions(state,duel,{type:'ranged'})
    .find(w=>norm(w.name)==='heavy venom cannon');
  assert.ok(gun);assert.equal(gun.characteristics.attacks,4);
  const snapshot=JSON.stringify(state);
  const attacker=getProbabilisticUnitProfile(state,duel);
  const target=getProbabilisticUnitProfile(state,state.units[3]);
  const result=getExpectedDamage({attacker,target,weapon:gun});
  assert.equal(result.hitReroll,'failed');
  assert.ok(result.contextualAbilities.appliedRules.some(rule=>rule.startsWith('Alpha Leader:')));
  assert.ok(result.expectedDamage>3.0&&result.expectedDamage<3.4,'expected around 3.2 with defensive effects');
  const priority=getShootingTargetPriorities(state,{playerId:'p1',attackerId:'duo',weapon:gun})
    .priorities.find(item=>item.targetUnitId==='tele');
  assert.ok(priority,'Telemon must be a shooting candidate');
  assert.ok(priority.expectedDamage>3.0&&priority.expectedDamage<3.4,
    'model-aware shooting target forecast must include hit re-rolls');
  assert.equal(getRecordedCombatRules(state,duel).effects.includes('tyranid-alpha-leader'),true);
  assert.equal(getRecordedCombatRules(state,state.units[1]).effects.includes('tyranid-alpha-leader'),true);
  assert.equal(getRecordedCombatRules(state,state.units[2]).effects.includes('tyranid-alpha-leader'),false,
    'unattached Carnifexes never get Old One Eye re-rolls');
  const disabled=JSON.parse(snapshot);
  disabled.units.find(u=>u.id==='eye').status='destroyed';
  disabled.units.find(u=>u.id==='eye').wounds=0;
  const without=getExpectedDamage({attacker:getProbabilisticUnitProfile(disabled,disabled.units[0]),
    target:getProbabilisticUnitProfile(disabled,disabled.units[3]),weapon:gun});
  assert.equal(without.hitReroll,'none');
  assert.ok(without.expectedDamage>2.2&&without.expectedDamage<2.6,'without Alpha Leader near 2.4');
  assert.ok(result.expectedDamage>without.expectedDamage);
  const detached=JSON.parse(snapshot);detached.armyRosters.p1.units.find(u=>u.id===leader.id).attachedToBodyguardId=null;
  assert.equal(getRecordedCombatRules(detached,detached.units[0]).effects.includes('tyranid-alpha-leader'),false);
  const stale=JSON.parse(snapshot);
  stale.armyRosters.p1.units.find(u=>u.id===leader.id).datasheet.abilities
    .find(ability=>ability.name==='Alpha Leader').description='Old rules: +1 to melee Hit rolls.';
  assert.equal(getRecordedCombatRules(stale,stale.units[0]).effects.includes('tyranid-alpha-leader'),false);
  const absent=JSON.parse(snapshot);absent.units.find(u=>u.id==='eye').wounds=0;
  assert.equal(getRecordedCombatRules(absent,absent.units[0]).effects.includes('tyranid-alpha-leader'),false,
    'zero-wound leader cannot grant rerolls even with stale deployed status');
  assert.equal(JSON.stringify(state),snapshot,'forecast and effect lookup must not mutate battle state');
});

test('P0-2C C-02B: Alpha Leader affects Fight as well as Shooting without upgrading detached bodyguards',async()=>{
  const {getRecordedCombatRules}=await import('../../src/rules/recorded-combat-rules.js');
  const {getExpectedDamage}=await import('../../src/rules/expected-damage.js');
  const r=parse(fixture).roster,body=r.units.find(u=>u.name==='Carnifexes'&&u.modelCount===2);
  const leader=r.units.find(u=>u.name==='Old One Eye');
  const unit=(id,rosterId,models,per)=>({id,ownerId:'p1',status:'deployed',metadata:{rosterUnitId:rosterId,modelCount:models},
    startingStrength:models,currentStrength:models,startingWounds:models*per,wounds:models*per});
  const s={phase:'fight',turn:1,battle:{status:'active',round:1,activePlayerId:'p1'},history:[],
    armyRosters:{p1:r},units:[unit('fex',body.id,2,8),unit('eye',leader.id,1,9)]};
  assert.equal(getRecordedCombatRules(s,s.units[0]).effects.includes('tyranid-alpha-leader'),true);
  const weapon=getDatasheetWeaponOptions(s,s.units[0],{type:'melee'}).find(w=>norm(w.name)==='carnifex scything talons');
  assert.ok(weapon);
  const target={id:'t',characteristics:{toughness:9,save:3,wounds:14},wounds:14,keywords:['Vehicle']};
  const calc=getExpectedDamage({attacker:getProbabilisticUnitProfile(s,s.units[0]),target,weapon});
  assert.equal(calc.hitReroll,'failed');
  s.units[0].status='destroyed';s.units[0].wounds=0;
  assert.equal(getRecordedCombatRules(s,s.units[1]).effects.includes('tyranid-alpha-leader'),false,
    'Old One Eye alone after bodyguard loss is not still leading');
});
