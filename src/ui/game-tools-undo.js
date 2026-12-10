import {COMMAND_TYPES} from '../commands/game-commands.js';
import {getBaseMovementAction,getMovementRefinement} from '../engine/movement-refinement-transitions.js';
import {getLatestUndoableVictoryPointsAward} from '../engine/victory-points-ledger.js';
import {getCasualtyLoadoutState} from '../rules/live-casualty-loadout.js';
import {rulesContextKey} from '../rules/rules-phase-window.js';
import {getCommandPointBalance} from '../engine/command-points-ledger.js';

// One central location, with existing engine-validated targeted corrections
// retained for old saves or later independent unit entries.
export function getGameToolsUndoOptions(session) {
  const state=session.getState();
  if(state.battle?.status!=='active')return [];
  const options=[];
  const latest=session.getLastCorrection?.();
  if(latest)options.push({id:'latest',label:latest.label,detail:latest.detail});
  const add=(id,label,detail,type,payload)=>options.push({id,label,detail,command:{type,payload}});
  const history=state.history??[];
  const reroll=history.at(-1),spend=history.at(-2),p=reroll?.payload;
  if(latest?.label!=='Command Re-roll'&&reroll?.type==='core.command_reroll_used'&&p?.unitId&&
    p.contextKey===rulesContextKey(state)&&spend?.type==='command_points.changed'&&
    spend.payload?.playerId===p.playerId&&spend.payload.amount===-1&&spend.payload.note==='Command Re-roll'&&
    getCommandPointBalance(state,p.playerId)===spend.payload.balanceAfter)
    add('reroll','Command Re-roll','Last Command Re-roll',COMMAND_TYPES.UNDO_COMMAND_REROLL,{unitId:p.unitId});
  const award=getLatestUndoableVictoryPointsAward(state);
  if(award&&!['VP award','VP adjustment'].includes(latest?.label))
    add('vp','latest VP entry',award.amount+' VP · '+(state.players?.find(player=>player.id===award.playerId)?.name??award.playerId),
      COMMAND_TYPES.UNDO_LATEST_VICTORY_POINTS_AWARD,{playerId:award.playerId,reason:'Corrected latest VP entry',turn:state.turn,round:state.battle?.round});
  for(const unit of state.units??[]){
    const name=unit.name??unit.id;
    if(state.phase==='movement'&&unit.status==='deployed'&&unit.ownerId===state.activePlayer&&getBaseMovementAction(state,unit.id)){
      const refinement=getMovementRefinement(state,unit.id);
      const label=refinement?'movement refinement':'movement';
      add('movement:'+unit.id,label+' · '+name,label+' · '+name,
        refinement?COMMAND_TYPES.UNDO_MOVEMENT_REFINEMENT:COMMAND_TYPES.UNDO_MOVEMENT_ACTION,{unitId:unit.id});
    }
    if(unit.liveWargear?.undoSnapshot&&getCasualtyLoadoutState(state,unit)?.canUndo)
      add('casualty:'+unit.id,'casualty · '+name,'Restore recorded casualty and equipment for '+name,COMMAND_TYPES.UNDO_UNIT_CASUALTY,{unitId:unit.id});
  }
  return options;
}

export function applyGameToolsUndo(session,id) {
  const choice=getGameToolsUndoOptions(session).find(option=>option.id===id);
  if(!choice)throw new Error('This correction is no longer available. Select another action.');
  if(choice.command)session.dispatch(choice.command);
  else if(!session.undoLastAction?.())throw new Error('The last action is no longer safe to undo.');
}
