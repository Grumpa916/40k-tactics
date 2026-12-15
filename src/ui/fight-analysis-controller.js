import {createStateScopedComputationCache} from '../rules/state-scoped-computation-cache.js';
import {getFightAdvisorContext} from '../application/fight-advisor-context.js';
import {fightAdvisory} from './fight-advisor.js';
import {renderIncomingDamageForecast} from './incoming-damage-forecast-view.js';

// Explicit requests apply only to the exact state and selected attack. A
// new selection or a new state (including undo/load) returns to the cheap view.
export function createFightAnalysisRequests(){
 let requestedState,requestedKey;
 const key=options=>JSON.stringify(options);
 return {isRequested(state,options){
     if(state===requestedState&&key(options)===requestedKey)return true;
     // Browsing away closes the request, even if the user later returns to
     // an identical selection. The bounded result cache can still be reused.
     requestedState=undefined;requestedKey=undefined;return false;
   },
   toggle(state,options){
     if(state===requestedState&&key(options)===requestedKey){requestedState=undefined;requestedKey=undefined;}
     else{requestedState=state;requestedKey=key(options);}
   }};
}
export function createFightAnalysisCache(gameData,{own=fightAdvisory,incoming=renderIncomingDamageForecast,enrich=getFightAdvisorContext}={}){
 const context=createStateScopedComputationCache(state=>enrich(state,gameData),1);
 return createStateScopedComputationCache((state,options)=>{
   const {attackerId,targetId,weapon,incomingAttackMode,perspectivePlayerId}=options;
   if(!attackerId||!targetId||!weapon)return '';
   if(incomingAttackMode)return incoming(state,{attackerId,targetId,weapon});
   return own(attackerId,weapon.id,targetId,context(state,{}),[weapon],perspectivePlayerId,{compact:true});
 },8);
}
