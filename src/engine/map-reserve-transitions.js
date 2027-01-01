import { getDisembarkMode } from '../rules/disembark-modes.js';
import { attachmentParent } from '../rules/event-preparation.js';
import { updateDeploymentWorkspace } from './deployment-workspace-transitions.js';
import { setActualDeploymentPosition } from './battlefield-map-transitions.js';
import { appendHistoryEntry } from '../state/history.js';
import { createEvent } from '../events/event.js';
import { getPendingVenatariIngress } from '../rules/venatari-abilities.js';
import { getObeliskNodeControlSources } from '../rules/necron-obelisk-node.js';
import { getPendingTunnellingHorrorsIngress } from '../rules/necron-tunnelling-horrors.js';

// A tap is one transaction: no intermediate on-board/reserve state is exposed.
export function transferMapReserve(state, { unitId, destination, position, disembarkOptions = {}, obeliskPlacementConfirmed = false, tunnellingIngressConfirmed = false } = {}) {
  const unit = state.units.find(item => item.id === unitId);
  if (!unit || !['battlefield','reserves'].includes(destination)) throw new Error('Select a unit and a valid destination.');
  if (unit.status==='destroyed' || attachmentParent(state,unit)) throw new Error('Select the deployed unit or its bodyguard.');
  if (destination === 'battlefield' && (!position || !Number.isFinite(position.x) || !Number.isFinite(position.y) || position.x<0 || position.x>60 || position.y<0 || position.y>44)) throw new Error('Tap a position within the battlefield.');
  if (state.battle?.status === 'deployment') {
    let next = updateDeploymentWorkspace(state,{action:'location',unitId,kind:destination==='reserves'?'reserve':'field'});
    if (destination==='battlefield') next=setActualDeploymentPosition(next,{unitId,playerId:unit.ownerId,position});
    return next;
  }
  if (state.battle?.status!=='active') throw new Error('Live reserve transfers require an active battle.');
  const swiftRuin = destination === 'battlefield' && getPendingVenatariIngress(state).some(item => item.id === unitId);
  if (destination==='battlefield' && !['reserves','embarked'].includes(unit.status)) throw new Error('Select a reserve or embarked unit before placing it on the map.');
  const tunnelling = destination === 'battlefield' && unit.status === 'reserves' &&
    getPendingTunnellingHorrorsIngress(state, unit.ownerId).some(item => item.id === unitId);
  if (tunnelling && (state.phase !== 'movement' ||
      (state.activePlayer ?? state.battle?.activePlayerId) !== unit.ownerId))
    throw new Error('Tunnelling Horrors requires an ingress move in this unit’s next own Movement phase.');
  if (tunnelling && tunnellingIngressConfirmed !== true)
    throw new Error('Confirm legal Ingress placement at the table: wholly within 6″ of a battlefield edge, more than 8″ horizontally from enemies, and outside the enemy deployment zone before round 3.');
  const obeliskSources = destination === 'battlefield' && unit.status === 'reserves'
    ? getObeliskNodeControlSources(state, unit.ownerId) : [];
  if (obeliskSources.length && obeliskPlacementConfirmed !== true)
    throw new Error('Confirm Obelisk Node Control: if an enemy Geomancer is within range of an objective it controls, this reserve cannot arrive within 12″ of that model.');
  let disembark=null;
  if (unit.status==='embarked') {
    const transport=state.units.find(item=>item.id===unit.transportId && item.ownerId===unit.ownerId);
    if (transport?.status==='destroyed') throw new Error('Resolve Emergency Disembark for passengers of a destroyed transport before using ordinary map placement.');
    if (!transport || transport.status!=='deployed') throw new Error('Ordinary Disembark requires a friendly transport on the battlefield.');
    if (state.phase!=='movement' || unit.ownerId!==(state.activePlayer??state.battle?.activePlayerId)) throw new Error('Disembark during the owning player’s Movement phase.');
    disembark=getDisembarkMode(state,unit,disembarkOptions);
    if(disembark.block) throw new Error(disembark.block);
    if(disembark.hazards) throw new Error('Combat Disembark requires hazard and casualty resolution before placement.');
    if(disembark.ingress && disembarkOptions.ingressRestrictionsConfirmed!==true) throw new Error('Confirm all transport Ingress placement restrictions before Rapid Disembark.');
  }
  if (destination==='reserves' && unit.status!=='deployed') throw new Error('Select a battlefield unit before moving it to reserves.');
  return applyReserveTransfer(state, {
    unit,
    destination,
    position,
    disembark,
    obeliskPlacementConfirmed: obeliskSources.length ? true : null,
    tunnellingIngressConfirmed: tunnelling ? true : null,
    reason: unit.status==='embarked' ? disembark.mode+' Disembark · tabletop placement within '+disembark.distance+' inches' : tunnelling ? 'Tunnelling Horrors ingress' : swiftRuin ? 'Swift Ruin' : 'Manual live-state correction'
  });
}

// Shared atomic update after the calling command validates its own rules window.
export function applyReserveTransfer(state, {unit, destination, position, reason=null, disembark=null, obeliskPlacementConfirmed=null, tunnellingIngressConfirmed=null}) {
  const unitId = unit.id;
  const members=state.units.filter(item=>item.id===unitId || (item.status!=='destroyed' && attachmentParent(state,item)===unitId && (unit.status!=='embarked' || (item.status==='embarked' && item.transportId===unit.transportId)))).map(item=>item.id);
  const declaredReserves={...state.battlefieldMap?.declaredReserves};
  const actualDeployment={...state.battlefieldMap?.actualDeployment};
  for (const id of members) {delete actualDeployment[id]; if(destination==='reserves') declaredReserves[id]=true; else delete declaredReserves[id];}
  const wasEmbarked=unit.status==='embarked';
  const formations={...state.preparation?.formations};
  if(wasEmbarked && destination==='battlefield') formations[unitId]={kind:'field'};
  let next={...state,
    ...(wasEmbarked?{preparation:{...state.preparation,formations}}:{}),battlefieldMap:{...state.battlefieldMap,actualDeployment,declaredReserves},units:state.units.map(item=>{
    if(!members.includes(item.id))return item;
    return {...item,status:destination==='reserves'?'reserves':'deployed',
      ...(wasEmbarked && destination==='battlefield'?{transportId:null}:{}),position:destination==='reserves'||!position?null:{...position},
      ...(destination==='battlefield' && Array.isArray(item.models)?{models:item.models.map(model=>({...model,position:position?{...position}:null}))}:{})};
  })};
  for (const id of members) next=appendHistoryEntry(next,createEvent(destination==='reserves'?'unit.entered_reserves':wasEmbarked?'unit.disembarked':'unit.arrived_from_reserves',{
    unitId:id,playerId:unit.ownerId,turn:state.turn,round:state.battle.round,phase:state.phase,position:destination==='battlefield'?position:null,...(reason?{reason}:{}),...(obeliskPlacementConfirmed?{obeliskPlacementConfirmed:true}:{}),...(tunnellingIngressConfirmed?{tunnellingIngressConfirmed:true,setupDistance:6}:{}),...(disembark?{transportId:unit.transportId,disembarkMode:disembark.mode,chargeRestricted:disembark.chargeRestricted,movementRestricted:disembark.movementRestricted,setupDistance:disembark.distance}:{})
  }));
  return next;
}
