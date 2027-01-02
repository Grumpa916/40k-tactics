import test from 'node:test';
import assert from 'node:assert/strict';
import { createEvent } from '../../src/events/event.js';
import { appendHistoryEntry } from '../../src/state/history.js';
import { recordFightActivation } from '../../src/engine/fight-transitions.js';
import {
  COUNTEROFFENSIVE_RULE, consolidateOffer, fightManeuverNotes, heroicInterventionOffer,
  pileInOffer, recordConsolidate, recordHeroicIntervention, recordPileIn
} from '../../src/rules/fight-maneuvers.js';

const state = () => ({
  battle: { status: 'active', round: 1 }, activePlayer: 'p1', turn: 1, phase: 'fight',
  players: [{ id: 'p1' }, { id: 'p2' }], commandPoints: { p1: 2, p2: 2 },
  units: [
    { id: 'guard', name: 'Guard', ownerId: 'p1', status: 'deployed', unitUpgrades: ['Unstoppable Destroyer'] },
    { id: 'enemy', name: 'Enemy', ownerId: 'p2', status: 'deployed' }
  ],
  history: [], armyRosters: {}
});

test('Pile In is offered for a selected fighter that did not charge, with stored allowances only', () => {
  const fight = state();
  const offer = pileInOffer(fight, 'guard');
  assert.equal(offer.recorded, false);
  assert.deepEqual(offer.pileIn, ['Pile in up to 4″.']);
  assert.equal(pileInOffer({ ...fight, phase: 'movement' }, 'guard'), null);
  const recorded = recordPileIn(fight, { unitId: 'guard' });
  assert.equal(recorded.commandPoints.p1, 2);
  assert.equal(pileInOffer(recorded, 'guard').recorded, true);
  assert.equal(COUNTEROFFENSIVE_RULE.cpCost, 2);
});

test('Consolidate follows a fight selection and Heroic Intervention occurs at end of Charge', () => {
  const alone = state();
  alone.units = [alone.units[0]];
  let fight = recordFightActivation(alone, { unitId: 'guard', actionType: 'fight', tabletopConfirmed: true });
  assert.ok(consolidateOffer(fight, 'guard'));
  assert.equal(consolidateOffer(state(), 'guard'), null);
  fight = recordConsolidate(fight, { unitId: 'guard' });
  assert.equal(fight.history.at(-1).type, 'fight.consolidate_recorded');
  const charge={...state(),phase:'charge',activePlayer:'p2'};
  charge.units.push({id:'other',ownerId:'p1',name:'Other',status:'deployed'});
  const moved=appendHistoryEntry(charge,createEvent('charge.outcome_recorded',{unitId:'enemy',playerId:'p2',outcome:'successful',targetIds:['other'],round:1,turn:1}));
  assert.equal(heroicInterventionOffer(moved),null);
  const offer=heroicInterventionOffer(moved,{endConfirmed:true});
  assert.equal(offer.playerId,'p1');
  assert.deepEqual(offer.units.map(u=>u.id),['guard']);
  const input={triggerKey:offer.triggerKey,unitId:'guard',mode:'leap-to-defend',eligibleConfirmed:true,endConfirmed:true,modeConfirmedBeforeRoll:true,nearestEnemyDistance:5,modifiedChargeRoll:7,succeeded:true,targetIds:['enemy'],measuredDistances:{enemy:5}};
  assert.throws(()=>recordHeroicIntervention(moved,{...input,eligibleConfirmed:false}),/eligibility/);
  const used=recordHeroicIntervention(moved,input);
  assert.equal(used.commandPoints.p1,1);
  assert.equal(heroicInterventionOffer(used,{endConfirmed:true}),null);
  assert.equal(used.history.at(-1).payload.source,'heroic-intervention');
  assert.equal(used.history.at(-1).payload.outcome,'successful');
  assert.deepEqual(fightManeuverNotes(state(),{id:'plain',ownerId:'p1',status:'deployed'}).pileIn,[]);
});
test('Into the Fray is available without a previous charge, caps roll at six and costs two CP even when failed',()=>{
 const charge={...state(),phase:'charge',activePlayer:'p2'};
 const offer=heroicInterventionOffer(charge,{endConfirmed:true});
 assert.equal(offer.canLeap,true);assert.equal(offer.canIntoFray,true);
 const input={triggerKey:offer.triggerKey,unitId:'guard',mode:'into-the-fray',eligibleConfirmed:true,endConfirmed:true,modeConfirmedBeforeRoll:true,nearestEnemyDistance:5,modifiedChargeRoll:10,succeeded:true,targetIds:['enemy'],measuredDistances:{enemy:5}};
 assert.throws(()=>recordHeroicIntervention(charge,{...input,measuredDistances:{enemy:7}}),/maximum distance/);
 const used=recordHeroicIntervention(charge,input);
 assert.equal(used.commandPoints.p1,0);
 assert.equal(used.history.at(-1).payload.maximumDistance,6);
 const failed=recordHeroicIntervention(charge,{...input,modifiedChargeRoll:3,succeeded:false,targetIds:[],measuredDistances:{}});
 assert.equal(failed.commandPoints.p1,0);
 assert.equal(failed.history.at(-1).payload.outcome,'failed');
 const oneCP=heroicInterventionOffer({...charge,commandPoints:{p1:1,p2:2}},{endConfirmed:true});
 assert.equal(oneCP.canLeap,true);assert.equal(oneCP.canIntoFray,false);
 assert.equal(heroicInterventionOffer({...charge,commandPoints:{p1:0,p2:2}},{endConfirmed:true}),null);
});
test('Heroic Intervention excludes battle-shocked, non-Walker Vehicles and units already targeted by another stratagem',()=>{
 const s={...state(),phase:'charge',activePlayer:'p2'};
 for(const patch of [{battleShocked:true},{keywords:['VEHICLE']}]){
   const blocked={...s,units:s.units.map(u=>u.id==='guard'?{...u,...patch}:u)};
   assert.equal(heroicInterventionOffer(blocked,{endConfirmed:true}),null);
 }
 const walker={...s,units:s.units.map(u=>u.id==='guard'?{...u,keywords:['VEHICLE','WALKER']}:u)};
 assert.ok(heroicInterventionOffer(walker,{endConfirmed:true}));
 const used={...s,history:[{type:'core.command_reroll_used',payload:{playerId:'p1',unitId:'guard',stratagemId:'command-reroll',contextKey:'1:1:p2:charge'}}]};
 assert.equal(heroicInterventionOffer(used,{endConfirmed:true}),null);
});

test('Leap to Defend rejects non-chargers atomically and carries Fights First and CP through save/resume',async()=>{
 const { getFightCandidates }=await import('../../src/rules/fight-candidates.js');
 const charge={...state(),phase:'charge',activePlayer:'p2'};
 charge.units.push({id:'other',ownerId:'p1',name:'Other',status:'deployed'},
   {id:'idle',ownerId:'p2',name:'Idle enemy',status:'deployed'});
 const moved=appendHistoryEntry(charge,createEvent('charge.outcome_recorded',{
   unitId:'enemy',playerId:'p2',outcome:'successful',targetIds:['other'],round:1,turn:1}));
 const offer=heroicInterventionOffer(moved,{endConfirmed:true});
 const input={triggerKey:offer.triggerKey,unitId:'guard',mode:'leap-to-defend',
   eligibleConfirmed:true,endConfirmed:true,modeConfirmedBeforeRoll:true,nearestEnemyDistance:5,
   modifiedChargeRoll:8,succeeded:true,targetIds:['enemy'],measuredDistances:{enemy:5}};
 const original=JSON.stringify(moved);
 assert.throws(()=>recordHeroicIntervention(moved,{...input,targetIds:['idle'],measuredDistances:{idle:5}}),/Confirm on the tabletop/);
 assert.equal(JSON.stringify(moved),original);
 const used=recordHeroicIntervention(moved,input);
 const restored=JSON.parse(JSON.stringify(used));
 assert.equal(restored.commandPoints.p1,1);
 assert.equal(heroicInterventionOffer(restored,{endConfirmed:true}),null);
 assert.throws(()=>recordHeroicIntervention(restored,input),/available/);
 restored.phase='fight';
 const candidates=getFightCandidates(restored);
 assert.ok(candidates.fightsFirst.includes('guard'));
 assert.ok(candidates.fightsFirst.includes('enemy'));
 assert.ok(!candidates.fightsFirst.includes('other'));
 assert.ok(!candidates.fightsFirst.includes('idle'));
 assert.equal(restored.commandPoints.p1,1);
 assert.equal(JSON.stringify(moved),original);
});

test('quick tabletop intervention records actual outcome without inventing distance or dice and preserves restrictions',()=>{
 const charge={...state(),phase:'charge',activePlayer:'p2'};
 charge.units.push({id:'other',ownerId:'p1',name:'Other',status:'deployed'},{id:'idle',ownerId:'p2',name:'Idle enemy',status:'deployed'});
 const moved=appendHistoryEntry(charge,createEvent('charge.outcome_recorded',{unitId:'enemy',playerId:'p2',outcome:'successful',targetIds:['other'],round:1,turn:1}));
 const offer=heroicInterventionOffer(moved,{endConfirmed:true});
 const input={triggerKey:offer.triggerKey,unitId:'guard',mode:'leap-to-defend',eligibleConfirmed:true,endConfirmed:true,modeConfirmedBeforeRoll:true,tabletopConfirmedResult:true,succeeded:true,targetIds:['enemy']};
 const original=JSON.stringify(moved);
 for(const invalid of [{targetIds:['idle']},{targetIds:[]},{targetIds:['enemy','enemy']},{eligibleConfirmed:false},{modeConfirmedBeforeRoll:false},{nearestEnemyDistance:5},{tabletopConfirmedResult:'true'}])assert.throws(()=>recordHeroicIntervention(moved,{...input,...invalid}));
 assert.equal(JSON.stringify(moved),original);
 const used=recordHeroicIntervention(moved,input);
 assert.equal(used.commandPoints.p1,1);
 const result=used.history.at(-1).payload;
 assert.equal(result.recordingMode,'tabletop-confirmed');assert.equal(result.modifiedChargeRoll,null);assert.equal(result.nearestEnemyDistance,null);assert.equal(result.maximumDistance,null);assert.deepEqual(result.measuredDistances,{});
 assert.deepEqual(result.targetIds,['enemy']);assert.equal(result.outcome,'successful');
 assert.equal(heroicInterventionOffer(JSON.parse(JSON.stringify(used)),{endConfirmed:true}),null);
 const failed=recordHeroicIntervention(moved,{...input,mode:'into-the-fray',succeeded:false,targetIds:[]});
 assert.equal(failed.commandPoints.p1,0);assert.equal(failed.history.at(-1).payload.outcome,'failed');
});

test('Leap accepts a tabletop-confirmed charge missing from history and respects CP', async()=>{
 const {heroicInterventionAvailability}=await import('../../src/rules/fight-maneuvers.js');
 const charge={...state(),phase:'charge',activePlayer:'p2',commandPoints:{p1:1,p2:2}};
 const {offer}=heroicInterventionAvailability(charge);
 assert.equal(offer.enemies[0].charged,false);
 const input={triggerKey:offer.triggerKey,unitId:'guard',mode:'leap-to-defend',eligibleConfirmed:true,
 endConfirmed:true,modeConfirmedBeforeRoll:true,tabletopConfirmedResult:true,succeeded:true,targetIds:['enemy']};
 assert.throws(()=>recordHeroicIntervention(charge,input),/Confirm on the tabletop/);
 const used=recordHeroicIntervention(charge,{...input,chargedTargetsConfirmed:true});
 assert.equal(used.commandPoints.p1,0);
 assert.equal(used.history.at(-1).payload.outcome,'successful');
 assert.match(heroicInterventionAvailability({...charge,commandPoints:{p1:0,p2:2}}).reason,/requires 1 CP/);
 assert.throws(()=>recordHeroicIntervention(charge,{...input,mode:'into-the-fray'}),/enough CP/);
});
