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
