import { getFormationObjectiveContribution } from '../rules/tactical-objective-swing.js';

// Presentation only: all arithmetic and Vexilla handling live in the shared rules resolver.
export function getMapFormationOcPresentation(state, unit) {
  const result = getFormationObjectiveContribution(state, unit);
  if (result.battleShocked) return { label: 'OC 0', description: 'Battle-shocked: no usable objective control in the recorded state.' };
  if (!result.members.length || result.effectiveOc==null) {
    return { label: 'OC ?', description: 'Formation objective control unknown: one or more surviving model counts or profiles are missing.' };
  }
  const total=result.effectiveOc;
  if (result.vexillaStatus==='conditional') return { label: 'OC ~' + total, description: 'Base recorded formation OC: ' + total + '. Vexilla bearer or modifier needs tabletop confirmation; not included.' };
  const estimated = result.confidence === 'low';
  return { label: 'OC ' + (estimated ? '~' : '') + total, description: (estimated ? 'Estimated' : 'Recorded') + ' formation OC: ' + total + '. Potential unit total; confirm untracked modifiers and models actually within objective range at the table.' };
}
