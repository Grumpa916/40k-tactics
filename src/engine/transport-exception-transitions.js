import { isDedicatedDeploymentTransport } from '../rules/deployment-transport-eligibility.js';

// An explicit tabletop exception applies only to this carrier in this saved game.
export function setEmptyDedicatedTransportException(state, { transportId, enabled }) {
  const transport=state.units?.find(unit=>unit.id===transportId);
  if(!isDedicatedDeploymentTransport(state,transport) || typeof enabled!=='boolean')
    throw new Error('Choose a Dedicated Transport and an exception setting.');
  const exceptions={...state.preparation?.emptyDedicatedTransportExceptions};
  if(enabled)exceptions[transportId]=true;
  else delete exceptions[transportId];
  return {...state,preparation:{...state.preparation,emptyDedicatedTransportExceptions:exceptions}};
}
