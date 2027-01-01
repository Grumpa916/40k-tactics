import { getTunnellingHorrorsWindow, getRequiredTunnellingHorrorsIngress } from '../rules/necron-tunnelling-horrors.js';
import { unitDisplayName } from './map-unit-labels.js';

const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#039;');

export function renderTunnellingHorrorsEndTurn(state) {
  const playerId = state.players?.find(player => player.id !== (state.activePlayer ?? state.battle?.activePlayerId))?.id;
  const window = getTunnellingHorrorsWindow(state, playerId);
  if (!window) return '';
  return `<section class="battle-tunnelling-horrors" aria-label="Tunnelling Horrors"><h3>Tunnelling Horrors</h3>
    <p>At the end of the opponent’s turn, an unengaged Ophydian Destroyers unit may enter Strategic Reserves. It must make an Ingress move in its next Movement phase, even in its first turn.</p>
    ${window.units.map(unit => `<form data-tunnelling-horrors="${esc(unit.id)}" data-tunnelling-player="${esc(playerId)}">
      <strong>${esc(unitDisplayName(state, unit.id))}</strong>
      ${unit.engaged ? '<p>Recorded as engaged; resolve that before using this ability.</p>' : '<label><input type="checkbox" name="unengagedConfirmed"> Confirm unengaged at the table</label>'}
      <button type="submit"${unit.engaged?' disabled':''}>Send to Strategic Reserves</button></form>`).join('')}</section>`;
}

export function renderTunnellingIngressReminder(state, playerId) {
  const pending = getRequiredTunnellingHorrorsIngress(state, playerId);
  if (!pending.length) return '';
  return `<section class="move-refine" role="status" data-tunnelling-ingress-reminder><strong>Tunnelling Horrors · Ingress required now</strong>
    <p>Place each unit from Strategic Reserves before ending Movement. Confirm the usual Ingress position at the table; this works even in your first turn.</p>
    ${pending.map(unit => `<button type="button" data-map-reserve-select="${esc(unit.id)}">Select ${esc(unitDisplayName(state, unit.id))}</button>`).join('')}</section>`;
}
