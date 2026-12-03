import { getEmbarkedPassengers, firingDeckEligiblePassengers, getPendingFiringDeckHazardous, isFiringDeckPassengerShootingRestricted } from '../../src/rules/firing-deck.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGameState } from '../../src/state/game-state.js';
import { getShootingWeaponOptions } from '../../src/application/shooting-workflow.js';
import { renderShootingWeaponChoices } from '../../src/ui/shooting-weapon-picker.js';
import { recordShootingActivation } from '../../src/engine/shooting-transitions.js';
import { resolveUnitAttack } from '../../src/engine/combat-transitions.js';
import { resolveFiringDeckHazardous } from '../../src/engine/firing-deck-transitions.js';
import { getFiringDeckCapacity } from '../../src/rules/firing-deck.js';
import { finishCombatActivation } from '../../src/engine/combat-activation-transitions.js';
import { changePhase } from '../../src/engine/state-transitions.js';
import { getPendingEmergencyDisembarks } from '../../src/rules/emergency-disembark.js';
import { renderFiringDeckHazardControls, firingDeckHazardCommand } from '../../src/ui/firing-deck-hazard-controls.js';

const plasma = {
  name: 'Plasma Pistol - Supercharge', range: '12"', attacks: '1', skill: '3+', strength: 8, ap: -3, damage: 2,
  abilities: 'Hazardous, Pistol'
};
const rifle = {
  name: 'Bolt Rifle', range: '24"', attacks: '2', skill: '3+', strength: 4, ap: -1, damage: 1, abilities: 'Rapid Fire 1'
};

function battle() {
  return createGameState({
    phase: 'shooting', turn: 1, activePlayer: 'p1',
    players: [{ id: 'p1', name: 'You' }, { id: 'p2', name: 'Opponent' }],
    battle: { id: 'b', status: 'active', round: 1, activePlayerId: 'p1' },
    armyRosters: { p1: { faction: 'Space Marines', units: [
      { id: 'r-impulsor', name: 'Impulsor', modelCount: 1, datasheetId: 'space-marines:impulsor', datasheet: {
        keywords:['VEHICLE','TRANSPORT'], weapons: [{ name: 'Storm Bolter', range: '24"', attacks: '2', skill: '3+', strength: 4, ap: 0, damage: 1, abilities: 'Rapid Fire 2' }]
      } },
      { id: 'r-squad', name: 'Intercessor Squad', modelCount: 5, datasheet: { weapons: [plasma, rifle,{...rifle,name:'One Shot launcher',abilities:'One Shot'}] } },
      { id: 'r-extra', name: 'Second Squad', modelCount: 5, datasheet: { weapons: [plasma] } }
    ] } },
    units: [
      { id: 'impulsor', name: 'Impulsor', ownerId: 'p1', status: 'deployed', wounds: 11, position: { x: 10, y: 10 }, metadata: { rosterUnitId: 'r-impulsor', datasheetId: 'space-marines:impulsor' } },
      { id: 'a-squad', name: 'Intercessor Squad', ownerId: 'p1', status: 'embarked', transportId: 'impulsor', wounds: 10, metadata: { rosterUnitId: 'r-squad' } },
      { id: 'z-extra', name: 'Second Squad', ownerId: 'p1', status: 'embarked', transportId: 'impulsor', wounds: 10, metadata: { rosterUnitId: 'r-extra' } },
      { id: 'enemy', name: 'Enemy', ownerId: 'p2', status: 'deployed', wounds: 8, position: { x: 20, y: 10 } }
    ]
  });
}


const activated=()=>recordShootingActivation(battle(),{unitId:'impulsor',actionType:'shoot'});
const options=s=>getShootingWeaponOptions(s,{attackerId:'impulsor'}).filter(w=>w.firingDeck);
const shot=(s,w,actualDamage=0)=>resolveUnitAttack(s,{attackerId:'impulsor',targetId:'enemy',weapon:w,actualDamage,firingDeckSelectionConfirmed:true});
const result={transportId:'impulsor',bearerId:'impulsor',failedRolls:1,mortalWounds:3,timingConfirmed:true};
test('Firing Deck chooses individual models, uses one weapon, excludes One Shot and uses transport as attacker',()=>{
 const s=activated(), weapons=options(s);
 assert.equal(getFiringDeckCapacity(s,s.units[0]),7);
 const hazard=weapons.find(w=>w.firingDeckPassengerId==='a-squad'&&/Plasma Pistol/.test(w.name));
 assert.ok(hazard);
 assert.equal(hazard.sourceUnitId,'impulsor');assert.equal(hazard.hazardousBearerId,'impulsor');
 assert.equal(Number(hazard.characteristics.attacks),1);
 assert.ok(weapons.some(w=>w.firingDeckPassengerId==='z-extra'));
 assert.ok(!weapons.some(w=>/One Shot/.test(w.name)));
 assert.match(renderShootingWeaponChoices(weapons,hazard.id),/transport, after all attacks/);
 assert.throws(()=>resolveUnitAttack(s,{attackerId:'impulsor',targetId:'enemy',weapon:hazard,actualDamage:0}),/Confirm this model/);
 const fired=shot(s,hazard,2);
 const attack=fired.history.at(-1).payload;
 assert.equal(attack.sourceAttackerId,'impulsor');assert.equal(attack.firingDeckPassengerId,'a-squad');assert.equal(attack.hazardousBearerId,'impulsor');
 assert.throws(()=>shot(fired,hazard),/eligible unused/);
 assert.ok(!options(fired).some(w=>w.firingDeckPassengerId===hazard.firingDeckPassengerId&&w.firingDeckModelId===hazard.firingDeckModelId));
 assert.match(renderFiringDeckHazardControls(fired,'impulsor'),/roll 1 Firing Deck hazard die/);
 assert.throws(()=>finishCombatActivation(fired,{unitId:'impulsor'}),/Hazardous/);
 assert.throws(()=>changePhase(fired,{phase:'charge'}),/Hazardous/);
 assert.throws(()=>resolveFiringDeckHazardous(fired,{...result,bearerId:'a-squad'}),/belongs to the transport/);
 assert.throws(()=>resolveFiringDeckHazardous(fired,{...result,failedRolls:2}),/failed Hazardous dice/);
 assert.throws(()=>resolveFiringDeckHazardous(fired,{...result,mortalWounds:4}),/must not exceed/);
 const resolved=resolveFiringDeckHazardous(fired,result);
 assert.equal(resolved.units.find(u=>u.id==='impulsor').wounds,8);
 assert.equal(resolved.units.find(u=>u.id==='a-squad').wounds,10);
 assert.equal(getPendingFiringDeckHazardous(resolved).length,0);
 assert.throws(()=>resolveFiringDeckHazardous(resolved,result),/No unresolved/);
 assert.throws(()=>shot(resolved,hazard),/All attacks must precede/);
 assert.doesNotThrow(()=>finishCombatActivation(resolved,{unitId:'impulsor'}));
});
test('capacity counts contributing models across all passengers, not transport capacity slots or entire squads',()=>{
 let s=activated();
 for(let i=0;i<7;i++){const w=options(s).find(w=>w.firingDeckPassengerId==='a-squad'&&w.name.includes('Bolt Rifle'))??options(s)[0];assert.ok(w);s=shot(s,w);}
 assert.equal(options(s).length,0);
 assert.equal(s.history.filter(e=>e.type==='combat.attack_resolved'&&e.payload.firingDeck).length,7);
});
test('live passenger status, surviving counts, prior shooting and turn lock',()=>{
 const s=battle();
 const changed={...s,preparation:{...s.preparation,formations:{'a-squad':{kind:'embarked',transportId:'impulsor'}}},units:s.units.map(u=>u.id==='a-squad'?{...u,status:'deployed',transportId:null}:u)};
 assert.deepEqual(getEmbarkedPassengers(changed,changed.units[0]).map(u=>u.id),['z-extra']);
 const casualties={...s,units:s.units.map(u=>u.id==='a-squad'?{...u,currentStrength:2,wounds:4}:u)};
 assert.equal(new Set(options(recordShootingActivation(casualties,{unitId:'impulsor'})).filter(w=>w.firingDeckPassengerId==='a-squad').map(w=>w.firingDeckModelId)).size,2);
 const prior={...s,history:[{type:'shooting.unit_activated',payload:{unitId:'a-squad',actionType:'shoot',round:1,turn:1}}]};
 assert.deepEqual(firingDeckEligiblePassengers(prior,prior.units[0]).map(u=>u.id),['z-extra']);
 assert.equal(isFiringDeckPassengerShootingRestricted(activated(),'a-squad'),true);
 assert.equal(isFiringDeckPassengerShootingRestricted({...activated(),turn:2},'a-squad'),false);
});
test('lethal Firing Deck Hazardous damage leaves passengers pending Emergency Disembark',()=>{
 let s=activated();
 s={...s,units:s.units.map(u=>u.id==='impulsor'?{...u,wounds:3}:u)};
 const w=options(s).find(w=>w.hazardousBearerId);
 const fired=shot(s,w);
 const next=resolveFiringDeckHazardous(fired,result);
 assert.equal(next.units[0].status,'destroyed');
 assert.deepEqual(getPendingEmergencyDisembarks(next).map(u=>u.id).sort(),['a-squad','z-extra']);
});
test('hazard UI requires explicit numeric inputs including zero',()=>{
 const root={getAttribute:()=> 'impulsor',querySelector:selector=>selector==='[data-firing-deck-timing]'?{checked:true}:{value:'0'}};
 assert.deepEqual(firingDeckHazardCommand(root).payload,{transportId:'impulsor',bearerId:'impulsor',failedRolls:0,mortalWounds:0,timingConfirmed:true});
 assert.throws(()=>firingDeckHazardCommand({...root,querySelector:()=>({value:''})}),/Enter both/);
});

test('advanced transport cannot select a non-Assault Firing Deck weapon',()=>{
 const s=activated();
 const advanced={...s,history:[{type:'unit.advanced',payload:{unitId:'impulsor',round:1,turn:1,phase:'movement'}},...s.history]};
 assert.equal(options(advanced).length,0);
});
