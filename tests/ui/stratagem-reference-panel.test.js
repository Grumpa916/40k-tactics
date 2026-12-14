import test from 'node:test';
import assert from 'node:assert/strict';
import { renderReferencePanel } from '../../src/ui/battle-context-panels.js';
import { createRulesDataRevisionStamp } from '../../src/data/rules-data-revisions.js';

test('selected Space Marine detachment stratagems appear with phase filtering', () => {
  const html = renderReferencePanel({
    phase: 'shooting',
    activePlayer: 'p1',
    players: [{ id: 'p1', name: 'You' }, { id: 'p2', name: 'Opponent' }],
    armyRosters: {
      p1: { faction: 'Space Marines', detachment: 'Armoured Speartip', rulesDataRevision: createRulesDataRevisionStamp('Space Marines') }
    }
  }, {}, 'p1');
  assert.match(html, /Purgation Doctrine/);
  assert.match(html, /Machine Wrath/);
  assert.doesNotMatch(html, /Advanced Deployment/);
});

test('all ten Tyranid detachments have complete 40K.app stratagem coverage', () => {
  const revision = createRulesDataRevisionStamp('Tyranids');
  const detachments = revision.factionRules.detachments;
  const expectedCounts = {
    'Ambush Predators': 3,
    'Assimilation Swarm': 6,
    'Crusher Stampede': 6,
    'Invasion Fleet': 6,
    'Subterranean Assault': 6,
    'Synaptic Nexus': 6,
    'Talons of the Norn Queen': 3,
    'Unending Swarm': 6,
    'Vanguard Onslaught': 6,
    'Warrior Bioform Onslaught': 3
  };
  assert.equal(detachments.length, 10);
  assert.equal(detachments.reduce((sum, detachment) => sum + detachment.stratagems.length, 0), 51);
  const crusher = detachments.find((detachment) => detachment.name === 'Crusher Stampede');
  const mobile=crusher.stratagems.find(s=>s.name==='Untrammelled Ferocity');
  assert.match(mobile.description,/Mobile/);
  assert.deepEqual(mobile.phases,['movement','charge']);
  const cysts=crusher.stratagems.find(s=>s.name==='Subdermal Cysts');
  assert.equal(cysts.cpCost,2);
  assert.deepEqual(cysts.phases,['shooting','fight']);
  assert.match(cysts.description,/-1 Damage until the enemy unit has attacked/);
  assert.ok(!crusher.stratagems.some(s=>s.name==='Massive Impact'));
  const synaptic = detachments.find((detachment) => detachment.name === 'Synaptic Nexus');
  assert.match(synaptic.stratagems.find((stratagem) => stratagem.name === 'Imperative Dominance').description, /instead of the army's currently active imperative/i);
  const vanguard = detachments.find((detachment) => detachment.name === 'Vanguard Onslaught');
  assert.ok(vanguard.stratagems.find((stratagem) => stratagem.name === 'Surprise Assault').description.includes('attacks against that enemy gain +1 to Hit'));
  for (const detachment of detachments) {
    assert.equal(detachment.stratagemCatalogStatus, 'complete', detachment.name);
    assert.equal(detachment.stratagems.length, expectedCounts[detachment.name], detachment.name);
    assert.equal(detachment.stratagemSource.sourceName, '40K.app', detachment.name);
  }
});

test('selected Tyranid stratagems are filtered to the current phase without incomplete-catalog warnings', () => {
  const html = renderReferencePanel({
    phase: 'fight',
    activePlayer: 'p1',
    players: [{ id: 'p1', name: 'You' }, { id: 'p2', name: 'Opponent' }],
    armyRosters: {
      p1: {
        faction: 'Tyranids',
        detachment: 'Crusher Stampede',
        detachments: ['Talons of the Norn Queen', 'Synaptic Nexus', 'Vanguard Onslaught'],
        rulesDataRevision: createRulesDataRevisionStamp('Tyranids')
      }
    }
  }, {}, 'p1');
  assert.match(html, /Rampaging Monstrosities/);
  assert.match(html, /Savage Roar/);
  assert.match(html, /Lesser Prey/);
  assert.match(html, /attacks against that enemy gain \+1 to Hit/);
  assert.doesNotMatch(html, /Tanglestrike Rounds/);
  assert.doesNotMatch(html, /partial catalog|not been imported yet/);
});

test('Tyranid reference panel lists all selected 11e detachment abilities and both possible force dispositions',()=>{
  const revision=createRulesDataRevisionStamp('Tyranids');
  assert.equal(revision.factionRules.detachments.length,10);
  for(const entry of revision.factionRules.detachments){
    assert.ok(entry.ruleName&&entry.ruleSummary,entry.name);
    assert.equal(entry.ruleReferenceStatus,'current-october-secondary-cross-check-gw-pdf-not-retrieved');
    assert.ok(entry.forceDispositionOptions.includes(entry.forceDisposition),entry.name);
  }
  const invasion=revision.factionRules.detachments.find(entry=>entry.name==='Invasion Fleet');
  assert.deepEqual(invasion.forceDispositionOptions,['Priority Assets','Take and Hold']);
  const underground=revision.factionRules.detachments.find(entry=>entry.name==='Subterranean Assault');
  assert.deepEqual(underground.forceDispositionOptions,['Reconnaissance','Disruption']);
  const html=renderReferencePanel({
    phase:'command',activePlayer:'p1',
    players:[{id:'p1',name:'You'},{id:'p2',name:'Opponent'}],
    armyRosters:{p1:{
      faction:'Tyranids',
      detachment:'Talons of the Norn Queen',
      detachments:['Talons of the Norn Queen','Synaptic Nexus','Vanguard Onslaught'],
      rulesDataRevision:revision
    }}
  },{},'p1');
  assert.match(html,/Higher Imperatives/);
  assert.match(html,/Synaptic Imperatives/);
  assert.match(html,/Questing Tendrils/);
  assert.match(html,/Once per battle/);
});
