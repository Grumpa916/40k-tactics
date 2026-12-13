import test from 'node:test';
import assert from 'node:assert/strict';
import { createGameState } from '../../src/state/game-state.js';
import { createGameSession } from '../../src/application/game-session.js';
import { registerCoreCommandHandlers } from '../../src/engine/register-core-commands.js';
import { clearCommandHandlers } from '../../src/engine/command-engine.js';
import { applyArmyRosterToBattle } from '../../src/engine/army-roster-transitions.js';
import { importWarhammerAppRoster } from '../../src/state/warhammer-app-roster-import.js';
import { createFightTabletopScreen } from '../../src/ui/fight-tabletop-screen.js';
import { createShootingScreen } from '../../src/ui/shooting-screen.js';
import { getFightWeaponOptions } from '../../src/application/fight-workflow.js';
import { getAttackDamageForecast } from '../../src/rules/attack-damage-forecast.js';
import { getRecordedCombatRules } from '../../src/rules/recorded-combat-rules.js';
import { fakeDom } from '../helpers/combat-dom.js';

function importedState(phase, activePlayer='p1') {
  const own=importWarhammerAppRoster({faction:'Adeptus Custodes',id:'own',name:'Custodes',text:`Adeptus Custodes
OTHER DATASHEETS
2x Allarus Custodians (180 Points)
  • 2x Balistus Grenade Launcher
  • 2x Castellan Axe
1x Contemptor-Galatus Dreadnought (250 Points)
  • 1x Warblade`}).roster;
  const enemy=importWarhammerAppRoster({faction:'Space Marines',id:'enemy',name:'Jared',text:`Space Marines
OTHER DATASHEETS
1x Impulsor (90 Points)
  • 1x Ironhail Heavy Stubber
  • 1x Shield Dome
  • 1x Storm Bolters
  • 1x Armoured Hull`}).roster;
  own.detachments=['Lions of the Emperor','Might of the Moritoi','Emperor’s Chosen'];
  own.detachment=own.detachments[0];
  let s=createGameState({phase:'setup',battle:{id:'magna-live',status:'setup',round:0},players:[{id:'p1',name:'You'},{id:'p2',name:'Jared'}]});
  s=applyArmyRosterToBattle(s,{playerId:'p1',roster:own});
  s=applyArmyRosterToBattle(s,{playerId:'p2',roster:enemy});
  return JSON.parse(JSON.stringify({...s,phase,turn:activePlayer==='p1'?1:2,activePlayer,
    battle:{...s.battle,status:'active',round:1,firstPlayerId:'p1',activePlayerId:activePlayer},
    units:s.units.map((unit,i)=>({...unit,status:'deployed',position:{x:20+i*4,y:20}}))}));
}

function assertReference(root){
  const ref=root.innerHTML.split('aria-label="Attack and target profiles"')[1]?.split('</section>')[0]??'';
  assert.match(ref,/Magna Imperator/,'Attack Reference must display Magna, not merely the general reminder');
  assert.equal((ref.match(/Magna Imperator/g)||[]).length,1);
  assert.match(ref,/shared across weapons/);
}

test('restored imported Allarus Shooting preview and activation show one shared Magna reminder',()=>{
  clearCommandHandlers();registerCoreCommandHandlers();
  const s=importedState('shooting');
  const attacker=s.units.find(u=>u.name==='Allarus Custodians');
  const target=s.units.find(u=>u.name==='Impulsor');
  assert.ok(attacker&&target);
  assert.ok(getRecordedCombatRules(s,attacker).effects.includes('magna-imperator'));
  const session=createGameSession(s),root=fakeDom();
  const screen=createShootingScreen(root,{session,perspectivePlayerId:'p1'});
  try {
    root.click('[data-map-unit-id]',attacker.id);
    assertReference(root);
    const weaponIds=[...new Set([...root.innerHTML.matchAll(/data-shoot-weapon-choice="([^"]+)"/g)].map(m=>m[1]))];
    assert.ok(weaponIds.length>=2,'Allarus should have multiple ranged weapon choices');
    for(const id of weaponIds.slice(0,2)){
      root.click('[data-shoot-weapon-choice]',id);
      assertReference(root);
    }
    root.click('[data-map-unit-id]',target.id);
    assertReference(root);
    root.click('[data-choice-shoot]');
    assertReference(root);
    for(const id of weaponIds.slice(0,2)){
      root.click('[data-shoot-weapon-choice]',id);
      assertReference(root);
    }
    assert.deepEqual(session.getState().commandPoints,s.commandPoints);
  } finally {screen.destroy();}
});

for(const activePlayer of ['p1','p2']){
  test('restored imported Galatus Fight shows Magna and forecast on '+activePlayer,()=>{
    clearCommandHandlers();registerCoreCommandHandlers();
    const s=importedState('fight',activePlayer);
    const attacker=s.units.find(u=>u.name==='Contemptor-Galatus Dreadnought');
    const target=s.units.find(u=>u.name==='Impulsor');
    assert.ok(attacker&&target);
    const weapon=getFightWeaponOptions(s,{attackerId:attacker.id}).find(w=>w.name==='Warblade');
    assert.ok(weapon);
    const session=createGameSession(s),root=fakeDom();
    const screen=createFightTabletopScreen(root,{session,perspectivePlayerId:'p1'});
    try{
      root.click('[data-map-unit-id]',attacker.id);
      assertReference(root);
      root.click('[data-fight-weapon-choice]',weapon.id);
      root.change('[data-fight-target]',target.id);
      assertReference(root);
      const forecast=getAttackDamageForecast(session.getState(),{attackerId:attacker.id,targetId:target.id,weapon});
      assert.ok(forecast?.appliedRules.some(r=>r.includes('Magna Imperator')));
      assert.deepEqual(session.getState().commandPoints,s.commandPoints);
    } finally {screen.destroy();}
  });
}
