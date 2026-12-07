import { unitDisplayName } from './map-unit-labels.js';
import { heroicInterventionOffer } from '../rules/fight-maneuvers.js';
import { COMMAND_TYPES } from '../commands/game-commands.js';
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export function renderQuickHeroic(state,offer,{unitId=null,mode=null,targetIds=[]}={}){
 if(!offer)return '';
 const button=(attr,value,label,selected=false)=>'<button type="button" '+attr+'="'+esc(value)+'" aria-pressed="'+String(selected)+'">'+esc(label)+'</button>';
 const modes=[...(offer.canLeap?[['leap-to-defend','Leap to Defend · 1 CP']]:[]),...(offer.canIntoFray?[['into-the-fray','Into the Fray · 2 CP']]:[])];
 const targets=mode?offer.enemies.filter(u=>mode!=='leap-to-defend'||u.charged):[];
 const ready=unitId&&mode&&targetIds.length;
 return '<section class="heroic-intervention-form" data-heroic-intervention data-heroic-quick><strong>Heroic Intervention · End of Charge</strong>'+
 '<small>Choose a reacting unit and mode before rolling. Confirm distances and eligibility on the tabletop.</small>'+
 '<strong>Intervening unit</strong><div class="heroic-quick-choices">'+offer.units.map(u=>button('data-heroic-quick-unit',u.id,unitDisplayName(state,u.id),unitId===u.id)).join('')+'</div>'+
 (unitId?'<strong>Mode</strong><div class="heroic-quick-choices">'+modes.map(([id,label])=>button('data-heroic-quick-mode',id,label,mode===id)).join('')+'</div>':'')+
 (mode?'<small>'+ (mode==='leap-to-defend'?'Only enemies that charged this phase.':'Modified roll capped at 6″; only legal targets within 6″.')+' Intervening unit must be unengaged and within 12″ of an enemy.</small><strong>Declared targets</strong><div class="heroic-quick-choices">'+targets.map(t=>button('data-heroic-quick-target',t.id,unitDisplayName(state,t.id),targetIds.includes(t.id))).join('')+'</div>':'')+
 (unitId&&mode?'<small>Record the resolved tabletop result. Tapping confirms the mode was selected before rolling, distances and eligibility were legal, and the opponent finished charging. CP is spent even on failure.</small><div class="heroic-quick-choices"><button type="button" data-heroic-quick-success '+(ready?'':'disabled')+'>Successful · record &amp; spend CP</button><button type="button" data-heroic-quick-fail>Failed · record &amp; spend CP</button></div>':'')+
 '<button type="button" data-heroic-detailed>Enter exact distances and roll instead</button></section>';
}
export function quickHeroicCommand(state,selection,succeeded){
 const offer=heroicInterventionOffer(state,{endConfirmed:true});
 if(!offer)throw new Error('Heroic Intervention is no longer available.');
 return {type:COMMAND_TYPES.RECORD_HEROIC_INTERVENTION,payload:{triggerKey:offer.triggerKey,unitId:selection.unitId,mode:selection.mode,targetIds:[...selection.targetIds],succeeded,endConfirmed:true,eligibleConfirmed:true,modeConfirmedBeforeRoll:true,tabletopConfirmedResult:true}};
}
