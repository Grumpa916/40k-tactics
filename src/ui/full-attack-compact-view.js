import { escapeHtml as esc } from './combat-workspace.js';
const styleHref=new URL('./styles/full-attack-compact.css?v=dec15-1',import.meta.url).href;
const percent=value=>Number.isFinite(value)?Math.round(Math.max(0,Math.min(1,value))*100)+'%':'Unknown';
const damage=value=>Number.isFinite(value)?value.toFixed(1):'Unknown';
const roll=value=>Number.isFinite(value)?Math.ceil(value)+'+':'Unknown';
const scenarioLabel=(item,nominal)=>item===nominal?'Nominal':item.requiredRoll<nominal.requiredRoll?'Nearer':'Farther';

function nominalScenario(scenarios,options){
  const distance=Number.isFinite(options.measuredDistance)?options.measuredDistance:
    Number.isFinite(options.mapDistance)?Math.max(2,options.mapDistance):null;
  if(distance==null)return scenarios[Math.floor(scenarios.length/2)];
  return scenarios.reduce((best,item)=>Math.abs(item.requiredRoll-distance)<Math.abs(best.requiredRoll-distance)?item:best);
}

function scenarioTable(scenarios,options,{modelAware=false,allocationOnly=false}={}){
  const nominal=nominalScenario(scenarios,options);
  return '<div class="full-attack-table-wrap"><table class="full-attack-table"'+(allocationOnly?' data-model-aware-full-attack':'')+'><thead><tr>'+
    '<th scope="col">Charge scenario</th><th scope="col">Charge chance</th><th scope="col">'+(modelAware?'Wounds removed':'Baseline damage')+'</th>'+
    '<th scope="col">Destroyed</th><th scope="col">Survives</th><th scope="col">Extra melee kill chance</th><th scope="col">Charge &amp; survives</th>'+
    (!allocationOnly?'<th scope="col">Weighted fight-back damage</th>':'')+'</tr></thead><tbody>'+
    scenarios.map(item=>'<tr'+(item===nominal?' data-full-attack-nominal':'')+'><th scope="row">'+esc(roll(item.requiredRoll))+
      '<small>'+esc(scenarioLabel(item,nominal))+'</small></th><td>'+percent(item.chargeProbability)+'</td><td>'+damage(item.expectedDamage)+'</td>'+
      '<td>'+percent(item.destructionProbability)+'</td><td>'+percent(Number.isFinite(item.destructionProbability)?1-item.destructionProbability:null)+'</td>'+
      '<td>'+percent(item.meleeKillProbability)+'</td><td>'+percent(item.exposureProbability)+'</td>'+
      (!allocationOnly?'<td>'+damage(item.retaliationExpectedDamage)+'</td>':'')+'</tr>').join('')+'</tbody></table></div>';
}

export function renderCompactFullAttack(advice,options){
  if(!advice.available||!advice.scenarios?.length)return '<link rel="stylesheet" href="'+esc(styleHref)+'"><section class="full-attack-compact" data-full-attack-unavailable><strong>Full Attack · unavailable</strong><p>'+esc(advice.reason??'No supported charge scenarios.')+'</p></section>';
  const allocation=!advice.modelAwareOnly&&advice.allocationPreview?.available&&advice.allocationPreview.scenarios?.length?
    advice.allocationPreview:null;
  const modelAware=Boolean(advice.modelAwareOnly||allocation);
  const summaryScenario=nominalScenario(allocation?.scenarios??advice.scenarios,options);
  const mission=advice.mission??{};
  const summaryLabel=modelAware?'Combined wounds removed':'Combined baseline damage';
  const metric=(value,label)=>'<div><strong>'+esc(value)+'</strong><span>'+esc(label)+'</span></div>';
  const detailBody='<div data-full-attack-detail-body class="full-attack-detail-body">'+
    '<p><strong>'+esc(advice.weaponName)+'</strong> followed by '+(advice.meleeWeapons??[]).map(esc).join(', ')+'.</p>'+
    '<p>'+ (advice.exact?'Measured charge roll.':'Approximate map charge scenarios (±3″); casualty removal can change the distance.')+'</p>'+
    (allocation?'<h3>Model-aware Full Attack · preferred</h3>'+scenarioTable(allocation.scenarios,options,{modelAware:true,allocationOnly:true})+
      '<p>'+esc(allocation.assumptions)+'</p><h3>Aggregate baseline · comparison only</h3>':'<h3>'+(advice.modelAwareOnly?'Model-aware formation forecast':'Aggregate baseline forecast')+'</h3>')+
    scenarioTable(advice.scenarios,options,{modelAware:advice.modelAwareOnly})+
    (!advice.modelAwareOnly&&!allocation?'<p>Model-aware Full Attack unavailable: '+esc(advice.allocationPreview?.reason??'Unconfirmed allocation.')+'</p>':'')+
    '<p>Survives includes failed charges. Charge &amp; survives is exposure to the target after a successful charge. Additional melee kill chance is unconditional. Unknown fight-back does not mean safe.</p>'+
    (mission.killVp>0?'<p>A successful kill may unlock '+esc(mission.killVp)+' Primary VP if the mission conditions are met.</p>':'')+
    [mission.primary,mission.secondary,mission.objective,advice.chargeRule,advice.assumptions].filter(Boolean).map(value=>'<p>'+esc(value)+'</p>').join('')+
    '</div>';
  return '<link rel="stylesheet" href="'+esc(styleHref)+'"><section class="full-attack-compact" data-full-attack>'+
    '<h3>Full Attack · shot → charge → fight</h3>'+
    '<p class="full-attack-context">'+(advice.exact?'Measured':'Nominal map estimate')+' · '+esc(roll(summaryScenario.requiredRoll))+
      ' charge · '+percent(summaryScenario.chargeProbability)+' success · '+(modelAware?'Model-aware':'Aggregate baseline')+'</p>'+
    '<div class="full-attack-summary" data-full-attack-summary>'+
      metric(damage(summaryScenario.expectedDamage),summaryLabel)+metric(percent(summaryScenario.destructionProbability),'Target destroyed')+
      metric(percent(Number.isFinite(summaryScenario.destructionProbability)?1-summaryScenario.destructionProbability:null),'Target survives')+
      metric(percent(summaryScenario.exposureProbability),'Charge & survives')+'</div>'+
    '<small>Includes the selected shot and conditional Fight damage. Shooting-only estimate is above; other scenarios and retaliation are in details.</small>'+
    '<details data-full-attack-detail><summary data-full-attack-expand>Open full analysis</summary>'+detailBody+'</details>'+
    '<dialog class="full-attack-dialog" data-full-attack-dialog aria-label="Full Attack detailed analysis"><header><h2>Full Attack · detailed analysis</h2><button type="button" data-full-attack-close>Back to battle</button></header><div data-full-attack-dialog-host></div></dialog>'+
    '</section>';
}

// Move the existing read-only detail, never duplicate calculations or controls.
// Without native modal support the ordinary details disclosure remains usable.
export function bindCompactFullAttack(host){
  const details=host.querySelector?.('[data-full-attack-detail]');
  const launch=host.querySelector?.('[data-full-attack-expand]');
  const body=host.querySelector?.('[data-full-attack-detail-body]');
  const dialog=host.querySelector?.('[data-full-attack-dialog]');
  const destination=host.querySelector?.('[data-full-attack-dialog-host]');
  const close=host.querySelector?.('[data-full-attack-close]');
  if(!details||!launch||!body||!destination||!close||typeof dialog?.showModal!=='function'||typeof dialog?.close!=='function')return;
  function restore(){
    details.appendChild(body);
    details.open=false;
    launch.focus?.({preventScroll:true});
  }
  launch.addEventListener('click',event=>{
    if(dialog.open)return;
    try{
      destination.appendChild(body);
      dialog.showModal();
      event.preventDefault();
      close.focus?.({preventScroll:true});
    }catch{
      details.appendChild(body);
    }
  });
  close.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',restore);
}
