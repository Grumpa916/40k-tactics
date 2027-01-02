import { getLiveEmbarkationChoices } from '../rules/live-embarkation.js';
import { getCombatFormationRoot } from '../rules/battle-unit-reference.js';
import { unitDisplayName } from './map-unit-labels.js';
import { escapeHtml as e } from './army-builder-html.js';
export function renderEmbarkationControls(state,passenger) {
  if(!passenger||passenger.status!=='deployed'||getCombatFormationRoot(state,passenger)?.id!==passenger.id||state.phase!=='movement')return '';
  const choices=getLiveEmbarkationChoices(state,passenger);
  if(!choices.length)return '';
  return '<details class="move-embark" data-view-key="live-embarkation"><summary style="min-height:44px">Embark / Re-embark</summary>'+
    '<p>After the unit’s move, board an eligible friendly transport. Attached Characters board with the unit.</p>'+
    '<label><input type="checkbox" data-embark-range> Every surviving model ended its move within 3″ of the transport on the tabletop</label>'+
    choices.map(choice=>'<div><button type="button" style="min-height:44px" data-embark-unit="'+e(passenger.id)+'" data-embark-transport="'+e(choice.transport.id)+'"'+(!choice.ok?' disabled':'')+'>Embark in '+e(unitDisplayName(state,choice.transport))+'</button><p>'+e(choice.ok?
      choice.spaces+' spaces needed · '+(choice.capacity-choice.used)+' available':choice.reason)+'</p></div>').join('')+'</details>';
}
