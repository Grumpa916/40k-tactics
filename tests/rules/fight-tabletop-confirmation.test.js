import test from 'node:test';
import assert from 'node:assert/strict';
import { createGameState } from '../../src/state/game-state.js';
import { nextFightSelection, recordFightActivation } from '../../src/engine/fight-transitions.js';
import { getFightCandidates } from '../../src/rules/fight-candidates.js';
import { getUnitActivationPresentation } from '../../src/rules/unit-activation-presentation.js';
import { finishCombatActivation } from '../../src/engine/combat-activation-transitions.js';
import { getFightAttackOptions } from '../../src/application/fight-workflow.js';

function fightState() {
  const unit = (id, ownerId) => ({
    id,
    name: id,
    ownerId,
    status: 'deployed',
    wounds: 10,
    maxWounds: 10,
    profile: { characteristics: { weaponSkill: 3, toughness: 5, save: 3 } }
  });
  const state = createGameState({
    phase: 'fight',
    turn: 1,
    activePlayer: 'p1',
    battle: { id: 'b', status: 'active', round: 1, firstPlayerId: 'p1', activePlayerId: 'p1' },
    players: [{ id: 'p1', name: 'You' }, { id: 'p2', name: 'Opponent' }],
    units: [unit('charger', 'p1'), unit('enemy', 'p2'), unit('other', 'p1')]
  });
  state.history.push({
    type: 'charge.outcome_recorded',
    payload: {
      unitId: 'charger',
      playerId: 'p1',
      outcome: 'successful',
      targetIds: ['enemy'],
      measuredDistances: { enemy: 5 },
      round: 1,
      turn: 1
    }
  });
  return state;
}

test('strict Fight activation still preserves inferred eligibility and Fights First order', () => {
  const state = fightState();
  assert.throws(
    () => recordFightActivation(state, { unitId: 'enemy', actionType: 'fight' }),
    /Fights First candidates must be activated before normal Fight candidates/
  );
  assert.throws(
    () => recordFightActivation(state, { unitId: 'other', actionType: 'fight' }),
    /not an available Fight candidate/
  );
});

test('tabletop confirmation accepts late entries from either army while retaining actual Fights First flags', () => {
  const state = fightState();
  const enemy = recordFightActivation(state, { unitId:'enemy', tabletopConfirmed:true });
  assert.equal(enemy.history.at(-1).payload.fightsFirst, false);
  const charger = recordFightActivation(enemy, { unitId:'charger', tabletopConfirmed:true });
  assert.equal(charger.history.at(-1).payload.fightsFirst, true);
  const other = recordFightActivation(charger, { unitId:'other', tabletopConfirmed:true });
  assert.equal(other.history.at(-1).payload.unitId, 'other');
  assert.equal(other.history.at(-1).payload.tabletopConfirmed, true);
  assert.equal(state.history.length, 1);
});

test('Fight options expose inferred priority and additional tabletop-confirmed formations', () => {
  const options = getFightAttackOptions(fightState(), {
    perspectivePlayerId: 'p1',
    includeCandidates: true
  });
  const byId = new Map(options.attackers.map(item => [item.unitId, item]));

  assert.equal(options.fighterSelectionPolicy, 'tabletop-confirmed');
  assert.equal(byId.get('charger').eligibilitySource, 'fights-first');
  assert.equal(byId.get('charger').fightsFirst, true);
  assert.equal(byId.get('enemy').eligibilitySource, 'inferred');
  assert.equal(byId.get('other').eligibilitySource, 'tabletop-confirmed');
});

test('tabletop confirmation does not permit duplicate Fight activations', () => {
  const once = recordFightActivation(fightState(), {
    unitId: 'charger',
    actionType: 'fight',
    tabletopConfirmed: true
  });
  assert.throws(
    () => recordFightActivation(once, {
      unitId: 'charger',
      actionType: 'fight',
      tabletopConfirmed: true
    }),
    /only once per turn/
  );
});

function orderingState(activePlayer = 'p1') {
  const unit = (id, ownerId) => ({ id, name:id, ownerId, status:'deployed' });
  return createGameState({
    phase:'fight', turn:1, activePlayer,
    battle:{ id:'b', status:'active', round:1, activePlayerId:activePlayer },
    players:[{id:'p1',name:'You'},{id:'p2',name:'Opponent'}],
    units:[unit('p1a','p1'),unit('p1b','p1'),unit('p1n','p1'),
      unit('p2a','p2'),unit('p2b','p2'),unit('p2n','p2')]
  });
}
function charge(state, unitId, targetIds) {
  state.history.push({type:'charge.outcome_recorded',payload:{
    unitId, targetIds, outcome:'successful', turn:1, round:1
  }});
}

test('remaining fights alternate and start with the active player when no Fights First units exist', () => {
  let state = orderingState();
  assert.equal(nextFightSelection(state).playerId, 'p1');
  assert.throws(() => recordFightActivation(state,{unitId:'p2a'}), /other player chooses/);
  state = recordFightActivation(state,{unitId:'p1a'});
  assert.equal(nextFightSelection(state).playerId, 'p2');
  state = recordFightActivation(state,{unitId:'p2a'});
  assert.equal(nextFightSelection(state).playerId, 'p1');
  state = recordFightActivation(state,{unitId:'p1b'});
  assert.equal(nextFightSelection(state).playerId, 'p2');
  assert.equal(nextFightSelection(orderingState('p2')).playerId, 'p2');
});

test('chargers alternate with the active player first, then carry order into remaining fights', () => {
  let state = orderingState();
  charge(state,'p1a',['p2a','p2n']);
  charge(state,'p1b',['p2b']);
  charge(state,'p2a',['p1n']);
  charge(state,'p2b',['p1a']);
  assert.deepEqual(nextFightSelection(state),{step:'fightsFirst',playerId:'p1',unitIds:['p1a','p1b']});
  assert.throws(()=>recordFightActivation(state,{unitId:'p2a'}),/other player chooses/);
  for(const id of ['p1a','p2a','p1b','p2b']) state=recordFightActivation(state,{unitId:id});
  assert.deepEqual(nextFightSelection(state),{step:'normal',playerId:'p1',unitIds:['p1n']});
  state=recordFightActivation(state,{unitId:'p1n'});
  assert.equal(nextFightSelection(state).playerId,'p2');
});

test('a sole Fights First side finishes before normal fights, with the next player selecting', () => {
  let state=orderingState('p2');
  charge(state,'p1a',['p2a','p2n']);
  charge(state,'p1b',['p2b']);
  assert.equal(nextFightSelection(state).playerId,'p1');
  state=recordFightActivation(state,{unitId:'p1a'});
  assert.equal(nextFightSelection(state).playerId,'p1');
  state=recordFightActivation(state,{unitId:'p1b'});
  assert.deepEqual(nextFightSelection(state),{step:'normal',playerId:'p2',unitIds:['p2a','p2b','p2n']});
});

test('datasheet Fights First alternates with chargers and excludes conditional abilities', () => {
  let state=orderingState();
  state.armyRosters={
    p2:{faction:'Test',units:[
      {id:'r2a',datasheet:{abilities:[{name:'Fights First'}]}},
      {id:'r2b',datasheet:{abilities:[{name:'Conditional',description:'This unit has Fights First if it is on an objective.'}]}}
    ]}
  };
  state.units.find(u=>u.id==='p2a').metadata={rosterUnitId:'r2a'};
  state.units.find(u=>u.id==='p2b').metadata={rosterUnitId:'r2b'};
  charge(state,'p1a',['p2a','p2b']);
  assert.equal(nextFightSelection(state).playerId,'p1');
  state=recordFightActivation(state,{unitId:'p1a'});
  assert.deepEqual(nextFightSelection(state),{step:'fightsFirst',playerId:'p2',unitIds:['p2a']});
  state=recordFightActivation(state,{unitId:'p2a'});
  assert.equal(nextFightSelection(state).step,'normal');
  assert.ok(nextFightSelection(state).unitIds.includes('p2b') || nextFightSelection(state).playerId==='p1');
});

test('a while-leading Fights First ability applies to the attached formation only', () => {
  const state=orderingState();
  state.armyRosters={p2:{faction:'Test',units:[
    {id:'body',datasheet:{abilities:[]}},
    {id:'leader',attachedToBodyguardId:'body',datasheet:{abilities:[
      {name:'Tempormortis',description:'While this model is leading a unit, that unit has the Fights First ability.'}
    ]}}
  ]}};
  state.units.find(u=>u.id==='p2a').metadata={rosterUnitId:'body'};
  state.units.find(u=>u.id==='p2b').metadata={rosterUnitId:'leader'};
  charge(state,'p1a',['p2a']);
  assert.ok(getFightCandidates(state).fightsFirst.includes('p2a'));
  assert.ok(!getFightCandidates(state).fightsFirst.includes('p2b'));
  state.armyRosters.p2.units[1].attachedToBodyguardId=null;
  assert.ok(!getFightCandidates(state).fightsFirst.includes('p2a'));
  assert.ok(!getFightCandidates(state).fightsFirst.includes('p2b'));
});

test('confirmed out-of-order entries and a pending Counteroffensive remain available', () => {
  const state=orderingState();
  charge(state,'p1a',['p2a']);
  charge(state,'p2a',['p1n']);
  const confirmed=recordFightActivation(state,{unitId:'p2a',tabletopConfirmed:true});
  assert.equal(nextFightSelection(confirmed).playerId,'p1');
});

test('Fight markers distinguish inferred ready, active and completed units across save and resume', () => {
  const state=fightState();
  assert.equal(getUnitActivationPresentation(state,'charger'),'ready');
  assert.equal(getUnitActivationPresentation(state,'enemy'),'ready');
  assert.equal(getUnitActivationPresentation(state,'other'),'');
  const activated=recordFightActivation(state,{unitId:'enemy',tabletopConfirmed:true});
  assert.equal(getUnitActivationPresentation(activated,'enemy'),'active');
  const finished=finishCombatActivation(activated,{unitId:'enemy'});
  const resumed=JSON.parse(JSON.stringify(finished));
  assert.equal(getUnitActivationPresentation(resumed,'enemy'),'resolved');
  assert.equal(getUnitActivationPresentation(resumed,'charger'),'ready');
  assert.throws(()=>recordFightActivation(resumed,{unitId:'enemy',tabletopConfirmed:true}),/only once per turn/);
});
