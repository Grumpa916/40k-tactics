import test from 'node:test';
import assert from 'node:assert/strict';
import {getEndgameReview} from '../../src/rules/endgame-review.js';
import {renderEndgameReview} from '../../src/ui/endgame-review-screen.js';

// Minimal anonymized fixture of the eight destruction transitions in the
// December 6 exported battle (history indices 240,326,362,381,458,468,541,551).
// Unrelated history, personal identifiers and roster payloads are omitted.
const seed=()=>{
 const units=[
 ['tra','Trajann Valoris','p1'],['ac1','Allarus Custodians 1','p1'],
 ['tel','Telemon Heavy Dreadnought','p1'],['gal','Contemptor-Galatus Dreadnought','p1'],
 ['pr','Prosecutor Squad 1','p1'],['ca','Caladius Annihilator Grav-Tank','p1'],
 ['sc','Scout Squad','p2'],['im','Impulsor 1','p2'],
 ['hi','Heavy Intercessor Squad','p2'],['mc','Marneus Calgar','p2'],
 ['ta','Terminator Assault Squad','p2'],['dt','Deathwatch Terminator Squad 1','p2']
 ].map(([id,name,ownerId],i)=>({id,name,ownerId,status:i<8?'destroyed':'deployed'}));
 const attack=(attackerId,targetId,round,turn,phase,woundsBefore)=>({type:'combat.attack_resolved',payload:{
 attackerId,sourceAttackerId:attackerId,targetId,round,turn,phase,stateDelta:{target:{
 unitId:targetId,statusBefore:'deployed',statusAfter:'destroyed',woundsBefore,woundsAfter:0}}}});
 return {battle:{status:'complete',round:4},players:[{id:'p1',name:'You'},{id:'p2',name:'Opponent'}],units,
 history:[attack('ca','im',2,3,'shooting',11),attack('hi','gal',2,4,'shooting',1),
 attack('mc','ac1',2,4,'fight',9),attack('ta','tel',2,4,'fight',4),
 {type:'unit.wounds_adjusted',payload:{unitId:'sc',playerId:'p2',round:3,turn:5,phase:'charge',statusBefore:'deployed',statusAfter:'destroyed',woundsBefore:1,woundsAfter:0,modelsAfter:0}},
 attack('mc','tra',3,5,'fight',1),attack('mc','pr',3,6,'fight',2),attack('dt','ca',3,6,'fight',2)]};
};
test('Dec 6 destruction fixture shows six friendly and two enemy losses with recorded timing',()=>{
 const s=seed(),before=JSON.stringify(s);
 for(const playerId of ['p1','p2']){
  const r=getEndgameReview(s,{playerId});
  assert.equal(r.destructions.length,8);
  assert.deepEqual(r.destructions.filter(x=>x.ownerId==='p1').map(x=>x.unitId),['gal','ac1','tel','tra','pr','ca']);
  assert.deepEqual(r.destructions.filter(x=>x.ownerId==='p2').map(x=>x.unitId),['im','sc']);
  const scout=r.destructions.find(x=>x.unitId==='sc');
  assert.equal(scout.round,3);assert.equal(scout.phase,'charge');assert.equal(scout.attackerName,null);
  assert.equal(r.units.find(x=>x.id==='ca').kills,1);
  const html=renderEndgameReview(s,{playerId});
  const section=html.split('data-destruction-summary>')[1].split('</section>')[0];
  assert.match(section,/You · 6 distinct unit/);assert.match(section,/Opponent · 2 distinct unit/);
  assert.match(section,/Telemon Heavy Dreadnought/);assert.match(section,/Scout Squad/);
  assert.match(section,/Not recorded/);
 }
 assert.equal(JSON.stringify(s),before);
});
test('restorations and casualty undo excluded; final-only destruction is unknown, not a kill',()=>{
 const s=seed();
 s.units.find(u=>u.id==='gal').status='deployed';
 s.history.push({type:'unit.wounds_adjusted',payload:{unitId:'gal',statusBefore:'destroyed',statusAfter:'deployed',woundsBefore:0,woundsAfter:1}});
 s.history.push({type:'unit.casualty_recorded',payload:{unitId:'hi',statusBefore:'deployed',statusAfter:'destroyed',modelsBefore:1,modelsAfter:0}});
 s.history.push({type:'unit.casualty_undone',payload:{unitId:'hi'}});
 s.units.push({id:'unknown',name:'Unknown loss',ownerId:'p1',status:'destroyed'});
 const r=getEndgameReview(s);
 assert.equal(r.destructions.some(x=>['gal','hi'].includes(x.unitId)),false);
 const l=r.destructions.find(x=>x.unitId==='unknown');
 assert.equal(l.round,null);assert.equal(l.attackerId,null);assert.equal(l.source,'Saved destroyed status only');
 assert.equal(r.units.find(x=>x.id==='hi').kills,0);
});
