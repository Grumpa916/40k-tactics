import { renderMapReserveTray } from './map-reserve-tray.js';
import { deploymentUnits, formationFor } from '../rules/event-preparation.js';
import { deploymentWorkspaceSummary, deploymentWorkspaceIssues } from '../rules/deployment-workspace.js';
import { getSecondaryMissionMode } from '../rules/secondary-mission-lifecycle.js';
import { getDeploymentTransports, getDeploymentTransportChoices, getDeploymentTransportOccupancy, assessDeploymentEmbarkation } from '../rules/deployment-transport-eligibility.js';
import { assessReserveEmbarkedPlacement } from '../rules/reserve-embarked-placement.js';
import { unitChoiceLabel } from './army-unit-choice-label.js';
import { renderPhaseArmyRoster } from './phase-army-roster.js';
import { renderGrandIllusionControls } from './necron-grand-illusion-controls.js';
import { renderEmptyTransportExceptions } from './empty-transport-exceptions.js';
export const escapeDeploymentText = value => String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const esc=escapeDeploymentText;


function renderTransportAssignments(state,open) {
  const transports=getDeploymentTransports(state);
  if(!transports.length)return '';
  const passengers=deploymentUnits(state).filter(unit=>!transports.some(t=>t.id===unit.id) &&
    (getDeploymentTransportChoices(state,unit).length || formationFor(state,unit).kind==='embarked'));
  const capacity=transports.map(t=>{
    const slots=getDeploymentTransportOccupancy(state,t);
    return '<p>'+esc(unitChoiceLabel(t, state.units))+ ' · '+(slots?slots.used+' / '+slots.capacity+' spaces used':'capacity not yet verified — tabletop review required')+'</p>';
  }).join('');
  const controls=passengers.map(unit=>{
    const selected=formationFor(state,unit).transportId??'';
    const choices=getDeploymentTransportChoices(state,unit);
    const current=selected && !choices.some(t=>t.id===selected)
      ? '<option value="'+esc(selected)+'" selected disabled>Current assignment invalid — select another</option>' : '';
    return '<label>'+esc(unitChoiceLabel(unit, state.units))+'<select data-deploy-transport="'+esc(unit.id)+'">'+
      '<option value="">Not embarked</option>'+current+
      choices.map(t=>{
      const check=assessDeploymentEmbarkation(state,unit,t);
      return '<option value="'+esc(t.id)+'"'+(selected===t.id?' selected':'')+'>'+esc(unitChoiceLabel(t, state.units))+' · '+check.spaces+' / '+(check.capacity-check.used)+' spaces</option>';
    }).join('')+
      '</select></label>';
  }).join('');
  const excluded=deploymentUnits(state).filter(unit=>!transports.some(t=>t.id===unit.id) &&
    !passengers.some(p=>p.id===unit.id) && transports.some(t=>t.ownerId===unit.ownerId));
  const exclusions=excluded.length?'<details><summary>Why other units cannot embark</summary>'+excluded.map(unit=>{
    const reasons=transports.filter(t=>t.ownerId===unit.ownerId).map(t=>esc(unitChoiceLabel(t,state.units))+': '+esc(assessDeploymentEmbarkation(state,unit,t).reason));
    return '<p><strong>'+esc(unitChoiceLabel(unit,state.units))+'</strong><br>'+reasons.join('<br>')+'</p>';
  }).join('')+'</details>':'';
  const confirmations = deploymentUnits(state)
    .map(unit => assessReserveEmbarkedPlacement(state, unit).confirmation)
    .filter(Boolean);
  return '<details data-deploy-transports'+(open?' open':'')+'><summary>Transport assignments</summary>'+
    '<p>Choose a transport for each eligible passenger. A transport can hold multiple units if they fit. Full attached units count toward capacity.</p>'+
    capacity+(controls||'<p>No eligible passengers currently fit. Check each transport’s capacity and roster.</p>')+exclusions+
    confirmations.map(note => '<p role="status" data-placement-confirmation>'+esc(note)+'</p>').join('')+
    '</details>';
}

function armySummaryMarkup(state,summary) {
  const {player,units,unplaced,needsReserveReview}=summary;
  return `<section class="deploy-army deploy-army--summary"><h2>${esc(player.name)}</h2><p>${units.length-unplaced.length} assigned · ${unplaced.length} awaiting placement</p>
    ${needsReserveReview?`<aside class="deploy-warning">Check reserve limits and applicable exceptions on the tabletop.<button type="button" data-deploy-review="${esc(player.id)}">Reserve review confirmed</button></aside>`:state.preparation?.reserveReview?.[player.id]?'<small>Reserve review recorded ✓</small>':''}</section>`;
}
export function renderDeployBeginView(state,{selectedUnitId=null,message='',rolesOpen=false,transportsOpen=false,checklistOpen=false,reference=null,unitsOpen=false,perspectivePlayerId=null}={}) {
  const summaries=deploymentWorkspaceSummary(state), issues=deploymentWorkspaceIssues(state), players=state.players??[];
  const rolesMissing=!state.preGameSetup?.attackerPlayerId||!state.preparation?.firstPlayerId;
  const style=new URL('./styles/deploy-begin.css?v=deployment-units-1',import.meta.url).href;
  const selectableIds=deploymentUnits(state).filter(unit=>unit.status!=='embarked'&&formationFor(state,unit).kind!=='embarked').map(unit=>unit.id);
  return `<link rel="stylesheet" href="${style}"><main class="deploy-begin">
    <div class="deploy-begin__workspace" data-deploy-units-open="${unitsOpen}"><aside class="deploy-begin__units" id="deployment-units" aria-label="Deployment unit list"${unitsOpen?'':' hidden'}>${renderPhaseArmyRoster(state,perspectivePlayerId??players[0]?.id,{selectedUnitId,selectableIds,enableAdjust:false})}</aside><section class="deploy-begin__map"><div data-deploy-map></div>${renderMapReserveTray(state,{selectedUnitId})}</section>
    <aside class="deploy-begin__panel"><div class="deploy-begin__scroll">
    <details data-deploy-roles${rolesOpen||rolesMissing?' open':''}><summary>Attacker &amp; first player</summary>${[['attacker','Attacker',state.preGameSetup?.attackerPlayerId],['first-player','First player',state.preparation?.firstPlayerId]].map(([action,label,selected])=>`<fieldset><legend>${label}</legend>${players.map(player=>`<button type="button" data-deploy-role="${action}" data-deploy-player="${esc(player.id)}" aria-pressed="${selected===player.id}">${esc(player.name)}</button>`).join('')}</fieldset>`).join('')}</details>
    <button type="button" data-deploy-reference="secondaries">Secondary choices · ${players.map(player=>esc(getSecondaryMissionMode(state,player.id)??'Choose mode')).join(' / ')}</button>
    ${summaries.map(summary=>armySummaryMarkup(state,summary)).join('')}
    ${renderTransportAssignments(state,transportsOpen)}
    ${renderEmptyTransportExceptions(state)}
    ${renderGrandIllusionControls(state)}
    <details data-deploy-checklist${checklistOpen?' open':''}><summary>Tabletop setup order · reference</summary><ol><li>Confirm missions and battlefield layout.</li><li>Set up terrain; determine attacker and defender.</li><li>Reveal secondary choices and battle formations, including transports and reserves.</li><li>Deploy armies, then resolve redeployment rules.</li><li>Determine first turn; resolve Scouts and other pre-battle rules.</li></ol><p>Follow the mission pack at the table. These are reminders, not separate app checkpoints.</p></details>
    </div><footer><p role="status">${esc(message)}</p>${issues.length?`<details class="deploy-missing"><summary>${issues.length} setup item${issues.length===1?'':'s'} remaining</summary><ul>${issues.map(issue=>`<li>${esc(issue)}</li>`).join('')}</ul></details>`:''}<button type="button" data-deploy-begin${issues.length?' disabled':''}>Deployment complete · Begin battle</button></footer></aside></div>
    ${reference?`<div class="deploy-reference-overlay"><section role="dialog" aria-modal="true" aria-label="${reference==='terrain'?'Terrain setup':'Secondary choices'}"><header><h2>${reference==='terrain'?'Terrain setup':'Secondary choices'}</h2><button type="button" data-deploy-close-reference>Back to deployment</button></header><div data-deploy-reference-content></div></section></div>`:''}</main>`;
}
