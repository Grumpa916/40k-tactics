import { THREE_STRATAGEMS, getThreeCustodesStratagemOpportunities } from '../rules/three-custodes-stratagem-opportunities.js';
import { renderDreadfulFoeControls } from './custodes-dreadful-foe-controls.js';
import { unitDisplayName } from './map-unit-labels.js';
import { COMMAND_TYPES } from '../commands/game-commands.js';
import { getLivePhaseReminderEntries } from './live-phase-reminder-filter.js';
import { getPreternaturalRapidityOpportunities, getLightningWrathOpportunities, getGoldenLightOpportunities, getUnleashTheLionsOpportunities, getImpenetrableBastionOpportunities } from '../rules/custodes-detachment-stratagem-opportunities.js';
import { getBattleRulesReminders, getTargetDefenseReminders, getUnitBattleNote } from '../rules/battle-rules-reminders.js';
import { getUnitReminderPrompts } from '../rules/unit-reminder-prompts.js';
import { renderVenatariAbilityControls, readVenatariAbilityForm } from './venatari-ability-controls.js';
import { renderGuardiansStratagemOpportunities, readGuardiansStratagemForm } from './guardians-stratagem-controls.js';
import { getGuardiansStratagemOpportunities } from '../rules/guardians-stratagem-opportunities.js';
import { getCustodesDetachmentRuleReminders, getCustodesDetachmentStratagemReminders } from '../rules/custodes-detachment-rule-reminders.js';
import { renderSpaceMarineStratagemOpportunities } from './space-marine-stratagem-controls.js';
import { getSpaceMarineStratagemOpportunities } from '../engine/space-marine-stratagem-transitions.js';
import { renderCustodesDetachmentStratagemControls, readCustodesDetachmentStratagemForm } from './custodes-detachment-stratagem-controls.js';
import { renderResurrectionOrbControls, readResurrectionOrbForm } from './necron-resurrection-orb-controls.js';

const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#039;');
const stylesheet=new URL('./styles/rules-reminders.css?v=moment-shackle-phase-opening',import.meta.url).href;
const style=()=>'<link rel="stylesheet" href="'+esc(stylesheet)+'">';
const perspective=(state,id)=>id??state.players?.[0]?.id??state.activePlayer;

function groupEntries(entries,state) {
  const grouped=new Map();
  for(const raw of entries) {
    const entry=raw.unitId&&raw.unitName?{...raw,unitName:unitDisplayName(state,raw.unitId)}:raw;
    const key=entry.limit?entry.ruleId+':'+entry.unitId:entry.ruleId+':'+entry.effect;
    const existing=grouped.get(key);
    if(existing && entry.unitName) existing.unitName=[existing.unitName,entry.unitName].filter(Boolean).join(', ');
    else grouped.set(key,{...entry});
  }
  return [...grouped.values()];
}

function isOpponentUnit(state, unitId, playerId) {
  const unit=state.units?.find(item=>item.id===unitId);
  return Boolean(unit && playerId && unit.ownerId && unit.ownerId!==playerId);
}

function renderEntry(entry, state, playerId) {
  const opponent=entry.kind==='opponent' || isOpponentUnit(state,entry.unitId,playerId);
  const active = isActiveEffect(entry);
  const chosenEffect = entry.choices?.find(choice => choice.id === entry.used?.choice)?.effect;
  const effectMarkup = !entry.used && entry.katahEffectLines?.length
    ? '<div class="rules-reminder-katah-effects">'+entry.katahEffectLines.map(line=>
        '<p data-katah-effect="'+esc(line.name)+'"><strong>'+esc(line.name)+':</strong> '+esc(line.effect)+'</p>'
      ).join('')+'</div>'
    : '<p>'+esc(active?chosenEffect??entry.effect:entry.used?'This limited ability has already been used.':entry.effect)+'</p>';
  const context=' data-rule-id="'+esc(entry.ruleId)+'" data-rule-unit="'+esc(entry.unitId??'')+'" data-rule-player="'+esc(entry.playerId)+'"';
  const actions=entry.used?'':entry.katahChoices?entry.katahChoices.map(choice=>'<button type="button" data-record-katah-reminder'+context+' data-katah-name="'+esc(choice.id)+'">'+esc(choice.label)+'</button>').join(''):entry.choices?entry.choices.map(choice=>'<button type="button" data-record-rule-use'+context+' data-rule-choice="'+esc(choice.id)+'">Mark used · '+esc(choice.label)+'</button>').join(''):
    entry.action?'<button type="button" data-record-rule-use'+context+'>'+esc(entry.action)+'</button>':'';
  return '<article class="rules-reminder-card'+(opponent?' is-opponent':'')+(active?' is-active':entry.used?' is-used':'')+'"><header><strong>'+esc(entry.title)+'</strong>'+
    (entry.limit?'<span>'+(active?'Active this phase':entry.used?'Used':'Available')+'</span>':'')+'</header>'+
    (opponent?'<span class="rules-owner-label">Opponent</span>':'')+
    (entry.unitName?'<small>'+esc(entry.unitName)+'</small>':'')+'<small>'+esc(entry.timing??'')+(entry.cpCost?' · '+entry.cpCost+' CP':'')+'</small>'+
    effectMarkup+(entry.used?'<p class="rules-reminder-used">Recorded in round '+esc(entry.used.round)+' · '+esc(entry.used.phase)+(entry.used.choice?' · '+esc(entry.choices?.find(choice=>choice.id===entry.used.choice)?.label??entry.used.choice):'')+'</p>':'')+
    (entry.used?.actualWounds !== undefined?'<p>'+esc(unitDisplayName(state,entry.used.targetId))+' · '+esc(entry.used.actualWounds)+' wounds lost recorded</p>':'')+
    (entry.used?.cpSpent !== undefined?'<p>'+esc(entry.used.cpSpent)+' CP spent</p>':'')+
    (actions?'<div class="rules-reminder-actions">'+actions+'</div>':'')+renderVenatariAbilityControls(state, entry)+
    '<a href="'+esc(entry.sourceUrl)+'" target="_blank" rel="noopener noreferrer">Rule reference</a></article>';
}

const isActiveEffect = entry => Boolean(entry.used && entry.duration === 'phase' && entry.activeThisPhase);

function renderDetachmentStratagemReminders(state,playerId,{livePanel=false,selectedUnitId=null}={}) {
  // These have actionable controls in the Emperor's Chosen opportunity section.
  const all=getCustodesDetachmentStratagemReminders(state,{playerId,unitId:selectedUnitId,livePanel})
    .filter(entry=>!(entry.detachmentName==="Emperor's Chosen" &&
      ['Superhuman Focus','In Auramite Clad'].includes(entry.title)) && entry.title!=='Vigil Unending');
  const controlled = {
    'Preternatural Rapidity':getPreternaturalRapidityOpportunities,
    'Lightning Wrath':getLightningWrathOpportunities,
    'Golden Light of the Moiraides':getGoldenLightOpportunities,
    'Unleash the Lions':getUnleashTheLionsOpportunities,
    'Impenetrable Bastion':getImpenetrableBastionOpportunities
  };
  const threeByTitle=Object.fromEntries(Object.entries(THREE_STRATAGEMS).map(([id,definition])=>[definition[1],id]));
  for(const [title,id] of Object.entries(threeByTitle)) controlled[title]=(state,options)=>getThreeCustodesStratagemOpportunities(state,{...options,stratagemId:id});
  const entries=livePanel ? all.filter(entry => {
    if (!entry.affordable) return false;
    const opportunities=controlled[entry.title]?.(state,{playerId,unitId:selectedUnitId});
    return !opportunities || opportunities.some(option => option.available);
  }) : all;
  if(!entries.length)return '';
  return '<details class="unit-rules-reminders" data-view-key="detachment-stratagem-windows"><summary>Detachment Stratagems · current phase · '+entries.length+'</summary>'+entries.map(entry=>
    '<article class="rules-reminder-card"><header><strong>'+esc(entry.detachmentName)+' · '+esc(entry.title)+' · '+esc(entry.cpCost)+' CP</strong><span>'+(entry.affordable?'Check trigger':'Needs more CP')+'</span></header>'+
    '<small>'+esc(entry.timing)+'</small><p>'+esc(entry.effect)+'</p><small>Confirm the exact trigger, target eligibility, and phase limits in the rule reference; enough CP does not by itself make this Stratagem usable.</small>'+
    (threeByTitle[entry.title]?renderCustodesDetachmentStratagemControls(state,{playerId,stratagemId:threeByTitle[entry.title]}):'')+
    (entry.title==='Preternatural Rapidity'?renderCustodesDetachmentStratagemControls(state,{playerId,stratagemId:'preternatural-rapidity'}):'')+
    (entry.title==='Lightning Wrath'?renderCustodesDetachmentStratagemControls(state,{playerId,stratagemId:'lightning-wrath'}):'')+
    (entry.title==='Golden Light of the Moiraides'?renderCustodesDetachmentStratagemControls(state,{playerId,stratagemId:'golden-light-of-the-moiraides'}):'')+
    (entry.title==='Unleash the Lions'?renderCustodesDetachmentStratagemControls(state,{playerId,stratagemId:'unleash-the-lions'}):'')+
    (entry.title==='Impenetrable Bastion'?renderCustodesDetachmentStratagemControls(state,{playerId,stratagemId:'impenetrable-bastion'}):'')+
    '<a href="'+esc(entry.sourceUrl)+'" target="_blank" rel="noopener noreferrer">Rule reference</a></article>'
  ).join('')+'</details>';
}

export function renderStratagemOpportunityReminders(state,{perspectivePlayerId=null,selectedUnitId=null,livePanel=false}={}) {
  const playerId=perspective(state,perspectivePlayerId);
  const guardians=renderGuardiansStratagemOpportunities(state,{playerId,unitId:selectedUnitId,onlyActionable:livePanel});
  const detachment=renderDetachmentStratagemReminders(state,playerId,{livePanel,selectedUnitId});
  const marine=renderSpaceMarineStratagemOpportunities(state,{playerId,unitId:selectedUnitId,livePanel});
  return guardians||detachment||marine?style()+guardians+detachment+marine:'';
}

// Show conditional reminders only at the recorded interaction that supplies
// their trigger. These cards never apply a rule or record a result.
export function renderContextualUnitPrompts(state, {playerId, window, unitId=null, targetId=null}={}) {
  const entries=getUnitReminderPrompts(state,{playerId,window,unitId,targetId});
  if(!entries.length)return '';
  return style()+'<section class="unit-rules-reminders contextual-unit-prompts" role="status" aria-label="Current unit ability prompts" data-contextual-window="'+esc(window)+'">'+
    '<strong>Check unit ability</strong>'+entries.map(entry=>
      '<article class="rules-reminder-card'+(isOpponentUnit(state,entry.unitId,playerId)?' is-opponent':'')+'" data-contextual-rule="'+esc(entry.ruleId)+'"><header><strong>'+esc(entry.title)+'</strong></header>'+
      '<small>'+esc(entry.unitId?unitDisplayName(state,entry.unitId):entry.unitName??'')+' · '+esc(entry.timing)+'</small><p>'+esc(entry.effect)+'</p>'+
      (entry.candidateTargetIds?.length?'<small>Recorded surviving targets: '+entry.candidateTargetIds.map(id=>esc(unitDisplayName(state,id))).join(', ')+'</small>':'')+
      '<small>Confirm this rule and its conditions at the table.</small></article>'
    ).join('')+'</section>';
}

// Moment Shackle is a phase-opening decision, not an incoming-attack reaction.
 // Use the existing engine's eligibility and once-per-army history; never
 // manufacture a new opportunity after an activation or target is recorded.
export function renderMomentShacklePhasePrompt(state,{perspectivePlayerId=null}={}) {
  const playerId=perspective(state,perspectivePlayerId);
  const ownTurn=(state.activePlayer??state.battle?.activePlayerId)===playerId;
  const entries=getBattleRulesReminders(state,{playerId}).filter(entry=>entry.ruleId==='moment-shackle' &&
    (entry.available || (isActiveEffect(entry) && entry.used.unitId===entry.unitId)));
  const choicesForPhase=state.phase==='fight'?['attacks','save']:
    (state.phase==='shooting'&&!ownTurn || state.phase==='movement'&&ownTurn)?['save']:[];
  const cards=entries.flatMap(entry=>{
    const active=isActiveEffect(entry);
    const choices=(entry.choices??[]).filter(choice=>choicesForPhase.includes(choice.id));
    if(!active&&!choices.length)return [];
    const context=' data-rule-id="moment-shackle" data-rule-unit="'+esc(entry.unitId)+'" data-rule-player="'+esc(playerId)+'"';
    const benefit=entry.choices?.find(choice=>choice.id===entry.used?.choice)?.effect;
    const buttons=active?'':'<div class="rules-reminder-actions">'+choices.map(choice=>
      '<button type="button" data-record-rule-use'+context+' data-rule-choice="'+esc(choice.id)+'">'+
      esc(choice.id==='attacks'?'+3 Axe attacks':'3+ invulnerable save')+'</button>').join('')+'</div>';
    const timing=active?'Active this phase': 'Start of phase · once per battle · 0 CP';
    const explanation=active?benefit:state.phase==='fight'?
      'Choose one: Watcher’s Axe 6 → 9 attacks, or 3+ invulnerable save for Trajann only.':
      state.phase==='movement'?'Consider protection against Fire Overwatch. 3+ invulnerable save for Trajann only.':
      '3+ invulnerable save for Trajann only, not his bodyguard.';
    return ['<section data-moment-shackle-prompt class="rules-reminder-card moment-shackle-prompt'+(active?' is-active':'')+
      '" aria-label="Moment Shackle"><header><strong>Moment Shackle</strong><span>'+esc(timing)+'</span></header>'+
      '<small>'+esc(unitDisplayName(state,entry.unitId))+'</small><p>'+esc(explanation)+'</p>'+buttons+'</section>'];
  });
  return cards.length?style()+cards.join(''):'';
}

export function renderUnitRulesReminders(state,{perspectivePlayerId=null,selectedUnitId=null,includeStratagems=true,livePanel=false,suppressFightKatah=false}={}) {
  const playerId=perspective(state,perspectivePlayerId);
  const sourceEntries=getBattleRulesReminders(state,{playerId,unitId:selectedUnitId})
    .filter(entry=>(!entry.used||isActiveEffect(entry)) &&
      !(livePanel && suppressFightKatah && state.phase==='fight' && entry.ruleId==='katah-fight-window'));
  const entries=groupEntries(livePanel ? getLivePhaseReminderEntries(state,{playerId,selectedUnitId,entries:sourceEntries}) : sourceEntries,state);
  entries.sort((a,b)=>Number(b.ruleId==='aquila-commander')-Number(a.ruleId==='aquila-commander'));
  const sourceDetachment=getCustodesDetachmentRuleReminders(state,{playerId,unitId:selectedUnitId});
  const detachmentEntries=livePanel?getLivePhaseReminderEntries(state,{playerId,selectedUnitId,entries:sourceDetachment}):sourceDetachment;
  const stratagemHtml=includeStratagems?renderStratagemOpportunityReminders(state,{perspectivePlayerId,selectedUnitId,livePanel}):'';
  const note=selectedUnitId?getUnitBattleNote(state,selectedUnitId):'';
  const dreadful=renderDreadfulFoeControls(state,playerId);
  const contextual=livePanel&&selectedUnitId?renderContextualUnitPrompts(state,{playerId,window:'unit-selection',unitId:selectedUnitId}):'';
  if(!entries.length&&!detachmentEntries.length&&!note)return dreadful+contextual+stratagemHtml;
  const opening=entries.some(entry=>entry.kind==='decision');
  return style()+'<details class="unit-rules-reminders" data-view-key="unit-rules-reminders"'+(opening?' open':'')+'><summary>Rules reminders · '+(entries.length+detachmentEntries.length)+'</summary>'+
    (note?'<div class="rules-personal-note'+(isOpponentUnit(state,selectedUnitId,playerId)?' is-opponent':'')+'"><strong>'+(isOpponentUnit(state,selectedUnitId,playerId)?'Opponent unit notes':'My notes')+'</strong><p>'+esc(note)+'</p></div>':'')+
    entries.map(entry=>renderEntry(entry,state,playerId)).join('')+detachmentEntries.map(entry=>renderEntry(entry,state,playerId)).join('')+'</details>'+dreadful+contextual+stratagemHtml;
}

export function renderTargetDefenseReminders(state,options={}) {
  const entries=options.entries??getTargetDefenseReminders(state,options);
  const target=state.units?.find(unit=>unit.id===(options.allocationTargetId??options.targetUnitId));
  const note=target?getUnitBattleNote(state,target.id):'';
  const detachmentEntries=target?getCustodesDetachmentRuleReminders(state,{playerId:target.ownerId,unitId:target.id,selectedToAttack:false}):[];
  // Target defenses may describe an enemy, but only the viewing player may
  // operate a defensive Stratagem in the live sidebar.
  const ownDefense=options.viewingPlayerId==null || (target?.ownerId===options.viewingPlayerId &&
    (state.phase==='fight'||(state.activePlayer??state.battle?.activePlayerId)!==options.viewingPlayerId));
  const guardians=target&&ownDefense&&!options.quickControls?['in-auramite-clad','vigil-unending'].map(stratagemId=>renderGuardiansStratagemOpportunities(state,{playerId:target.ownerId,unitId:target.id,stratagemId,enemyUnitId:options.attackerId,onlyActionable:options.viewingPlayerId!=null})).join(''):'';
  if(!entries.length&&!detachmentEntries.length&&!note&&!guardians)return '';
  const opponentTarget=isOpponentUnit(state,target?.id,perspective(state,options.viewingPlayerId));
  const passive=entries.length||detachmentEntries.length||note
    ? '<details class="rules-target-defense'+(opponentTarget?' is-opponent':'')+'" data-view-key="target-defensive-abilities" aria-label="Target defensive rules" data-target-defense-reminders><summary>Target defenses · '+esc(target?unitDisplayName(state,target):'Selected unit')+' · abilities &amp; notes</summary><ul>'+
      entries.map(entry=>'<li'+(entry.conditional?' class="is-conditional"':'')+'><strong>'+esc(entry.title)+'</strong><span>'+esc(entry.effect)+'</span></li>').join('')+
      detachmentEntries.map(entry=>'<li class="is-conditional"><strong>'+esc(entry.title)+'</strong><span>'+esc(entry.effect)+'</span></li>').join('')+'</ul>'+
      (note?'<div class="rules-personal-note'+(opponentTarget?' is-opponent':'')+'"><strong>'+(opponentTarget?'Opponent unit notes':'Unit notes')+'</strong><p>'+esc(note)+'</p></div>':'')+'</details>' : '';
  return style()+'<section class="target-defense-stack" aria-label="Defensive review">'+
    (guardians?'<div class="target-defense-actions"><strong>Defensive stratagems</strong>'+guardians+'</div>':'')+
    passive+'</section>';
}

export function renderRulesReminderDialog(state,{playerId,unitId=null,draft=null,message=''}={}) {
  playerId=perspective(state,playerId);
  const entries=groupEntries(getBattleRulesReminders(state,{playerId}),state);
  const detachmentEntries=getCustodesDetachmentRuleReminders(state,{playerId});
  const units=state.units??[];
  const active=entries.filter(entry=>!entry.used||isActiveEffect(entry)),used=entries.filter(entry=>entry.used&&!isActiveEffect(entry));
  return style()+'<div class="rules-reminder-backdrop" data-rules-backdrop><section class="rules-reminder-dialog" role="dialog" aria-modal="true" aria-labelledby="rules-reminder-title">'+
    '<header class="rules-reminder-heading"><h2 id="rules-reminder-title">Rules &amp; unit notes</h2><button type="button" data-close-rules-reminders>Close</button></header>'+
    '<p class="rules-reminder-phase">Current phase: '+esc(state.phase)+' · '+active.length+' current reminders</p>'+
    '<p class="rules-reminder-help">Confirm distances and rule conditions at the table. “Mark used” tracks a tabletop declaration. Venatari controls update recorded wounds, reserves and the CP cost you confirm; CP confirmation and Re-ready buttons also update their recorded resources.</p>'+
    (message?'<p role="status">'+esc(message)+'</p>':'')+
    '<div class="rules-reminder-list">'+(active.map(entry=>renderEntry(entry,state,playerId)).join('')+detachmentEntries.map(entry=>renderEntry(entry,state,playerId)).join('')||'<p>No faction reminders are due in this phase.</p>')+'</div>'+
    (used.length?'<details><summary>Used abilities · '+used.length+'</summary>'+used.map(entry=>renderEntry(entry,state,playerId)).join('')+'</details>':'')+
    renderDreadfulFoeControls(state,playerId)+renderGuardiansStratagemOpportunities(state,{playerId})+renderDetachmentStratagemReminders(state,playerId)+
    renderSpaceMarineStratagemOpportunities(state,{playerId,unitId,livePanel:false})+
    renderResurrectionOrbControls(state,{playerId,message})+
    '<form class="rules-unit-note-editor'+(isOpponentUnit(state,unitId,playerId)?' is-opponent':'')+'" data-save-unit-rules-note><h3>Unit notes</h3><span class="rules-owner-label" data-note-owner-label>'+(isOpponentUnit(state,unitId,playerId)?'Opponent':'Your army')+'</span><label>Unit<select data-rules-note-unit>'+units.map(unit=>'<option value="'+esc(unit.id)+'"'+(unit.id===unitId?' selected':'')+'>'+esc((state.players?.find(p=>p.id===unit.ownerId)?.name??unit.ownerId)+' · '+unitDisplayName(state,unit))+'</option>').join('')+'</select></label>'+
    '<label>Notes<textarea data-unit-rules-note maxlength="2000" rows="4" placeholder="A reminder for this unit…">'+esc(draft??getUnitBattleNote(state,unitId))+'</textarea></label><button type="submit"'+(!unitId?' disabled':'')+'>Save unit notes</button></form></section></div>';
}

export function createRulesReminderController(container,{session,perspectivePlayerId=null}={}) {
  let open=false,unitId=null,message='',returnFocus=null;
  const drafts=new Map();
  const captureDraft=()=>{const field=container.querySelector?.('[data-unit-rules-note]');if(field&&unitId)drafts.set(unitId,field.value);};
  function refresh({capture=true}={}) {
    const host=container.querySelector?.('[data-rules-reminder-host]');
    if(!host)return;
    if(capture)captureDraft();
    const state=session.getState(),playerId=perspective(state,perspectivePlayerId);
    const entries=groupEntries(getBattleRulesReminders(state,{playerId}).filter(entry=>!entry.used||isActiveEffect(entry)),state);
    const guardiansCount=new Set(getGuardiansStratagemOpportunities(state,{playerId}).filter(entry=>entry.available||entry.active).map(entry=>entry.stratagemId)).size;
    const detachmentCount=getCustodesDetachmentRuleReminders(state,{playerId}).length;
    const stratagemCount=getCustodesDetachmentStratagemReminders(state,{playerId}).length;
    const marineCount=getSpaceMarineStratagemOpportunities(state,{playerId,unitId}).filter(x=>x.available).length;
    for(const button of container.querySelectorAll?.('[data-toggle-rules-reminders]')??[]) {
      button.textContent='Rules · '+(entries.length+detachmentCount+stratagemCount+guardiansCount+marineCount);button.setAttribute('aria-expanded',String(open));
      button.hidden=state.battle?.status!=='active';
    }
    if(!state.units?.some(unit=>unit.id===unitId))unitId=state.units?.find(unit=>unit.ownerId===playerId)?.id??state.units?.[0]?.id??null;
    if(state.battle?.status!=='active')open=false;
    const scroll=container.querySelector?.('.rules-reminder-dialog')?.scrollTop??0;
    host.innerHTML=open?renderRulesReminderDialog(state,{playerId,unitId,draft:drafts.get(unitId),message}):'';
    const dialog=container.querySelector?.('.rules-reminder-dialog');if(dialog)dialog.scrollTop=scroll;
  }
  function close(){captureDraft();open=false;refresh();returnFocus?.focus?.();}
  function click(event) {
    const toggle=event.target?.closest?.('[data-toggle-rules-reminders]');
    if(toggle){event.preventDefault?.();returnFocus=toggle;open=!open;refresh();if(open)container.querySelector?.('[data-close-rules-reminders]')?.focus?.();return;}
    if(event.target?.closest?.('[data-close-rules-reminders]')||event.target===container.querySelector?.('[data-rules-backdrop]')){close();return;}
    const marine=event.target?.closest?.('[data-marine-stratagem-use]');
    if(marine){
      const card=marine.closest?.('[data-marine-stratagem-entry]');
      const confirmed=card?.querySelector?.('[data-marine-trigger-confirmed]')?.checked===true;
      const doctrine=card?.querySelector?.('[data-marine-stratagem-doctrine]')?.value??null;
      try{
        session.dispatch({type:COMMAND_TYPES.RECORD_SPACE_MARINE_STRATAGEM_USE,payload:{
          playerId:marine.getAttribute('data-marine-stratagem-player'),
          unitId:marine.getAttribute('data-marine-stratagem-unit'),
          stratagemId:marine.getAttribute('data-marine-stratagem-use'),
          timingConfirmed:confirmed,targetConfirmed:confirmed,
          ...(doctrine?{doctrine}:{})
        }});
        message='Space Marine Stratagem recorded and CP spent. Resolve tabletop effects.';
      }catch(error){message=error?.message??String(error);open=true;}
      refresh();return;
    }
    const katah=event.target?.closest?.('[data-record-katah-reminder]');
    if(katah){try{message='Ka’tah use recorded.';session.dispatch({type:COMMAND_TYPES.RECORD_CUSTODES_KATAH_USE,payload:{playerId:katah.getAttribute('data-rule-player'),unitId:katah.getAttribute('data-rule-unit'),katahName:katah.getAttribute('data-katah-name')}});}catch(error){message=error.message;open=true;}refresh();return;}
    const use=event.target?.closest?.('[data-record-rule-use]');
    if(use){
      try{message='Rule use recorded.';session.dispatch({type:COMMAND_TYPES.RECORD_RULES_REMINDER_USE,payload:{playerId:use.getAttribute('data-rule-player'),unitId:use.getAttribute('data-rule-unit')||null,ruleId:use.getAttribute('data-rule-id'),choice:use.getAttribute('data-rule-choice')||null}});}
      catch(error){message=error.message;open=true;}
      refresh();return;
    }
  }
  function input(event){if(event.target?.hasAttribute?.('data-unit-rules-note')&&unitId)drafts.set(unitId,event.target.value);}
  function change(event){
    if(!event.target?.hasAttribute?.('data-rules-note-unit'))return;
    captureDraft();unitId=event.target.value;message='';
    const state=session.getState(),opponent=isOpponentUnit(state,unitId,perspective(state,perspectivePlayerId));
    const field=container.querySelector?.('[data-unit-rules-note]');
    if(field)field.value=drafts.get(unitId)??getUnitBattleNote(state,unitId);
    const form=container.querySelector?.('[data-save-unit-rules-note]');
    form?.classList?.toggle('is-opponent',opponent);
    const label=container.querySelector?.('[data-note-owner-label]');
    if(label)label.textContent=opponent?'Opponent':'Your army';
    event.target.blur?.();
  }
  function submit(event){
    if(event.target?.hasAttribute?.('data-necron-orb')) {
      event.preventDefault?.();
      try {session.dispatch({type:COMMAND_TYPES.RECORD_NECRON_RESURRECTION_ORB,payload:readResurrectionOrbForm(event.target,perspective(session.getState(),perspectivePlayerId))});message='Resurrection Orb recorded; wounds and models updated.';}
      catch(error){message=error.message;open=true;}
      refresh();return;
    }
    if(event.target?.hasAttribute?.('data-guardians-stratagem-form')) {
      event.preventDefault?.();
      try {session.dispatch({type:COMMAND_TYPES.RECORD_GUARDIANS_STRATAGEM_USE,payload:readGuardiansStratagemForm(event.target)});message=event.target.getAttribute('data-guardians-id')==='superhuman-focus'?'Superhuman Focus recorded; CP updated.':'Stratagem recorded; CP updated.';}
      catch(error){message=error.message;open=true;}
      refresh();return;
    }
    if(event.target?.hasAttribute?.('data-venatari-ability-form')) {
      event.preventDefault?.();
      try {session.dispatch({type:COMMAND_TYPES.RECORD_VENATARI_ABILITY_USE,payload:readVenatariAbilityForm(event.target)});message='Venatari ability recorded.';}
      catch(error){message=error.message;open=true;}
      refresh();return;
    }
    if(event.target?.hasAttribute?.('data-dreadful-foe-form')) {
      event.preventDefault?.();
      try {
        session.dispatch({type:COMMAND_TYPES.RECORD_DREADFUL_FOE,payload:{
          playerId:event.target.getAttribute('data-player-id'),targetId:event.target.querySelector('[name="targetId"]')?.value||null}});
        message='Assemblage of Might choice recorded.';
      } catch(error){message=error.message;open=true;}
      refresh();return;
    }
    if(event.target?.hasAttribute?.('data-custodes-detachment-stratagem-form')) {
      event.preventDefault?.();
      try {
        const payload=readCustodesDetachmentStratagemForm(event.target);
        session.dispatch({type:COMMAND_TYPES.RECORD_CUSTODES_DETACHMENT_STRATAGEM_USE,payload});
        message=THREE_STRATAGEMS[payload.stratagemId]?'Stratagem recorded; 1 CP spent.':payload.stratagemId==='impenetrable-bastion'?'Impenetrable Bastion recorded; 1 CP spent. The selected objective is secured until the opponent has greater control at the end of a phase.':payload.stratagemId==='unleash-the-lions'?'Unleash the Lions recorded; 1 CP spent. Separate units are ready. Drag their markers to their tabletop positions.':payload.stratagemId==='lightning-wrath'?'Lightning Wrath recorded; 1 CP spent. Resolve this unit’s D3+3-inch pile-in at the table.':payload.stratagemId==='golden-light-of-the-moiraides'?'Golden Light recorded; 2 CP spent. Incoming attack estimates now apply -1 to Hit until your next turn.':'Preternatural Rapidity recorded; 1 CP spent. This unit can charge after its Advance this turn.';
      }
      catch(error){message=error.message;open=true;}
      refresh();return;
    }
    if(!event.target?.hasAttribute?.('data-save-unit-rules-note'))return;event.preventDefault?.();captureDraft();const unit=session.getState().units?.find(unit=>unit.id===unitId);try{message='Unit notes saved.';session.dispatch({type:COMMAND_TYPES.SET_UNIT_BATTLE_NOTE,payload:{playerId:unit?.ownerId,unitId,note:drafts.get(unitId)??''}});}catch(error){message=error.message;}refresh();}
  function keydown(event){if(!open)return;if(event.key==='Escape'){event.preventDefault?.();close();return;}if(event.key==='Tab'){const dialog=container.querySelector?.('.rules-reminder-dialog');const items=[...(dialog?.querySelectorAll?.('button:not([disabled]),select,textarea,input,a[href],summary')??[])];const first=items[0],last=items.at(-1),active=container.ownerDocument?.activeElement;if(event.shiftKey&&active===first){event.preventDefault();last?.focus?.();}else if(!event.shiftKey&&active===last){event.preventDefault();first?.focus?.();}}}
  container.addEventListener?.('click',click);container.addEventListener?.('input',input);container.addEventListener?.('change',change);container.addEventListener?.('submit',submit);container.addEventListener?.('keydown',keydown);
  return {refresh,destroy(){for(const [name,fn] of [['click',click],['input',input],['change',change],['submit',submit],['keydown',keydown]])container.removeEventListener?.(name,fn);}};
}
