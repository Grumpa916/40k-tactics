import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {renderFightManeuvers, fightManeuverCommand} from '../../src/ui/fight-maneuver-controls.js';
import {pileInOffer, recordPileIn, consolidateOffer, recordConsolidate} from '../../src/rules/fight-maneuvers.js';

const read = path => fs.readFileSync(new URL('../../' + path, import.meta.url), 'utf8');

test('Fight tabletop makes Overrun explicit and treats Charge targets as context only', () => {
  const source = read('src/ui/fight-tabletop-screen.js');
  const workflow = read('src/application/fight-workflow.js');
  assert.match(source, /Charged, no recorded engagement/);
  assert.doesNotMatch(source, /data-fight-pile-in/);
  assert.match(source, /renderFightManeuvers\(state, attackerId\)/);
  assert.doesNotMatch(source, /data-fight-consolidate/);
  assert.doesNotMatch(source, /up to 3″|within 5″/);
  assert.doesNotMatch(source, /Other deployed formations: tap their map marker/);
  assert.doesNotMatch(source, /Choose weapon and target\. The first recorded attack/);
  assert.doesNotMatch(source, /Confirm Fight legality from the tabletop now/);
  assert.match(workflow, /targetSelectionPolicy: "tabletop-confirmed"/);
  assert.doesNotMatch(source, /No eligible targets remain in the recorded engagement context/);
});

test('Charge tabletop omits redundant explanation without changing Fight target policy', () => {
  const source = read('src/ui/charge-tabletop-screen.js');
  assert.doesNotMatch(source, /Fight confirms its legal targets fresh from the tabletop/);
  // Actual independent target selection is covered by fight-charge-decoupling.test.js.
  assert.match(read('src/application/fight-workflow.js'), /targetSelectionPolicy: "tabletop-confirmed"/);
  assert.doesNotMatch(source, /Selected Target Analysis/);
});

test('Pile In is passive guidance only; no placeholder, input, or invented history',()=>{
 const plain={id:'guard',name:'Guard',ownerId:'p1',status:'deployed'};
 const state={phase:'fight',turn:1,battle:{status:'active',round:1},units:[plain],history:[],armyRosters:{}};
 assert.equal(renderFightManeuvers(state,'guard',{only:'pile-in'}),'');
 const special={...state,units:[{...plain,unitUpgrades:['Unstoppable Destroyer']}]};
 const before=JSON.stringify(special);
 const html=renderFightManeuvers(special,'guard',{only:'pile-in'});
 assert.match(html,/Pile in up to 4″/);
 assert.doesNotMatch(html,/<button|data-fight-pile-in|Record Pile In/);
 assert.equal(JSON.stringify(special),before);
 assert.equal(pileInOffer(special,'guard').recorded,false);
 const recorded=recordPileIn(special,{unitId:'guard'});
 assert.equal(pileInOffer(recorded,'guard').recorded,true);
 assert.equal(renderFightManeuvers(recorded,'guard',{only:'pile-in'}),html);
 assert.equal(fightManeuverCommand({target:{closest:s=>s==='[data-fight-pile-in]'?{}:null}}),null);
 const fought={...special,history:[{type:'fight.unit_activated',payload:{unitId:'guard',turn:1,round:1,actionType:'fight'}}]};
 assert.match(renderFightManeuvers(fought,'guard',{only:'consolidate'}),/Consolidate up to 4″/);
});

test('Consolidate shows only applicable passive guidance after a fight activation',()=>{
 const plain={id:'guard',name:'Guard',ownerId:'p1',status:'deployed'};
 const state={phase:'fight',turn:1,battle:{status:'active',round:1},units:[plain],history:[{type:'fight.unit_activated',payload:{unitId:'guard',turn:1,round:1,actionType:'fight'}}],armyRosters:{}};
 assert.equal(renderFightManeuvers(state,'guard'),'');
 const special={...state,units:[{...plain,unitUpgrades:['Unstoppable Destroyer']}]};
 assert.equal(renderFightManeuvers({...special,history:[]},'guard',{only:'consolidate'}),'');
 const before=JSON.stringify(special);
 const html=renderFightManeuvers(special,'guard',{only:'consolidate'});
 assert.match(html,/Consolidate up to 4″/);
 assert.doesNotMatch(html,/<button|data-fight-consolidate|Record Consolidate/);
 assert.equal(JSON.stringify(special),before);
 assert.equal(consolidateOffer(special,'guard').recorded,false);
 const recorded=recordConsolidate(special,{unitId:'guard'});
 assert.equal(consolidateOffer(recorded,'guard').recorded,true);
 assert.equal(renderFightManeuvers(recorded,'guard',{only:'consolidate'}),html);
 assert.equal(fightManeuverCommand({target:{closest:s=>s==='[data-fight-consolidate]'?{}:null}}),null);
 const combined=renderFightManeuvers(special,'guard');
 assert.match(combined,/Pile in up to 4″/);
 assert.match(combined,/Consolidate up to 4″/);
 assert.doesNotMatch(combined,/<button/);
});
