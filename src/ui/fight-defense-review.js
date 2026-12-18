import {getTargetDefenseReminders} from '../rules/battle-rules-reminders.js';

// Share exactly one per-recipient defensive-rule lookup for this render.
// The reference owns the inline reminders; keep separate notes, detachment
// rules, AP-zero guidance and allocated-model FNP text in the defensive panel.
export function createFightDefenseReview(state,{attackerId,weapon,phase},lookup=getTargetDefenseReminders){
 const cache=new Map(),inline=new Map();
 const entriesFor=id=>{
   if(!id)return [];
   if(!cache.has(id))cache.set(id,lookup(state,{targetUnitId:id,attackerId,weapon,phase}));
   return cache.get(id);
 };
 return {
   inlineEntries(id){
     const entries=entriesFor(id).filter(entry=>!['personal-fnp','ap-zero'].includes(entry.id));
     inline.set(id,new Set(entries.map(entry=>entry.id)));
     return entries;
   },
   remainingEntries(id){
     return entriesFor(id).filter(entry=>!inline.get(id)?.has(entry.id));
   }
 };
}
