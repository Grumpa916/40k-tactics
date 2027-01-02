import { hasThreeDetachment, isTrustedFormation } from './custodes-three-detachment-context.js';
import { getBattleUnitDatasheet, getCombatFormationRoot, getCombatFormationMembers } from './battle-unit-reference.js';
import { getLiveUnitVitals } from './live-unit-vitals.js';
import { getFightEngagementState } from './fight-engagement-state.js';
import { isCombatActivationFinished } from './combat-activation-state.js';
import { isUnitBattleShocked } from './unit-status-summary.js';
import { getCommandPointBalance } from '../engine/command-points-ledger.js';
import { getRecordedStratagemUses, getStratagemUseBlock } from './stratagem-use-state.js';
import { rulesContextKey } from './rules-phase-window.js';
import { getEffectiveMovementAction } from '../engine/movement-refinement-transitions.js';
import { getFightCandidates } from './fight-candidates.js';
import { ADEPTUS_CUSTODES_RULE_SOURCES, ADEPTUS_CUSTODES_DETACHMENTS } from '../data/adeptus-custodes-faction-rules.js';

export const THREE_STRATAGEMS = Object.freeze({
  'gilded-champion':['Auric Champions','Gilded Champion','any'],
  'duty-unto-death':['Auric Champions','Duty Unto Death','fight'],
  'manoeuvre-and-fire':['Aquilan Shield','Manoeuvre and Fire','movement'],
  'tip-of-the-talon':['Aquilan Shield','Tip of the Talon','shooting'],
  'rapid-reactions':['Aquilan Shield','Rapid Reactions','movement'],
  'emperors-domain':['Honoured Companions',"Emperor's Domain",'fight'],
  'avenge-the-fallen':['Honoured Companions','Avenge the Fallen','fight'],
  'swift-as-the-eagle':['Honoured Companions','Swift as the Eagle','movement']
});
const keyword=(sheet,key)=>(sheet?.keywords??[]).some(k=>String(k).toLowerCase()===key.toLowerCase());
const current=(state,event)=>event.payload?.round===state.battle?.round && event.payload?.turn===state.turn;
const lastEvent=(state,types)=> (state.history??[]).findLast(e=>current(state,e)&&types.includes(e.type)&&!e.payload?.movementRefinement);

export function getThreeCustodesStratagemOpportunities(state,{playerId,unitId=null,stratagemId=null}={}) {
  if(state.battle?.status!=='active'||!playerId) return [];
  const own=(state.activePlayer??state.battle.activePlayerId)===playerId;
  const focus=unitId ? getCombatFormationRoot(state,state.units?.find(u=>u.id===unitId))?.id : null;
  const engaged=new Set(getFightEngagementState(state).engagedUnitIds);
  const candidates=state.phase==='fight'?getFightCandidates(state):null;
  const lastMove=lastEvent(state,['unit.normal_move_resolved','unit.advanced','unit.fell_back','unit.stationary_recorded']);
  const lastEnemy=state.units?.find(u=>u.id===lastMove?.payload?.unitId && u.ownerId!==playerId);
  const enemyAttack=lastEvent(state,['fight.unit_activated','combat.attack_resolved']);
  const attacking=state.units?.find(u=>u.id===(enemyAttack?.payload?.attackerId??enemyAttack?.payload?.unitId) && u.ownerId!==playerId);
  const units=(state.units??[]).filter(u=>u.ownerId===playerId && u.status==='deployed' &&
    getCombatFormationRoot(state,u)?.id===u.id && (!focus||u.id===focus));
  const entries=[];
  for(const [id,[detachment,title,phase]] of Object.entries(THREE_STRATAGEMS)) {
    if((stratagemId&&id!==stratagemId)||!hasThreeDetachment(state,playerId,detachment)||(phase!=='any'&&phase!==state.phase)) continue;
    if(['manoeuvre-and-fire','tip-of-the-talon'].includes(id)&&!own || ['rapid-reactions','swift-as-the-eagle'].includes(id)&&own) continue;
    if(id==='swift-as-the-eagle'&&hasThreeDetachment(state,playerId,'Guardians of the Throne')) continue;
    const rule=ADEPTUS_CUSTODES_DETACHMENTS.find(d=>d.name===detachment).stratagems.find(s=>s.name===title);
    const targetUnits=id==='gilded-champion'?(state.units??[]).filter(u=>u.ownerId===playerId&&u.status==='deployed'&&
      (!focus||getCombatFormationRoot(state,u)?.id===focus)&&keyword(getBattleUnitDatasheet(state,u),'Character')):units;
    for(const unit of targetUnits) {
      const members=id==='gilded-champion'?[unit]:getCombatFormationMembers(state,unit);
      const sheets=members.map(m=>getBattleUnitDatasheet(state,m));
      const has=key=>sheets.some(s=>keyword(s,key));
      if(!has('Adeptus Custodes')) continue;
      if(['emperors-domain','avenge-the-fallen','swift-as-the-eagle'].includes(id)&&!isTrustedFormation(state,unit)) continue;
      if(id==='gilded-champion'&&!has('Character') || id==='rapid-reactions'&&!has('Infantry')) continue;
      if(id==='avenge-the-fallen') {
        const vitals=getLiveUnitVitals(state,unit);
        if(!Number.isFinite(vitals.models)||!Number.isFinite(vitals.startingModels)||vitals.models>=vitals.startingModels) continue;
      }
      let reason=null;
      if(id==='manoeuvre-and-fire' && !(lastMove?.type==='unit.fell_back'&&lastMove.payload.unitId===unit.id))
        reason='Use when this unit is selected to Fall Back. Confirm before resolving the move.';
      if(['tip-of-the-talon','avenge-the-fallen'].includes(id) &&
        isCombatActivationFinished(state,unit.id)) reason='This unit has finished its activation.';
      if(id==='avenge-the-fallen' && candidates?.normal.includes(unit.id) && candidates.fightsFirst.length)
        reason='Resolve Fights First candidates first.';
      if(id==='emperors-domain' && !consolidationPending(state,unit.id))
        reason='Use when this unit is selected to consolidate after fighting.';
      if(id==='swift-as-the-eagle' && (!lastEnemy || lastMove?.type==='unit.stationary_recorded' || engaged.has(unit.id)))
        reason=engaged.has(unit.id)?'This unit is engaged.':'Record the triggering enemy move first.';
      if(id==='rapid-reactions' && (lastMove?.type!=='unit.fell_back'||!lastEnemy))
        reason='Record the enemy Fall Back first.';
      if(id==='duty-unto-death' && !attacking) reason='Confirm the enemy has selected this unit as a Fight target.';
      if(id==='gilded-champion' && getRecordedStratagemUses(state).some(use=>use.stratagemId===id&&use.unitId===unit.id))
        reason='This Character already used Gilded Champion this battle.';
      if(members.some(isUnitBattleShocked)) reason='Battle-shocked units cannot receive Stratagems.';
      reason??=getStratagemUseBlock(state,{playerId,unitId:unit.id,stratagemId:id});
      if(!reason&&getCommandPointBalance(state,playerId)<rule.cpCost) reason='Needs '+rule.cpCost+' CP.';
      entries.push({stratagemId:id,title,detachmentName:detachment,playerId,unitId:unit.id,unitName:unit.name,
        cpCost:rule.cpCost,timing:rule.timing,effect:rule.description,available:!reason,blockedReason:reason,
        enemyUnitId:lastEnemy?.id??attacking?.id??null,sourceUrl:ADEPTUS_CUSTODES_RULE_SOURCES.currentReference,
        contextKey:rulesContextKey(state)});
    }
  }
  return entries;
}
function consolidationPending(state,id) {
  const fought=(state.history??[]).findLast(e=>current(state,e)&&e.type==='fight.unit_activated'&&e.payload?.unitId===id&&
    (e.payload.actionType??'fight')==='fight');
  return Boolean(fought && !(state.history??[]).some(e=>current(state,e)&&e.type==='fight.consolidate_recorded'&&e.payload?.unitId===id));
}
