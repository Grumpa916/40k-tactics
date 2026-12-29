import { getTyranidWargearRuleSet } from '../data/tyranid-wargear-rules.js';
import { createWargearChoiceState, getWargearSlots, readWargearChoiceState, checkWargearChoice, changeWargearQuantity, canSetOptionalWargear } from '../rules/army-wargear-choices.js';
import { escapeHtml as e } from './army-builder-html.js';
import { getOptionalWargearLimit } from '../rules/wargear-quantity-limits.js';

const PROFILE_STATS=[['range','Range'],['attacks','A'],['skill','Skill'],['strength','S'],['ap','AP'],['damage','D']];
function profileCells(unit,name) {
 const choice=[...(getTyranidWargearRuleSet(unit.datasheetId)?.slots ?? []).flatMap(slot=>slot.choices),...(getTyranidWargearRuleSet(unit.datasheetId)?.optional ?? [])].find(choice=>choice.name===name);
 const names=choice?.profiles ?? [name];
 const profiles=(unit.datasheet?.weapons ?? []).filter(weapon=>names.includes(weapon.name));
 if(!profiles.length) return `<td class="ab-choice-note" colspan="6">${choice?.profiles?.length===0?'Equipment ability; no attack profile':'See weapon profile below'}</td>`;
 const weapon=profiles[0];
 return PROFILE_STATS.map(([key,label])=>`<td data-stat="${label}">${e(weapon[key]??'—')}</td>`).join('');
}
function row(unit,name,control,reason='') {
 const wrapper=control.startsWith('<input')?'label':'div';
 const blocked=control.startsWith('<input')&&/\sdisabled\b/.test(control);
 return `<tr class="${blocked?'ab-choice-blocked':''}"><th scope="row"><${wrapper} class="ab-weapon-choice">${control}<span>${e(name)}${reason?`<small>${e(reason)}</small>`:''}</span></${wrapper}></th>${profileCells(unit,name)}</tr>`;
}
const table=body=>`<div class="ab-table ab-choice-table"><table><thead><tr><th>Weapon / equipment</th><th>Range</th><th>A</th><th>WS/BS</th><th>S</th><th>AP</th><th>D</th></tr></thead><tbody>${body}</tbody></table></div>`;
function choiceControl(slot,name,selected,reason,extra='') {
 return `<input type="radio" name="wargear-${e(slot)}" data-wargear-choice="${e(slot)}" value="${e(name)}" aria-label="${e(name)}" ${selected?'checked':''} ${reason?'disabled':''} ${extra}>`;
}
function quantityControl(name,quantity,decrease,increase,attributes,step=1) {
 return `<span class="ab-weapon-stepper"><button type="button" data-wargear-step="-1" ${attributes} aria-label="Remove ${step} ${e(name)}" ${decrease?'':'disabled'}>−</button><output aria-label="${e(name)} quantity">${quantity}</output><button type="button" data-wargear-step="1" ${attributes} aria-label="Add ${step} ${e(name)}" ${increase?'':'disabled'}>+</button></span>`;
}
const TELEMON_DATASHEET_ID='adeptus-custodes:telemon-heavy-dreadnought';
function telemonArmCombinationEditor(unit,state,rules) {
 if(unit?.datasheetId!==TELEMON_DATASHEET_ID)return '';
 const combinations=(rules.constraints??[]).filter(rule=>rule.type==='allowed-combinations');
 const constraintIndex=combinations.findIndex(()=>true),constraint=combinations[constraintIndex];
 if(!constraint)return '';
 const options=constraint.combinations??[];
 const names=[...new Set(options.flatMap(combo=>Object.keys(combo??{})))];
 const selectedIndex=options.findIndex(combo=>names.every(name=>
  Number(state.optional[name]??0)===Number(combo?.[name]??0)));
 const weapons=unit.datasheet?.weapons??[];
 const cards=options.map((combo,index)=>{
  const title=Object.entries(combo).map(([name,count])=>`${count>1?`${count} × `:''}${name}`).join(' + ');
  const profiles=Object.entries(combo).map(([name,count])=>{
   const weapon=weapons.find(item=>item.name===name);
   if(!weapon)return `<section class="ab-telemon-weapon"><strong>${e(name)}</strong><p class="ab-muted">Weapon profile unavailable.</p></section>`;
   const metrics=[['Range',weapon.range??'Melee'],['A',weapon.attacks],['WS/BS',weapon.skill],['S',weapon.strength],['AP',weapon.ap],['D',weapon.damage]];
   return `<section class="ab-telemon-weapon"><div class="ab-telemon-weapon__title"><strong>${e(name)}</strong>${count>1?`<span>×${count}</span>`:''}</div><div class="ab-telemon-metrics">${metrics.map(([label,value])=>`<span><small>${e(label)}</small><b>${e(value??'—')}</b></span>`).join('')}</div>${weapon.abilities?`<p class="ab-telemon-traits">${e(weapon.abilities)}</p>`:''}</section>`;
  }).join('');
  return `<label class="ab-telemon-combo ${index===selectedIndex?'is-selected':''}"><span class="ab-telemon-combo__heading"><input type="radio" name="telemon-arm-loadout" data-wargear-combination="${index}" data-wargear-combination-constraint="${constraintIndex}" aria-label="Select Telemon arm loadout: ${e(title)}" ${index===selectedIndex?'checked':''}><strong>${e(title)}</strong></span><span class="ab-telemon-combo__profiles">${profiles}</span></label>`;
 }).join('');
 return `<fieldset class="ab-weapon-group ab-telemon-combinations"><legend>Arm weapons · choose one complete loadout</legend><p>Each card shows every weapon in that legal arm combination. The Spiculus Bolt Launcher is equipped in every loadout.</p><div class="ab-telemon-combo-list">${cards}</div></fieldset>`;
}
export function renderWargearEditor(unit) {
 const rules=getTyranidWargearRuleSet(unit?.datasheetId);
 if(!rules && String(unit?.datasheetId ?? '').startsWith('necrons:')) return '<p class="ab-muted" role="note">Necrons loadout review pending. Weapon profiles are references; confirm equipment against the current datasheet. Automated attack selection is unavailable until the loadout is recorded.</p>';
 if(!rules && String(unit?.datasheetId ?? '').startsWith('space-marines:')) return '<p class="ab-muted" role="note"><strong>Space Marines wargear review pending:</strong> This catalog shows possible weapon profiles, not a confirmed equipped loadout. Confirm the selected weapons, replacements and quantities against the current Codex or Warhammer App. Loadout choice controls will be added only after the options are verified.</p>';
 if(!rules) return '<p class="ab-muted">Use the weapon reference below. Selectable loadout rules are not available for this unit yet.</p>';
 const state=unit.builderWargearState ?? createWargearChoiceState(unit), slots=getWargearSlots(unit);
 const selections=readWargearChoiceState(unit,state);
 const count=name=>selections.find(item=>item.name===name)?.quantity??0;
 const telemon=unit.datasheetId===TELEMON_DATASHEET_ID;
 let html=`<section class="ab-wargear ${unit.datasheetId===TELEMON_DATASHEET_ID?'ab-wargear--telemon':''}" data-wargear-editor="${e(unit.id)}"><h4>Selected wargear</h4><p>${unit.datasheetId===TELEMON_DATASHEET_ID?'Choose one complete arm loadout below. Switching cards replaces the entire arm combination.':'Choose one weapon in each replacement group. Switching a choice replaces the previous weapon.'} Save unit changes to apply this loadout in battle.</p>${state.needsReview?'<p role="alert">Saved equipment needs review. Check the choices below before saving.</p>':''}`;
 if(String(unit?.datasheetId??'').startsWith('space-marines:')){
  html+='<p class="ab-muted" role="note">Reviewed 11th-edition loadout subset; complete October Codex and weapon-effect verification remains outstanding.</p>';
  for(const detail of rules.modelSpecificWargear??[])
   html+=`<p role="note" class="ab-muted"><strong>${e(detail.selection)}:</strong> ${e(detail.effect)} ${detail.automaticVitalsApplied?'Aggregate wound capacity is calculated from confirmed equipment; individual wound allocation remains manual.':'The app does not automatically adjust mixed-model wounds.'}</p>`;
  for(const note of rules.manualWargearNotes??[]) html+=`<p class="ab-muted" role="note">${e(note)}</p>`;
 }
 if(String(unit?.datasheetId??'').startsWith('necrons:'))
  for(const note of rules.manualWargearNotes??[]) html+=`<p class="ab-muted" role="note">${e(note)}</p>`;
 if(['space-marines:heavy-intercessor-squad','space-marines:eradicator-squad-with-melta-rifles','space-marines:inceptor-squad','space-marines:terminator-squad'].includes(unit.datasheetId)) html+='<button type="button" data-wargear-defaults>Use default weapons</button><p class="ab-muted">Replaces draft weapon choices with the standard loadout. Then select Save unit changes. Check the actual models match before playing.</p>';
 if(rules.fixed?.length) html+=`<p class="ab-fixed-wargear"><strong>Always equipped:</strong> ${rules.fixed.map(item=>`${(item.count??0)+(item.perModel??0)*unit.modelCount} × ${e(item.name)}`).join(' · ')}</p>`;
 const perModelCards=(rules.slots?.length??0)>1 && rules.slots.some(slot=>slot.perModel);
 // Mixed Sergeant-only and individual trooper slots must both be visible.
 // A count:-1,perModel:1 trooper slot has one fewer slot than the unit size.
 const individualModels=[...new Set(slots.filter(slot=>slot.model!=null).map(slot=>slot.model))].sort((a,b)=>a-b);
 const hasSergeantSlots=slots.some(slot=>slot.model==null);
 const models=perModelCards?[...(hasSergeantSlots?[null]:[]),...individualModels]:[null];
 if(telemon) html+=telemonArmCombinationEditor(unit,state,rules);
 for(const model of models) {
  if(perModelCards) html+=`<section class="ab-model-wargear"><h4>${model===null?'Sergeant':e(unit.name==='Carnifexes'?'Carnifex':unit.name)+' '+model}</h4>`;
  for(const spec of rules.slots ?? []) {
   const groupSlots=slots.filter(slot=>slot.slotId===spec.id && (!perModelCards||slot.model===model));
   if(!groupSlots.length) continue;
   const title=spec.id==='extra-talons-slot'?'Extra scything talons — choose one':spec.id==='scything-talons-slot'?'Scything talons — choose one':spec.id.replaceAll('-',' ');
   const prompt=unit.loadoutValidation?.choicePrompt;
   const prompted=prompt?.slotId===spec.id;
   html+=`<fieldset class="ab-weapon-group"><legend>${e(prompted?'One choice':title)}</legend>`;
   if(prompted) html+=`<p class="ab-choice-prompt" role="status">${e(prompt.message)} One tap selects it.</p>`;
   if(groupSlots.length===1) {
    const slot=groupSlots[0];
    html+=table(slot.choices.map(choice=>{
     const selected=state.assignments[slot.id]===choice.name;
     const reason=selected?'':checkWargearChoice(unit,state,slot.id,choice.name);
     return row(unit,choice.name,choiceControl(slot.id,choice.name,selected,reason,`data-wargear-single="${e(spec.id)}"`),reason);
    }).join(''));
   } else {
    const baselineRule=(rules.constraints??[]).find(rule=>rule.type==='same-baseline'&&rule.selections.some(name=>spec.choices.some(choice=>choice.name===name)));
    const base=state.baselines?.[spec.id]??spec.choices[0].name;
    if(baselineRule) {
     html+='<p>Choose the unit’s standard weapon. Special weapons below replace that many standard weapons automatically.</p>';
     html+=table(spec.choices.filter(choice=>baselineRule.selections.includes(choice.name)).map(choice=>row(unit,choice.name,`<input type="radio" name="baseline-${e(spec.id)}" data-wargear-baseline="${e(spec.id)}" value="${e(choice.name)}" aria-label="${e(choice.name)}" ${base===choice.name?'checked':''}>`)).join(''));
    }
    html+=`<p><strong>${count(base)} × ${e(base)}</strong> · ${groupSlots.length} models total. Other selections replace this weapon.</p>`;
    const alternatives=spec.choices.filter(choice=>choice.name!==base && (!baselineRule||!baselineRule.selections.includes(choice.name)));
    html+=table(alternatives.map(choice=>{
     const selected=count(choice.name),next=changeWargearQuantity(unit,state,spec.id,choice.name,1),canAdd=next!==state;
     const maxRule=(rules.constraints??[]).find(rule=>rule.type==='max-per-models'&&rule.selection===choice.name);
     const maximum=maxRule?Math.floor(unit.modelCount/maxRule.models)*(maxRule.maxEach??1):groupSlots.length;
     const help=maxRule?`Up to ${maximum}; ${maxRule.maxEach??1} per ${maxRule.models} models.`:'';
     const attrs=`data-wargear-slot="${e(spec.id)}" data-wargear-name="${e(choice.name)}"`;
     const control=maximum<=1?`<input type="checkbox" data-wargear-special="${e(spec.id)}" data-wargear-name="${e(choice.name)}" aria-label="${e(choice.name)}" ${selected?'checked':''} ${!selected&&!canAdd?'disabled':''}>`:quantityControl(choice.name,selected,selected>0,canAdd,attrs);
     return row(unit,choice.name,control,help);
    }).join(''));
   }
   html+='</fieldset>';
  }
  if(perModelCards) html+='</section>';
 }
 if(rules.optional?.length && !telemon) {
  html+='<fieldset class="ab-weapon-group"><legend>Additional equipment</legend><p>These choices add equipment; they do not replace a weapon.</p>';
  html+=table(rules.optional.map(item=>{
   const max=getOptionalWargearLimit(unit.modelCount,item),quantity=state.optional[item.name]??0;
   const step=item.quantityStep??1;
   const canAdd=canSetOptionalWargear(unit,state,item.name,item.allOrNone?max:quantity+step);
   const control=item.allOrNone||max===1?`<input type="checkbox" data-wargear-toggle="${e(item.name)}" aria-label="${e(item.name)}" ${quantity?'checked':''} ${!quantity&&!canAdd?'disabled':''}>`:quantityControl(item.name,quantity,quantity>0,canAdd,`data-wargear-optional="${e(item.name)}"`,step);
   return row(unit,item.name,control,item.quantityStep?`Add ${item.quantityStep} per model; up to ${max} weapons.`:item.allOrNone?`All ${unit.modelCount} models or none.`:item.maxTotal!=null?`Up to ${max} per unit.`:item.perModels?`Up to ${max}; one per ${item.perModels} models.`:`Up to ${max}; one per model.`);
  }).join(''))+'</fieldset>';
 }
 return html+'</section>';
}
export function readWargearSelections(container,unit) {
 if(unit.builderWargearState) return readWargearChoiceState(unit,unit.builderWargearState);
 // Read current checked slot controls for callers outside the draft controller.
 const state=createWargearChoiceState(unit);if(!state)return null;
 for(const input of container.querySelectorAll('[data-wargear-choice]')) if(input.checked)state.assignments[input.getAttribute('data-wargear-choice')]=input.value;
 // Support the former single-select representation when loading older embedded editors.
 for(const input of container.querySelectorAll('[data-wargear-single]')) if(input.tagName==='SELECT'||input.checked===undefined){const slot=getWargearSlots(unit).find(slot=>slot.slotId===input.getAttribute('data-wargear-single'));if(slot)state.assignments[slot.id]=input.value;}
 return readWargearChoiceState(unit,state);
}
