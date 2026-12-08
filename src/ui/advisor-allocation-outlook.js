import {getAttackDamageForecast} from '../rules/attack-damage-forecast.js';

const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#039;");
export function renderAllocationOutlook(forecast){
  const result=forecast?.allocation;
  if(!result?.available)return '<small data-allocation-outlook>Model-aware forecast unavailable: '+esc(result?.reason??'Incomplete combat profile.')+' Existing aggregate estimates may overstate wounds removed or destruction.</small>';
  if(result.model==='attached-ordered-saves'){
    const pct=n=>Math.round(n*100)+'%';
    const scenario=(name,r)=>'<small>'+name+'</small><div class="shoot-advisory__grid">'+
      '<div><strong>'+r.expectedDamage.toFixed(1)+'</strong><span>wounds removed</span></div>'+
      '<div><strong>'+pct(r.bodyguardDestructionProbability)+'</strong><span>bodyguard destroyed</span></div>'+
      '<div><strong>'+pct(r.leaderDestructionProbability)+'</strong><span>character destroyed</span></div>'+
      '<div><strong>'+pct(r.destructionProbability)+'</strong><span>formation destroyed</span></div></div>';
    return '<div data-allocation-outlook><small>Model-aware formation · '+esc(result.bodyguardName)+' + '+esc(result.leaderName)+'</small>'+
      scenario('Bodyguard first',result.normal)+(result.precision?scenario('Precision: character first (if visible and selected)',result.precision):'')+
      '<small>Single attack pool; bodyguard Toughness, separate defenses, lowest saves first. Tabletop allocation remains authoritative.</small></div>';
  }
  if(result.model==='mixed-shield-bounds'){
    const range=(pair,format)=>format(pair.min)+'–'+format(pair.max);
    const decimal=n=>n.toFixed(1),percent=n=>Math.round(n*100)+'%';
    return '<div data-allocation-outlook><small>Model-aware range · '+result.ordinaryCount+' standard (3W), '+result.shieldCount+' shielded (4W)</small>'+
      '<div class="shoot-advisory__grid"><div><strong>'+range(result.expectedDamageRange,decimal)+'</strong><span>wounds removed</span></div>'+
      '<div><strong>'+range(result.expectedModelsDestroyedRange,decimal)+'</strong><span>models lost</span></div>'+
      '<div><strong>'+range(result.destructionProbabilityRange,percent)+'</strong><span>unit destruction</span></div></div>'+
      '<small>Conservative allocation bounds; order unknown, at most one wounded model. Each metric may use a different allocation. Single weapon only.</small></div>';
  }
  return '<div data-allocation-outlook><small>Model-aware estimate · uniform defenses, at most one wounded model</small>'+
    '<div class="shoot-advisory__grid"><div><strong>'+result.expectedDamage.toFixed(1)+'</strong><span>wounds removed</span></div>'+
    '<div><strong>'+result.expectedModelsDestroyed.toFixed(1)+'</strong><span>models lost</span></div>'+
    '<div><strong>'+Math.round(result.destructionProbability*100)+'%</strong><span>unit destruction</span></div></div>'+
    '<small>Single weapon; actual tabletop allocation remains authoritative.</small></div>';
}
export function renderLiveAllocationOutlook(state,options){
  return renderAllocationOutlook(getAttackDamageForecast(state,{...options,includeAllocation:true}));
}
