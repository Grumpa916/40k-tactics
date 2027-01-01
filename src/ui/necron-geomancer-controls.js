import { getTectonicReverberationsWindow } from '../rules/necron-geomancer.js';
import { getNecronPinnedStatus } from '../rules/necron-pinned-status.js';
import { unitDisplayName } from './map-unit-labels.js';

const esc = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#039;');

export function renderTectonicReverberationsControls(state, playerId) {
  const window = getTectonicReverberationsWindow(state, playerId);
  if (!window) return '';
  const ready = window.sources.filter(source => !source.used);
  return `<details class="move-refine" data-view-key="necron-geomancer"><summary>Tectonic Reverberations · ${ready.length ? ready.length + ' ready' : 'recorded'}</summary>
    <p>In your Movement phase, each Geomancer can pin one visible enemy unit within 18″. Until the start of your next Movement phase: −2″ Move and −2 to Charge rolls.</p>
    ${window.sources.map(source => source.used ? `<p>${esc(unitDisplayName(state, source.id))}: recorded</p>` :
    `<form data-necron-geomancer="${esc(source.id)}"><strong>${esc(unitDisplayName(state, source.id))}</strong>
      <label>Target<select name="targetId">${window.targets.map(unit => `<option value="${esc(unit.id)}">${esc(unitDisplayName(state, unit))}</option>`).join('')}</select></label>
      <label><input type="checkbox" name="rangeConfirmed"> Within 18″</label>
      <label><input type="checkbox" name="visibilityConfirmed"> Visible at the table</label>
      <button type="submit"${window.targets.length ? '' : ' disabled'}>Pin target</button></form>`).join('')}</details>`;
}

export function renderNecronPinnedReminder(state, unit) {
  return unit && getNecronPinnedStatus(state, unit.id) ?
    '<p class="move-note"><strong>Pinned by Tectonic Reverberations:</strong> −2″ Move (minimum 1″), −2 to Charge rolls until the Necron player’s next Movement phase.</p>' : '';
}

export function readTectonicReverberations(form, playerId) {
  return { playerId, sourceId: form.getAttribute('data-necron-geomancer'),
    targetId: form.querySelector('[name="targetId"]')?.value,
    rangeConfirmed: form.querySelector('[name="rangeConfirmed"]')?.checked === true,
    visibilityConfirmed: form.querySelector('[name="visibilityConfirmed"]')?.checked === true };
}
