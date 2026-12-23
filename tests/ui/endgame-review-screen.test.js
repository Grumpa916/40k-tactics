import test from 'node:test';
import assert from 'node:assert/strict';
import { createGameState } from '../../src/state/game-state.js';
import { createGameSession } from '../../src/application/game-session.js';
import { registerCoreCommandHandlers } from '../../src/engine/register-core-commands.js';
import { clearCommandHandlers } from '../../src/engine/command-engine.js';
import { createBattleShell } from '../../src/ui/battle-shell.js';
import { createEndgameReviewScreen, renderEndgameReview } from '../../src/ui/endgame-review-screen.js';
import { shareBattlefieldMaps } from '../../src/ui/battlefield-checkpoint-view.js';
import { renderPrototypeWorkspaceTools } from '../../src/ui/prototype-workspace.js';
const seed=()=>createGameState({phase:'movement',turn:3,activePlayer:'p1',players:[{id:'p1',name:'You'},{id:'p2',name:'Opponent'}],units:[],battle:{id:'b',status:'active',round:2,firstPlayerId:'p1',activePlayerId:'p1'},victoryPoints:{p1:10,p2:15},timers:{turnClock:{elapsedMsByPlayer:{p1:1000,p2:0},activePlayerId:'p1',running:true,startedAtMs:Date.now()}}});
function fixture() {
 const handlers={},checkbox={checked:false,focus(){}},confirmButton={disabled:true};
 return {innerHTML:'',replaceChildren(){},contains:()=>true,addEventListener(t,f){handlers[t]=f;},removeEventListener(t){delete handlers[t];},querySelector(s){return s==='[data-final-score-confirmed]'?checkbox:s==='[data-confirm-end-game]'?confirmButton:null;},querySelectorAll(){return [];},
 click(attr){const b={hasAttribute:n=>n===attr};handlers.click?.({target:{closest:s=>s==='button'?b:null}});},
 check(value){checkbox.checked=value;handlers.change?.({target:{hasAttribute:n=>n==='data-final-score-confirmed',checked:value}});},handlers,checkbox,confirmButton};
}
test('review renders escaped names, unknown score gaps, both armies, and no invented mistakes',()=>{
 const s=seed();s.players[0].name='<img src=x onerror=alert(1)>';
 const html=renderEndgameReview(s);
 assert.match(html,/Game so far/);assert.match(html,/&lt;img/);assert.doesNotMatch(html,/<img/);assert.match(html,/Opponent/);assert.match(html,/Unallocated/);assert.match(html,/No mistakes inferred/);
 assert.match(renderPrototypeWorkspaceTools(),/data-battle-phase-button="review"/);
});
test('completion requires explicit confirmation, uses the engine, pauses clock, and awards no points',()=>{
 clearCommandHandlers();registerCoreCommandHandlers();const session=createGameSession(seed()),root=fixture(),screen=createEndgameReviewScreen(root,{session});
 const original=session.getState();assert.equal(session.getState(),original);
 root.click('data-confirm-end-game');assert.equal(session.getState(),original);
 root.click('data-end-game');assert.match(root.innerHTML,/Scores come from Warmind/);assert.match(root.innerHTML,/does not calculate or award final points/);
 root.click('data-confirm-end-game');assert.equal(session.getState(),original);
 root.click('data-cancel-end-game');assert.equal(session.getState(),original);
 root.click('data-end-game');root.check(true);assert.equal(root.confirmButton.disabled,false);
 root.click('data-confirm-end-game');assert.equal(session.getState().battle.status,'complete');assert.equal(session.getState().timers.turnClock.running,false);assert.deepEqual(session.getState().victoryPoints,original.victoryPoints);assert.match(root.innerHTML,/Endgame review/);assert.doesNotMatch(root.innerHTML,/data-end-game/);
 screen.destroy();assert.equal(Object.keys(root.handlers).length,0);
});
test('rejected completion is shown without hiding the ongoing game',()=>{
 const root=fixture(),session=createGameSession(seed(),{commandExecutor(){throw Error('Cannot complete this battle.');}}),screen=createEndgameReviewScreen(root,{session});
 root.click('data-end-game');root.check(true);root.click('data-confirm-end-game');assert.equal(session.getState().battle.status,'active');assert.match(root.innerHTML,/role="alert">Cannot complete this battle/);screen.destroy();
});
test('real shell routes to review without advancing play and restores completed games into review',()=>{
 clearCommandHandlers();registerCoreCommandHandlers();
 for (const complete of [false,true]) {
  const initial=seed();if(complete){initial.phase='complete';initial.battle.status='complete';initial.timers.turnClock.running=false;}
  const session=createGameSession(initial),screen=fixture(),listeners=new Set();
  const root={innerHTML:'',replaceChildren(){},contains:()=>true,querySelector:s=>s==='[data-battle-screen]'?screen:null,addEventListener(t,f){if(t==='click')listeners.add(f);},removeEventListener(t,f){listeners.delete(f);}};
  let movementMounts=0;
  const shell=createBattleShell(root,{session,screenFactories:{movement:()=>{movementMounts++;return {destroy(){}};},review:createEndgameReviewScreen}});
  try{
   if(!complete){const button={getAttribute:n=>n==='data-battle-phase-button'?'review':null};for(const fn of listeners)fn({target:{closest:s=>s==='[data-battle-phase-button]'?button:null}});}
   assert.match(screen.innerHTML,complete?/Endgame review/:/Game so far/);assert.equal(session.getState(),initial);assert.match(root.innerHTML,/is-review-view/);
   if(!complete){for(const fn of listeners)fn({target:{closest:s=>s==='[data-return-current-phase]'?{}:null}});assert.equal(movementMounts,2);assert.equal(session.getState(),initial);}
  }finally{shell.destroy();}
 }
});
test('review refreshes with saved scoring corrections and keeps the requested perspective',()=>{
 const root=fixture(),session=createGameSession(seed()),screen=createEndgameReviewScreen(root,{session,perspectivePlayerId:'p2'});
 assert.match(root.innerHTML,/Lessons to consider · Opponent/);
 session.replaceState({...session.getState(),victoryPoints:{p1:10,p2:10}});
 assert.match(root.innerHTML,/No local scoring entries were recorded/);
 session.replaceState({...session.getState(),history:[
  {type:'victory_points.awarded',payload:{playerId:'p1',amount:10,round:2,category:'primary',reason:'Objective'}},
  {type:'victory_points.awarded',payload:{playerId:'p2',amount:10,round:2,category:'primary',reason:'Objective'}}
 ]});
 assert.match(root.innerHTML,/Recorded score is tied/);assert.match(root.innerHTML,/Scoring entries/);screen.destroy();
});

test('deeper review renders escaped evidence, stable duplicate labels and missing forecasts',()=>{
 const s=seed();s.units=[{id:'a',name:'Guard',ownerId:'p1'},{id:'a2',name:'Guard',ownerId:'p1'},{id:'b',name:'Enemy',ownerId:'p2'}];
 s.history=[{type:'charge.outcome_recorded',payload:{unitId:'a2',round:2,turn:3,outcome:'failed',targetIds:['b'],measuredDistances:{b:9}}},
 {type:'combat.attack_resolved',payload:{attackerId:'a2',targetId:'b',round:2,turn:3,actualDamage:7,expectedDamage:5,weaponName:'<script>bad()</script>',stateDelta:{target:{unitId:'b',woundsBefore:2,woundsAfter:0,statusBefore:'deployed',statusAfter:'destroyed'}}}}];
 const before=JSON.stringify(s),html=renderEndgameReview(s);
 assert.match(html,/Round-by-round review/);assert.match(html,/Charge decisions and follow-through/);
 assert.match(html,/Guard 2/);assert.match(html,/Not saved/);assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/<script>/);
 assert.match(html,/href="#endgame-event-1"/);assert.match(html,/id="endgame-event-1"/);assert.equal(JSON.stringify(s),before);
});

test('lesson evidence link opens the containing disclosure without issuing game commands',()=>{
 const root=fixture(),details={open:false},target={closest:()=>details},session=createGameSession(seed());
 const query=root.querySelector.bind(root);root.querySelector=s=>s==='#endgame-event-7'?target:query(s);
 const screen=createEndgameReviewScreen(root,{session}),before=session.getState();
 const link={getAttribute:()=> '#endgame-event-7'};
 root.handlers.click({target:{closest:s=>s.startsWith('a[')?link:null}});
 assert.equal(details.open,true);assert.equal(session.getState(),before);screen.destroy();
});

test('review exports active and completed saved battles without dispatching commands',()=>{
 for(const complete of [false,true]){
  const initial=seed();if(complete){initial.phase='complete';initial.battle.status='complete';}
  const session=createGameSession(initial,{commandExecutor(){throw Error('Export must not dispatch');}});
  const root=fixture(),files=[];
  const screen=createEndgameReviewScreen(root,{session,saveExport:file=>files.push(file)});
  assert.match(root.innerHTML,/data-export-battle-record/);
  const before=session.getState();
  root.click('data-export-battle-record');
  assert.equal(files.length,1);
  assert.deepEqual(JSON.parse(files[0].json).state,JSON.parse(JSON.stringify(before)));
  assert.equal(session.getState(),before);
  assert.match(root.innerHTML,/download requested/);
  screen.destroy();
 }
});
test('export failure is visible and does not change battle state',()=>{
 const root=fixture(),session=createGameSession(seed()),before=session.getState();
 const screen=createEndgameReviewScreen(root,{session,saveExport(){throw Error('Download blocked');}});
 root.click('data-export-battle-record');
 assert.match(root.innerHTML,/Export failed: Download blocked/);
 assert.equal(session.getState(),before);
 screen.destroy();
});

test('completed battle offers an iPad Save/Share SVG fallback without mutating snapshots',async()=>{
 const completed=seed();
 completed.phase='complete';completed.battle.status='complete';
 const snapshot={
   version:1,kind:'deployment',round:1,turn:1,phase:'command',capturedAt:'2026-12-17T00:00:00Z',
   activePlayerId:'p1',players:[{id:'p1',name:'You',cp:2,vp:0},{id:'p2',name:'Opponent',cp:2,vp:0}],
   layout:null,
   objectives:[{id:'o',name:'Center',position:{x:30,y:22},control:{controlState:'uncontrolled'}}],
   units:[{id:'a',name:'Allarus',ownerId:'p1',status:'deployed',position:{x:12,y:16},models:3,wounds:9}]
 };
 completed.history=[{type:'battle.round_started',payload:{round:1,battlefieldSnapshot:snapshot}}];
 const session=createGameSession(completed,{commandExecutor(){throw Error('SVG share cannot dispatch commands');}});
 const root=fixture();
 let shared=null;
 const screen=createEndgameReviewScreen(root,{session,shareMapExport(file){shared=file;return Promise.resolve();}});
 assert.match(root.innerHTML,/data-share-battlefield-maps/);
 const before=JSON.stringify(session.getState());
 root.click('data-share-battlefield-maps');
 assert.ok(shared,'the share handler must invoke without waiting on a promise or losing user activation');
 assert.match(shared.filename,/battlefield-maps\.svg$/);
 assert.match(shared.svg,/After deployment/);
 assert.match(shared.svg,/Allarus/);
 await Promise.resolve();
 assert.match(root.innerHTML,/SVG share completed/);
 assert.equal(JSON.stringify(session.getState()),before,'sharing cannot modify battle history or checkpoints');
 screen.destroy();
});

test('native SVG share sends an actual File synchronously; unsupported share remains an explicit error',async()=>{
 let sharedPayload=null,validated=false;
 class Attachment {
   constructor(parts,name,options){this.parts=parts;this.name=name;this.type=options.type;}
 }
 const nav={
   canShare(data){validated=true;assert.equal(data.files[0].name,'maps.svg');return true;},
   share(data){sharedPayload=data;return Promise.resolve();}
 };
 const result=shareBattlefieldMaps({filename:'maps.svg',svg:'<svg></svg>'},nav,Attachment);
 assert.ok(validated);
 assert.equal(sharedPayload.files.length,1);
 assert.equal(sharedPayload.files[0].name,'maps.svg');
 assert.equal(sharedPayload.files[0].type,'image/svg+xml');
 assert.equal(sharedPayload.files[0].parts[0],'<svg></svg>');
 await result;
 assert.throws(()=>shareBattlefieldMaps({filename:'maps.svg',svg:'<svg></svg>'},{share(){},canShare(){return false;}},Attachment),/cannot share this SVG/);
 assert.throws(()=>shareBattlefieldMaps({filename:'maps.svg',svg:'<svg></svg>'},{},Attachment),/File sharing is unavailable/);
});

test('review creates the chosen map on demand and shares only that checkpoint',async()=>{
  const s=seed();
  const snapshot={version:1,kind:'deployment',players:s.players,objectives:[],units:[]};
  s.history=[{type:'battle.round_started',payload:{round:1,battlefieldSnapshot:snapshot}},
    {type:'battle.round_ended',payload:{round:1,battlefieldSnapshot:{...snapshot,kind:'round'}}}];
  const session=createGameSession(s,{commandExecutor(){throw Error('Unexpected game command');}});
  const root=fixture();
  let shared;
  const screen=createEndgameReviewScreen(root,{session,shareMapExport(file){shared=file;}});
  assert.doesNotMatch(root.innerHTML,/data-single-map/);
  const body={};
  root.handlers.toggle({target:{getAttribute:()=> 'round-1',open:true,querySelector:()=>body}});
  assert.match(body.innerHTML,/data-single-map="round-1"/);
  const button={hasAttribute:n=>n==='data-share-battlefield-maps',getAttribute:n=>n==='data-single-map'?'round-1':null};
  root.handlers.click({target:{closest:s=>s==='button'?button:null}});
  assert.match(shared.svg,/End of round 1/);
  assert.doesNotMatch(shared.svg,/After deployment/);
  assert.match(shared.filename,/round-1.svg$/);
  await Promise.resolve();
  screen.destroy();
  assert.equal(root.handlers.toggle,undefined);
});
