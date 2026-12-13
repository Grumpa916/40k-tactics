import test from 'node:test';
import assert from 'node:assert/strict';
import { createGameState } from '../../src/state/game-state.js';
import { createGameSession } from '../../src/application/game-session.js';
import { createLocalBattleRecovery, createRecoveryRecord, validateRecoveryRecord, diagnoseRecoveryRecord } from '../../src/application/local-battle-recovery.js';
import { startLiveApp } from '../../src/application/live-startup.js';
import { createLocalBattleStore } from '../../src/persistence/local-battle-store.js';

function session() {
  return createGameSession(createGameState({ players: [{id:'p1'}], phase:'shooting' }), {
    commandExecutor: (state, command) => {
      if (command.type === 'rejected') throw new Error('Rejected');
      return { ...state, turn: state.turn + 1 };
    }
  });
}
test('local app mounts synchronously while cloud initialization is unresolved or fails', async () => {
  const calls = []; let reject;
  const app = startLiveApp({ mount: () => { calls.push('mounted'); return {}; },
    loadCloud: () => new Promise((_, fail) => { reject = fail; }), onCloudError: () => calls.push('cloud failed') });
  assert.deepEqual(calls, ['mounted']);
  await Promise.resolve(); reject(new Error('No connection'));
  assert.equal(await app.cloudReady, null);
  assert.deepEqual(calls, ['mounted', 'cloud failed']);
});
test('successful delayed cloud connection attaches to the already mounted shell once', async () => {
  const client = {}, calls = [];
  const app = startLiveApp({ mount: () => ({connectCloud: c => calls.push(c)}), loadCloud: async () => client });
  assert.equal(await app.cloudReady, client); assert.deepEqual(calls, [client]);
});
test('unresponsive cloud times out and can be retried without mounting the app again', async () => {
  let mounts=0, attempts=0, attached=0;
  const app=startLiveApp({mount:()=>{mounts++;return {connectCloud:()=>attached++};},timeoutMs:2,
    loadCloud:()=>++attempts===1?new Promise(()=>{}):Promise.resolve({})});
  assert.equal(await app.cloudReady,null);
  await app.retryCloud();
  assert.equal(mounts,1);assert.equal(attached,1);
});
test('recovery waits for a resume choice and never overwrites an existing battle with fresh setup', async () => {
  const s = session(), saved = createRecoveryRecord({...s.getState(),turn:7}, 1000), writes=[];
  const recovery = createLocalBattleRecovery({session:s,store:{load:async()=>({latest:saved}),save:async r=>writes.push(r)}});
  await recovery.ready;
  s.dispatch({type:'advance'});
  assert.equal(writes.length,0);
  assert.equal(recovery.resume(),true);
  await recovery.flush();
  assert.equal(s.getState().turn,7); assert.equal(writes.at(-1).state.turn,7);
  recovery.destroy();
});
test('external rule navigation leaves a synchronous recovery record when the device write has not finished', async () => {
  const data = new Map(), emergencyStorage = {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key)
  };
  const s = session(); let finishWrite;
  const store = {load: async () => ({}), save: () => new Promise(resolve => { finishWrite = resolve; })};
  const first = createLocalBattleRecovery({session:s,store,emergencyStorage});
  await first.ready;
  s.dispatch({type:'advance'});
  first.saveForExternalReference();
  assert.equal(JSON.parse([...data.values()][0]).state.turn, 1);
  const reopened = createLocalBattleRecovery({session:session(),store:{load:async()=>({}),save:async()=>{}},emergencyStorage});
  await reopened.ready;
  assert.equal(reopened.getStatus().mode,'resume');
  assert.equal(reopened.resume(),true);
  assert.equal(reopened.getStatus().record.state.turn,1);
  reopened.destroy(); first.destroy(); finishWrite?.();
});
test('corrupt latest slot falls back to a valid previous snapshot; incompatible data stays preserved', async () => {
  const s=session(), writes=[], valid=createRecoveryRecord(s.getState(),1000);
  const fallback=createLocalBattleRecovery({session:s,store:{load:async()=>({latest:{bad:true},previous:valid}),save:async r=>writes.push(r)}});
  await fallback.ready; assert.equal(fallback.getStatus().mode,'resume'); fallback.destroy();
  const incompatible=createLocalBattleRecovery({session:s,store:{load:async()=>({latest:{...valid,state:{...valid.state,version:-1}}}),save:async r=>writes.push(r)}});
  await incompatible.ready; s.dispatch({type:'advance'});
  assert.equal(incompatible.getStatus().mode,'incompatible'); assert.equal(writes.length,0); incompatible.destroy();
  assert.equal(validateRecoveryRecord({...valid,state:{...valid.state,phase:'bogus'}}),false);
});
test('restored running clock is paused at its save time without modifying the live clock', () => {
  const state=createGameState({timers:{turnClock:{running:true,activePlayerId:'p1',startedAtMs:1000,elapsedMsByPlayer:{p1:2000}}}});
  const record=createRecoveryRecord(state,5000);
  assert.equal(record.state.timers.turnClock.elapsedMsByPlayer.p1,6000);
  assert.equal(record.state.timers.turnClock.running,false);
  assert.equal(state.timers.turnClock.running,true);
});
test('accepted actions save; rejected commands do not; storage failure remains visible and retries', async () => {
  const s=session(), writes=[]; let fail=true;
  const recovery=createLocalBattleRecovery({session:s,store:{load:async()=>({}),save:async record=>{if(fail)throw Error('Quota');writes.push(record);}}});
  await recovery.ready;
  assert.throws(()=>s.dispatch({type:'rejected'}));
  assert.equal(recovery.getStatus().mode,'ready');
  s.dispatch({type:'advance'}); await recovery.flush();
  assert.equal(recovery.getStatus().mode,'error');
  fail=false; s.dispatch({type:'advance'}); await recovery.flush();
  assert.equal(recovery.getStatus().mode,'saved'); assert.equal(writes.at(-1).state.turn,2);
  recovery.destroy();
});
test('queued writes serialize and coalesce to the latest accepted state', async () => {
  const s=session(), writes=[]; let release;
  const store={load:async()=>({}),save:async record=>{writes.push(record.state.turn);if(writes.length===1)await new Promise(resolve=>release=resolve);}};
  const recovery=createLocalBattleRecovery({session:s,store});await recovery.ready;
  s.dispatch({type:'advance'});s.dispatch({type:'advance'});s.dispatch({type:'advance'});
  release(); await recovery.flush();
  assert.deepEqual(writes,[1,3]); recovery.destroy();
});
test('unavailable IndexedDB reports a storage error instead of blocking local play', async () => {
  const s=session(), recovery=createLocalBattleRecovery({session:s,store:createLocalBattleStore(null)});
  await recovery.ready; assert.equal(recovery.getStatus().mode,'error');
  s.dispatch({type:'advance'}); await recovery.flush(); assert.equal(s.getState().turn,1); recovery.destroy();
});
test('an action during the initial empty recovery lookup is saved once the lookup completes', async () => {
  const s=session(),writes=[];let release;
  const recovery=createLocalBattleRecovery({session:s,store:{load:()=>new Promise(resolve=>release=resolve),save:async r=>writes.push(r)}});
  s.dispatch({type:'advance'});release({});
  await recovery.ready;await recovery.flush();
  assert.equal(writes.at(-1).state.turn,1);recovery.destroy();
});
test('an unserializable state reports save failure without throwing through an accepted action', async () => {
  const s=session(),recovery=createLocalBattleRecovery({session:s,store:{load:async()=>({}),save:async()=>{}}});
  await recovery.ready;
  s.getState().invalidFunction=()=>{};
  assert.doesNotThrow(()=>s.dispatch({type:'advance'}));
  assert.equal(s.getState().turn,1);assert.equal(recovery.getStatus().mode,'error');recovery.destroy();
});
test('two windows cannot silently overwrite recovery; explicit takeover transfers the write lease', async () => {
  let latest=null;
  const store={load:async()=>({latest}),save:async(record,{expectedRevision})=>{
    if((latest?.revision??null)!==expectedRevision)throw Object.assign(Error('Other window'),{code:'RECOVERY_CONFLICT'});
    latest=record;
  }};
  const a=session(),b=session(),ra=createLocalBattleRecovery({session:a,store}),rb=createLocalBattleRecovery({session:b,store});
  await Promise.all([ra.ready,rb.ready]);
  a.dispatch({type:'advance'});await ra.flush();const savedByA=latest.revision;
  b.dispatch({type:'advance'});await rb.flush();
  assert.equal(rb.getStatus().conflict,true);assert.equal(latest.revision,savedByA);
  await rb.useThisWindow();await rb.flush();assert.equal(rb.getStatus().mode,'saved');
  a.dispatch({type:'advance'});await ra.flush();assert.equal(ra.getStatus().conflict,true);
  ra.destroy();rb.destroy();
});


function emergencyFixture(){
  const data=new Map();
  const emergencyStorage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  return {emergencyStorage,read:()=>JSON.parse([...data.values()][0]??'null')};
}
test('successful external-reference save clears the exact synchronous backup, including coalesced writes at identical timestamps',async()=>{
  const s=session(),{emergencyStorage,read}=emergencyFixture();
  let latest=null,release;const writes=[];
  const store={load:async()=>({latest}),save:async record=>{
    writes.push(record);if(writes.length===1)await new Promise(resolve=>release=resolve);
    latest=structuredClone(record);
  }};
  const recovery=createLocalBattleRecovery({session:s,store,emergencyStorage,now:()=>1000});
  await recovery.ready;
  s.dispatch({type:'advance'});
  recovery.saveForExternalReference();
  const backup=read();assert.equal(backup.state.turn,1);
  s.dispatch({type:'advance'});
  release();await recovery.flush();
  assert.equal(latest.state.turn,2);assert.equal(read(),null);
  const restored=session(),r=createLocalBattleRecovery({session:restored,store,emergencyStorage,now:()=>1000});
  await r.ready;assert.equal(r.resume(),true);await r.flush();
  assert.equal(restored.getState().turn,2);
  r.destroy();recovery.destroy();
});
test('emergency and IndexedDB snapshot share revision; failed writes retain the backup until successful retry',async()=>{
  const s=session(),{emergencyStorage,read}=emergencyFixture();
  let latest=null,failed=true,attempted;
  const store={load:async()=>({latest}),save:async record=>{attempted=record;if(failed)throw Error('Quota');latest=record;}};
  const r=createLocalBattleRecovery({session:s,store,emergencyStorage,now:()=>1000});
  await r.ready;r.saveForExternalReference();
  const backup=read();
  assert.equal(attempted.revision,backup.revision);
  await r.flush();assert.equal(r.getStatus().mode,'error');assert.equal(read().revision,backup.revision);
  failed=false;await r.flush();assert.equal(r.getStatus().mode,'saved');assert.equal(read(),null);
  assert.equal(latest.state.turn,0);r.destroy();
});
test('a completed older write cannot delete a newer emergency backup created by another window',async()=>{
  const s=session(),{emergencyStorage,read}=emergencyFixture();let latest=null,release;
  const store={load:async()=>({latest}),save:async record=>{await new Promise(resolve=>release=resolve);latest=record;}};
  const r=createLocalBattleRecovery({session:s,store,emergencyStorage,now:()=>1000});
  await r.ready;r.saveForExternalReference();const original=read();
  const other=createRecoveryRecord({...s.getState(),turn:9},1001);
  emergencyStorage.setItem('40k-tactics-external-reference-recovery',JSON.stringify(other));
  assert.notEqual(original.revision,other.revision);
  release();r.destroy();await r.flush();
  assert.equal(read().revision,other.revision);
  const next=session(),reopened=createLocalBattleRecovery({session:next,store:{load:async()=>({latest}),save:async record=>{latest=record}},emergencyStorage,now:()=>1002});
  await reopened.ready;assert.equal(reopened.resume(),true);await reopened.flush();
  assert.equal(next.getState().turn,9);assert.equal(read(),null);reopened.destroy();
});
test('full local recovery retains battle ledger, attached formation, pending transport and confirmed ingress state',async()=>{
  const {custodesReminderState}=await import('../helpers/custodes-reminder-state.js');
  const {recordVenatariAbilityUse}=await import('../../src/engine/venatari-ability-transitions.js');
  const {recordCustodesKatahUse}=await import('../../src/engine/custodes-katah-transitions.js');
  const {getPendingVenatariIngress}=await import('../../src/rules/venatari-abilities.js');
  const {getPendingEmergencyDisembarks}=await import('../../src/rules/emergency-disembark.js');
  const {recordVictoryPointsAward,hasEffectiveVictoryPointOpportunity}=await import('../../src/engine/victory-points-ledger.js');
  const {getCustodesKatahState}=await import('../../src/rules/custodes-tactical-advisor.js');
  const {transferMapReserve}=await import('../../src/engine/map-reserve-transitions.js');
  let state=custodesReminderState({phase:'command',activePlayer:'p1'});
  state.battle.round=2;state.battle.firstPlayerId='p1';state.turn=3;
  state=recordCustodesKatahUse(state,{playerId:'p1',unitId:'allarus',katahName:'Conservai'});
  state=recordVictoryPointsAward(state,{playerId:'p1',amount:5,reason:'Primary',category:'primary',missionDefinitionId:'test-primary',opportunityKey:'command:2:3',scoringTiming:'command-phase'});
  state={...state,phase:'movement',turn:4,activePlayer:'p2',battle:{...state.battle,activePlayerId:'p2'},units:state.units.map(u=>u.id==='venatari'?{...u,status:'reserves',position:null}:u)};
  state.units.push({id:'impulsor',name:'Impulsor',ownerId:'p2',status:'destroyed',wounds:0,position:{x:22,y:20}},{id:'eradicators',name:'Eradicators',ownerId:'p2',status:'embarked',transportId:'impulsor',wounds:9,startingWounds:9,startingStrength:3,currentStrength:3,position:null});
  state=recordVenatariAbilityUse(state,{playerId:'p1',unitId:'venatari',ruleId:'swift-ruin',phaseEndConfirmed:true,ingressConfirmed:true,cpSpent:1});
  const original=createGameSession(state);
  const {emergencyStorage,read}=emergencyFixture();let latest=null;
  const store={load:async()=>({latest}),save:async record=>{latest=JSON.parse(JSON.stringify(record));}};
  const r=createLocalBattleRecovery({session:original,store,emergencyStorage,now:()=>2000});
  await r.ready;r.saveForExternalReference();await r.flush();r.destroy();
  assert.equal(read(),null);
  const reopened=createGameSession(createGameState()),recovery=createLocalBattleRecovery({session:reopened,store,emergencyStorage,now:()=>2001});
  await recovery.ready;assert.equal(recovery.resume(),true);await recovery.flush();
  const restored=reopened.getState();
  assert.deepEqual(restored,state);
  assert.equal(restored.victoryPoints.p1,5);assert.equal(restored.commandPoints.p1,2);
  assert.equal(hasEffectiveVictoryPointOpportunity(restored,'p1','test-primary','command:2:3'),true);
  assert.deepEqual(getPendingVenatariIngress(restored).map(u=>u.id),['venatari']);
  assert.deepEqual(getPendingEmergencyDisembarks(restored).map(u=>u.id),['eradicators']);
  assert.equal(getCustodesKatahState(restored,{playerId:'p1',unitId:'allarus'}).readied,false);
  assert.equal(restored.armyRosters.p1.units.find(u=>u.id==='r-trajann').attachedToBodyguardId,'r-wardens');
  const placed=transferMapReserve(restored,{unitId:'venatari',destination:'battlefield',position:{x:11,y:12}});
  assert.deepEqual(getPendingVenatariIngress(placed),[]);
  assert.deepEqual(getPendingEmergencyDisembarks(placed).map(u=>u.id),['eradicators']);
  assert.equal(placed.commandPoints.p1,2);
  recovery.destroy();
});

 test('recovery diagnostics identify rejected fields without writing preserved records', async () => {
  const s = session(), valid = createRecoveryRecord(s.getState(), 1000), writes = [];
  assert.deepEqual(diagnoseRecoveryRecord(valid), []);
  const bad = {...valid, state:{...valid.state, version:-1, phase:'bogus', history:null}};
  const original = structuredClone(bad);
  const reasons = diagnoseRecoveryRecord(bad);
  assert.equal(reasons.length, 3);
  assert.match(reasons.join('; '), /state.version: expected .*found -1/);
  assert.match(reasons.join('; '), /state.phase: unsupported bogus/);
  assert.match(reasons.join('; '), /state.history: expected array/);
  const recovery = createLocalBattleRecovery({session:s,store:{load:async()=>({latest:bad}),save:async r=>writes.push(r)}});
  await recovery.ready;
  assert.equal(recovery.getStatus().mode,'incompatible');
  assert.match(recovery.getStatus().message,/Latest:.*state.version/);
  assert.equal(recovery.resume(),false);
  await recovery.flush();
  assert.deepEqual(writes,[]);
  assert.deepEqual(bad,original);
  recovery.destroy();
});

test('completed battle snapshots restore intact and explicit new session re-enables autosave', async () => {
  const s=session(), writes=[];
  const completed=createRecoveryRecord({...s.getState(),phase:'complete',turn:7,battle:{...s.getState().battle,status:'complete',round:4}},1000);
  assert.deepEqual(diagnoseRecoveryRecord(completed),[]);
  assert.equal(validateRecoveryRecord(completed),true);
  const store={load:async()=>({latest:completed}),save:async r=>writes.push(r)};
  const review=createLocalBattleRecovery({session:s,store});
  await review.ready; assert.equal(review.getStatus().mode,'resume');
  assert.equal(writes.length,0); assert.equal(review.resume(),true);
  await review.flush();
  assert.deepEqual(s.getState(),completed.state);
  assert.equal(writes.at(-1).state.phase,'complete');
  review.destroy();
  const next=session(), fresh=createLocalBattleRecovery({session:next,store});
  await fresh.ready; assert.equal(fresh.getStatus().mode,'resume');
  fresh.startFresh(); next.dispatch({type:'advance'}); await fresh.flush();
  const active=writes.at(-1);
  assert.equal(active.state.phase,'shooting'); assert.equal(active.state.turn,1);
  fresh.destroy();
  const restored=session(), reopened=createLocalBattleRecovery({session:restored,store:{load:async()=>({latest:active,previous:completed}),save:async()=>{}}});
  await reopened.ready; assert.equal(reopened.resume(),true); await reopened.flush();
  assert.equal(restored.getState().turn,1); assert.equal(restored.getState().phase,'shooting');
  reopened.destroy();
});

test('latest safe battle correction survives a device save, clock pause and reload, without rewinding time',async()=>{
 const initial=createGameState({phase:'fight',turn:1,activePlayer:'p1',battle:{id:'persist-undo',status:'active',round:1,activePlayerId:'p1'},players:[{id:'p1'}]});
 const executor=(state,command)=>{
   if(command.type==='command_points.record_change')return {...state,commandPoints:{...state.commandPoints,p1:3},history:[...state.history,{id:'cp',type:'command_points.changed',payload:{playerId:'p1'}}]};
   if(command.type==='turn_clock.pause')return {...state,timers:{...state.timers,turnClock:{running:false,elapsedMsByPlayer:{p1:5000}}},history:[...state.history,{id:'clock',type:'turn_clock.paused'}]};
   if(command.type==='unit.adjust_wounds')return state;
   return {...state,history:[...state.history,{id:'other',type:'other'}]};
 };
 const s=createGameSession(initial,{commandExecutor:executor});
 let latest=null;
 const store={load:async()=>({latest}),save:async record=>{latest=structuredClone(record)}};
 const recovery=createLocalBattleRecovery({session:s,store});await recovery.ready;
 s.dispatch({type:'command_points.record_change',payload:{playerId:'p1',amount:1}});
 s.dispatch({type:'turn_clock.pause'});
 s.dispatch({type:'unit.adjust_wounds'});
 assert.equal(s.getLastCorrection().label,'CP adjustment');
 await recovery.flush();recovery.destroy();
 assert.ok(latest.correctionSnapshot);
 const next=createGameSession(initial,{commandExecutor:executor}),r=createLocalBattleRecovery({session:next,store});await r.ready;
 assert.equal(r.resume(),true);
 assert.equal(next.getLastCorrection().label,'CP adjustment');
 assert.equal(next.undoLastAction(),true);
 assert.deepEqual(next.getState().commandPoints,initial.commandPoints);
 assert.deepEqual(next.getState().history.map(e=>e.type),['turn_clock.paused']);
 assert.equal(next.getState().timers.turnClock.elapsedMsByPlayer.p1,5000);
 assert.equal(next.undoLastAction(),false);
 await r.flush();assert.equal(latest.correctionSnapshot,undefined);r.destroy();
});
test('an unrelated battle action, a stale recovery anchor or a different battle cannot restore the old correction',()=>{
 const initial=createGameState({phase:'fight',turn:1,activePlayer:'p1',battle:{id:'one',status:'active',round:1},players:[{id:'p1'}]});
 const s=createGameSession(initial,{commandExecutor:(state,command)=>({...state,history:[...state.history,{id:command.type,type:command.type}]})});
 s.dispatch({type:'command_points.record_change',payload:{playerId:'p1',amount:1}});
 const saved=createRecoveryRecord(s.getState(),1000,s.getCorrectionSnapshot());
 const anchor=saved.correctionSnapshot;
 assert.ok(anchor);
 s.dispatch({type:'other'});
 assert.equal(s.getLastCorrection(),null);
 s.replaceState({...saved.state,history:[...saved.state.history,{id:'later',type:'later'}]},{correctionSnapshot:anchor});
 assert.equal(s.getLastCorrection(),null);
 s.replaceState({...saved.state,battle:{...saved.state.battle,id:'two'}},{correctionSnapshot:anchor});
 assert.equal(s.getLastCorrection(),null);
 s.replaceState(saved.state);assert.equal(s.getLastCorrection(),null);
});


test('interrupted device save recovers actual recorded phase, positions, wounds and scoring for export',async()=>{
  const {registerCoreCommandHandlers}=await import('../../src/engine/register-core-commands.js');
  const {clearCommandHandlers}=await import('../../src/engine/command-engine.js');
  const {COMMAND_TYPES}=await import('../../src/commands/game-commands.js');
  const {createBattleRecordExport}=await import('../../src/ui/battle-record-export.js');
  clearCommandHandlers();registerCoreCommandHandlers();
  const unit=(id,ownerId,x)=>({id,name:id,ownerId,status:'deployed',wounds:6,
    startingWounds:6,startingStrength:1,currentStrength:1,position:{x,y:10}});
  const initial=createGameState({phase:'movement',turn:3,activePlayer:'p1',
    battle:{id:'recovery-export',status:'active',round:2,activePlayerId:'p1'},
    players:[{id:'p1',name:'Custodes'},{id:'p2',name:'Marines'}],
    units:[unit('a','p1',10),unit('b','p2',20)],
    battlefieldMap:{actualDeployment:{a:{x:10,y:10},b:{x:20,y:10}}},
    armyRosters:{},objectives:[{id:'o',position:{x:15,y:10},control:{controlState:'uncontrolled'}}],
    commandPoints:{p1:2,p2:3},victoryPoints:{p1:0,p2:0}});
  const live=createGameSession(initial),{emergencyStorage,read}=emergencyFixture();
  let latest=null,previous=null,failed=false;
  const store={load:async()=>({latest,previous}),save:async record=>{
    if(failed)throw Error('Simulated interrupted device save');
    previous=latest;latest=JSON.parse(JSON.stringify(record));
  }};
  const r=createLocalBattleRecovery({session:live,store,emergencyStorage,now:()=>2000});
  await r.ready;
  live.dispatch({type:COMMAND_TYPES.ADJUST_LIVE_MAP_POSITION,payload:{unitId:'a',playerId:'p1',moves:[{modelId:'a',position:{x:14,y:10}}]}});
  await r.flush();
  assert.equal(r.getStatus().mode,'saved');
  const earlier=JSON.parse(JSON.stringify(latest));
  failed=true;
  live.dispatch({type:COMMAND_TYPES.RECORD_OBJECTIVE_CONTROL,payload:{objectiveId:'o',controllerId:'p1',controlState:'controlled'}});
  live.dispatch({type:COMMAND_TYPES.CHANGE_PHASE,payload:{phase:'shooting'}});
  live.dispatch({type:COMMAND_TYPES.ADJUST_UNIT_WOUNDS,payload:{unitId:'b',amount:-6}});
  live.dispatch({type:COMMAND_TYPES.RECORD_VICTORY_POINTS,payload:{playerId:'p1',amount:5,category:'primary',reason:'Verified'}});
  r.saveForExternalReference();
  await r.flush();
  assert.equal(r.getStatus().mode,'error');
  assert.equal(latest.revision,earlier.revision);
  const expected=JSON.parse(createBattleRecordExport(live.getState(),2000).json).state;
  assert.deepEqual(read().state,expected);
  r.destroy();
  failed=false;
  const next=createGameSession(createGameState()),reopened=createLocalBattleRecovery({session:next,store,emergencyStorage,now:()=>2001});
  await reopened.ready;
  assert.equal(reopened.getStatus().mode,'resume');
  assert.equal(reopened.resume(),true);
  await reopened.flush();
  const exported=JSON.parse(createBattleRecordExport(next.getState(),2001).json).state;
  assert.deepEqual(exported,expected);
  assert.equal(exported.victoryPoints.p1,5);
  assert.equal(exported.units.find(u=>u.id==='b').status,'destroyed');
  assert.deepEqual(exported.history.find(e=>e.type==='turn.phase_changed').payload.reviewSnapshot.units.find(u=>u.id==='a').position,{x:14,y:10});
  assert.deepEqual(exported.commandPoints,initial.commandPoints);
  assert.equal(reopened.getStatus().mode,'saved');
  assert.equal(read(),null);
  assert.equal(earlier.state.phase,'movement');
  reopened.destroy();
});
