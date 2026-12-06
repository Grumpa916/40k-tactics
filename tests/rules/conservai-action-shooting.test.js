import test from 'node:test';
import assert from 'node:assert/strict';
import {getEventCompanionMapForForceDispositions} from '../../src/rules/event-companion-map-catalog.js';
import {custodesReminderState} from '../helpers/custodes-reminder-state.js';
import {recordCustodesKatahUse} from '../../src/engine/custodes-katah-transitions.js';
import {recordShootingActivation} from '../../src/engine/shooting-transitions.js';
import {getShootingCandidates} from '../../src/rules/shooting-candidates.js';
import {getMissionActionReviews} from '../../src/rules/mission-action-state.js';
import {resolveUnitAttack} from '../../src/engine/combat-transitions.js';
import {finishCombatActivation} from '../../src/engine/combat-activation-transitions.js';
import {hasRecordedConservai} from '../../src/rules/conservai-action-permissions.js';
function control(controllerId) {
  return controllerId == null
    ? { controlState: "uncontrolled", controllerId: null, contestingPlayerIds: [] }
    : { controlState: "controlled", controllerId, contestingPlayerIds: [] };
}

function rosterUnit(id, { move = 8, oc = 2 } = {}) {
  return {
    id,
    loadoutValidation: { status: "valid" },
    datasheet: {
      characteristics: { Move: `${move}\"`, OC: oc, Wounds: 5, Toughness: 5, Save: "3+" },
      weapons: [{ name: "test gun", type: "ranged", range: "24\"", attacks: 1, skill: "3+", strength: 4, ap: 0, damage: 1 }]
    }
  };
}

function unit(id, ownerId, position, { move = 8, oc = 2, status = "deployed", battleShocked = false } = {}) {
  return {
    id,
    ownerId,
    name: id,
    status,
    battleShocked,
    position: { ...position },
    wounds: status === "destroyed" ? 0 : 5,
    startingStrength: 1,
    currentStrength: status === "destroyed" ? 0 : 1,
    startingWounds: 5,
    metadata: { rosterUnitId: `r-${id}`, modelCount: 1 },
    profile: { characteristics: { movement: move, objectiveControl: oc, toughness: 5, save: 3, wounds: 5 } }
  };
}

function sabotageAttempt(objectiveId, { round = 2, turn = round, unitId = "runner" } = {}) {
  return {
    type: "shooting.unit_activated",
    payload: {
      unitId,
      playerId: "p1",
      round,
      turn,
      actionType: "mission_action",
      actionId: "primary-sabotage",
      missionInstanceId: "primary:p1:primary-sabotage",
      missionDefinitionId: "primary-sabotage",
      missionName: "Sabotage — Sabotage",
      reviewTiming: "end-of-turn",
      objectiveId,
      rulesConfirmed: true
    }
  };
}

function sabotageReview({ round = 2, turn = round, unitId = "runner", outcome = "completed" } = {}) {
  return {
    type: "mission_action.reviewed",
    payload: {
      actionKey: `${round}:${turn}:${unitId}`,
      playerId: "p1",
      checkpoint: "end-of-turn",
      outcome,
      missionInstanceId: "primary:p1:primary-sabotage",
      round,
      turn
    }
  };
}

function commandAward(round = 2, amount = 4) {
  return {
    id: `sabotage-command-${round}`,
    type: "victory_points.awarded",
    payload: {
      playerId: "p1",
      amount,
      category: "primary",
      missionDefinitionId: "primary-sabotage",
      scoringTiming: "command-phase",
      opportunityKey: `${round}:${round}:p1:command-phase`,
      round,
      turn: round,
      scoreBefore: 0,
      scoreAfter: amount
    }
  };
}

function priorPrimaryAwards(total) {
  const result = [];
  let remaining = total;
  let index = 0;
  while (remaining > 0) {
    const amount = Math.min(15, remaining);
    result.push({
      id: `prior-primary-${index}`,
      type: "victory_points.awarded",
      payload: {
        playerId: "p1",
        amount,
        category: "primary",
        missionDefinitionId: `prior-${index}`,
        scoringTiming: "end-of-turn",
        opportunityKey: `prior:${index}`,
        round: index + 1,
        turn: 40 + index,
        scoreBefore: index * 15,
        scoreAfter: index * 15 + amount
      }
    });
    remaining -= amount;
    index += 1;
  }
  return result;
}

function seed({
  round = 2,
  phase = "shooting",
  history = [],
  controls = { home: true, central1: true, central2: false, enemyHome: false },
  runnerBattleShocked = false
} = {}) {
  const map = getEventCompanionMapForForceDispositions("Priority Assets", "Priority Assets", "A");
  assert.ok(map, "Sabotage Layout A geometry must exist");
  const attackerHome = map.objectivePositions["Attacker Home"];
  const defenderHome = map.objectivePositions["Defender Home"];
  const central1 = map.objectivePositions["Central 1"];
  const expansion1 = map.objectivePositions["Expansion 1"];
  assert.ok(attackerHome && defenderHome && central1 && expansion1, "Sabotage Layout A objectives must use catalog geometry");

  const objectives = [
    { id: "home-p1", name: "Attacker Home", layoutObjective: "Attacker Home", position: { ...attackerHome }, control: control(controls.home ? "p1" : null) },
    { id: "central-1", name: "Central 1", layoutObjective: "Central 1", position: { ...central1 }, control: control(controls.central1 ? "p1" : null) },
    { id: "central-2", name: "Expansion 1", layoutObjective: "Expansion 1", position: { ...expansion1 }, control: control(controls.central2 ? "p1" : "p2") },
    { id: "home-p2", name: "Defender Home", layoutObjective: "Defender Home", position: { ...defenderHome }, control: control(controls.enemyHome ? "p1" : "p2") }
  ];
  const units = [
    unit("runner", "p1", central1, { battleShocked: runnerBattleShocked }),
    unit("runner-two", "p1", expansion1),
    unit("runner-three", "p1", defenderHome),
    unit("home-guard", "p1", attackerHome),
    unit("enemy", "p2", defenderHome)
  ];
  return {
    phase,
    turn: round,
    activePlayer: "p1",
    battle: { id: "b", status: "active", round, activePlayerId: "p1", firstPlayerId: "p1" },
    preGameSetup: { attackerPlayerId: "p1", defenderPlayerId: "p2" },
    players: [{ id: "p1", name: "You" }, { id: "p2", name: "Opponent" }],
    battlefieldMap: { missionSetup: { myDisposition: "Priority Assets", opponentDisposition: "Priority Assets", layout: "A" } },
    objectives,
    units,
    history: [...history],
    victoryPoints: { p1: 0, p2: 0 },
    commandPoints: { p1: 2, p2: 2 },
    scoring: {
      turnSnapshots: [],
      secondaryMissions: [],
      secondaryMissionModeByPlayer: { p1: "tactical", p2: "tactical" }
    },
    armyRosters: {
      p1: { units: [rosterUnit("r-runner"), rosterUnit("r-runner-two"), rosterUnit("r-runner-three"), rosterUnit("r-home-guard")] },
      p2: { units: [rosterUnit("r-enemy")] }
    }
  };
}


function battle(){
 const s=seed({phase:'command'});
 const template=custodesReminderState({phase:'command',activePlayer:'p1'});
 const r=template.armyRosters.p1.units.find(u=>u.id==='r-allarus');
 s.armyRosters.p1.faction='Adeptus Custodes';
 Object.assign(s.armyRosters.p1.units.find(u=>u.id==='r-runner'),{datasheet:structuredClone(r.datasheet),name:'Allarus Custodians'});
 s.units.find(u=>u.id==='runner').name='Allarus Custodians';
 return s;
}
const action={unitId:'runner',actionType:'mission_action',actionId:'primary-sabotage',missionInstanceId:'primary:p1:primary-sabotage',objectiveId:'central-1',reviewTiming:'end-of-turn',rulesConfirmed:true};
const use=s=>recordCustodesKatahUse(s,{playerId:'p1',unitId:'runner',katahName:'Conservai'});
const shoot=s=>({...s,phase:'shooting'});
const clone=s=>JSON.parse(JSON.stringify(s));
const runner=s=>s.units.find(u=>u.id==='runner');
test('Conservai allows Battle-shocked Custodes to record Sabotage and then shoot, preserving the original scoring event',()=>{
 const s=battle();runner(s).battleShocked=true;
 assert.throws(()=>recordShootingActivation(shoot(s),action),/Battle-shocked/);
 const n=clone(shoot(use(s)));
 const started=recordShootingActivation(n,action);
 assert.ok(getShootingCandidates(started).available.includes('runner'));
 assert.equal(started.history.at(-1).payload.conservaiAllowsShooting,true);
 assert.throws(()=>recordShootingActivation(started,action),/already started/);
 const fired=recordShootingActivation(started,{unitId:'runner',actionType:'shoot'});
 assert.ok(!getShootingCandidates(fired).available.includes('runner'));
 const w={id:'test-weapon',name:'test gun',type:'ranged',characteristics:{range:24,attacks:1,skill:3,strength:4,ap:0,damage:1}};
 const attacked=resolveUnitAttack(fired,{attackerId:'runner',targetId:'enemy',weapon:w,actualDamage:1});
 const finished=finishCombatActivation(attacked,{unitId:'runner'});
 assert.equal(getMissionActionReviews(finished,{playerId:'p1',checkpoint:'end-of-turn'}).length,1);
 assert.equal(finished.history.filter(e=>e.type==='shooting.unit_activated'&&e.payload.unitId==='runner').length,2);
 assert.throws(()=>recordShootingActivation(finished,{unitId:'runner',actionType:'shoot'}),/available/);
 assert.deepEqual(finished.commandPoints,s.commandPoints);
});
test('Conservai permits an engaged unit to start a mission Action but does not bypass ordinary shooting gates',()=>{
 const s=battle();s.history.push({type:'charge.outcome_recorded',payload:{unitId:'enemy',targetIds:['runner'],outcome:'successful'}});
 assert.throws(()=>recordShootingActivation(shoot(s),action),/engaged/);
 const n=shoot(use(s));const started=recordShootingActivation(n,action);
 const restricted={...started,history:[...started.history,{type:'unit.fell_back',payload:{unitId:'runner',round:n.battle.round,turn:n.turn}}]};
 assert.throws(()=>recordShootingActivation(restricted,{unitId:'runner',actionType:'shoot'}),/Fell Back/);
 assert.doesNotThrow(()=>recordShootingActivation(started,{unitId:'runner',actionType:'not_shoot'}));
});
test('Conservai permission is unit-specific, expires next turn, and never grants a second mission action',()=>{
 const s=clone(shoot(use(battle())));
 assert.equal(hasRecordedConservai(s,runner(s)),true);
 assert.equal(hasRecordedConservai({...s,turn:s.turn+1},runner(s)),false);
 assert.equal(hasRecordedConservai(s,s.units.find(u=>u.id==='runner-two')),false);
 const started=recordShootingActivation(s,action);
 const skipped=recordShootingActivation(started,{unitId:'runner',actionType:'not_shoot'});
 assert.throws(()=>recordShootingActivation(skipped,action),/already started/);
 assert.equal(getMissionActionReviews(skipped,{playerId:'p1',checkpoint:'end-of-turn'}).length,1);
 const plain=recordShootingActivation(shoot(battle()),action);
 assert.ok(!getShootingCandidates(plain).available.includes('runner'));
 assert.throws(()=>recordShootingActivation(plain,{unitId:'runner',actionType:'shoot'}),/available/);
});
