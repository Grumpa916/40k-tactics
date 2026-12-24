import { recordShootingActivation } from '../../src/engine/shooting-transitions.js';
import { recordFightActivation } from '../../src/engine/fight-transitions.js';
import { resolveUnitAttack } from '../../src/engine/combat-transitions.js';
import { finishCombatActivation } from '../../src/engine/combat-activation-transitions.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { renderEmergencyDisembarkPanel, emergencyDisembarkControlCommand } from '../../src/ui/emergency-disembark-panel.js';
import { resolveEmergencyDisembark } from '../../src/engine/emergency-disembark-transitions.js';
import { changePhase, endTurn, advanceBattleRound, completeBattle } from '../../src/engine/state-transitions.js';
const battle=()=>({battle:{status:'active',round:2},turn:3,phase:'shooting',activePlayer:'p1',
 players:[{id:'p1'},{id:'p2'}],commandPoints:{p1:2,p2:2},history:[],
 units:[{id:'impulsor',name:'Impulsor',ownerId:'p2',status:'destroyed',position:{x:10,y:10}},
 {id:'erad',name:'Eradicators',ownerId:'p2',status:'embarked',transportId:'impulsor',startingStrength:3,currentStrength:3,startingWounds:9,wounds:9,keywords:['INFANTRY']}]});
function root(fields,checks={timingConfirmed:true,placementConfirmed:true,rerollConfirmed:true}) {
 return {getAttribute:()=> 'erad',querySelector:s=>{
 const m=s.match(/"([^"]+)"/);if(!m)return null;
 return s.includes('data-emergency-field') ? {value:fields[m[1]]??''} : {checked:!!checks[m[1]]};
 }};
}
const fields={failedRolls:'2',rerollResult:'4',actualHazardDamage:'1',remainingModels:'3',remainingWounds:'8',x:'12',y:'10'};
test('pending emergency panel appears on both player turns and across all live phases, and clears after resolving',()=>{
 const s=battle();
 for(const phase of ['command','movement','shooting','charge','fight'])for(const activePlayer of ['p1','p2']){
  const html=renderEmergencyDisembarkPanel({...s,phase,activePlayer});
  assert.match(html,/Emergency Disembark required/);assert.match(html,/Eradicators/);assert.match(html,/Impulsor/);assert.match(html,/engaged placement is permitted/);
  assert.match(html,/wholly within 6 inches .*within 3 inches if possible/);
  assert.doesNotMatch(html,/data-emergency-field="[xy]"|data-emergency-engaged-confirmed/);
  assert.equal((html.match(/data-emergency-check="timingConfirmed"/g)??[]).length,1);
  const hazard=html.split('data-emergency-field="failedRolls"')[1].split('</div>')[0];
  assert.match(hazard,/data-touch-number-action="minus"/);
  assert.match(hazard,/data-touch-number-action="plus"/);
  assert.doesNotMatch(hazard,/Keypad|data-touch-number-action="edit"/);
  assert.doesNotMatch(html,/as close as possible/);
 }
 const cmd=emergencyDisembarkControlCommand(root(fields));
 assert.equal(cmd.type,'unit.resolve_emergency_disembark');
 const next=resolveEmergencyDisembark(s,cmd.payload);
 assert.equal(next.units[1].status,'deployed');assert.equal(next.commandPoints.p2,1);
 assert.equal(renderEmergencyDisembarkPanel(next),'');
});
test('empty dice input cannot be silently treated as zero; placement coordinates are optional',()=>{
 assert.throws(()=>emergencyDisembarkControlCommand(root({...fields,failedRolls:''})),/failedRolls/);
 const automatic=emergencyDisembarkControlCommand(root({...fields,x:'',y:''}));
 assert.equal(automatic.payload.position,null);
 assert.deepEqual(resolveEmergencyDisembark(battle(),automatic.payload).units[1].position,{x:10,y:10});
 const noAnchor=battle();noAnchor.units[0].position=null;
 assert.equal(resolveEmergencyDisembark(noAnchor,automatic.payload).units[1].position,null);
 const cmd=emergencyDisembarkControlCommand(root({...fields,remainingModels:'0',remainingWounds:'0',x:'',y:'',rerollResult:''}));
 assert.equal(cmd.payload.position,null);assert.equal(cmd.payload.rerollResult,null);
 const s=battle();assert.throws(()=>resolveEmergencyDisembark(s,emergencyDisembarkControlCommand(root(fields,{})).payload),/Confirm/);
});
test('unresolved passengers block phase, turn, round and battle completion even after reload',()=>{
 const s=JSON.parse(JSON.stringify(battle()));
 for(const action of [()=>changePhase(s,{phase:'charge'}),()=>endTurn(s),()=>advanceBattleRound(s),()=>completeBattle(s)])assert.throws(action,/Emergency Disembark/);
});

test('unresolved passengers prevent recording a further attack or finishing an activation',()=>{
 const s=battle();
 assert.throws(()=>resolveUnitAttack(s,{}),/Emergency Disembark/);
 assert.throws(()=>finishCombatActivation(s,{unitId:'impulsor'}),/Emergency Disembark/);
});

test('pending passengers prevent opening another shooting or fight activation',()=>{
 const s=battle();
 assert.throws(()=>recordShootingActivation(s,{unitId:'impulsor'}),/Emergency Disembark/);
 assert.throws(()=>recordFightActivation({...s,phase:'fight'},{unitId:'impulsor',tabletopConfirmed:true}),/Emergency Disembark/);
 const next=resolveEmergencyDisembark(s,emergencyDisembarkControlCommand(root(fields)).payload);
 assert.throws(()=>recordShootingActivation(next,{unitId:'missing'}),/not found/);
});

test('attached passenger panel collects one shared roll and distinct member results',()=>{
 const s=battle();
 s.armyRosters={p2:{units:[{id:'r-body',modelCount:3},{id:'r-leader',modelCount:1,attachedToBodyguardId:'r-body'}]}};
 s.units[1]={...s.units[1],metadata:{rosterUnitId:'r-body'}};
 s.units.push({id:'leader',name:'Attached Leader',ownerId:'p2',status:'embarked',transportId:'impulsor',metadata:{rosterUnitId:'r-leader'},startingStrength:1,currentStrength:1,startingWounds:4,wounds:4,keywords:['INFANTRY','CHARACTER']});
 const html=renderEmergencyDisembarkPanel(s);
 assert.match(html,/one shared hazard roll/);
 assert.match(html,/data-emergency-member="erad"/);
 assert.match(html,/data-emergency-member="leader"/);
 const body={...root(fields),getAttribute:()=> 'erad'};
 const leader={...root({...fields,actualHazardDamage:'0',remainingModels:'1',remainingWounds:'4',x:'13',y:'11'}),getAttribute:()=> 'leader'};
 const form={...root(fields),querySelectorAll:selector=>selector==='[data-emergency-member]'?[body,leader]:[]};
 const cmd=emergencyDisembarkControlCommand(form);
 assert.equal(cmd.payload.memberResults.length,2);
 assert.equal(cmd.payload.failedRolls,2);
 const next=resolveEmergencyDisembark(s,cmd.payload);
 assert.equal(next.units.find(u=>u.id==='leader').status,'deployed');
 assert.equal(next.commandPoints.p2,1);
 assert.equal(renderEmergencyDisembarkPanel(next),'');
});
