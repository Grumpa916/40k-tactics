import test from 'node:test';
import assert from 'node:assert/strict';
import { createGameState } from '../../src/state/game-state.js';
import { createGameSession } from '../../src/application/game-session.js';
import { registerCoreCommandHandlers } from '../../src/engine/register-core-commands.js';
import { clearCommandHandlers } from '../../src/engine/command-engine.js';
import { applyArmyRosterToBattle } from '../../src/engine/army-roster-transitions.js';
import { importWarhammerAppRoster } from '../../src/state/warhammer-app-roster-import.js';
import { createFightTabletopScreen } from '../../src/ui/fight-tabletop-screen.js';
import { getFightWeaponOptions } from '../../src/application/fight-workflow.js';
import { getAttackDamageForecast } from '../../src/rules/attack-damage-forecast.js';
import { getRecordedCombatRules } from '../../src/rules/recorded-combat-rules.js';
import { recordCustodesKatahReadied } from '../../src/engine/custodes-katah-transitions.js';
import { renderCustodesKatahPhasePanel } from '../../src/ui/custodes-katah-panel.js';
import { fakeDom } from '../helpers/combat-dom.js';

function importedState(activePlayer) {
  const own = importWarhammerAppRoster({ faction:'Adeptus Custodes', id:'own', name:'Custodes', text:`Adeptus Custodes
OTHER DATASHEETS
1x Contemptor-Galatus Dreadnought (250 Points)
  • 1x Warblade` }).roster;
  const enemy = importWarhammerAppRoster({ faction:'Space Marines', id:'enemy', name:'Jared', text:`Space Marines
OTHER DATASHEETS
1x Impulsor (90 Points)
  • 1x Ironhail Heavy Stubber
  • 1x Shield Dome
  • 1x Storm Bolters
  • 1x Armoured Hull
10x Terminator Assault Squad (450 Points)
  • 9x Thunder Hammer and Storm Shield
  • 1x Twin Lightning Claws` }).roster;
  own.detachments=["Lions of the Emperor","Might of the Moritoi","Emperor's Chosen"];
  own.detachment=own.detachments[0];
  let s=createGameState({phase:'setup',battle:{id:'rendax-live',status:'setup',round:0},players:[{id:'p1',name:'You'},{id:'p2',name:'Jared'}]});
  s=applyArmyRosterToBattle(s,{playerId:'p1',roster:own});
  s=applyArmyRosterToBattle(s,{playerId:'p2',roster:enemy});
  return {...s,phase:'fight',turn:activePlayer==='p1'?1:2,activePlayer,
    battle:{...s.battle,status:'active',round:1,firstPlayerId:'p1',activePlayerId:activePlayer},
    units:s.units.map((unit,i)=>({...unit,status:'deployed',position:{x:20+i,y:20}}))};
}

for(const activePlayer of ['p1','p2']) {
  test('imported Galatus Fight screen records Rendax, recomputes damage and excludes Infantry · '+activePlayer,()=>{
    clearCommandHandlers();registerCoreCommandHandlers();
    const s=importedState(activePlayer);
    const attacker=s.units.find(u=>u.ownerId==='p1');
    const vehicle=s.units.find(u=>u.name==='Impulsor');
    const infantry=s.units.find(u=>u.name==='Terminator Assault Squad');
    assert.ok(attacker && vehicle && infantry);
    const weapons=getFightWeaponOptions(s,{attackerId:attacker.id});
    const weapon=weapons.find(w=>w.name==='Warblade');
    assert.ok(weapon,'imported Galatus Warblade must resolve');
    const forecast=(state,target)=>getAttackDamageForecast(state,{attackerId:attacker.id,targetId:target.id,weapon});
    const beforeVehicle=forecast(s,vehicle),beforeInfantry=forecast(s,infantry);
    assert.ok(beforeVehicle && beforeInfantry,'baseline forecasts must be available');
    const session=createGameSession(s),root=fakeDom();
    const screen=createFightTabletopScreen(root,{session,perspectivePlayerId:'p1'});
    try{
      root.click('[data-map-unit-id]',attacker.id);
      root.click('[data-fight-weapon-choice]',weapon.id);
      root.change('[data-fight-target]',vehicle.id);
      assert.match(root.innerHTML,/Use Rendax/);
      root.click('[data-custodes-katah-use]','Rendax');
      const used=session.getState();
      assert.equal(used.history.filter(e=>e.type==='custodes.katah_expended'&&e.payload.katahName==='Rendax').length,1);
      assert.deepEqual(used.commandPoints,s.commandPoints);
      assert.ok(getRecordedCombatRules(used,attacker).effects.includes('katah-rendax'));
      assert.match(root.innerHTML,/Lethal Hits applies to melee attacks against this target/);
      assert.match(root.innerHTML,/Resolve only at the original Ka’tah use/);
      const afterVehicle=forecast(used,vehicle);
      assert.ok(afterVehicle.appliedRules.some(r=>r.includes('Rendax')));
      assert.ok(afterVehicle.expectedDamage>beforeVehicle.expectedDamage);
      root.change('[data-fight-target]',infantry.id);
      assert.match(root.innerHTML,/Rendax · not applicable/);
      const afterInfantry=forecast(used,infantry);
      assert.equal(afterInfantry.expectedDamage,beforeInfantry.expectedDamage);
      assert.ok(!afterInfantry.appliedRules.some(r=>r.includes('Rendax')));
      const restored=JSON.parse(JSON.stringify(used));
      assert.equal(forecast(restored,vehicle).expectedDamage,afterVehicle.expectedDamage);
      const expired={...restored,turn:restored.turn+1};
      assert.ok(!forecast(expired,vehicle).appliedRules.some(r=>r.includes('Rendax')));
      const rereadied=recordCustodesKatahReadied(used,{playerId:'p1',unitId:attacker.id,source:'Superhuman Focus'});
      assert.match(renderCustodesKatahPhasePanel(rereadied,{phase:'fight',unitId:attacker.id,playerId:'p1',selectedToFight:true}),/Rendax active this phase/);
      assert.equal(forecast(rereadied,vehicle).expectedDamage,afterVehicle.expectedDamage);
    } finally {screen.destroy();}
  });
}
