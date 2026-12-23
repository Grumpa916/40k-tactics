import test from 'node:test';
import assert from 'node:assert/strict';
import { createGameState } from '../../src/state/game-state.js';
import { changePhase, startFirstTurn, endTurn, advanceBattleRound, completeBattle } from '../../src/engine/state-transitions.js';
import { getBattlefieldCheckpoints, captureBattlefieldCheckpoint } from '../../src/rules/battlefield-checkpoint.js';
import { createBattleRecordExport } from '../../src/ui/battle-record-export.js';
import { buildBattlefieldMapPanel, createBattlefieldMapsExport, renderBattlefieldCheckpointGallery } from '../../src/ui/battlefield-checkpoint-view.js';

const seed=()=>createGameState({
  phase:'deployment',turn:0,
  battle:{id:'sunday-test',status:'deployment',round:0,firstPlayerId:null},
  preparation:{mode:'combined',firstPlayerId:'p1',deploymentComplete:true,tabletopReview:true},
  players:[{id:'p1',name:'Custodes'},{id:'p2',name:'Tyranids'}],
  units:[{id:'a',name:'Allarus & <Guard>',ownerId:'p1',status:'deployed',currentStrength:3,wounds:9,position:{x:10,y:12}},
    {id:'b',name:'Maleceptor',ownerId:'p2',status:'deployed',currentStrength:1,wounds:12,position:{x:40,y:20}},
    {id:'c',name:'Unknown location',ownerId:'p2',status:'deployed'},
    {id:'d',name:'Reserves',ownerId:'p1',status:'reserves',position:{x:4,y:4}}],
  commandPoints:{p1:{current:2},p2:1},victoryPoints:{p1:0,p2:0},
  objectives:[{id:'obj',name:'Center',position:{x:30,y:22},control:{controlState:'uncontrolled'}}]
});
const at=Date.UTC(2026,11,20);
const finishTurn=(s,next,nowMs)=>endTurn({...s,phase:'end_turn'},{nextActivePlayerId:next,nowMs});
const captures=s=>getBattlefieldCheckpoints(s).filter(c=>c.snapshot);

test('capture deployment, only full-round ends, and final partial round; persist in full record',()=>{
  let s=startFirstTurn(seed(),{activePlayerId:'p1',nowMs:at});
  assert.deepEqual(captures(s).map(c=>c.key),['deployment']);
  const initial=captures(s)[0].snapshot;
  assert.equal(initial.capturedAt,new Date(at).toISOString());
  assert.equal(initial.units[0].position.x,10);
  assert.equal(initial.players[0].cp,2);
  assert.equal(initial.players[0].vp,0);
  assert.equal(initial.units[3].position,null);
  s=finishTurn(s,'p2',at+100);
  assert.equal(captures(s).length,1);
  s.units[0].position.x=21;
  s.objectives[0].control={controlState:'controlled',controllerId:'p1'};
  s=finishTurn(s,'p1',at+200);
  assert.deepEqual(captures(s).map(c=>c.key),['deployment','round-1']);
  assert.equal(captures(s)[1].snapshot.units[0].position.x,21);
  assert.equal(initial.units[0].position.x,10);
  assert.equal(initial.objectives[0].control.controlState,'uncontrolled');
  s=advanceBattleRound(s,{nowMs:at+300});
  assert.equal(captures(s).length,2);
  s.units[1].wounds=0;s.units[1].status='destroyed';
  s=completeBattle(s,{nowMs:at+400});
  assert.deepEqual(captures(s).map(c=>c.key),['deployment','round-1','final']);
  assert.equal(captures(s).at(-1).snapshot.round,2);
  assert.equal(captures(s).at(-1).snapshot.units[1].position,null);
  assert.equal(captures(s)[1].snapshot.units[1].wounds,12);
  assert.equal(captures(s).at(-1).snapshot.units[1].wounds,0);
  assert.throws(()=>completeBattle(s,{nowMs:at+500}));
  const reloaded=JSON.parse(createBattleRecordExport(s,at+500).json).state;
  assert.deepEqual(captures(reloaded),captures(s));
  const before=JSON.stringify(reloaded);
  const exported=createBattlefieldMapsExport(reloaded);
  assert.equal(exported.filename,'40k-tactics-sunday-test-battlefield-maps.svg');
  assert.match(exported.svg,/After deployment/);
  assert.match(exported.svg,/End of round 1/);
  assert.match(exported.svg,/Final battlefield/);
  assert.match(exported.svg,/Allarus &amp; &lt;Guard&gt;/);
  assert.match(exported.svg,/position not recorded/);
  assert.match(renderBattlefieldCheckpointGallery(reloaded),/data-export-battlefield-maps/);
  assert.equal(JSON.stringify(reloaded),before);
});

test('five full rounds plus final yields seven checkpoints; reload/duplicates never create another',()=>{
  let s=startFirstTurn(seed(),{activePlayerId:'p1',nowMs:at});
  for(let round=1;round<=5;round++){
    s=finishTurn(s,'p2',at+round*100);
    s=finishTurn(s,'p1',at+round*100+50);
    if(round<5)s=advanceBattleRound(s,{nowMs:at+round*100+60});
  }
  s=completeBattle(s,{nowMs:at+999});
  assert.deepEqual(captures(s).map(c=>c.key),['deployment','round-1','round-2','round-3','round-4','round-5','final']);
  const duplicate=s.history.find(e=>e.type==='battle.round_ended');
  assert.equal(captures({...s,history:[...s.history,duplicate]}).length,7);
});

test('live position precedence, SVG orientation, unknown/old records, and nonblocking failure',()=>{
  const s=seed();
  s.battlefieldMap={actualDeployment:{a:{x:15,y:44}}};
  const snapshot=captureBattlefieldCheckpoint(s,'deployment',at);
  assert.deepEqual(snapshot.units[0].position,{x:15,y:44});
  const panel=buildBattlefieldMapPanel({label:'After deployment',snapshot});
  assert.match(panel.body,/cx="255" cy="94" r="3"/);
  assert.doesNotMatch(panel.body,/cx="112" cy="614"/); // reserve not drawn
  const legacy={...s,history:[{type:'battle.round_started',payload:{round:1}}]};
  assert.equal(getBattlefieldCheckpoints(legacy)[0].snapshot,null);
  assert.match(renderBattlefieldCheckpointGallery(legacy),/No checkpoint saved/);
  assert.throws(()=>createBattlefieldMapsExport(legacy),/No battlefield checkpoints/);
  // Malformed optional capture-only geometry must not prevent a valid game transition.
  const active=startFirstTurn(seed(),{activePlayerId:'p1',nowMs:at});
  active.objectives[0].control.uncloneable=()=>{};
  const complete=completeBattle(active,{nowMs:at+1});
  assert.equal(complete.battle.status,'complete');
  const failed=getBattlefieldCheckpoints(complete).at(-1);
  assert.equal(failed.failed,true);assert.equal(failed.snapshot,null);
  assert.match(createBattlefieldMapsExport(complete).svg,/Capture failed; play continued/);
});

test('50 distinct phase ends for both players survive export with historic positions and resources',()=>{
  let s=startFirstTurn(seed(),{activePlayerId:'p1',nowMs:at});
  // Empty the eligibility queues so each confirmed transition can run.
  s.units.forEach(u=>u.status='reserves');
  const steps=['command','movement','shooting','charge','fight','end_turn'];
  for(let round=1;round<=5;round++) {
    for(const player of ['p1','p2']){
      for(let i=0;i<5;i++){
        s={...s,activePlayer:player,phase:steps[i],turn:2*round-(player==='p1'?1:0),battle:{...s.battle,round}};
        s=changePhase(s,{phase:steps[i+1]});
      }
    }
  }
  const reloaded=JSON.parse(createBattleRecordExport(s).json).state;
  const phases=captures(reloaded).filter(c=>c.snapshot.kind==='phase');
  assert.equal(phases.length,50);
  assert.equal(phases[0].snapshot.phase,'command');
  assert.equal(phases[0].snapshot.players[0].cp,2);
  assert.equal(phases.at(-1).snapshot.activePlayerId,'p2');
  assert.equal(phases.at(-1).snapshot.phase,'fight');
  assert.equal(phases[0].snapshot.units[0].position,null);
  reloaded.history.push(reloaded.history.at(-1));
  assert.equal(captures(reloaded).length,51);
  assert.match(createBattlefieldMapsExport(reloaded).svg,/Round 5 · Tyranids · End of fight/);
});

test('Movement captures before phase changes and never fills old maps from the live state',()=>{
  const s=startFirstTurn(seed(),{activePlayerId:'p1',nowMs:at});
  const next=changePhase({...s,phase:'movement'},{phase:'shooting'});
  next.units[0].position.x=28;
  next.units[0].wounds=1;
  const last=captures(next).at(-1).snapshot;
  assert.equal(last.phase,'movement');
  assert.equal(last.units[0].position.x,10);
  assert.equal(last.units[0].wounds,9);
  delete next.history.at(-1).payload.battlefieldSnapshot;
  assert.equal(captures(next).length,1);
});

import { createRecoveryRecord, validateRecoveryRecord } from '../../src/application/local-battle-recovery.js';
import { updateCheckpointPanel } from '../../src/ui/battlefield-checkpoint-view.js';

test('five rounds with 24 units and 120 models retain 57 maps through local recovery and portable export',t=>{
  const initial=seed();
  initial.battlefieldMap={missionSetup:{myDisposition:'Take and Hold',opponentDisposition:'Take and Hold',layout:'A'}};
  initial.objectives=Array.from({length:5},(_,i)=>({...initial.objectives[0],id:'obj'+i,position:{x:8+10*i,y:22}}));
  initial.units=Array.from({length:24},(_,i)=>({
    id:'unit-'+i,name:'Test formation '+i,ownerId:i<12?'p1':'p2',status:i===23?'reserves':'deployed',
    currentStrength:5,wounds:10,models:Array.from({length:5},(_,j)=>({id:i+'-'+j,position:{x:2+4*(i%12)+j,y:i<12?10:33}}))
  }));
  let s=startFirstTurn(initial,{activePlayerId:'p1',nowMs:at});
  for(let round=1;round<=5;round++){
    for(const player of ['p1','p2']){
      assert.equal(s.activePlayer,player);
      for(const phase of ['command','movement','shooting','charge','fight','end_turn']){
        if(phase==='shooting') s.units[0].models[0].position.y+=1;
        if(phase==='charge') for(const u of s.units.filter(u=>u.ownerId===player && u.status==='deployed')){
          s.history.push({type:'shooting.unit_activated',payload:{unitId:u.id,turn:s.turn,round,actionType:'skip'}});
        }
        if(phase==='fight') s.history.push({type:'charge.outcome_recorded',payload:{unitId:player==='p1'?'unit-0':'unit-12',targetIds:[player==='p1'?'unit-12':'unit-0'],outcome:'failed',turn:s.turn,round}});
        s=changePhase(s,{phase});
      }
      s=finishTurn(s,player==='p1'?'p2':'p1',at+s.turn*1000);
    }
    if(round<5) s=advanceBattleRound(s,{nowMs:at+s.turn*1000+1});
  }
  s=completeBattle(s,{nowMs:at+11000});
  const record=createRecoveryRecord(s,at+12000);
  assert.ok(validateRecoveryRecord(record));
  const restored=JSON.parse(createBattleRecordExport(record.state).json).state;
  const maps=captures(restored);
  assert.equal(maps.length,57);
  assert.deepEqual(maps,captures(s));
  assert.equal(maps[0].snapshot.layout.terrain.length,16);
  assert.equal(maps[1].snapshot.units[0].position.y,10);
  assert.equal(maps[2].snapshot.units[0].position.y,10.2);
  assert.equal(maps.at(-1).snapshot.units[0].position.y,12);
  assert.equal(maps.at(-1).snapshot.units.at(-1).position,null);
  const compact=restored.history.map(e=>e.payload.battlefieldSnapshot).filter(m=>m?.kind==='phase');
  assert.equal(compact.length,50);
  assert.ok(compact.every(m=>m.layoutFromDeployment && !m.layout && !m.units));
  const bytes=Buffer.byteLength(JSON.stringify(compact));
  const svg=createBattlefieldMapsExport(restored).svg;
  assert.equal(svg.match(/End of (command|movement|shooting|charge|fight)/g).length,50);
  assert.doesNotMatch(renderBattlefieldCheckpointGallery(restored),/<svg/);
  t.diagnostic('50 phase snapshots: '+bytes+' bytes, full SVG: '+Buffer.byteLength(svg)+' bytes');
});

test('phase evidence follows IDs and saved terrain, including a layout change and a missing capture',()=>{
  const initial=seed();
  initial.battlefieldMap={missionSetup:{myDisposition:'Take and Hold',opponentDisposition:'Take and Hold',layout:'A'}};
  const active=startFirstTurn(initial,{activePlayerId:'p1',nowMs:at});
  active.battlefieldMap.missionSetup.layout='B';
  const next=changePhase({...active,phase:'movement'},{phase:'shooting'});
  next.battlefieldMap.missionSetup.layout='C';
  const event=next.history.at(-1);
  event.payload.reviewSnapshot.units.reverse();
  const c=captures(next).at(-1);
  assert.equal(c.snapshot.layout.name,'B');
  assert.equal(c.snapshot.units.find(u=>u.id==='a').position.x,10);
  const file=createBattlefieldMapsExport(next,c.key);
  assert.match(file.svg,/End of movement/);
  assert.doesNotMatch(file.svg,/After deployment/);
  const body={replaceChildren(){this.innerHTML='';}};
  const details={open:true,getAttribute:()=>c.key,querySelector:()=>body};
  updateCheckpointPanel(details,next);
  assert.match(body.innerHTML,/Save\/Share this map/);
  assert.match(body.innerHTML,/<svg/);
  details.open=false;
  updateCheckpointPanel(details,next);
  assert.equal(body.innerHTML,'');
  const valid=structuredClone(event);
  event.payload.battlefieldSnapshot.markers[0][0]='bad-id';
  assert.equal(getBattlefieldCheckpoints(next).at(-1).snapshot,null);
  next.history.push(valid);
  assert.equal(getBattlefieldCheckpoints(next).length,2);
  assert.equal(captures(next).at(-1).snapshot.layout.name,'B');
});

test('optional phase evidence failure cannot block play or invent a replacement map',()=>{
  const s=startFirstTurn(seed(),{activePlayerId:'p1',nowMs:at});
  s.objectives[0].control.uncloneable=()=>{};
  const next=changePhase({...s,phase:'movement'},{phase:'shooting'});
  assert.equal(next.phase,'shooting');
  const checkpoint=getBattlefieldCheckpoints(next).at(-1);
  assert.equal(checkpoint.failed,true);
  assert.equal(checkpoint.snapshot,null);
  assert.match(checkpoint.label,/p1 · End of movement/);
  assert.match(createBattlefieldMapsExport(next).svg,/Capture failed/);
});
