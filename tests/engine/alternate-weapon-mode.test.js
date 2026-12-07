import test from 'node:test';
import assert from 'node:assert/strict';
import {findArmyUnitCandidates} from '../../src/data/army-unit-catalog.js';
import {getDatasheetWeaponOptions} from '../../src/rules/saved-roster-combat-profile.js';
import {getReviewedWeaponMode,getAlternateWeaponModeBlock,getModeAllocationChoices,expandWeaponModeOptions} from '../../src/rules/alternate-weapon-mode.js';
import {resolveUnitAttack} from '../../src/engine/combat-transitions.js';
import {getShootingWeaponOptions} from '../../src/application/shooting-workflow.js';
const fixture=(faction,id,phase='shooting',equipment=[])=>{
 const c=findArmyUnitCandidates({faction}).find(u=>u.id===id);assert.ok(c,id);
 const saved={...c,id:'r',datasheetId:id,modelCount:c.defaultModelCount,equippedWeapons:equipment};
 const a={id:'a',ownerId:'p1',name:c.name,status:'deployed',startingStrength:c.defaultModelCount,currentStrength:c.defaultModelCount,wounds:c.defaultModelCount*Number(c.datasheet.characteristics.Wounds),metadata:{rosterUnitId:'r',datasheetId:id}};
 return {battle:{status:'active',round:1,activePlayerId:'p1'},activePlayer:'p1',phase,turn:1,units:[a,{id:'t',ownerId:'p2',status:'deployed',wounds:100,startingStrength:1,currentStrength:1,characteristics:{toughness:8,save:3}}],armyRosters:{p1:{faction,units:[saved]}},history:[{type:phase+'.unit_activated',payload:{unitId:'a',turn:1,round:1,actionType:phase==='fight'?'fight':'shoot'}}]};
};
const option=(s,name)=>{const w=getDatasheetWeaponOptions(s,s.units[0]).find(w=>w.name===name);assert.ok(w,name);return w;};
const attack=(s,w)=>resolveUnitAttack(s,{attackerId:'a',targetId:'t',weapon:w,actualDamage:0});
test('Norn Emissary cannot record two alternate Psychic Tendril modes in one phase, including after reload',()=>{
 const s=fixture('Tyranids','tyranids:norn-emissary');
 const first=option(s,'Psychic Tendril (neuroblast)'),second=option(s,'Psychic Tendril (neurolance)');
 assert.ok(getReviewedWeaponMode(s,s.units[0],first));
 const used=JSON.parse(JSON.stringify(attack(s,first)));
 assert.throws(()=>attack(used,second),/alternate profile/);
 assert.equal(getAlternateWeaponModeBlock(used,used.units[0],first),null);
 assert.equal(getAlternateWeaponModeBlock({...used,turn:2},used.units[0],second),null);
 const old=JSON.parse(JSON.stringify(used));delete old.history.at(-1).payload.weaponModeKey;delete old.history.at(-1).payload.weaponModeProfile;
 assert.throws(()=>attack(old,second),/alternate profile/);
});
test('Blade Champion Vaultswords modes are exclusive; separate ranged and melee harpoon profiles are not',()=>{
 const s=fixture('Adeptus Custodes','adeptus-custodes:blade-champion','fight');
 const [a,b]=getDatasheetWeaponOptions(s,s.units[0],{type:'melee'});assert.ok(a&&b);
 assert.throws(()=>attack(attack(s,a),b),/alternate profile/);
 const n=fixture('Tyranids','tyranids:norn-assimilator');
 assert.equal(getReviewedWeaponMode(n,n.units[0],option(n,'Toxinjector Harpoon (ranged)')),null);
});
test('Deathwatch combined cyclone and storm bolter are not treated as one exclusive group',()=>{
 const names=['Cyclone Missile Launcher - Frag','Cyclone Missile Launcher - Krak','Storm Bolter'];
 const s=fixture('Space Marines','space-marines:deathwatch-terminator-squad','shooting',names.map(name=>({name,quantity:1,selectionName:'Cyclone Missile Launcher and Storm Bolter'})));
 const a=option(s,names[0]),b=option(s,names[1]),bolter=option(s,names[2]);
 const used=attack(s,a);
 assert.throws(()=>attack(used,b),/alternate profile/);
 assert.equal(getAlternateWeaponModeBlock(used,used.units[0],bolter),null);
});
test('multiple physical plasma weapons can have distinct modes without an invented single-model lock',()=>{
 const names=['Plasma Exterminators - Standard','Plasma Exterminators - Supercharge'];
 const s=fixture('Space Marines','space-marines:inceptor-squad','shooting',names.map(name=>({name,quantity:3,selectionName:'Plasma Exterminators'})));
 const a=option(s,names[0]),b=option(s,names[1]);
 assert.ok(getReviewedWeaponMode(s,s.units[0],a));
 const used=attack(s,a);
 assert.equal(getAlternateWeaponModeBlock(used,used.units[0],b),null);
});

test('multi-copy Inceptors reserve one or two weapons per mode, scale attacks and reject excess across reload',()=>{
 const names=['Plasma Exterminators - Standard','Plasma Exterminators - Supercharge'];
 const s=fixture('Space Marines','space-marines:inceptor-squad','shooting',names.map(name=>({name,quantity:3,selectionName:'Plasma Exterminators'})));
 const choices=getShootingWeaponOptions(s,{attackerId:'a'});
 const a=choices.find(w=>w.profileName===names[0]&&w.weaponModeQuantity===1);
 const b=choices.find(w=>w.profileName===names[1]&&w.weaponModeQuantity===2);
 assert.ok(a&&b);assert.equal(a.characteristics.attacks,2);assert.equal(b.characteristics.attacks,4);
 const first=JSON.parse(JSON.stringify(attack(s,a)));
 assert.equal(first.history.at(-1).payload.weaponModeQuantity,1);
 assert.equal(first.history.at(-1).payload.profile.attacks,2);
 const full=attack(first,b);
 assert.equal(full.history.at(-1).payload.weaponModeQuantity,2);
 assert.throws(()=>attack(first,{...b,weaponModeQuantity:3}),/allocation exceeds/);
 assert.throws(()=>attack(full,{...a,weaponModeQuantity:2}),/allocation exceeds/);
 assert.doesNotThrow(()=>attack(full,a),'same reserved mode can record split damage');
 assert.deepEqual(getModeAllocationChoices({...full,turn:2},full.units[0],option(s,names[0])),[1,2,3]);
});
test('legacy aggregate mode records reserve the full pool and do not invent free alternate weapons',()=>{
 const names=['Plasma Exterminators - Standard','Plasma Exterminators - Supercharge'];
 const s=fixture('Space Marines','space-marines:inceptor-squad','shooting',names.map(name=>({name,quantity:3,selectionName:'Plasma Exterminators'})));
 const used=attack(s,option(s,names[0]));
 delete used.history.at(-1).payload.weaponModeQuantity;
 assert.throws(()=>attack(used,{...option(s,names[1]),weaponModeQuantity:1}),/allocation exceeds/);
});
test('Zoanthrope witchfire allocation retains separate melee and ranged profiles',()=>{
 const s=fixture('Tyranids','tyranids:zoanthropes');
 const choices=getShootingWeaponOptions(s,{attackerId:'a'});
 const names=['Warp Blast (witchfire)','Warp Blast (focused witchfire)'];
 const one=choices.find(w=>w.profileName===names[0]&&w.weaponModeQuantity===1);
 assert.ok(one);
 const used=attack(s,one);
 const next=getShootingWeaponOptions(used,{attackerId:'a'});
 assert.ok(next.some(w=>w.profileName===names[1]&&w.weaponModeQuantity===s.units[0].startingStrength-1));
 assert.ok(!next.some(w=>w.profileName===names[1]&&w.weaponModeQuantity===s.units[0].startingStrength));
});


test('Deathwatch grouped presentation keeps physical copies, exact mode IDs and remaining pool',async()=>{
 const {groupWeaponCards}=await import('../../src/ui/weapon-mode-card-groups.js');
 const {renderCombatAttackReference}=await import('../../src/ui/combat-attack-reference.js');
 const names=['Plasma Cannon - Standard','Plasma Cannon - Supercharge'];
 const s=fixture('Space Marines','space-marines:deathwatch-terminator-squad','shooting',[
  ...names.map(name=>({name,quantity:3,selectionName:'Plasma Cannon and Power Fist'})),
  {name:'Storm Bolter',quantity:2,selectionName:'Storm Bolter and Chainfist'}
 ]);
 const weapons=getShootingWeaponOptions(s,{attackerId:'a'});
 const groups=groupWeaponCards(weapons);
 const plasma=groups.find(g=>g.kind==='mode'&&g.title==='Plasma Cannon');
 assert.ok(plasma);assert.equal(plasma.profiles.length,2);
 assert.deepEqual(plasma.profiles.map(p=>p.default.weaponModeQuantity),[3,3]);
 assert.equal(plasma.profiles.find(p=>p.label==='Supercharge').default.characteristics.attacks,9);
 assert.equal(groups.filter(g=>g.kind==='weapon'&&g.weapon.name==='Storm Bolter').length,1);
 const one=plasma.profiles[0].options.find(w=>w.weaponModeQuantity===1);
 const selected=groupWeaponCards(weapons,one.id).find(g=>g.kind==='mode');
 assert.equal(selected.selected.id,one.id);
 const html=renderCombatAttackReference(s,{phase:'shooting',attackerId:'a',targetId:'t',weapons,selectedWeaponId:one.id,selectableWeapons:true});
 assert.equal((html.match(/data-weapon-mode-group=/g)??[]).length,1);
 assert.match(html,/Weapons allocated · 1 of 3/);
 assert.equal(html.split('data-shoot-weapon-choice="'+one.id+'"').length-1,1);
 const used=attack(s,one),next=groupWeaponCards(getShootingWeaponOptions(used,{attackerId:'a'})).find(g=>g.kind==='mode');
 assert.equal(next.profiles[0].default.weaponModeQuantity,1);
 assert.equal(next.profiles[1].default.weaponModeQuantity,2);
 assert.equal(next.profiles[1].default.characteristics.attacks,6);
 const full=attack(s,plasma.profiles[1].default),after=groupWeaponCards(getShootingWeaponOptions(full,{attackerId:'a'})).find(g=>g.kind==='mode');
 assert.equal(after.profiles.length,1);assert.equal(after.profiles[0].default.weaponModeQuantity,3);
});
test('Deathwatch Chainfist card selects Hunter or Standard with correct aggregate attacks',async()=>{
 const {getFightWeaponOptions}=await import('../../src/application/fight-workflow.js');
 const {groupWeaponCards}=await import('../../src/ui/weapon-mode-card-groups.js');
 const {renderCombatAttackReference}=await import('../../src/ui/combat-attack-reference.js');
 const s=fixture('Space Marines','space-marines:deathwatch-terminator-squad','fight',['Chainfist - Standard','Chainfist - Hunter'].map(name=>({name,quantity:2,selectionName:'Storm Bolter and Chainfist'})));
 const weapons=getFightWeaponOptions(s,{attackerId:'a'});
 const group=groupWeaponCards(weapons).find(g=>g.kind==='mode');
 assert.equal(group.title,'Chainfist');assert.deepEqual(group.profiles.map(p=>p.default.characteristics.attacks),[4,6]);
 const hunter=group.profiles.find(p=>p.label==='Hunter').default;
 const html=renderCombatAttackReference(s,{phase:'fight',attackerId:'a',weapons,selectedWeaponId:hunter.id,selectableWeapons:true});
 assert.match(html,/data-fight-weapon-choice=/);assert.match(html,/Weapons allocated · 2 of 2/);assert.doesNotMatch(html,/data-shoot-weapon-choice=/);
});
