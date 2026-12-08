import {getAttackDamageForecast} from '../rules/attack-damage-forecast.js';

const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#039;");
export function renderAllocationOutlook(forecast){
  const result=forecast?.allocation;
  if(!result?.available)return '<small data-allocation-outlook>Model-aware forecast unavailable: '+esc(result?.reason??'Incomplete combat profile.')+' Existing aggregate estimates may overstate wounds removed or destruction.</small>';
  return '<div data-allocation-outlook><small>Model-aware estimate · uniform defenses, at most one wounded model</small>'+
    '<div class="shoot-advisory__grid"><div><strong>'+result.expectedDamage.toFixed(1)+'</strong><span>wounds removed</span></div>'+
    '<div><strong>'+result.expectedModelsDestroyed.toFixed(1)+'</strong><span>models lost</span></div>'+
    '<div><strong>'+Math.round(result.destructionProbability*100)+'%</strong><span>unit destruction</span></div></div>'+
    '<small>Single weapon; actual tabletop allocation remains authoritative.</small></div>';
}
export function renderLiveAllocationOutlook(state,options){
  return renderAllocationOutlook(getAttackDamageForecast(state,{...options,includeAllocation:true}));
}
