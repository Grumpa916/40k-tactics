import { getApproximateChargeMapDistance } from '../rules/spatial-context.js';
import { unitDisplayName } from './map-unit-labels.js';
import { heroicInterventionOffer } from '../rules/fight-maneuvers.js';
import { COMMAND_TYPES } from '../commands/game-commands.js';
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
// Map centre distances rank choices, never adjudicate legal tabletop range.
export function heroicTargetPriorities(state,offer,{unitId=null,mode=null,targetIds=[]}={}){
 if(!offer||!unitId||!['leap-to-defend','into-the-fray'].includes(mode))return {nearby:[],other:[],selectedOutside:[]};
 const unit=state.units?.find(u=>u.id===unitId);
 const limit=mode==='into-the-fray'?6:12;
 const targets=offer.enemies.map(enemy=>{
   const target=state.units?.find(u=>u.id===enemy.id);
   return {...enemy,distance:unit&&target?getApproximateChargeMapDistance(state,unit,target):null};
 }).sort((a,b)=>(mode==='leap-to-defend'?Number(b.charged)-Number(a.charged):0)||(a.distance??Infinity)-(b.distance??Infinity));
 const near=t=>Number.isFinite(t.distance)&&t.distance<=limit;
 // Keep manually selected distant/unknown targets visible after re-render.
 return {nearby:targets.filter(t=>near(t)),other:targets.filter(t=>!near(t)&&!targetIds.includes(t.id)),selectedOutside:targets.filter(t=>!near(t)&&targetIds.includes(t.id))};
}
export function renderQuickHeroic(state,offer,{unitId=null,mode=null,targetIds=[]}={}){
 if(!offer)return '';
 const button=(attr,value,label,selected=false)=>'<button type="button" '+attr+'="'+esc(value)+'" aria-pressed="'+String(selected)+'">'+esc(label)+'</button>';
 const selected=offer.units.find(unit=>unit.id===unitId);
 const leapCost=selected?.leapCost??1,frayCost=selected?.frayCost??2;
 const modes=[['leap-to-defend','Leap to Defend · '+leapCost+' CP',offer.cp>=leapCost,leapCost],['into-the-fray','Into the Fray · '+frayCost+' CP',offer.cp>=frayCost,frayCost]];
 const {nearby,other,selectedOutside}=heroicTargetPriorities(state,offer,{unitId,mode,targetIds});
 const targetButton=t=>button('data-heroic-quick-target',t.id,unitDisplayName(state,t.id)+(mode==='leap-to-defend'?(t.charged?' · charge recorded':' · confirm charged'):'')+(t.distance==null?' · range unknown':' · map ≈ '+t.distance+'″'),targetIds.includes(t.id));
 const ready=unitId&&mode&&targetIds.length;
 return '<section class="heroic-intervention-form" data-heroic-intervention data-heroic-quick><strong>Heroic Intervention · End of Charge</strong>'+
 '<small>Choose a reacting unit and mode before rolling. Confirm distances and eligibility on the tabletop.</small>'+
 '<strong>Intervening unit</strong><div class="heroic-quick-choices">'+offer.units.map(u=>button('data-heroic-quick-unit',u.id,unitDisplayName(state,u.id),unitId===u.id)).join('')+'</div>'+
 (unitId?'<strong>Mode</strong><div class="heroic-quick-choices">'+modes.map(([id,label,available,cost])=>'<div>'+(available?button('data-heroic-quick-mode',id,label,mode===id):'<button type="button" disabled>'+esc(label)+'</button><small>Requires '+cost+' CP.</small>')+(id==='into-the-fray'?'<small data-heroic-fray-limit>6″ distance restriction</small>':'')+'</div>').join('')+'</div>':'')+
 (mode?'<small>'+ (mode==='leap-to-defend'?'Select only enemies that charged this phase. Selecting an unrecorded target confirms its charge on the tabletop.':'Roll 2D6, apply modifiers, then cap at 6. Targets must be within 6″ and the capped roll.')+' Intervening unit must be unengaged and within 12″ of an enemy.</small><strong>Declared targets · nearby first</strong><small>Map distances are approximate, not legality checks.</small><div class="heroic-quick-choices">'+nearby.map(targetButton).join('')+'</div>'+(!nearby.length?'<small>No targets within estimated range. Check the table.</small>':'')+(selectedOutside.length?'<strong>Selected · confirm range</strong><div class="heroic-quick-choices">'+selectedOutside.map(targetButton).join('')+'</div>':'')+(other.length?'<details data-view-key="heroic-other-targets"><summary>Other targets — confirm range ('+other.length+')</summary><div class="heroic-quick-choices">'+other.map(targetButton).join('')+'</div></details>':''):'')+
 (unitId&&mode?'<small>Record the resolved tabletop result. Tapping confirms the mode was selected before rolling, distances and eligibility were legal, and the opponent finished charging. CP is spent even on failure.</small><div class="heroic-quick-choices"><button type="button" data-heroic-quick-success '+(ready?'':'disabled')+'>Successful · record &amp; spend CP</button><button type="button" data-heroic-quick-fail>Failed · record &amp; spend CP</button></div>':'')+
 '<button type="button" data-heroic-detailed>Enter exact distances and roll instead</button></section>';
}
export function quickHeroicCommand(state,selection,succeeded){
 const offer=heroicInterventionOffer(state,{endConfirmed:true});
 if(!offer)throw new Error('Heroic Intervention is no longer available.');
 return {type:COMMAND_TYPES.RECORD_HEROIC_INTERVENTION,payload:{triggerKey:offer.triggerKey,unitId:selection.unitId,mode:selection.mode,targetIds:[...selection.targetIds],succeeded,endConfirmed:true,eligibleConfirmed:true,modeConfirmedBeforeRoll:true,tabletopConfirmedResult:true,chargedTargetsConfirmed:selection.mode==='leap-to-defend'}};
}
