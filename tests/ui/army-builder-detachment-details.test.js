import test from 'node:test';
import assert from 'node:assert/strict';
import { renderDetachmentChecklist } from '../../src/ui/army-builder-options.js';

test('Army Builder detachment labels select and separate disclosures show loaded rules text', () => {
  const html = renderDetachmentChecklist('Adeptus Custodes', ['Solar Watch']);
  assert.match(html, /Tap a detachment name to select or clear it/);
  assert.match(html, /<label class="ab-detachment-select"><input[^>]+value="Solar Watch" checked/);
  assert.match(html, /<summary>Rules<\/summary>/);
  assert.match(html, /ab-detachment-details/);
  assert.match(html, /Solar Watch/);
  assert.match(html, /Talon Sortie/);
  assert.match(html, /Falls Back can remain eligible to charge/);
  assert.match(html, /Favoured Ka'tah: Calistus/);
});

test('detachment details show source-backed Tyranid rule summaries and keep missing source explicit', () => {
  const html = renderDetachmentChecklist('Tyranids', ['Ambush Predators']);
  assert.match(html, /Ambush Predators/);
  assert.match(html, /1 DP/);
  assert.match(html, /Disruption/);
  assert.match(html, /Mindhunger/);
  const unreviewed=renderDetachmentChecklist('Space Marines',['Anvil Siege Force']);
  assert.match(unreviewed, /Detachment rules text has not been loaded into the app yet/);
});
