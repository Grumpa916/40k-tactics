import { getEternityGateWindow } from '../rules/necron-eternity-gate.js';
import { getObeliskNodeControlSources } from '../rules/necron-obelisk-node.js';
import { unitDisplayName } from './map-unit-labels.js';

const esc = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#039;');

export function renderEternityGateControls(state, playerId) {
  const window = getEternityGateWindow(state, playerId);
  if (!window) return '';
  const unused = window.sources.filter(source => !source.used);
  const obelisk = getObeliskNodeControlSources(state, playerId).length > 0;
  return `<details class="move-refine" data-view-key="necron-eternity-gate"><summary>Eternity Gate · ${unused.length ? unused.length + ' ready' : 'recorded'}</summary>
    <p>After round 1, one friendly Necrons Infantry unit can ingress from Strategic Reserves or be repositioned through the Monolith. Place it wholly within 6″ of the Monolith and unengaged, including in enemy deployment. It cannot charge this turn.</p>
    ${window.sources.map(source => source.used ? `<p>${esc(unitDisplayName(state, source.id))}: recorded</p>` :
    `<form data-necron-eternity-gate="${esc(source.id)}"><strong>${esc(unitDisplayName(state, source.id))}</strong>
      <label>Infantry unit<select name="unitId">${window.targets.map(unit => `<option value="${esc(unit.id)}">${esc(unitDisplayName(state, unit))} · ${unit.status === 'reserves' ? 'reserves' : 'battlefield'}</option>`).join('')}</select></label>
      <label><input type="checkbox" name="withinSixConfirmed"> Wholly within 6″ of Monolith</label>
      <label><input type="checkbox" name="unengagedConfirmed"> Final placement unengaged</label>
      ${obelisk ? '<label><input type="checkbox" name="obeliskPlacementConfirmed"> Confirm opposing Geomancer reserve restriction at the table</label>' : ''}
      <button type="submit"${window.targets.length ? '' : ' disabled'}>Choose map destination</button></form>`).join('')}</details>`;
}

export function readEternityGateSelection(form, playerId) {
  return { playerId, sourceId: form.getAttribute('data-necron-eternity-gate'),
    unitId: form.querySelector('[name="unitId"]')?.value,
    withinSixConfirmed: form.querySelector('[name="withinSixConfirmed"]')?.checked === true,
    unengagedConfirmed: form.querySelector('[name="unengagedConfirmed"]')?.checked === true,
    obeliskPlacementConfirmed: form.querySelector('[name="obeliskPlacementConfirmed"]')?.checked === true };
}
