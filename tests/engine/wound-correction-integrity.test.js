import test from 'node:test';
import assert from 'node:assert/strict';
import { adjustUnitWounds } from '../../src/engine/unit-vitals-transitions.js';
import { resolveUnitAttack } from '../../src/engine/combat-transitions.js';
import { getLiveUnitVitals } from '../../src/rules/live-unit-vitals.js';
import { getEnemyUnitDestructionsForTurn, getUnitDestructionsForTurn } from '../../src/rules/scoring-evidence-state.js';
import { getEndgameReview } from '../../src/rules/endgame-review.js';
import { getEndgameContext } from '../../src/rules/endgame-context.js';
import { recordUnitCasualty } from '../../src/engine/unit-casualty-transitions.js';
import { getDatasheetWeaponOptions } from '../../src/rules/saved-roster-combat-profile.js';

const unit=(id,ownerId,extra={})=>({id,name:id,ownerId,status:'deployed',wounds:6,
  startingWounds:6,startingStrength:1,currentStrength:1,position:{x:12,y:10},
  characteristics:{toughness:6,save:3,ballisticSkill:3,weaponSkill:3},...extra});
const state=()=>({
  battle:{id:'wound-regression',status:'active',round:2,activePlayerId:'p1'},
  phase:'shooting',turn:3,activePlayer:'p1',players:[{id:'p1'},{id:'p2'}],
  commandPoints:{p1:3,p2:3},victoryPoints:{p1:10,p2:8},objectives:[],armyRosters:{},
  units:[unit('attacker','p1'),unit('target','p2'),unit('other','p2')],
  history:[{type:'shooting.unit_activated',payload:{unitId:'attacker',playerId:'p1',actionType:'shoot',round:2,turn:3}}]
});
const reload=s=>JSON.parse(JSON.stringify(s));
const find=(s,id)=>s.units.find(u=>u.id===id);
const adjust=(s,amount,unitId='target')=>adjustUnitWounds(s,{unitId,amount});
const losses=s=>getEndgameContext(s).losses;
const destroyed=(s,turn=3)=>getUnitDestructionsForTurn(s,turn).map(e=>e.unitId);

test('manual wound changes are bounded, no-op safe, immutable and preserve unrelated CP and VP',()=>{
  const s=state(),before=JSON.stringify(s);
  assert.equal(adjust(s,1),s);
  const damaged=adjust(s,-2);
  assert.equal(getLiveUnitVitals(damaged,find(damaged,'target')).wounds,4);
  assert.deepEqual(destroyed(damaged),[]);
  assert.equal(losses(damaged).length,0);
  const killed=adjust(damaged,-99);
  assert.equal(find(killed,'target').status,'destroyed');
  assert.equal(getLiveUnitVitals(killed,find(killed,'target')).wounds,0);
  assert.equal(getLiveUnitVitals(killed,find(killed,'target')).models,0);
  assert.equal(adjust(killed,-1),killed);
  assert.deepEqual(destroyed(killed),['target']);
  assert.equal(getEnemyUnitDestructionsForTurn(killed,'p1',3)[0].attackerId,null);
  assert.equal(losses(killed)[0].source,'Manual wound adjustment');
  assert.equal(losses(killed)[0].modelsLost,1);
  const report=getEndgameReview(killed);
  assert.deepEqual(report.evidence.rounds.find(r=>r.round===2).players.find(p=>p.playerId==='p2').lost,['target']);
  assert.equal(report.units.find(u=>u.id==='attacker').kills,0);
  const saved=reload(killed);
  const corrected=adjust({...saved,turn:4},99);
  assert.equal(find(corrected,'target').status,'deployed');
  assert.equal(getLiveUnitVitals(corrected,find(corrected,'target')).wounds,6);
  assert.equal(getLiveUnitVitals(corrected,find(corrected,'target')).models,1);
  assert.deepEqual(find(corrected,'target').position,find(s,'target').position);
  assert.deepEqual(destroyed(corrected),[]);
  assert.equal(losses(corrected).length,0);
  assert.deepEqual(corrected.victoryPoints,s.victoryPoints);
  assert.deepEqual(corrected.commandPoints,s.commandPoints);
  assert.equal(JSON.stringify(s),before);
  const killedAgain=adjust(corrected,-6);
  assert.deepEqual(destroyed(killedAgain),[]);
  assert.deepEqual(destroyed(killedAgain,4),['target']);
  assert.equal(losses(killedAgain).length,1);
  assert.deepEqual(getEndgameReview(reload(killedAgain)),getEndgameReview(killedAgain));
});

test('restoring a falsely destroyed attack target cancels kill credit, not the recorded attack or other losses',()=>{
  const s=state();
  const weapon={id:'test',name:'Test weapon',type:'ranged',characteristics:{range:24,attacks:4,skill:3,strength:10,ap:-2,damage:3}};
  const killed=resolveUnitAttack(s,{attackerId:'attacker',targetId:'target',weapon,actualDamage:6});
  assert.deepEqual(destroyed(killed),['target']);
  assert.equal(getEndgameReview(killed).units.find(u=>u.id==='attacker').kills,1);
  const both=adjust(killed,-6,'other');
  const restored=adjust({...reload(both),turn:4},1);
  assert.deepEqual(destroyed(restored),['other']);
  assert.equal(losses(restored).length,1);
  assert.equal(losses(restored)[0].unitId,'other');
  const report=getEndgameReview(restored);
  const attacker=report.units.find(u=>u.id==='attacker');
  assert.equal(attacker.kills,0);
  assert.equal(attacker.recordedDamage,6);
  assert.equal(report.evidence.attacks[0].destroyed,false);
  assert.equal(restored.history.filter(e=>e.type==='combat.attack_resolved').length,1);
  assert.deepEqual(report.evidence.rounds.find(r=>r.round===2).players.find(p=>p.playerId==='p2').lost,['other']);
});

test('restoring the next tracked mixed-loadout casualty preserves the exact weapon identity after reload',()=>{
  const s=state(),equippedWargear=[{name:'Chitinous claws and teeth',quantity:2},{name:'Fleshborer',quantity:1},{name:'Spike rifle',quantity:1}];
  s.armyRosters.p2={units:[{id:'gants',name:'Termagants',datasheetId:'tyranids:termagants',modelCount:2,
    equippedWargear,equippedWeapons:equippedWargear.map(x=>({...x,selectionName:x.name})),
    datasheet:{characteristics:{Wounds:1,Toughness:3,Save:'5+'},weapons:[
      {name:'Fleshborer',range:'18"',attacks:1,skill:'4+',strength:5,ap:0,damage:1},
      {name:'Spike rifle',range:'24"',attacks:1,skill:'4+',strength:4,ap:0,damage:1},
      {name:'Chitinous claws and teeth',range:'Melee',attacks:1,skill:'4+',strength:3,ap:0,damage:1}
    ]}}]};
  s.units[1]=unit('target','p2',{name:'Termagants',startingStrength:2,currentStrength:2,startingWounds:2,wounds:2,
    metadata:{rosterUnitId:'gants',modelCount:2,datasheetId:'tyranids:termagants'}});
  const one=recordUnitCasualty(s,{unitId:'target',slotSelections:{'ranged-weapon':'Spike rifle'}});
  const last=recordUnitCasualty(one,{unitId:'target'});
  assert.deepEqual(destroyed(last),['target']);
  const restored=adjust(reload(last),1);
  assert.equal(getLiveUnitVitals(restored,find(restored,'target')).models,1);
  assert.deepEqual(getDatasheetWeaponOptions(restored,find(restored,'target'),{type:'ranged'}).map(w=>w.name),['Fleshborer']);
  assert.deepEqual(destroyed(restored),[]);
  assert.equal(losses(restored).reduce((n,e)=>n+e.modelsLost,0),1);
  const full=adjust(reload(restored),1);
  assert.equal(getLiveUnitVitals(full,find(full,'target')).models,2);
  assert.deepEqual(getDatasheetWeaponOptions(full,find(full,'target'),{type:'ranged'}).map(w=>w.name).sort(),['Fleshborer','Spike rifle']);
  assert.equal(losses(full).length,0);
  const unknown=reload(last);unknown.units[1].liveWargear.undoSnapshot=null;
  const before=JSON.stringify(unknown);
  assert.throws(()=>adjust(unknown,1),/cannot guess|Undo last casualty/);
  assert.equal(JSON.stringify(unknown),before);
});

test('restoring a destroyed reserve preserves off-board status and no-op history',()=>{
  const s=state();
  s.units[1]={...s.units[1],status:'reserves',position:null};
  s.battlefieldMap={declaredReserves:{target:true}};
  const killed=adjust(s,-6);
  const restored=adjust(reload(killed),1);
  assert.equal(find(restored,'target').status,'reserves');
  assert.equal(find(restored,'target').position,null);
  assert.deepEqual(destroyed(restored),[]);
  assert.equal(restored.battlefieldMap.declaredReserves.target,true);
});
