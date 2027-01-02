import { createGameState } from '../../src/state/game-state.js';
import { createGameSession } from '../../src/application/game-session.js';
import { createShootingScreen } from '../../src/ui/shooting-screen.js';
import { fakeDom } from '../helpers/combat-dom.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { NECRONS_ARMY_CATALOG } from '../../src/data/necrons-army-catalog.js';
import { selectCtanPowers } from '../../src/engine/necron-ctan-power-transitions.js';
import { CTAN_POWER_NAMES, getCtanPowerWindow } from '../../src/rules/necron-ctan-powers.js';
import { getDatasheetWeaponOptions, getEquippedWeaponReferences } from '../../src/rules/saved-roster-combat-profile.js';
import { getShootingWeaponOptions } from '../../src/application/shooting-workflow.js';
import { getReviewedWeaponMode } from '../../src/rules/alternate-weapon-mode.js';
import { resolveUnitAttack } from '../../src/engine/combat-transitions.js';
import { renderCtanPowerControls, bindCtanPowerControls } from '../../src/ui/necron-ctan-power-controls.js';
import { registerCoreCommandHandlers } from '../../src/engine/register-core-commands.js';
import { clearCommandHandlers, executeCommand } from '../../src/engine/command-engine.js';

function fixture(id='tesseract-vault',wounds=null) {
  const c=NECRONS_ARMY_CATALOG.find(c=>c.id==='necrons:'+id);
  const roster={...structuredClone(c),id:'r',datasheetId:c.id,modelCount:1};
  const u={id:'a',name:c.name,ownerId:'p1',status:'deployed',startingStrength:1,currentStrength:1,
    wounds:wounds??Number(c.datasheet.characteristics.Wounds),metadata:{rosterUnitId:'r',datasheetId:c.id}};
  return {phase:'shooting',turn:1,activePlayer:'p1',battle:{status:'active',round:1,activePlayerId:'p1'},
    players:[{id:'p1'},{id:'p2'}],armyRosters:{p1:{faction:'Necrons',units:[roster]}},
    units:[u,{id:'t',ownerId:'p2',status:'deployed',startingStrength:1,currentStrength:1,wounds:100,
      characteristics:{toughness:8,save:3}}],
    history:[{type:'shooting.unit_activated',payload:{unitId:'a',round:1,turn:1,actionType:'shoot'}}]};
}
const select=(s,powers)=>selectCtanPowers(s,{playerId:'p1',unitId:'a',powers});
const names=s=>getDatasheetWeaponOptions(s,s.units[0],{type:'ranged'}).map(w=>w.name);
const option=(s,name)=>{const w=getDatasheetWeaponOptions(s,s.units[0]).find(w=>w.name===name);assert.ok(w,name);return w;};
const attack=(s,w)=>resolveUnitAttack(s,{attackerId:'a',targetId:'t',weapon:w,actualDamage:0});

test('Vault grants only selected phase powers, retains four Tesla spheres and survives reload',()=>{
  const s=fixture();
  assert.deepEqual(names(s),['Tesla spheres']);
  assert.equal(option(s,'Tesla spheres').activeQuantity,4);
  const n=JSON.parse(JSON.stringify(select(s,CTAN_POWER_NAMES.slice(0,2))));
  assert.deepEqual(names(n),['Tesla spheres','Antimatter Meteor','Cosmic Fire']);
  assert.equal(option(n,'Antimatter Meteor').activeQuantity,1);
  assert.equal(getShootingWeaponOptions(n,{attackerId:'a'}).length,3);
  assert.ok(getEquippedWeaponReferences(n,n.units[0]).some(r=>r.weapon.name==='Cosmic Fire'));
  assert.doesNotThrow(()=>attack(n,option(n,'Cosmic Fire')));
  assert.deepEqual(names(s),['Tesla spheres']);
});
test('all three powers can be chosen, with two at 9+ wounds and one at 1–8 wounds',()=>{
  for(const power of CTAN_POWER_NAMES)assert.ok(names(select(fixture(),[power])).includes(power));
  assert.throws(()=>select(fixture(),CTAN_POWER_NAMES),/up to 2/);
  assert.throws(()=>select(fixture(),['Cosmic Fire','Cosmic Fire']),/different/);
  assert.throws(()=>select(fixture(),['Made up']),/only/);
  for(const wounds of [1,8]) {
    assert.equal(getCtanPowerWindow(fixture('tesseract-vault',wounds),fixture('tesseract-vault',wounds).units[0]).limit,1);
    assert.throws(()=>select(fixture('tesseract-vault',wounds),CTAN_POWER_NAMES.slice(0,2)),/up to 1/);
  }
  assert.doesNotThrow(()=>select(fixture('tesseract-vault',9),CTAN_POWER_NAMES.slice(0,2)));
});
test('power choices lock after any recorded attack, including combined damage, and reject stale unselected powers',()=>{
  const initial=select(fixture(),['Antimatter Meteor']);
  const stale=option(select(fixture(),['Cosmic Fire']),'Cosmic Fire');
  assert.throws(()=>attack(initial,stale),/Select this C’tan power/);
  const used=attack(initial,option(initial,'Tesla spheres'));
  assert.throws(()=>select(used,['Cosmic Fire']),/before.*first/);
  assert.doesNotThrow(()=>attack(used,option(used,'Antimatter Meteor')));
  const combined=resolveUnitAttack(initial,{attackerId:'a',targetId:'t',combinedResult:true,actualDamage:0});
  assert.throws(()=>select(combined,[]),/before.*first/);
  assert.ok(getCtanPowerWindow(initial,initial.units[0]).canSelect);
});
test('power grants expire by phase, turn and round and require an active deployed Vault with Shoot chosen',()=>{
  const s=select(fixture(),['Cosmic Fire']);
  for(const changed of [{phase:'fight'},{turn:2},{battle:{...s.battle,round:2}},{activePlayer:'p2'}])
    assert.ok(!names({...s,...changed}).includes('Cosmic Fire'));
  assert.throws(()=>select({...fixture(),history:[]},['Cosmic Fire']),/selecting.*Shoot/);
  assert.throws(()=>select({...fixture(),activePlayer:'p2'},['Cosmic Fire']));
  assert.throws(()=>select(fixture('geomancer'),['Cosmic Fire']));
  const destroyed=fixture();destroyed.units[0].status='destroyed';
  assert.throws(()=>select(destroyed,['Cosmic Fire']));
  assert.throws(()=>selectCtanPowers(fixture(),{playerId:'p2',unitId:'a',powers:[]}));
});
test('old exported permanent power lists do not bypass phase selection',()=>{
  const s=fixture();
  s.armyRosters.p1.units[0].equippedWeapons=CTAN_POWER_NAMES.map(name=>({name,quantity:1})).concat({name:'Tesla spheres',quantity:4});
  assert.deepEqual(names(s),['Tesla spheres']);
  assert.deepEqual(names(select(s,['Time’s Arrow'])),['Tesla spheres','Time’s Arrow']);
});
for(const [id,a,b] of [['geomancer','Tremorglaive – reverberating beam','Tremorglaive – shock wave pulse'],
  ['triarch-stalker','Heat ray – dispersed','Heat ray – focused']]) {
  test(id+' modes share one physical weapon in the UI and engine across reload',()=>{
    const s=fixture(id);
    if(id==='triarch-stalker')s.armyRosters.p1.units[0].equippedWeapons=[a,b].map(name=>({name,quantity:1,selectionName:'Heat ray'}));
    const first=option(s,a),second=option(s,b);
    assert.ok(getReviewedWeaponMode(s,s.units[0],first));
    const n=JSON.parse(JSON.stringify(attack(s,first)));
    assert.throws(()=>attack(n,second),/alternate profile/);
    assert.ok(!getShootingWeaponOptions(n,{attackerId:'a'}).some(w=>(w.profileName??w.name)===b));
    assert.doesNotThrow(()=>attack(n,first),'same-mode split damage remains allowed');
    const later={...n,turn:3,history:n.history.concat({type:'shooting.unit_activated',payload:{unitId:'a',turn:3,round:1,actionType:'shoot'}})};
    assert.doesNotThrow(()=>attack(later,second));
  });
}
test('C’tan controls dispatch saved toggle choices through the registered command and show the wounded limit',()=>{
  clearCommandHandlers();registerCoreCommandHandlers();
  let state=fixture();let click;
  const button={getAttribute:key=>key==='data-ctan-vault'?'a':'Cosmic Fire',addEventListener:(type,fn)=>{click=fn;}};
  const container={querySelectorAll:()=>[button]};
  const session={getState:()=>state,dispatch:command=>{state=executeCommand(state,command);}};
  bindCtanPowerControls(container,session,message=>assert.fail(message));
  click();assert.deepEqual(names(state),['Tesla spheres','Cosmic Fire']);
  assert.match(renderCtanPowerControls(state,'a'),/data-ctan-power="Cosmic Fire"[^>]+aria-pressed="true"/);
  click();assert.deepEqual(names(state),['Tesla spheres']);
  state=select(fixture('tesseract-vault',8),['Cosmic Fire']);
  assert.match(renderCtanPowerControls(state,'a'),/choose up to 1/);
  assert.match(renderCtanPowerControls(state,'a'),/data-ctan-power="Antimatter Meteor"[^>]+disabled/);
  state=attack(state,option(state,'Tesla spheres'));
  assert.match(renderCtanPowerControls(state,'a'),/choices are locked/);
});

test('both Shooting layouts expose the Vault selector and rerender the selected power as a weapon',()=>{
  for(const layoutMode of ['tabletop','classic']) {
    clearCommandHandlers();registerCoreCommandHandlers();
    const initial=fixture();initial.history=[];
    initial.units[0].position={x:20,y:20};initial.units[1].position={x:25,y:20};
    const session=createGameSession(createGameState(initial)),root=fakeDom();
    const screen=createShootingScreen(root,{session,perspectivePlayerId:'p1',layoutMode});
    try {
      root.click(layoutMode==='tabletop'?'[data-map-unit-id]':'[data-shoot-unit]','a');
      root.click('[data-choice-shoot]');
      assert.match(root.innerHTML,/C’tan powers · choose up to 2/);
      root.click('[data-ctan-power]','Cosmic Fire');
      assert.ok(getShootingWeaponOptions(session.getState(),{attackerId:'a'}).some(w=>w.name==='Cosmic Fire'));
      assert.match(root.innerHTML,/data-ctan-power="Cosmic Fire"[^>]+aria-pressed="true"/);
      root.click('[data-ctan-power]','Cosmic Fire');
      assert.ok(!getShootingWeaponOptions(session.getState(),{attackerId:'a'}).some(w=>w.name==='Cosmic Fire'));
    } finally {screen.destroy();}
  }
});

test('legacy linked weapon IDs cannot hide a Vault’s selected power or grant unselected powers',()=>{
  const s=select(fixture(),['Cosmic Fire']);
  s.units[0].profile={weaponIds:['old-tesla','old-arrow']};
  const gameData={weapons:[{id:'old-tesla',name:'Tesla spheres',type:'ranged'},
    {id:'old-arrow',name:'Time’s Arrow',type:'ranged'}]};
  assert.deepEqual(getShootingWeaponOptions(s,{attackerId:'a',gameData}).map(w=>w.name),['Tesla spheres','Cosmic Fire']);
});
