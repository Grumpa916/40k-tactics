import { inspectAttackDamageForecast } from '../rules/attack-damage-forecast.js';
import { getIncomingDamageComparison } from '../rules/incoming-damage-comparison.js';
import { escapeHtml } from './combat-workspace.js';
import { renderAdvisorAppliedRules } from './advisor-applied-rules.js';
import { renderAdvisorDamageReduction } from './advisor-damage-reduction.js';
import { renderAdvisorOptionImpact } from './advisor-option-impact.js';
import { renderAllocationOutlook } from './advisor-allocation-outlook.js';

const damage = value => Number.isFinite(value) ? value.toFixed(1) : '—';

const percent = value => Math.round(value * 100) + '%';
const metric = (value,label) => `<div><strong>${value}</strong> <span>${label}</span></div>`;

function incomingOutlook(forecast) {
  const allocation = forecast.allocation;
  const raw = metric(damage(forecast.expectedDamage),'Raw damage');
  const any = metric(percent(forecast.probabilityAnyDamage),'Chance of any damage');
  if (allocation?.available && allocation.model === 'uniform-no-spillover') {
    return `<div class="incoming-metrics">
      ${metric(damage(allocation.expectedDamage),'Expected wounds removed')}
      ${metric(percent(allocation.destructionProbability),'Unit destruction')}
      ${any}
      ${raw}
    </div><small>Single weapon, uniform defenses. Raw damage includes excess damage.</small>`;
  }
  // Preserve separate Precision scenarios, shield ranges and explicit reasons
  // when the allocation order or surviving models are uncertain.
  return `${renderAllocationOutlook(forecast)}
    <div class="incoming-metrics">${raw}${any}</div>
    <small>Raw estimate before model allocation.</small>`;
}

export function renderIncomingDamageForecast(state, { attackerId = null, targetId = null, weapon = null } = {}) {
  if (!attackerId || !targetId || !weapon) {
    return '<p>Select the attacking unit, weapon and your targeted unit to estimate incoming damage.</p>';
  }
  const comparison = getIncomingDamageComparison(state, { attackerId, targetId, weapon });
  if (!comparison) {
    const diagnostic=inspectAttackDamageForecast(state,{attackerId,targetId,weapon});
    return '<p>Incoming damage estimate unavailable: '+escapeHtml(diagnostic.reason??'Defensive comparison unavailable.')+'</p><small>Record actual tabletop damage normally.</small>';
  }

  const active = comparison.mode === 'active';
  const activeImpact = active ? renderAdvisorOptionImpact({
    title:'Recorded defensive effects',
    baseline:comparison.before,
    options:[{id:'active-defences',label:'Recorded protection',expectedDamage:comparison.after,cost:comparison.effects.join(' · ')}],
    metric:'raw incoming damage',lowerIsBetter:true,
    note:'Already active. This comparison removes known temporary effects for the baseline; it does not change the recorded game.'
  }) : '';
  const previewImpact = !active && comparison.previews?.length ? renderAdvisorOptionImpact({
    title:'Defensive options · what changes?',
    baseline:comparison.forecast.expectedDamage,
    options:comparison.previews.map(item=>({
      id:item.id,label:item.label,expectedDamage:item.after,cost:item.cost
    })),
    metric:'raw incoming damage',lowerIsBetter:true,
    note:'Each option is an independent preview from current defenses. No CP or Ka’tah readiness has been spent. Confirm the tabletop trigger.'
  }) : '';

  return `<div class="shoot-advisory incoming-damage-forecast" data-incoming-damage-forecast>
    ${incomingOutlook(comparison.forecast)}
    ${activeImpact}
    ${previewImpact}
    ${renderAdvisorDamageReduction({
      damageCharacteristic: comparison.forecast.damageCharacteristic,
      damageReduction: comparison.forecast.damageReduction,
      appliedRules: comparison.forecast.appliedRules
    })}
    ${renderAdvisorAppliedRules(comparison.forecast.appliedRules)}
    <small>Record actual damage once after resolving the attack.</small>
  </div>`;
}
