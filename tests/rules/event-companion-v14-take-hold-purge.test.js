import test from 'node:test';
import assert from 'node:assert/strict';
import { EVENT_COMPANION_MAP_CATALOG } from '../../src/data/event-companion-map-catalog.js';
import {
  getEventCompanionMapLayout, getEventCompanionMapForForceDispositions,
  getBattlePrimaryMissions
} from '../../src/rules/event-companion-map-catalog.js';
import { buildCompleteTerrainPlacementOverlay } from '../../src/ui/terrain-placement-guide-model.js';
import { eventCompanionTerrainPlacementReviewLabel } from '../../src/data/event-companion-placement-review-status.js';

const pair=['Immovable Object','Unstoppable Force'];
const byPage=page=>EVENT_COMPANION_MAP_CATALOG.layouts.find(l=>l.page===page);
const points=zone=>zone.points;
const bounds=pts=>({
  minX:Math.min(...pts.map(p=>p.x)), maxX:Math.max(...pts.map(p=>p.x)),
  minY:Math.min(...pts.map(p=>p.y)), maxY:Math.max(...pts.map(p=>p.y))
});

test('v1.4 pairing remains Immovable Object vs Unstoppable Force in either force order',()=>{
  assert.deepEqual(getBattlePrimaryMissions('Take and Hold','Purge the Foe'),
    {myMission:'Immovable Object',opponentMission:'Unstoppable Force'});
  assert.deepEqual(getBattlePrimaryMissions('Purge the Foe','Take and Hold'),
    {myMission:'Unstoppable Force',opponentMission:'Immovable Object'});
  for(const letter of ['A','B','C']){
    const forward=getEventCompanionMapForForceDispositions('Take and Hold','Purge the Foe',letter);
    const reversed=getEventCompanionMapForForceDispositions('Purge the Foe','Take and Hold',letter);
    assert.equal(forward,reversed);
  }
});

test('v1.4 p12 A is straight opposing short-edge zones in landscape; p14 C is stepped',()=>{
  const a=getEventCompanionMapLayout(...pair,'A');
  const b=getEventCompanionMapLayout(...pair,'B');
  const c=getEventCompanionMapLayout(...pair,'C');
  assert.deepEqual([a.page,b.page,c.page],[12,13,14]);
  assert.deepEqual([a.sourceVersion,b.sourceVersion??null,c.sourceVersion],['1.4',null,'1.4']);

  const aRed=bounds(points(a.deploymentZones.attackerDeployment));
  const aBlue=bounds(points(a.deploymentZones.defenderDeployment));
  assert.deepEqual(aRed,{minX:42,maxX:60,minY:0,maxY:44});
  assert.deepEqual(aBlue,{minX:0,maxX:18,minY:0,maxY:44});
  assert.deepEqual(a.objectivePositions['Attacker Home'],{x:49,y:33});
  assert.deepEqual(a.objectivePositions['Defender Home'],{x:11,y:11.1});
  assert.deepEqual(a.terrainGeometry.T1.points[0],{x:14,y:5});

  const cRed=bounds(points(c.deploymentZones.attackerDeployment));
  const cBlue=bounds(points(c.deploymentZones.defenderDeployment));
  assert.deepEqual(cRed,{minX:0,maxX:60,minY:30,maxY:44});
  assert.deepEqual(cBlue,{minX:0,maxX:60,minY:0,maxY:14});
  assert.ok(new Set(points(c.deploymentZones.attackerDeployment).map(p=>p.y)).has(36),'A/C stepped upper zone retains 8-inch and 14-inch depths');
  assert.ok(new Set(points(c.deploymentZones.defenderDeployment).map(p=>p.y)).has(8),'A/C stepped lower zone retains 8-inch and 14-inch depths');
  assert.deepEqual(c.objectivePositions['Attacker Home'],{x:49,y:34.9});
  assert.deepEqual(c.objectivePositions['Defender Home'],{x:10.9,y:9});
  assert.deepEqual(c.terrainGeometry.T1.points[0],{x:17.4,y:12});

  assert.deepEqual(b.objectivePositions['Attacker Home'],{x:50.4,y:35.7});
  assert.equal(b.terrainGeometry.T1.points[0].x,14);
  for(const layout of [a,b,c]){
    assert.equal(Object.keys(layout.terrainGeometry).length,16);
    assert.equal(Object.keys(layout.objectivePositions).length,6);
    assert.equal(layout.verified,true);
  }
});

test('A/C use v1.4 printed distances with device review pending',()=>{
  const expected = {
    12: [9,12,9,5,24,15,22,33,4,2,2,19,9,16,16,17,7,7,5],
    14: [5,5,10,4,5,10,6,24,23,14,16,16,17,10,5,5,5]
  };
  for(const page of [12,14]){
    const layout=getEventCompanionMapLayout(...pair,page===12?'A':'C');
    const overlay=buildCompleteTerrainPlacementOverlay(layout);
    assert.deepEqual(overlay.guides.map(g=>parseInt(g.value)),expected[page]);
    assert.equal(overlay.lines.length,expected[page].length);
    for (const [i,guide] of overlay.guides.entries()) {
      assert.ok(layout.terrainGeometry[guide.terrain]);
      const [x,y,x2,y2]=overlay.lines[i];
      assert.equal(Math.round(Math.hypot(x2-x,y2-y)),parseInt(guide.value));
      assert.ok(x>=0 && x<=60 && y>=0 && y<=44);
    }
    assert.match(eventCompanionTerrainPlacementReviewLabel(page),/DEVICE REVIEW PENDING/);
    assert.equal(byPage(page).terrainMeasurementStatus,'v1.4-transcribed-pending-device-review');
  }
  assert.ok(buildCompleteTerrainPlacementOverlay(getEventCompanionMapLayout(...pair,'B')).guides.length>0);
  assert.equal(byPage(13).sourceVersion,undefined);
});
