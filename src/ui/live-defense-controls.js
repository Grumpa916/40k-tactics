import { COMMAND_TYPES } from '../commands/game-commands.js';
import { getGuardiansStratagemOpportunities } from '../rules/guardians-stratagem-opportunities.js';
import { getCombatFormationRoot } from '../rules/battle-unit-reference.js';
import { getPendingCounteroffensive } from '../rules/stratagem-use-state.js';
import { unitDisplayName } from './map-unit-labels.js';
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#039;');
const effects={'in-auramite-clad':'Worsen AP by 1','vigil-unending':'Reduce Damage by 1'};

function selectedWindow(state,{phase,attackerId,targetId,viewingPlayerId}={}){
  if(state.battle?.status!=='active'||state.phase!==phase||!['shooting','fight'].includes(phase)||!viewingPlayerId)return null;
  const attacker=state.units?.find(u=>u.id===attackerId),target=state.units?.find(u=>u.id===targetId);
  if(!attacker||!target||attacker.status!=='deployed'||target.status!=='deployed'||target.ownerId!==viewingPlayerId||attacker.ownerId===viewingPlayerId)return null;
  if(getCombatFormationRoot(state,attacker)?.id!==attackerId||getCombatFormationRoot(state,target)?.id!==targetId)return null;
  const current=e=>e.payload?.round===state.battle.round&&e.payload?.turn===state.turn;
  const activation=(state.history??[]).findLast(e=>current(e)&&e.type===phase+'.unit_activated'&&e.payload?.unitId===attackerId);
  // Shooting must have started. Fight is tabletop-confirmed before first attack:
  // do not require the damage-recording action to create its own opportunity.
  if(phase==='shooting'&&activation?.payload?.actionType!=='shoot')return null;
  if(phase==='fight'&&activation?.payload?.actionType==='not_fight')return null;
  const pending=getPendingCounteroffensive(state);
  if(pending&&pending.unitId!==attackerId)return null;
  return {attacker,target};
}
function entriesFor(state,context){
  const window=selectedWindow(state,context);
  if(!window)return [];
  const {attacker,target}=window;
  return Object.keys(effects).flatMap(stratagemId=>getGuardiansStratagemOpportunities(state,{playerId:target.ownerId,unitId:target.id,stratagemId})
    .filter(e=>e.unitId===target.id&&((e.active?.enemyUnitId===attacker.id)||(e.available&&e.enemies.some(enemy=>enemy.id===attacker.id)))));
}
export function renderLiveDefenseControls(state,context){
  const entries=entriesFor(state,context);
  if(!entries.length)return '';
  const target=unitDisplayName(state,context.targetId),attacker=unitDisplayName(state,context.attackerId);
  return '<section class="live-defense-window" aria-label="Before enemy attacks" data-live-defense-window style="border:1px solid #8ba77e;border-radius:7px;padding:6px;display:grid;gap:5px">'+
    '<strong>Defend · '+esc(target)+'</strong>'+entries.map(e=>e.active?.enemyUnitId===context.attackerId
      ? '<small role="status">'+esc(e.title)+' active · '+esc(effects[e.stratagemId])+'</small>'
      : '<button type="button" style="min-height:44px;white-space:normal" data-live-defense-use="'+esc(e.stratagemId)+'">Spend '+e.cpCost+' CP · '+esc(e.title)+' · '+esc(effects[e.stratagemId])+'</button>'
    ).join('')+(entries.some(e=>e.available)?'<small>Before '+esc(attacker)+' rolls: tap to confirm this target was just declared, no attacks resolved, and no other stratagem targeted it this phase. Otherwise continue without using.</small>':'')+'</section>';
}
export function liveDefenseCommand(state,context,stratagemId){
  const entry=entriesFor(state,context).find(e=>e.stratagemId===stratagemId&&e.available&&e.enemies.some(enemy=>enemy.id===context.attackerId));
  if(!entry)throw new Error('This defensive stratagem is no longer available for the selected attack.');
  return {type:COMMAND_TYPES.RECORD_GUARDIANS_STRATAGEM_USE,payload:{playerId:context.viewingPlayerId,unitId:context.targetId,enemyUnitId:context.attackerId,stratagemId,timingConfirmed:true,unitLimitConfirmed:true}};
}
export function bindLiveDefenseControls(container,session,context,onError){
  container.querySelectorAll('[data-live-defense-use]').forEach(button=>button.addEventListener('click',()=>{
    try{session.dispatch(liveDefenseCommand(session.getState(),context,button.getAttribute('data-live-defense-use')));}
    catch(error){onError(error?.message??String(error));}
  }));
}
