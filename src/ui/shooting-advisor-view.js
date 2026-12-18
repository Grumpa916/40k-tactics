import { renderAllocationOutlook } from './advisor-allocation-outlook.js';
import { unitDisplayName } from './map-unit-labels.js';
import { renderFullAttackAdvisor } from './full-attack-advisor.js';
import { bindCompactFullAttack } from './full-attack-compact-view.js';
import { renderAdvisorAppliedRules } from './advisor-applied-rules.js';
import { renderAdvisorDamageReduction } from './advisor-damage-reduction.js';
import { getShootingTargetComparison } from '../rules/tactical-shooting-comparison.js';
import { getAttackDamageForecast } from '../rules/attack-damage-forecast.js';
import { escapeHtml } from './combat-workspace.js';
import { renderAdvisorDecisionSummary } from './advisor-decision-summary.js';

export function shootingTargetComparisonCards(attackerId, weaponId, selectedTargetId, state, weapons, perspectivePlayerId, comparison = null) {
  if (!attackerId || !weaponId || !perspectivePlayerId) return '<p class="shoot-tabletop__empty-advice">Choose a shooter and weapon to compare targets.</p>';
  const weapon = weapons.find((item) => item.id === weaponId);
  if (!weapon) return '<p class="shoot-tabletop__empty-advice">Choose a valid ranged weapon to compare targets.</p>';
  const result = comparison ?? getShootingTargetComparison(state, { playerId: state.units.find(unit => unit.id === attackerId)?.ownerId ?? perspectivePlayerId, attackerId, weapon });
  if (!result.comparisons.length) return '<p class="shoot-tabletop__empty-advice">No eligible targets are available for comparison.</p>';
  const cards = result.comparisons.map((item) => {
    const destroy = Number.isFinite(item.destructionProbability) ? Math.round(item.destructionProbability * 100) + '%' : '—';
    const expected = Number.isFinite(item.expectedDamage) ? item.expectedDamage.toFixed(1) : '—';
    const unavailable = !Number.isFinite(item.expectedDamage)
      ? '<small role="note">Forecast unavailable: '+escapeHtml(item.allocationReason ?? 'Check target model and wound totals.')+'</small>'
      : '';
    const primaryStrategy = item.strategicContext?.primaryStrategy;
    const mission = primaryStrategy?.active && primaryStrategy.nextKillVpLeverage > 0
      ? `kill +${primaryStrategy.nextKillVpLeverage} VP`
      : item.secondaryMissionImpact?.score >= item.primaryMissionImpact?.score
        ? item.secondaryMissionImpact?.label ?? 'none'
        : item.primaryMissionImpact?.label ?? 'none';
    return `<button type="button" class="shoot-tabletop__comparison${item.targetUnitId === selectedTargetId ? ' is-selected' : ''}" data-advisor-target="${escapeHtml(item.targetUnitId)}">
      <span><strong>#${item.rank} ${escapeHtml(state.units?.some(u=>u.id===item.targetUnitId)?unitDisplayName(state,item.targetUnitId):item.targetName)}</strong><small>${escapeHtml(item.recommendation)}</small>${unavailable}</span>
      <span class="shoot-tabletop__comparison-stats"><b>${expected}</b><small>${item.damageModel==='mixed-shield-bounds'?'wound lower bound':'wounds removed'}</small><b>${destroy}</b><small>${item.damageModel==='mixed-shield-bounds'?'kill lower bound':'kill estimate'}</small><b>${escapeHtml(mission)}</b><small>mission</small></span>
    </button>`;
  });
  return '<div class="shoot-tabletop__comparison-list">' + cards.slice(0,3).join('') +
    (cards.length > 3 ? '<details data-comparison-more><summary>More targets (' + (cards.length-3) + ')</summary>' + cards.slice(3).join('') + '</details>' : '') + '</div>';
}

export function shootingAdvisory(attackerId, weaponId, targetId, state, weapons, perspectivePlayerId, { openDetails = false, comparison = null, deferFullAttack = false } = {}) {
  if (!attackerId || !weaponId || !targetId || !perspectivePlayerId) return "";
  const weapon = weapons.find((item) => item.id === weaponId);
  if (!weapon) return "";
  const result = comparison ?? getShootingTargetComparison(state, { playerId: state.units.find(unit => unit.id === attackerId)?.ownerId ?? perspectivePlayerId, attackerId, weapon });
  const recommendation = result.comparisons.find((item) => item.targetUnitId === targetId);
  if (!recommendation) return "";
  const expected = Number.isFinite(recommendation.expectedDamage) ? recommendation.expectedDamage.toFixed(1) : "—";
  const expectedOrMore = Number.isFinite(recommendation.probabilityAtLeastExpectedDamage)
    ? Math.round(recommendation.probabilityAtLeastExpectedDamage * 100) + "%"
    : "—";
  const destruction = Number.isFinite(recommendation.destructionProbability)
    ? Math.round(recommendation.destructionProbability * 100) + "%"
    : "—";
  const primaryImpact = recommendation.primaryMissionImpact?.label ?? "none";
  const secondaryImpact = recommendation.secondaryMissionImpact?.label ?? "none";
  const threat = recommendation.recentThreat?.label ?? "none";
  const primaryStrategy = recommendation.strategicContext?.primaryStrategy ?? null;
  const impact = recommendation.impactClassification === "unknown"
    ? "Unknown"
    : recommendation.impactClassification.replaceAll("-", " ");
  const confidence = recommendation.confidence ? recommendation.confidence : "low";
  const rangeConfidence = recommendation.rangeConfidence ? recommendation.rangeConfidence : "low";
  const unresolved = recommendation.secondaryMissionImpact?.unresolvedMissions ?? [];
  const blastBonus = recommendation.damageDistribution?.contextualAbilities?.blastBonus;
  const baseAttacks = weapon?.characteristics?.attacks;
  const blastSummary = Number.isInteger(blastBonus) && blastBonus>0 && Number.isInteger(baseAttacks)
    ? 'Blast attack pool: '+baseAttacks+' base + '+blastBonus+' = '+(baseAttacks+blastBonus)+' attacks against this target.'
    : '';
  const forecastWarning = !Number.isFinite(recommendation.expectedDamage)
    ? 'Model-aware forecast unavailable: '+(recommendation.allocationReason ?? 'Check target model and wound totals in Correct target status.')
    : '';
  return `
    <aside class="shoot-advisory" data-shoot-advisory>
      <div class="shoot-advisory__heading"><h3>Shooting Advisor</h3><span>${escapeHtml(recommendation.rangeStatus)} range</span></div>
      ${primaryStrategy?.active ? `<p><strong>${escapeHtml(primaryStrategy.missionName)}:</strong> ${escapeHtml(primaryStrategy.reason)}</p>` : ''}
      ${blastSummary ? `<p role="note">${escapeHtml(blastSummary)}</p>` : ''}
      ${forecastWarning ? `<p role="status">${escapeHtml(forecastWarning)}</p>` : ''}
      <div class="shoot-advisory__grid">
        <div><strong>${expected}</strong><span>${recommendation.damageModel==='mixed-shield-bounds'?'wound lower bound':'expected wounds removed'}</span></div>
        <div><strong>${expectedOrMore}</strong><span>chance of ${escapeHtml(recommendation.expectedDamageThreshold ?? "expected")}+ wounds removed</span></div>
        <div><strong>${destruction}</strong><span>${recommendation.damageModel==='mixed-shield-bounds'?'destruction lower bound':'destruction estimate'}</span></div>
      </div>
      ${deferFullAttack ? '<div data-shoot-full-attack-host><button type="button" data-shoot-full-attack-request>Calculate Full Attack · shot → charge → fight</button><small>Optional combined forecast. Shooting estimates above remain available immediately.</small></div>' : ''}
      ${renderAllocationOutlook({allocation:recommendation.allocation})}
      ${renderAdvisorDecisionSummary(recommendation)}
      ${!deferFullAttack ? renderFullAttackAdvisor(state, { attackerId, targetId, weapon, shooting: recommendation, mapDistance: recommendation.targetDistance }) : ''}
      ${renderAdvisorDamageReduction(recommendation.damageDistribution?.contextualAbilities)}
      ${renderAdvisorAppliedRules(recommendation.damageDistribution?.contextualAbilities?.appliedRules)}
      <details class="shoot-advisory__details" data-view-key="shoot-assumptions" ${openDetails ? "open" : ""}><summary>Advisor assumptions &amp; detail</summary>
      <div class="shoot-advisory__grid">        <div><strong>${escapeHtml(primaryImpact)}</strong><span>Primary impact</span></div>
        <div><strong>${escapeHtml(secondaryImpact)}</strong><span>Secondary impact</span></div>
        <div><strong>${escapeHtml(threat)}</strong><span>recent threat</span></div>
        <div><strong>${escapeHtml(impact)}</strong><span>outcome profile</span></div>
      </div>
        ${primaryStrategy?.active ? `<p>${(primaryStrategy.summary ?? []).map(escapeHtml).join(' · ')}</p>` : ''}
        ${recommendation.gameStrategy?.reason ? `<p>${escapeHtml(recommendation.gameStrategy.reason)}</p>` : ''}
        <p>${escapeHtml(recommendation.primaryMissionImpact?.reason ?? "")}</p>
        <p>${escapeHtml(recommendation.secondaryMissionImpact?.reason ?? "")}</p>
        <p>${escapeHtml(recommendation.recentThreat?.reason ?? "")}</p>
        ${unresolved.length ? `<p>Not used for ranking until verified: ${escapeHtml(unresolved.join(", "))}.</p>` : ""}
        <small>${(recommendation.assumptions ?? []).map(escapeHtml).join(" · ")}</small>
      </details>
      <small>Advisor confidence: ${escapeHtml(confidence)} · Range confidence: ${escapeHtml(rangeConfidence)}</small>
    </aside>
  `;
}

export function shootingDamageForecast(attackerId, weaponId, targetId, state, weapons) {
  if (!attackerId || !weaponId || !targetId) return "";
  const weapon = weapons.find((item) => item.id === weaponId);
  if (!weapon) return "";
  const forecast = getAttackDamageForecast(state, { attackerId, targetId, weapon, includeAllocation:true });
  if (!forecast) {
    return `
      <aside class="shoot-advisory" data-shoot-damage-forecast>
        <div class="shoot-advisory__heading"><h3>Damage outlook</h3><span>table result remains authoritative</span></div>
        <p>Expected damage is unavailable because one or more saved combat characteristics are incomplete.</p>
      </aside>
    `;
  }
  const expected = forecast.expectedDamage.toFixed(1);
  const thresholdChance = Math.round(forecast.probabilityAtLeastThreshold * 100) + "%";
  const anyDamageChance = Math.round(forecast.probabilityAnyDamage * 100) + "%";
  return `
    <aside class="shoot-advisory" data-shoot-damage-forecast>
      <div class="shoot-advisory__heading"><h3>Damage outlook</h3><span>baseline probability</span></div>
      <div class="shoot-advisory__grid">
        <div><strong>${escapeHtml(expected)}</strong><span>expected damage</span></div>
        <div><strong>${escapeHtml(thresholdChance)}</strong><span>chance of ${escapeHtml(forecast.thresholdDamage)}+ damage</span></div>
        <div><strong>${escapeHtml(anyDamageChance)}</strong><span>chance to cause any damage</span></div>
      </div>
      ${renderAllocationOutlook(forecast)}
      ${renderAdvisorDamageReduction(forecast)}
      ${renderAdvisorAppliedRules(forecast.appliedRules)}
      <small>Uses saved profiles and known weapon characteristics. Exact tabletop modifiers and dice remain authoritative.</small>
    </aside>
  `;
}


// Full Attack may evaluate several charge, casualty and retaliation scenarios.
// It is optional in live Shooting; do not run it as a side effect of rendering.
export function bindShootingFullAttack(container, state, {attackerId, targetId, weapon, comparison, render = renderFullAttackAdvisor} = {}) {
  const request=container.querySelector?.('[data-shoot-full-attack-request]');
  const host=container.querySelector?.('[data-shoot-full-attack-host]');
  const recommendation=comparison?.comparisons?.find(item=>item.targetUnitId===targetId);
  if(!request || !host || !attackerId || !targetId || !weapon || !recommendation)return;
  request.addEventListener('click',()=>{
    request.disabled=true;
    try {
      host.innerHTML=render(state,{attackerId,targetId,weapon,shooting:recommendation,mapDistance:recommendation.targetDistance},{compact:true});
      bindCompactFullAttack(host);
    } catch(error) {
      request.disabled=false;
      const note=host.querySelector?.('small');
      if(note)note.textContent='Full Attack unavailable. Review the combat profiles and try again.';
    }
  });
}
