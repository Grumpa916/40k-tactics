import {renderRosterUnitEditor} from '../../src/ui/roster-unit-adjust.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGameState} from '../../src/state/game-state.js';
import {createGameSession} from '../../src/application/game-session.js';
import {getShootingTargetOptions} from '../../src/application/shooting-workflow.js';
import {getFightAttackOptions} from '../../src/application/fight-workflow.js';
import {renderCombatAttackReference} from '../../src/ui/combat-attack-reference.js';
import {renderSelectedUnitQuickAdjust} from '../../src/ui/selected-unit-quick-adjust.js';
import {renderPhaseSelectedVitals} from '../../src/ui/phase-selected-vitals.js';
import {renderMapReserveTray} from '../../src/ui/map-reserve-tray.js';
import {renderBattlefieldMap} from '../../src/ui/battlefield-map.js';
import {renderShootingMapIdentity,renderShootingHistoryRow} from '../../src/ui/shooting-screen.js';
import {renderEndgameReview} from '../../src/ui/endgame-review-screen.js';
import {createDeploymentScreen} from '../../src/ui/deployment-screen.js';
import {fakeDom} from '../helpers/combat-dom.js';
const seed=()=>createGameState({
 phase:'shooting',turn:2,activePlayer:'p2',
 battle:{id:'b',status:'active',round:2,activePlayerId:'p2',firstPlayerId:'p1'},
 players:[{id:'p1',name:'Custodes'},{id:'p2',name:'Marines'}],
 units:[
 {id:'pro9',ownerId:'p1',name:'Prosecutors',status:'deployed',position:{x:10,y:10},wounds:7,startingWounds:9,startingStrength:9,currentStrength:7,metadata:{rosterUnitId:'p9',modelCount:9}},
 {id:'pro5',ownerId:'p1',name:'Prosecutors',status:'deployed',position:{x:15,y:15},wounds:3,startingWounds:5,startingStrength:5,currentStrength:3,metadata:{rosterUnitId:'p5',modelCount:5}},
 {id:'enemy',ownerId:'p2',name:'Calgar',status:'deployed',position:{x:25,y:25},wounds:8,startingStrength:1,currentStrength:1}
 ],
 armyRosters:{p1:{units:[{id:'p9',name:'Prosecutors',nickname:'PRO9',modelCount:9},{id:'p5',name:'Prosecutors',nickname:'PRO5',modelCount:5}]}},
 history:[{type:'shooting.unit_activated',payload:{unitId:'enemy',round:2,turn:2,actionType:'shoot'}}]
});
test('roster-only nicknames identify the exact same Prosecutor squad in combat and wound controls',()=>{
 const s=seed();
 const before=JSON.stringify(s);
 const targets=getShootingTargetOptions(s,{attackerId:'enemy'});
 assert.deepEqual(targets.map(t=>[t.unitId,t.name]),[['pro9','PRO9 · Prosecutors'],['pro5','PRO5 · Prosecutors']]);
 const fight={...s,phase:'fight'};
 assert.deepEqual(getFightAttackOptions(fight,{attackerId:'enemy',includeCandidates:true}).targets.map(t=>[t.unitId,t.name]),targets.map(t=>[t.unitId,t.name]));
 for(const [id,label] of [['pro9','PRO9'],['pro5','PRO5']]){
  const ref=renderCombatAttackReference(s,{phase:'shooting',attackerId:'enemy',targetId:id,weapons:[]});
  assert.match(ref,new RegExp('Target · '+label+' · Prosecutors'));
  const quick=renderSelectedUnitQuickAdjust(s,id);
  assert.match(quick,new RegExp('<strong>'+label+' · Prosecutors</strong>'));
  assert.match(quick,new RegExp('data-unit-id="'+id+'" aria-label="Decrease wounds for '+label+' · Prosecutors"'));
  assert.match(renderRosterUnitEditor(s,s.units.find(u=>u.id===id)),new RegExp('Battle-shock for '+label+' · Prosecutors'));
  assert.match(renderPhaseSelectedVitals(s,id),new RegExp('Battle-shock for '+label+' · Prosecutors'));
  assert.match(renderShootingMapIdentity(s,'enemy',id),new RegExp(label+' · Prosecutors'));
 }
 assert.match(renderBattlefieldMap(s,{compactMarkers:true}),/>PRO9<\/div>/);
 assert.match(renderBattlefieldMap(s,{compactMarkers:true}),/>PRO5<\/div>/);
 const row=renderShootingHistoryRow({attackerId:'enemy',targetId:'pro5',actualDamage:2},s);
 assert.match(row,/Calgar → PRO5 · Prosecutors/);
 assert.equal(JSON.stringify(s),before);
});
test('deployment, reserve arrival and Battle Review use the roster nickname without changing historical IDs',()=>{
 const s=seed();
 const history={type:'combat.attack_resolved',payload:{attackerId:'enemy',targetId:'pro5',actualDamage:2,expectedDamage:null,phase:'shooting',round:2,turn:2,stateDelta:{target:{unitId:'pro5',woundsBefore:5,woundsAfter:3,statusBefore:'deployed',statusAfter:'deployed'}}}};
 s.history.push(history);
 const review=renderEndgameReview(s,{playerId:'p1'});
 assert.match(review,/PRO9 · Prosecutors/);assert.match(review,/PRO5 · Prosecutors/);
 const reserved={...s,units:s.units.map(u=>u.id==='pro5'?{...u,status:'reserves'}:u)};
 assert.match(renderMapReserveTray(reserved),/data-map-reserve-select="pro5"[^>]*>PRO5 · Prosecutors/);
 const deployment={...reserved,phase:'deployment',battle:{...reserved.battle,status:'setup'},battlefieldMap:{declaredReserves:{pro5:true}}};
 const root=fakeDom(),session=createGameSession(deployment);
 const screen=createDeploymentScreen(root,{session,perspectivePlayerId:'p1'});
 try{assert.match(root.innerHTML,/PRO9 · Prosecutors/);assert.match(root.innerHTML,/data-reserve-select="pro5"[^>]*>PRO5 · Prosecutors/)}finally{screen.destroy()}
 const long={...s,units:s.units.map(u=>u.id==='pro9'?{...u,metadata:{...u.metadata,nickname:'LongNameAlpha'}}:u)};
 assert.match(renderBattlefieldMap(long,{mode:'deployment'}),/>LongNa\nmeAlph<\/div>/);
 assert.match(renderBattlefieldMap(long,{mode:'live',compactMarkers:true}),/>LongName<\/div>/);
 assert.equal(history.payload.targetId,'pro5');
});
