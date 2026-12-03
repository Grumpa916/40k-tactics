import { getEmergencyCasualtyDetails } from '../rules/emergency-disembark-casualties.js';
import { COMMAND_TYPES } from '../commands/game-commands.js';
import { getPendingEmergencyDisembarks, getEmergencyDisembarkBlock } from '../rules/emergency-disembark.js';
import { getLiveUnitVitals } from '../rules/live-unit-vitals.js';
import { getCommandRerollBlock } from '../engine/command-reroll-transitions.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const field = (name, label, attrs = '') => '<label style="display:grid;gap:4px">' + label + '<input style="min-height:40px" type="number" data-emergency-field="' + name + '" ' + attrs + '></label>';

export function renderEmergencyDisembarkPanel(state) {
  const pending = getPendingEmergencyDisembarks(state);
  if (!pending.length) return '';
  return '<section data-emergency-disembark-panel aria-label="Emergency Disembark" style="position:relative;padding:12px;border:2px solid #b98939;border-radius:8px;max-height:42vh;overflow:auto;background:var(--panel-bg,#25282e);color:#f5f5f5">' +
    '<h2 style="margin:0">Emergency Disembark required (' + pending.length + ')</h2>' +
    '<p>Resolve passengers immediately after their transport is destroyed, before continuing the battle. Use physical dice and confirm legal tabletop placement.</p>' +
    pending.map(unit => {
      const transport = state.units.find(item => item.id === unit.transportId);
      const blocked = getEmergencyDisembarkBlock(state, unit.id);
      const heading = esc(unit.name ?? unit.id) + ' · ' + esc(transport?.name ?? unit.transportId);
      if (blocked) return '<article><strong>' + heading + '</strong><p role="alert">' + esc(blocked) + ' Do not bypass with ordinary placement. Undo the destruction if it was entered in error.</p></article>';
      const {models,wounds} = getLiveUnitVitals(state,unit);
      const casualty = getEmergencyCasualtyDetails(state,unit);
      const casualtyMarkup = (casualty.models.length || casualty.selections.length)
        ? '<details><summary>Casualties and surviving wargear (if models were lost)</summary>' +
          (casualty.models.length ? '<p>Select the tracked models that were lost (not required if all died).</p>' +
            casualty.models.map((model,i)=>'<label style="display:block;min-height:40px"><input type="checkbox" data-emergency-removed-model="' + esc(model.id) + '"> Model ' + (i+1) + ' (' + esc(model.id) + ')</label>').join('') : '') +
          (casualty.selections.length ? '<p>For partial model losses, confirm the remaining quantity of every listed item.</p>' +
            casualty.selections.map(item=>'<label style="display:grid;gap:4px">' + esc(item.name) + ' (before: ' + item.quantity + ')<input type="number" min="0" max="' + item.quantity + '" step="1" data-emergency-surviving-selection="' + esc(item.key) + '" style="min-height:40px"></label>').join('') : '') + '</details>' : '';
      const rerollBlock = getCommandRerollBlock(state,{unitId:unit.id,rollType:'hazard',hazardContext:'emergency-disembark'});
      return '<details open data-emergency-passenger="' + esc(unit.id) + '"><summary style="min-height:40px"><strong>' + heading + '</strong> · ' + models + ' models / ' + wounds + ' wounds</summary>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:8px">' +
        field('failedRolls','Failed hazard dice (1–2)','min="0" max="' + models + '" step="1"') +
        (rerollBlock ? '<p>Command Re-roll unavailable: ' + esc(rerollBlock) + '</p>' : field('rerollResult','Optional re-roll result (1 CP)','min="1" max="6" step="1"') +
          '<label><input type="checkbox" data-emergency-check="rerollConfirmed"> One failed die, not previously re-rolled</label>') +
        field('actualHazardDamage','Actual hazard wounds lost','min="0" max="' + wounds + '" step="1"') +
        field('remainingModels','Surviving models','min="0" max="' + models + '" step="1"') +
        field('remainingWounds','Surviving wounds','min="0" max="' + wounds + '" step="1"') +
        field('x','Map X (inches)','min="0" max="60" step="any"') +
        field('y','Map Y (inches)','min="0" max="44" step="any"') + '</div>' +
        casualtyMarkup + '<p>Place each surviving model wholly within 6 inches and as close as possible to the destroyed transport. If unengaged placement is impossible, engaged placement is permitted by the current erratum. Models that still cannot be placed are destroyed. Enter the approximate map position; leave coordinates blank if no models survive.</p>' +
        '<label style="display:block"><input type="checkbox" data-emergency-check="timingConfirmed"> Immediate destruction window and physical hazard results confirmed</label>' +
        '<label style="display:block"><input type="checkbox" data-emergency-check="placementConfirmed"> Legal placement or complete destruction confirmed</label>' +
        '<button style="min-height:44px" type="button" data-emergency-resolve>Record Emergency Disembark</button><p role="alert" data-emergency-error></p></details>';
    }).join('') + '</section>';
}

export function emergencyDisembarkControlCommand(root) {
  const value = name => root.querySelector('[data-emergency-field="' + name + '"]')?.value;
  const check = name => root.querySelector('[data-emergency-check="' + name + '"]')?.checked === true;
  const number = (name, optional = false) => {
    const raw = value(name);
    if (raw == null || String(raw).trim() === '') {
      if (optional) return null;
      throw new Error('Enter ' + name + ' before recording.');
    }
    const n = Number(raw);
    if (!Number.isFinite(n)) throw new Error('Invalid ' + name + '.');
    return n;
  };
  const remainingModels = number('remainingModels');
  const removedModelIds = Array.from(root.querySelectorAll?.('[data-emergency-removed-model]:checked') ?? [], input=>input.getAttribute('data-emergency-removed-model'));
  const entries = Array.from(root.querySelectorAll?.('[data-emergency-surviving-selection]') ?? []);
  const survivingSelections = entries.some(input=>String(input.value??'').trim()!=='')
    ? Object.fromEntries(entries.map(input=>[input.getAttribute('data-emergency-surviving-selection'),String(input.value??'').trim()===''?null:Number(input.value)])) : null;
  return {type:COMMAND_TYPES.RESOLVE_EMERGENCY_DISEMBARK,payload:{
    unitId:root.getAttribute('data-emergency-passenger'),failedRolls:number('failedRolls'),
    rerollResult:number('rerollResult',true),rerollConfirmed:check('rerollConfirmed'),
    actualHazardDamage:number('actualHazardDamage'),remainingModels,remainingWounds:number('remainingWounds'),
    position:remainingModels ? {x:number('x'),y:number('y')} : null,
    timingConfirmed:check('timingConfirmed'),placementConfirmed:check('placementConfirmed'),removedModelIds,survivingSelections
  }};
}
