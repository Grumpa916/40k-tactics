import { getDeploymentTransports, isDedicatedDeploymentTransport } from '../rules/deployment-transport-eligibility.js';
import { unitChoiceLabel } from './army-unit-choice-label.js';
const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function renderEmptyTransportExceptions(state) {
  const transports=getDeploymentTransports(state).filter(unit=>isDedicatedDeploymentTransport(state,unit));
  if(!transports.length)return '';
  return '<section class="deploy-transport-exceptions"><h3>Dedicated Transport exceptions</h3>'+
    '<p>Use only if your table has agreed to allow this transport to start empty. Applies to this game only.</p>'+
    transports.map(unit=>{
      const enabled=state.preparation?.emptyDedicatedTransportExceptions?.[unit.id]===true;
      return '<p><button type="button" data-empty-transport-exception="'+escapeHtml(unit.id)+'" data-enabled="'+String(!enabled)+'" aria-pressed="'+String(enabled)+'">'+
        escapeHtml(unitChoiceLabel(unit,state.units))+' · '+(enabled?'Empty start allowed — restore requirement':'Allow empty start this game')+'</button></p>';
    }).join('')+'</section>';
}
