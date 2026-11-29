import { getCombatFormationMembers, getCombatFormationRoot, getBattleUnitDatasheet } from './battle-unit-reference.js';
import { isAdeptusCustodesFaction, getRosterDetachmentNames } from './roster-detachment-selection.js';
import { getEffectiveMovementAction } from '../engine/movement-refinement-transitions.js';
import { getCommandPointBalance } from '../engine/command-points-ledger.js';
import { isUnitBattleShocked } from './unit-status-summary.js';
import { getStratagemUseBlock } from './stratagem-use-state.js';
import { getFightCandidates } from './fight-candidates.js';
import { ADEPTUS_CUSTODES_RULE_SOURCES } from '../data/adeptus-custodes-faction-rules.js';
import { getCustodesDetachmentStratagemReminders } from './custodes-detachment-rule-reminders.js';

const MOVE_EVENTS = new Set(['unit.normal_move_resolved','unit.advanced','unit.fell_back','unit.stationary_recorded']);
const rootOf = (state, unit) => getCombatFormationRoot(state, unit)?.id ?? unit?.id;
const currentMove = (state,event) => event.payload?.round === state.battle?.round && event.payload?.turn === state.turn;

function hasCustodesKeyword(state, unit) {
  return getCombatFormationMembers(state,unit).some(member =>
    (getBattleUnitDatasheet(state,member)?.keywords ?? []).some(keyword => String(keyword).toLowerCase().includes('adeptus custodes'))
  );
}

export function getPreternaturalRapidityOpportunities(state,{playerId,unitId=null}={}) {
  if (state?.battle?.status !== 'active' || state.phase !== 'movement' || !playerId ||
      (state.activePlayer ?? state.battle?.activePlayerId) !== playerId) return [];
  const roster=state.armyRosters?.[playerId];
  if (!roster || !isAdeptusCustodesFaction(roster.faction) || !getRosterDetachmentNames(roster).includes('Dread Host')) return [];
  const focused=unitId ? state.units?.find(unit=>unit.id===unitId) : null;
  const focusRoot=focused ? rootOf(state,focused) : null;
  const units=(state.units??[]).filter(unit=>unit.ownerId===playerId && unit.status==='deployed' && rootOf(state,unit)===unit.id &&
    (!focusRoot || unit.id===focusRoot) && hasCustodesKeyword(state,unit));
  const latestMove=(state.history??[]).findLast(event=>MOVE_EVENTS.has(event.type) && !event.payload?.movementRefinement && currentMove(state,event));
  return units.flatMap(unit=>{
    const movement=getEffectiveMovementAction(state,unit.id);
    if (movement?.movementType!=='advance' || !currentMove(state,movement.baseEvent)) return [];
    let blockedReason=null;
    if (latestMove?.payload?.unitId!==unit.id) blockedReason='Use immediately after this unit’s Advance, before another unit moves.';
    const members=getCombatFormationMembers(state,unit);
    if (!blockedReason && members.some(isUnitBattleShocked)) blockedReason='Battle-shocked units cannot receive Stratagems.';
    blockedReason ??=getStratagemUseBlock(state,{playerId,unitId:unit.id,stratagemId:'preternatural-rapidity'});
    if (!blockedReason && getCommandPointBalance(state,playerId)<1) blockedReason='Needs 1 CP.';
    return [{stratagemId:'preternatural-rapidity',title:'Preternatural Rapidity',playerId,unitId:unit.id,unitName:unit.name,
      cpCost:1,timing:'Your Movement phase · after this unit Advances',effect:'This Advance does not prevent this unit from declaring a charge this turn.',
      available:!blockedReason,blockedReason,sourceUrl:'https://www.warhammer-community.com/en-gb/articles/joz5iubm/your-first-look-at-13-new-adeptus-custodes-detachments/'}];
  });
}

export function getLightningWrathOpportunities(state,{playerId,unitId=null}={}) {
  if (state?.battle?.status !== 'active' || state.phase !== 'fight' || !playerId) return [];
  const roster=state.armyRosters?.[playerId];
  if (!roster || !isAdeptusCustodesFaction(roster.faction) || !getRosterDetachmentNames(roster).includes('Dread Host')) return [];
  const candidates=getFightCandidates(state);
  const candidateIds=new Set([...candidates.fightsFirst,...candidates.normal]);
  const focused=unitId ? state.units?.find(unit=>unit.id===unitId) : null;
  const focusRoot=focused ? rootOf(state,focused) : null;
  const units=(state.units??[]).filter(unit=>unit.ownerId===playerId && unit.status==='deployed' && rootOf(state,unit)===unit.id &&
    (!focusRoot || unit.id===focusRoot) && hasCustodesKeyword(state,unit));
  return units.flatMap(unit=>{
    if (!candidateIds.has(unit.id)) return [];
    let blockedReason=null;
    if (candidates.normal.includes(unit.id) && candidates.fightsFirst.length) blockedReason='Resolve the available Fights First units before selecting this unit.';
    if (!blockedReason && getCombatFormationMembers(state,unit).some(isUnitBattleShocked)) blockedReason='Battle-shocked units cannot receive Stratagems.';
    blockedReason ??=getStratagemUseBlock(state,{playerId,unitId:unit.id,stratagemId:'lightning-wrath'});
    if (!blockedReason && getCommandPointBalance(state,playerId)<1) blockedReason='Needs 1 CP.';
    return [{stratagemId:'lightning-wrath',title:'Lightning Wrath',playerId,unitId:unit.id,unitName:unit.name,
      cpCost:1,timing:'Fight phase · when this unit is selected to make a pile-in move',
      effect:'When making that pile-in move, this unit can move up to D3+3 inches.',available:!blockedReason,blockedReason,
      sourceUrl:ADEPTUS_CUSTODES_RULE_SOURCES.currentReference}];
  });
}

export function getGoldenLightOpportunities(state,{playerId,unitId=null}={}) {
  if (state?.battle?.status!=='active' || state.phase!=='movement' || !playerId ||
      (state.activePlayer??state.battle?.activePlayerId)!==playerId) return [];
  const roster=state.armyRosters?.[playerId];
  if (!roster || !isAdeptusCustodesFaction(roster.faction) || !getRosterDetachmentNames(roster).includes('Dread Host')) return [];
  const focused=unitId ? state.units?.find(unit=>unit.id===unitId) : null;
  const focusRoot=focused ? rootOf(state,focused) : null;
  const units=(state.units??[]).filter(unit=>unit.ownerId===playerId && unit.status==='reserves' && rootOf(state,unit)===unit.id &&
    (!focusRoot || unit.id===focusRoot) && hasCustodesKeyword(state,unit));
  return units.map(unit=>{
    let blockedReason=null;
    if (getCombatFormationMembers(state,unit).some(isUnitBattleShocked)) blockedReason='Battle-shocked units cannot receive Stratagems.';
    blockedReason ??=getStratagemUseBlock(state,{playerId,unitId:unit.id,stratagemId:'golden-light-of-the-moiraides'});
    if (!blockedReason && getCommandPointBalance(state,playerId)<2) blockedReason='Needs 2 CP.';
    return {stratagemId:'golden-light-of-the-moiraides',title:'Golden Light of the Moiraides',playerId,unitId:unit.id,unitName:unit.name,
      cpCost:2,timing:'Your Movement phase · when a friendly unit in Reserves is selected to make an ingress move',
      effect:'Until the start of your next turn, attacks targeting this unit are -1 to Hit and enemy units cannot target it with Snap Shooting.',
      available:!blockedReason,blockedReason,sourceUrl:ADEPTUS_CUSTODES_RULE_SOURCES.currentReference};
  });
}

const LIONS_SHEETS=new Set([
  'adeptus-custodes:allarus-custodians',
  'adeptus-custodes:aquilon-terminators-with-solarite-power-gauntlets',
  'adeptus-custodes:aquilon-terminators-with-solarite-power-talons'
]);

export function getUnleashTheLionsOpportunities(state,{playerId,unitId=null}={}) {
  if(state?.battle?.status!=='active'||state.phase!=='command'||!playerId||
    (state.activePlayer??state.battle?.activePlayerId)!==playerId) return [];
  const roster=state.armyRosters?.[playerId];
  if(!roster||!isAdeptusCustodesFaction(roster.faction)||!getRosterDetachmentNames(roster).includes('Lions of the Emperor')) return [];
  return (state.units??[]).filter(unit=>unit.ownerId===playerId&&unit.status==='deployed'&&
    (!unitId||unit.id===unitId)&&LIONS_SHEETS.has(unit.metadata?.datasheetId)).map(unit=>{
    const bodyguardCount=Number.isInteger(unit.currentStrength)?unit.currentStrength:
      Number.isInteger(unit.metadata?.currentModelCount)?unit.metadata.currentModelCount:Number(unit.metadata?.modelCount);
    const formation=getCombatFormationMembers(state,unit);
    const leaders=formation.filter(member=>member.id!==unit.id);
    const count=bodyguardCount+leaders.length;
    let blockedReason=null;
    if(getCombatFormationRoot(state,unit)?.id!==unit.id)
      blockedReason='Select the Terminator bodyguard unit.';
    if(!blockedReason&&(leaders.length>1||leaders.some(member=>
      Number(member.currentStrength??member.metadata?.currentModelCount??member.metadata?.modelCount??1)!==1)))
      blockedReason='Review the attached Leader models before splitting.';
    if(!blockedReason&&(!Number.isInteger(bodyguardCount)||bodyguardCount<1||count<2))
      blockedReason='Needs at least two surviving models in the attached unit.';
    if(!blockedReason&&formation.some(isUnitBattleShocked)) blockedReason='Battle-shocked units cannot receive Stratagems.';
    if(!blockedReason&&unit.metadata?.splitOriginId) blockedReason='Already split into single-model units.';
    blockedReason??=getStratagemUseBlock(state,{playerId,unitId:unit.id,stratagemId:'unleash-the-lions'});
    if(!blockedReason&&getCommandPointBalance(state,playerId)<1) blockedReason='Needs 1 CP.';
    return {stratagemId:'unleash-the-lions',title:'Unleash the Lions',playerId,unitId:unit.id,
      unitName:unit.name,modelCount:count,cpCost:1,timing:'Your Command phase',
      effect:'Split this unit into one-model units, each with Starting Strength 1.',
      available:!blockedReason,blockedReason,
      sourceUrl:'https://assets.warhammer-community.com/eng_may_2025_wh40k_adeptus_custodes_lions_of_the_emperor_detachment-5ej58wehjr-hin5cateh0.pdf'};
  });
}

/**
 * Map positions are advisory, so the player confirms the target unit is within
 * range of the selected objective at the table before recording this use.
 */
export function getImpenetrableBastionOpportunities(state,{playerId,unitId=null}={}) {
  if (state?.battle?.status!=='active' || state.phase!=='movement' || !playerId ||
      (state.activePlayer??state.battle?.activePlayerId)!==playerId) return [];
  const roster=state.armyRosters?.[playerId];
  if (!roster || !isAdeptusCustodesFaction(roster.faction) ||
      !getRosterDetachmentNames(roster).includes("Emperor's Chosen")) return [];
  const selected=unitId ? state.units?.find(unit=>unit.id===unitId) : null;
  const focused=selected?.ownerId===playerId ? rootOf(state,selected) : null;
  const objectives=(state.objectives??[]).filter(objective=>objective.control?.controlState==='controlled' &&
    objective.control.controllerId===playerId && objective.securedByPlayerId!==playerId);
  return (state.units??[]).filter(unit=>unit.ownerId===playerId && unit.status==='deployed' &&
    rootOf(state,unit)===unit.id && (!focused || unit.id===focused)).flatMap(unit=>{
    const members=getCombatFormationMembers(state,unit);
    const keywords=members.flatMap(member=>getBattleUnitDatasheet(state,member)?.keywords??[])
      .map(keyword=>String(keyword).toLowerCase());
    if (!keywords.includes('adeptus custodes') || keywords.includes('anathema psykana') ||
        keywords.includes('monster') || keywords.includes('vehicle')) return [];
    let blockedReason=members.some(isUnitBattleShocked)?'Battle-shocked units cannot receive Stratagems.':null;
    blockedReason??=getStratagemUseBlock(state,{playerId,unitId:unit.id,stratagemId:'impenetrable-bastion'});
    if (!blockedReason && getCommandPointBalance(state,playerId)<1) blockedReason='Needs 1 CP.';
    return objectives.map(objective=>({
      stratagemId:'impenetrable-bastion',title:'Impenetrable Bastion',playerId,unitId:unit.id,
      unitName:unit.name,objectiveId:objective.id,objectiveName:objective.name??objective.id,
      cpCost:1,timing:'End of your Movement phase',
      effect:'Secure the selected objective. It remains under your control without a unit in range until the opponent has greater control at the end of a phase.',
      available:!blockedReason,blockedReason,sourceUrl:ADEPTUS_CUSTODES_RULE_SOURCES.currentReference
    }));
  });
}

/** Opponent Shooting: the player confirms the selected target at the table. */
export function getIncomingCustodesStratagemOpportunities(state,{playerId,unitId}={}) {
  if(state?.battle?.status!=='active'||state.phase!=='shooting'||!playerId||!unitId||
    (state.activePlayer??state.battle?.activePlayerId)===playerId) return [];
  const selected=state.units?.find(unit=>unit.id===unitId);
  if(!selected||selected.ownerId!==playerId) return [];
  const root=getCombatFormationRoot(state,selected)??selected;
  const names=new Map([['Vigil Unending','vigil-unending'],['Honoured Interred','honoured-interred']]);
  const reminders=getCustodesDetachmentStratagemReminders(state,{playerId,unitId:root.id,livePanel:true});
  return reminders.filter(entry=>names.has(entry.title)).map(entry=>{
    const stratagemId=names.get(entry.title);
    let blockedReason=getCombatFormationMembers(state,root).some(isUnitBattleShocked)
      ? 'Battle-shocked units cannot receive Stratagems.' : null;
    blockedReason??=getStratagemUseBlock(state,{playerId,unitId:root.id,stratagemId});
    if(!blockedReason&&!entry.affordable) blockedReason='Needs '+entry.cpCost+' CP.';
    return {...entry,stratagemId,playerId,unitId:root.id,unitName:root.name,
      available:!blockedReason,blockedReason};
  });
}
