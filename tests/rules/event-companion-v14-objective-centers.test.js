import test from 'node:test';
import assert from 'node:assert/strict';
import { getEventCompanionMapLayout } from '../../src/rules/event-companion-map-catalog.js';

// Symbol centers measured on the official v1.4 PDF, pp. 12–14, after
// rotating the portrait diagrams clockwise. Coordinates are approximate inches
// in the app's 60 × 44 landscape, bottom-left coordinate system.
const landmarks = {
  A: [[11,11.1],[49,33],[32.9,22.6],[27.1,21.5],[22.2,36.1],[37.5,8]],
  B: [[9.7,8.2],[50.4,35.7],[26.8,24.5],[33,19.2],[10.2,34.5],[50,9.6]],
  C: [[10.9,9],[49,34.9],[27.9,24.9],[32.1,19.1],[10.9,30.8],[49,13.3]]
};
const names = ['Defender Home','Attacker Home','Central 1','Central 2','Expansion 1','Expansion 2'];
for (const [letter, coordinates] of Object.entries(landmarks)) {
  test('v1.4 Take and Hold versus Purge the Foe ' + letter + ' uses source symbol centers', () => {
    const layout = getEventCompanionMapLayout('Immovable Object','Unstoppable Force',letter);
    names.forEach((name,index) => {
      const [x,y] = coordinates[index], point = layout.objectivePositions[name];
      assert.ok(Math.hypot(point.x-x,point.y-y) <= 0.11, name);
    });
  });
}
