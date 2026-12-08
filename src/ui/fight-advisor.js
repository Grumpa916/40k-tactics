import { renderAllocationOutlook } from './advisor-allocation-outlook.js';
import { renderAdvisorAppliedRules } from './advisor-applied-rules.js';
import { renderAdvisorDamageReduction } from './advisor-damage-reduction.js';
import { renderFightAbilityImpact } from './fight-option-impact.js';
import { getFightOpportunityRecommendations } from "../rules/tactical-fight-opportunities.js";
import { escapeHtml } from "./combat-workspace.js";

export function fightAdvisory(attackerId, weaponId, targetId, state, weapons, perspectivePlayerId, { compact = false } = {}) {
  if (!attackerId || !weaponId || !targetId) return "";

  const weapon = weapons.find((item) => item.id === weaponId);
  if (!weapon) return "";

  const recommendations = getFightOpportunityRecommendations(state, {
    playerId: state.units.find(unit => unit.id === attackerId)?.ownerId ?? perspectivePlayerId,
    options: [{
      unitId: attackerId,
      targetUnitId: targetId,
      weapon
    }]
  });
  const recommendation = recommendations[0];
  if (!recommendation) return "";

  const expectedDamage = Number.isFinite(recommendation.expectedDamage)
    ? recommendation.expectedDamage.toFixed(1)
    : "—";
  const retaliationRange=recommendation.retaliationRange;
  const retaliation = retaliationRange?retaliationRange.min.toFixed(1)+'–'+retaliationRange.max.toFixed(1):recommendation.retaliationEstimateAvailable && Number.isFinite(recommendation.retaliationExpectedDamage)
    ? recommendation.retaliationExpectedDamage.toFixed(1)
    : "—";
  const survival = Number.isFinite(recommendation.targetSurvivalProbability)
    ? Math.round(recommendation.targetSurvivalProbability * 100) + "%"
    : "—";
  const destruction = Number.isFinite(recommendation.targetDestructionProbability)
    ? Math.round(recommendation.targetDestructionProbability * 100) + "%"
    : "—";
  const strategicLabel = recommendation.strategicContext?.label ?? "unknown";
  const scoringRole = recommendation.strategicContext?.scoringRole?.role ?? null;
  const objectiveSwing = recommendation.strategicContext?.objectiveSwing?.potentialFlip
    ? " · objective swing possible"
    : "";

  if (compact) return `
    <aside class="fight-advisory fight-advisory--compact" data-fight-advisory>
      <small class="fight-advisory__confidence">${escapeHtml(recommendation.confidence)} confidence</small>
      <p class="fight-advisory__recommendation"><strong>${escapeHtml(recommendation.recommendation ?? recommendation.reason)}</strong></p>
      <div class="fight-advisory__grid">
        <div><strong>${expectedDamage}</strong><span>${recommendation.damageModel==='mixed-shield-bounds'?'wound lower bound':'expected wounds removed'}</span></div>
        <div><strong>${retaliation}</strong><span>${retaliationRange?'retaliation bounds':'expected retaliation'}</span></div>
      </div>
      ${recommendation.retaliationReason?`<small>${escapeHtml(recommendation.retaliationReason)}</small>`:''}
      ${renderAllocationOutlook({allocation:recommendation.allocationImpact?.allocation})}
      ${renderFightAbilityImpact(state,recommendation)}
      ${renderAdvisorDamageReduction(recommendation.damageMitigation)}
      <details class="fight-advisory__more" data-view-key="fight-advisor-details">
        <summary>More analysis · survival, destruction &amp; rules</summary>
        <div class="fight-advisory__grid">
          <div><strong>${survival}</strong><span>${recommendation.damageModel==='mixed-shield-bounds'?'survival upper bound':'survival estimate'}</span></div>
          <div><strong>${destruction}</strong><span>${recommendation.damageModel==='mixed-shield-bounds'?'destruction lower bound':'destruction estimate'}</span></div>
        </div>
        <p><strong>Strategic value: ${escapeHtml(strategicLabel)}</strong>${scoringRole ? ` · ${escapeHtml(scoringRole.replaceAll("-", " "))}` : ""}${escapeHtml(objectiveSwing)}</p>
        ${renderAdvisorAppliedRules(recommendation.appliedRules)}
        <p>Uses known weapon profiles and wounds; Charge history, Fight order and approximate map positions are advisory only. Retaliation estimates reflect the strongest known eligible return attack across possible target survival outcomes, not every enemy attack added together. A dash means no estimate is established, not guaranteed safety. Confirm exact eligibility, abilities and results on the physical tabletop.</p>
      </details>
    </aside>
  `;
  return `
    <aside class="fight-advisory" data-fight-advisory>
      <div class="fight-section__heading">
        <h2>Fight Advisor</h2>
        <span class="fight-section__hint">${escapeHtml(recommendation.confidence)} confidence</span>
      </div>
      <div class="fight-advisory__grid">
        <div><strong>${expectedDamage}</strong><span>${recommendation.damageModel==='mixed-shield-bounds'?'wound lower bound':'expected wounds removed'}</span></div>
        <div><strong>${retaliation}</strong><span>${retaliationRange?'retaliation bounds':'expected retaliation'}</span></div>
        <div><strong>${survival}</strong><span>${recommendation.damageModel==='mixed-shield-bounds'?'survival upper bound':'survival estimate'}</span></div>
        <div><strong>${destruction}</strong><span>${recommendation.damageModel==='mixed-shield-bounds'?'destruction lower bound':'destruction estimate'}</span></div>
      </div>
      ${recommendation.retaliationReason?`<small>${escapeHtml(recommendation.retaliationReason)}</small>`:''}
      ${renderAllocationOutlook({allocation:recommendation.allocationImpact?.allocation})}
      ${renderFightAbilityImpact(state,recommendation)}
      ${renderAdvisorDamageReduction(recommendation.damageMitigation)}
      ${renderAdvisorAppliedRules(recommendation.appliedRules)}
      <p><strong>Strategic value: ${escapeHtml(strategicLabel)}</strong>${scoringRole ? ` · ${escapeHtml(scoringRole.replaceAll("-", " "))}` : ""}${escapeHtml(objectiveSwing)}</p>
      <p>${escapeHtml(recommendation.recommendation ?? recommendation.reason)}</p>
    </aside>
  `;
}

