import { MURDERMIND, hasMurdermind, isMurdermindBearer, getNecronEnhancementNames, isMurdermind } from '../rules/necron-murdermind.js';
import { getRosterDetachmentNames } from '../rules/roster-detachment-selection.js';
import { escapeHtml as e } from './army-builder-html.js';

export function renderNecronEnhancementEditor(unit,roster) {
  const chosen=unit.unitUpgradeDraft??(getNecronEnhancementNames(unit)[0]??'');
  if(!isMurdermindBearer(unit)&&!chosen)return '';
  const available=isMurdermindBearer(unit)&&getRosterDetachmentNames(roster).includes('Cursed Legion');
  const elsewhere=(roster?.units??[]).some(other=>other.id!==unit.id&&hasMurdermind(other));
  return '<section class="ab-unit-upgrade" aria-label="Necron enhancements"><h4>Murdermind · Cursed Legion</h4>'+
    '<label>Enhancement<select data-unit-upgrade="'+e(unit.id)+'" style="min-height:44px;width:100%">'+
    '<option value="">None</option><option value="Murdermind"'+(isMurdermind(chosen)?' selected':'')+
    (!available||elsewhere?' disabled':'')+'>Murdermind · +15 pts'+(elsewhere?' · assigned elsewhere':'')+'</option>'+
    (chosen&&!isMurdermind(chosen)?'<option selected value="'+e(chosen)+'">'+e(chosen)+' · requires review</option>':'')+'</select></label>'+ 
    '<p class="ab-muted">'+e(MURDERMIND.description)+'</p>'+
    (!available?'<p class="ab-muted">Select Cursed Legion and an eligible Cryptek to enable Murdermind.</p>':'')+
    '<p class="ab-muted">Save unit changes before attaching. One Leader and one Support may share a Bodyguard. Detach from Destroyers before removing Murdermind.</p></section>';
}
