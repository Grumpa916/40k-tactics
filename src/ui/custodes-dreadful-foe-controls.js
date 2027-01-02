import { hasThreeDetachment, getDreadfulFoe } from '../rules/custodes-three-detachment-context.js';
import { getCombatFormationRoot } from '../rules/battle-unit-reference.js';
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#039;");
export function renderDreadfulFoeControls(state,playerId) {
  if(state.battle?.status!=='active'||!hasThreeDetachment(state,playerId,'Auric Champions')) return '';
  const own=(state.activePlayer??state.battle.activePlayerId)===playerId;
  const selected=(state.history??[]).some(event=>event.type==='custodes.dreadful_foe_selected' &&
    event.payload?.playerId===playerId && event.payload?.turn===state.turn);
  const foe=getDreadfulFoe(state,playerId);
  if(state.phase!=='command'||!own) return foe?'<p>Assemblage of Might · Dreadful foe: '+esc(foe.name)+'</p>':'';
  if(selected) return '<p>Assemblage of Might · '+esc(foe?.name??'No foe selected')+'</p>';
  const enemies=(state.units??[]).filter(unit=>unit.ownerId!==playerId && unit.status==='deployed' &&
    getCombatFormationRoot(state,unit)?.id===unit.id);
  return '<details class="venatari-ability-controls" open><summary>Assemblage of Might · choose dreadful foe</summary>'+
    '<form data-dreadful-foe-form data-player-id="'+esc(playerId)+'"><label>Enemy formation<select name="targetId">'+
    '<option value="">No foe selected</option>'+enemies.map(unit=>'<option value="'+esc(unit.id)+'">'+esc(unit.name)+'</option>').join('')+
    '</select></label><small>Custodes Character attacks against this foe gain +1 to Wound until your next Command phase.</small>'+
    '<button type="submit">Record choice</button></form></details>';
}
