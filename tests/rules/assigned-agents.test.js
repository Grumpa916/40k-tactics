import test from 'node:test';
import assert from 'node:assert/strict';
import { IMPERIAL_AGENTS_SISTERS_CATALOG as catalog } from '../../src/data/imperial-agents-sisters-catalog.js';
import { assessAssignedAgents } from '../../src/rules/assigned-agents.js';
const roster=(...slugs)=>({faction:'Adeptus Custodes',units:slugs.map(slug=>({datasheetId:'imperial-agents:'+slug,modelCount:slug==='sisters-of-battle-squad'?10:1}))});
const assess=(r,size='Strike Force')=>assessAssignedAgents(r,{battleSize:size});
test('four source-reviewed staged profiles preserve allied faction and points',()=>{
  assert.equal(catalog.length,4);
  assert.deepEqual(catalog.map(x=>x.defaultPoints),[110,105,65,40]);
  for(const x of catalog){assert.ok(x.datasheet.keywords.includes('Agents of the Imperium'));assert.ok(!x.datasheet.keywords.includes('Adeptus Custodes'));assert.ok(x.datasheet.weapons.length);}
});
test('one requisitioned squad and separate dedicated transport are allowed at Strike Force',()=>{
  const r=assess(roster('sisters-of-battle-squad','sisters-of-battle-immolator','ministorum-priest'));
  assert.equal(r.issues.length,0);assert.equal(r.counts.requisitioned,1);assert.equal(r.counts.character,1);assert.equal(r.counts['dedicated-transport'],1);assert.ok(r.warnings.length);
});
test('second requisitioned unit exceeds Strike Force cap but not Onslaught cap',()=>{
  const r=roster('sisters-of-battle-squad','sisters-of-battle-squad');
  assert.ok(assess(r).issues.length);assert.equal(assess(r,'Onslaught').issues.length,0);
});
test('character limits vary by battle size',()=>{
  const r=roster('ministorum-priest','ministorum-priest');
  assert.ok(assess(r,'Incursion').issues.length);assert.equal(assess(r).issues.length,0);
});
test('reject unsupported faction, unknown allied IDs and five-model roster squad',()=>{
  assert.ok(assess({...roster('ministorum-priest'),faction:'Tyranids'}).issues.length);
  assert.ok(assess(roster('unknown')).issues.length);
  const r=roster('sisters-of-battle-squad');r.units[0].modelCount=5;assert.ok(assess(r).issues.length);
});
test('ordinary roster unchanged and unspecified size is not guessed',()=>{
  assert.deepEqual(assess(roster()).issues,[]);
  assert.ok(assessAssignedAgents(roster('ministorum-priest')).warnings.length);
});
