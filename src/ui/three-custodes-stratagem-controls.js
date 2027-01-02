import { getThreeCustodesStratagemOpportunities } from '../rules/three-custodes-stratagem-opportunities.js';
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#039;");
export function renderThreeCustodesControls(state,{playerId,stratagemId}={}) {
  const entries=getThreeCustodesStratagemOpportunities(state,{playerId,stratagemId});
  if(!entries.length) return '<p>No eligible unit is identified for this timing.</p>';
  return entries.map(entry=>{
    if(!entry.available) return '<p>'+esc(entry.unitName)+' · '+esc(entry.blockedReason)+'</p>';
    return '<details class="venatari-ability-controls"><summary>'+esc(entry.unitName)+' · '+esc(entry.cpCost)+' CP</summary>'+
      '<form data-custodes-detachment-stratagem-form data-detachment-stratagem-id="'+esc(stratagemId)+'" data-detachment-stratagem-player="'+esc(playerId)+'">'+
      '<input type="hidden" name="unitId" value="'+esc(entry.unitId)+'">'+
      (stratagemId==='gilded-champion'?'<label>Datasheet ability just used<input name="abilityName" maxlength="120" required></label>':'')+
      (stratagemId==='rapid-reactions'?'<input type="hidden" name="enemyUnitId" value="'+esc(entry.enemyUnitId)+'">':'')+
      '<label><input type="checkbox" name="timingConfirmed" required> I confirm the exact trigger and target eligibility at the table.'+
      (stratagemId==='rapid-reactions'?' This enemy was engaged with this unit at the start of the phase.':'')+'</label>'+
      '<label><input type="checkbox" name="unitLimitConfirmed" required> No other Stratagem targeted this unit this phase.</label>'+
      '<small>'+esc(entry.effect)+' Resolve tabletop rolls and moves separately.</small>'+
      '<button type="submit">Spend '+esc(entry.cpCost)+' CP · '+esc(entry.title)+'</button></form></details>';
  }).join('');
}
