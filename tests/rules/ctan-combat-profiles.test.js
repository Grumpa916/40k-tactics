import test from 'node:test';
import assert from 'node:assert/strict';
import { NECRONS_ARMY_CATALOG } from '../../src/data/necrons-army-catalog.js';
import { getDatasheetWeaponOptions, getProbabilisticUnitProfile } from '../../src/rules/saved-roster-combat-profile.js';
import { getReviewedWeaponMode, getAlternateWeaponModeBlock } from '../../src/rules/alternate-weapon-mode.js';
import { buildAttackProfile } from '../../src/rules/combat-profile.js';
import { getContextualWeaponProfile } from '../../src/rules/contextual-weapon-abilities.js';

const prefix='necrons:';
function fixture(id, {legacy=false, equippedWeapons}={}) {
  const c=NECRONS_ARMY_CATALOG.find(item=>item.id===prefix+id);
  assert.ok(c);
  const datasheet=legacy ? {...c.datasheet,characteristics:Object.fromEntries(
    Object.entries(c.datasheet.characteristics).filter(([key])=>!['Invulnerable Save','Feel No Pain','damageReduction'].includes(key))
  )} : c.datasheet;
  const roster={id:'roster',name:c.name,datasheetId:c.id,datasheet,modelCount:1,...(equippedWeapons?{equippedWeapons}:{})};
  const unit={id:'unit',ownerId:'p',name:c.name,status:'deployed',modelCount:1,
    metadata:{rosterUnitId:roster.id,datasheetId:c.id}};
  const state={phase:'fight',turn:1,battle:{round:1},history:[],units:[unit],armyRosters:{p:{faction:'Necrons',units:[roster]}}};
  return {state,unit,roster};
}

test('C’tan fixed weapons expose both alternative profiles and the separate extra attack',()=>{
  for(const saved of [undefined,[{name:'Spear of the Void Dragon',quantity:1},{name:'Voltaic storm',quantity:1},{name:'Canoptek tail blades',quantity:1}]]) {
    const {state,unit}=fixture('ctan-shard-of-the-void-dragon',{equippedWeapons:saved});
    const weapons=getDatasheetWeaponOptions(state,unit,{type:'melee'});
    assert.deepEqual(weapons.map(w=>w.name),['Spear of the Void Dragon – strike','Spear of the Void Dragon – sweep','Canoptek tail blades']);
    assert.equal(weapons[2].characteristics.extraAttacks,true);
    assert.equal(getReviewedWeaponMode(state,unit,weapons[0]).key,getReviewedWeaponMode(state,unit,weapons[1]).key);
    assert.equal(getReviewedWeaponMode(state,unit,weapons[2]),null);
    state.history.push({type:'combat.attack_resolved',payload:{attackerId:unit.id,phase:'fight',turn:1,round:1,weaponName:weapons[0].name}});
    assert.ok(getAlternateWeaponModeBlock(state,unit,weapons[1]));
    assert.equal(getAlternateWeaponModeBlock(state,unit,weapons[2]),null);
  }
  const {state,unit}=fixture('ctan-shard-of-the-nightbringer',{equippedWeapons:[{name:'Gaze of death',quantity:1}]});
  const weapons=getDatasheetWeaponOptions(state,unit,{type:'melee'});
  assert.deepEqual(weapons.map(w=>w.name),['Scythe of the Nightbringer – strike','Scythe of the Nightbringer – sweep']);
  assert.equal(weapons[0].characteristics.devastatingWounds,true);
  assert.equal(getReviewedWeaponMode(state,unit,weapons[0]).key,getReviewedWeaponMode(state,unit,weapons[1]).key);
});

test('all four C’tan retain their defenses in current and legacy battle sheets',()=>{
  for(const id of ['ctan-shard-of-the-deceiver','ctan-shard-of-the-nightbringer','ctan-shard-of-the-void-dragon','transcendent-ctan']){
    for(const legacy of [false,true]){
      const {state,unit}=fixture(id,{legacy});
      const target=getProbabilisticUnitProfile(state,unit);
      assert.equal(target.characteristics.invulnerableSave,4);
      assert.equal(target.characteristics.damagePrevention,5);
      assert.equal(target.characteristics.damageReduction,1);
      assert.ok(getDatasheetWeaponOptions(state,unit,{type:'melee'}).length);
      const weapon={name:'Test',type:'melee',characteristics:{attacks:1,skill:3,strength:10,ap:-3,damage:3}};
      const attacker={characteristics:{}};
      const profile=buildAttackProfile({attacker,target,weapon});
      const contextual=getContextualWeaponProfile({attacker,target,profile});
      assert.equal(contextual.invulnerableSave,4);
      assert.equal(contextual.damagePrevention,5);
      assert.equal(contextual.mortalDamagePrevention,5);
      assert.equal(contextual.damageReduction,1);
    }
  }
});
