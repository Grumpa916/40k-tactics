import test from 'node:test';
import assert from 'node:assert/strict';
import { getOverwatchOffer, declineOverwatch, recordOverwatchUse } from '../../src/rules/overwatch-interrupt.js';
import { renderOverwatchInterrupt, stepOverwatchDamage, renderOverwatchWeaponReference, refreshOverwatchWeaponReference, overwatchInterruptCommand } from '../../src/ui/overwatch-interrupt-controls.js';

const battle = () => ({
  battle: { status: 'active', round: 2 }, activePlayer: 'p2', turn: 2, phase: 'movement',
  players: [{ id: 'p1', name: 'You' }, { id: 'p2', name: 'Opponent' }],
  commandPoints: { p1: 3, p2: 2 },
  units: [
    { id: 'guard', name: 'Custodian Guard', ownerId: 'p1', status: 'deployed' },
    { id: 'enemy', name: 'Intercessors', ownerId: 'p2', status: 'deployed' }
  ], history: []
});

test('11th edition Overwatch is offered to the reacting player at the end of Movement', () => {
  const state = battle(), offer = getOverwatchOffer(state);
  assert.equal(offer.playerId, 'p1');
  assert.equal(offer.phase, 'movement');
  assert.match(renderOverwatchInterrupt(state), /Fire Overwatch/);
  assert.equal(getOverwatchOffer({ ...state, phase: 'charge' }), null);
  assert.equal(getOverwatchOffer({ ...state, phase: 'shooting' }), null);
  assert.equal(getOverwatchOffer(declineOverwatch(state, { triggerKey: offer.triggerKey })), null);
});

test('Overwatch records 1 CP and cannot be used twice in the same phase', () => {
  const state = battle(), offer = getOverwatchOffer(state);
  assert.throws(() => recordOverwatchUse(state, { triggerKey: offer.triggerKey, firingUnitId: 'guard', targetUnitId: 'enemy' }), /confirm|Confirm/i);
  const used = recordOverwatchUse(state, {
    triggerKey: offer.triggerKey, firingUnitId: 'guard', targetUnitId: 'enemy',
    timingConfirmed: true, inRangeConfirmed: true, visibilityConfirmed: true, unengagedConfirmed: true
  });
  assert.equal(used.commandPoints.p1, 2);
  assert.equal(getOverwatchOffer(used), null);
});
test('Overwatch excludes units that already received a stratagem in this phase', () => {
  const state=battle();
  const key=[state.battle.round,state.turn,state.activePlayer??state.battle.activePlayerId,state.phase].join(':');
  state.history.push({type:'custodes.detachment_stratagem_used',payload:{playerId:'p1',unitId:'guard',stratagemId:'test',contextKey:key,round:state.battle.round,turn:state.turn,phase:'movement'}});
  assert.equal(getOverwatchOffer(state),null);
});

test('Overwatch rejects invalid confirmations and stale offers without CP changes; save/resume prevents duplicate use',()=>{
  const state=battle(),offer=getOverwatchOffer(state);
  const input={triggerKey:offer.triggerKey,firingUnitId:'guard',targetUnitId:'enemy',
    timingConfirmed:true,inRangeConfirmed:true,visibilityConfirmed:true,unengagedConfirmed:true};
  const original=JSON.stringify(state);
  for(const field of ['timingConfirmed','inRangeConfirmed','visibilityConfirmed','unengagedConfirmed']){
    assert.throws(()=>recordOverwatchUse(state,{...input,[field]:false}),/Confirm/);
    assert.equal(JSON.stringify(state),original);
  }
  assert.throws(()=>recordOverwatchUse(state,{...input,triggerKey:'stale'}),/not available/);
  const poor={...state,commandPoints:{...state.commandPoints,p1:0}};
  const poorBefore=JSON.stringify(poor);
  assert.throws(()=>recordOverwatchUse(poor,input),/needs 1 CP/);
  assert.equal(JSON.stringify(poor),poorBefore);
  const restored=JSON.parse(JSON.stringify(recordOverwatchUse(state,input)));
  assert.equal(restored.commandPoints.p1,2);
  assert.equal(getOverwatchOffer(restored),null);
  assert.throws(()=>recordOverwatchUse(restored,input),/not available/);
  assert.equal(restored.commandPoints.p1,2);
  assert.ok(getOverwatchOffer({...restored,turn:3}));
  assert.equal(JSON.stringify(state),original);
});

test('Overwatch shows selected equipped ranged profiles and new selection replaces the reference',()=>{
  const state=battle();
  const roster=(id,name,weapon,ability='')=>({id,name,modelCount:1,equippedWeapons:[{name:weapon,quantity:1}],datasheet:{
    characteristics:{Wounds:2,Toughness:4,Save:'3+'},weapons:[
      {name:weapon,range:'24"',attacks:3,skill:'3+',strength:5,ap:-1,damage:2,abilities:ability},
      {name:'Unequipped gun',range:'36"',attacks:1,skill:'3+',strength:8,ap:-2,damage:3},
      {name:'Melee blade',range:'Melee',attacks:2,skill:'3+',strength:5,ap:0,damage:1}
    ]
  }});
  state.armyRosters={p1:{faction:'Other',units:[roster('g','Guard','Spear launcher','Torrent'),roster('b','Backup','Rifle')]}};
  state.units[0]={...state.units[0],metadata:{rosterUnitId:'g',modelCount:1}};
  state.units.push({id:'backup',ownerId:'p1',name:'Backup',status:'deployed',metadata:{rosterUnitId:'b',modelCount:1}});
  const before=JSON.stringify(state);
  const html=renderOverwatchInterrupt(state,{mapPick:true,reviewOpen:true});
  assert.match(html,/data-overwatch-weapons/);
  assert.match(html,/Spear launcher/);
  assert.match(html,/<dt>Range<\/dt><dd>24″<\/dd>/);
  assert.match(html,/<dt>A<\/dt><dd>3<\/dd>/);
  assert.match(html,/<dt>BS<\/dt><dd>3\+<\/dd>/);
  assert.match(html,/<dt>S<\/dt><dd>5<\/dd>/);
  assert.match(html,/<dt>AP<\/dt><dd>-1<\/dd>/);
  assert.match(html,/<dt>D<\/dt><dd>2<\/dd>/);
  assert.match(html,/Torrent/);
  assert.doesNotMatch(renderOverwatchWeaponReference(state,'guard'),/Unequipped gun|Melee blade|Rifle/);
  const field={value:'backup'},reference={innerHTML:''};
  const root={querySelector:selector=>selector==='[data-overwatch-unit]'?field:selector==='[data-overwatch-weapons]'?reference:null};
  refreshOverwatchWeaponReference(root,state);
  assert.match(reference.innerHTML,/Rifle/);
  assert.doesNotMatch(reference.innerHTML,/Spear launcher/);
  assert.equal(JSON.stringify(state),before);
});

test('Overwatch has a compact top decision row and record acknowledges tabletop reminders without checkboxes',()=>{
  const state=battle(), offer=getOverwatchOffer(state);
  const html=renderOverwatchInterrupt(state,{mapPick:true,reviewOpen:true});
  assert.match(html,/<div class="overwatch-actions">[^]*?data-overwatch-decline[^]*?data-overwatch-close[^]*?<\/div>/);
  assert.ok(html.indexOf('data-overwatch-close')<html.indexOf('data-overwatch-unit'));
  assert.doesNotMatch(html,/data-overwatch-timing|data-overwatch-eligible/);
  assert.match(html,/Tabletop check: firing unit unengaged; target visible, eligible and within 24″/);
  const fieldValues={'[data-overwatch-unit]':{value:'guard'},'[data-overwatch-target]':{value:'enemy'},'[data-overwatch-damage]':{value:'0'}};
  const root={getAttribute:()=>offer.triggerKey,querySelector:key=>fieldValues[key]??null};
  const button={closest:()=>root};
  const command=overwatchInterruptCommand({target:{closest:key=>key==='[data-overwatch-use]'?button:null}});
  assert.equal(command.payload.timingConfirmed,true);
  assert.equal(command.payload.inRangeConfirmed,true);
  assert.equal(command.payload.visibilityConfirmed,true);
  assert.equal(command.payload.unengagedConfirmed,true);
  const next=recordOverwatchUse(state,command.payload);
  assert.equal(next.commandPoints.p1,2);
  assert.equal(next.commandPoints.p2,2);
  assert.equal(getOverwatchOffer(next),null);
});

test('Overwatch steps edit the numeric draft until Record is tapped', () => {
  const state = battle();
  const html = renderOverwatchInterrupt(state);
  assert.match(html, /data-overwatch-step="-1".*inputmode="numeric" data-overwatch-damage.*data-overwatch-step="1"/);
  const input = {value:'0'};
  const root = {
    getAttribute: () => getOverwatchOffer(state).triggerKey,
    querySelector: key => key === '[data-overwatch-damage]' ? input : null
  };
  const step = delta => stepOverwatchDamage({closest:()=>root, dataset:{overwatchStep:String(delta)}});
  step(-1);
  assert.equal(input.value, '0');
  step(1);
  step(1);
  assert.equal(input.value, '2');
  input.value = '13';
  step(-1);
  assert.equal(input.value, '12');
  const record = {closest:()=>root};
  const command = overwatchInterruptCommand({target:{closest:key=>key==='[data-overwatch-use]' ? record : null}});
  assert.equal(command.payload.actualDamage, 12);
});
