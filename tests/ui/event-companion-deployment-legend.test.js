import test from 'node:test';
import assert from 'node:assert/strict';
import { renderBattlefieldMap } from '../../src/ui/battlefield-map.js';

test('setup map distinguishes attacker and defender deployment with a legend', () => {
  const state = { battlefieldMap: { missionSetup: {
    myDisposition: 'Take and Hold', opponentDisposition: 'Purge the Foe', layout: 'A'
  } } };
  const html = renderBattlefieldMap(state, { mode: 'planning', showUnits: false });
  assert.match(html, /<polygon[^>]+data-zone="attackerDeployment"/);
  assert.match(html, /<polygon[^>]+data-zone="defenderDeployment"/);
  assert.match(html, /battlefield-map__zone--attacker\{fill:rgba\(210,72,76/);
  assert.match(html, /battlefield-map__zone--defender\{fill:rgba\(72,145,210/);
  assert.match(html, /Attacker deployment/);
  assert.match(html, /Defender deployment/);
});
