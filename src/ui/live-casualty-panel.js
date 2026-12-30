import { getCasualtyLoadoutState } from '../rules/live-casualty-loadout.js';
import { getLiveUnitVitals } from '../rules/live-unit-vitals.js';
import { isUnitBattleShocked } from '../rules/unit-status-summary.js';
import { getObeliskNodeControlSources } from '../rules/necron-obelisk-node.js';
import { getRequiredTunnellingHorrorsIngress } from '../rules/necron-tunnelling-horrors.js';

function esc(value) {
  return String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#039;');
}

function renderGlobalStateControls(state, unit, { compact = false, includeMapControls = true } = {}) {
  if (state?.battle?.status !== 'active') return '';
  const vitals = getLiveUnitVitals(state, unit);
  const controls = [];

  if (Number.isFinite(vitals.wounds)) {
    const atMaximum = Number.isFinite(vitals.woundCap) && vitals.wounds >= vitals.woundCap;
    controls.push(`<div><span><strong>${esc(vitals.wounds)}</strong>${Number.isFinite(vitals.woundCap) ? ` / ${esc(vitals.woundCap)}` : ''} W</span>` +
      `<button type="button" data-adjust-unit-wounds="-1" data-unit-id="${esc(unit.id)}"${vitals.wounds <= 0 ? ' disabled' : ''}>−1 W</button>` +
      `<button type="button" data-adjust-unit-wounds="1" data-unit-id="${esc(unit.id)}"${atMaximum ? ' disabled' : ''}>+1 W</button></div>`);
  }

  if (['deployed','reserves'].includes(unit.status)) {
    controls.push(`<div><button type="button" data-toggle-live-battle-shock data-unit-id="${esc(unit.id)}" aria-pressed="${String(isUnitBattleShocked(unit))}">` +
      `Battle-shock: ${isUnitBattleShocked(unit) ? 'On' : 'Off'}</button></div>`);
  }

  if (!compact && includeMapControls && unit.status === 'deployed') {
    controls.push(`<div><button type="button" data-live-map-reposition data-unit-id="${esc(unit.id)}">Reposition on map</button>` +
      `<button type="button" data-live-reserve-transfer="reserves" data-unit-id="${esc(unit.id)}">Move to reserves</button></div>`);
  } else if (!compact && includeMapControls && unit.status === 'reserves') {
    controls.push(`<div><button type="button" data-live-reserve-transfer="battlefield" data-unit-id="${esc(unit.id)}">Place on battlefield</button></div>`);
    if (getObeliskNodeControlSources(state, unit.ownerId).length)
      controls.push('<label><input type="checkbox" data-obelisk-placement-confirmed> Confirm Obelisk Node Control: if an enemy Geomancer is on an objective it controls, set up outside 12″ of that model.</label>');
    if (getRequiredTunnellingHorrorsIngress(state, unit.ownerId).some(item=>item.id===unit.id))
      controls.push('<label><input type="checkbox" data-tunnelling-ingress-confirmed> Confirm legal Ingress placement from a battlefield edge at the table.</label>');
  }

  if (!controls.length) return '';
  const content = `${controls.join('')}<span data-global-state-message></span>`;
  return compact ? `<div class="unit-state__controls" data-global-state-controls>${content}</div>` :
    `<details class="battle-context__test-controls" data-global-state-controls><summary>Adjust live state</summary>${content}</details>`;
}

export function renderLiveCasualtyStatus(state, unit, { compact = false, includeMapControls = true } = {}) {
  const globalControls = renderGlobalStateControls(state, unit, { compact, includeMapControls });
  const casualty = getCasualtyLoadoutState(state, unit);
  if (!casualty || !Number.isInteger(casualty.startingModels) || casualty.startingModels <= 1) {
    return { meta: '', controls: globalControls };
  }
  const current = Number.isInteger(casualty.currentModels) ? casualty.currentModels : casualty.startingModels;
  const meta = `<span>${esc(current)} / ${esc(casualty.startingModels)} models</span>`;
  if (!casualty.canRecordCasualty) {
    const vitals=getLiveUnitVitals(state,unit);
    if(unit.status==='deployed' && vitals.stormShields?.mixed && vitals.models!=null && vitals.models<vitals.startingModels && vitals.stormShields.activeShields==null)return {meta,controls:globalControls+'<small>Surviving Terminator shield loadout is unknown. Review the saved model identities before recording another casualty.</small>'};
    if(casualty.currentModels>0 && (unit?.metadata?.datasheetId??unit?.datasheetId)==='tyranids:hyperadapted-raveners' && unit.status==='deployed') {
      return {meta,controls:globalControls+'<small>Ravener survivor identities unresolved; review the saved battle before recording another casualty.</small>'};
    }
    return { meta, controls: globalControls };
  }

  let body = '';
  if (!casualty.requiresIdentity) {
    body = `<div><button type="button" data-record-casualty data-unit-id="${esc(unit.id)}">−1 model</button></div>`;
  } else if (!casualty.complexIdentity && casualty.slotChoices.length === 1) {
    const slot = casualty.slotChoices[0];
    body = `<span>Which model was removed?</span><div>${slot.choices.map((choice) =>
      `<button type="button" data-record-casualty data-unit-id="${esc(unit.id)}" data-casualty-slot-id="${esc(slot.id)}" data-casualty-selection="${esc(choice.name)}">− ${esc(choice.name)}</button>`
    ).join('')}</div>`;
  } else {
    const slots = casualty.slotChoices.map((slot) =>
      `<label>${esc(slot.id)}<select data-casualty-slot="${esc(slot.id)}">${slot.choices.map((choice) =>
        `<option value="${esc(choice.name)}">${esc(choice.name)} · ${esc(choice.quantity)} remaining</option>`
      ).join('')}</select></label>`
    ).join('');
    const optional = casualty.optionalChoices.map((item) =>
      `<label><input type="checkbox" data-casualty-optional="${esc(item.name)}"> Removed model had ${esc(item.name)}</label>`
    ).join('');
    body = `<div data-casualty-editor="${esc(unit.id)}"><span>Identify only the loadout on the removed model.</span>${slots}${optional}<div><button type="button" data-submit-casualty>Remove model</button></div><span data-casualty-message></span></div>`;
  }
  if (!casualty.complexIdentity) body += '<span data-casualty-message></span>';
  return {
    meta,
    controls: globalControls + (compact
      ? `<div class="unit-state__casualty" data-casualty-controls><strong>Models: ${meta}</strong>${body}</div>`
      : `<details class="battle-context__test-controls" data-casualty-controls><summary>Record casualty</summary>${body}</details>`)
  };
}
