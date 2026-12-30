import { createEvent } from '../events/event.js';
import { appendHistoryEntry } from '../state/history.js';
import { getResurrectionOrbOpportunities } from '../rules/necron-resurrection-orb.js';
import { getNecronReanimationSources, reanimationKey } from '../rules/necron-reanimation.js';
import { healNecronUnit } from './necron-reanimation-transitions.js';

export function recordResurrectionOrb(state,{playerId,sourceId,targetId,roll,rerolled=false,
  reanimatorUnitId=null,reanimatorRoll=null,projectorUnitId=null,rangeConfirmed=false,
  bonusRangeConfirmed=false,placementConfirmed=false,phaseEndConfirmed=false}={}) {
 const entry=getResurrectionOrbOpportunities(state,playerId).find(item=>item.sourceId===sourceId);
 if(!entry||entry.turnUsed)throw new Error('Resurrection Orb is unavailable: each bearer can use its Orb once per battle, and only one unit may resurrect per turn.');
 const target=entry.targets.find(item=>item.unitId===targetId);
 if(!target)throw new Error('Choose an eligible injured Necron unit for this Orb.');
 if(phaseEndConfirmed!==true)throw new Error('Confirm the end of the current phase at the table.');
 if(entry.barge&&rangeConfirmed!==true)throw new Error('Confirm the target Infantry or Mounted unit is within 6″ of the Command Barge.');
 if(!Number.isInteger(roll)||roll<1||roll>6)throw new Error('Enter the final D6 Resurrection Orb result (1–6).');
 if(rerolled&&!target.warrior)throw new Error('Only Necron Warriors can re-roll the Reanimation dice.');
 const sources=getNecronReanimationSources(state,playerId);
 const reanimator=sources.reanimators.find(unit=>unit.id===reanimatorUnitId);
 const projector=sources.projectors.find(unit=>unit.id===projectorUnitId);
 if(reanimatorUnitId&&!reanimator)throw new Error('Choose a deployed friendly Reanimator.');
 if(projectorUnitId&&!projector)throw new Error('Choose an equipped, deployed nanoscarab projector.');
 if(reanimator&&(!Number.isInteger(reanimatorRoll)||reanimatorRoll<1||reanimatorRoll>3))throw new Error('Enter the separate D3 Reanimator aura roll.');
 if(!reanimator&&reanimatorRoll!=null)throw new Error('A bonus D3 needs a Reanimator source.');
 if((reanimator||projector)&&bonusRangeConfirmed!==true)throw new Error('Confirm 3″ range to each selected bonus source.');
 if(projector&&(state.history??[]).some(event=>
    ['necrons.reanimation_recorded','necrons.resurrection_orb_recorded'].includes(event.type)&&
    event.payload?.projectorUnitId===projectorUnitId&&event.payload?.round===state.battle.round))
   throw new Error('This nanoscarab projector has already been used this battle round.');
 const healing=roll+(reanimatorRoll??0)+(projector?1:0);
 const applied=healNecronUnit(state,target,healing,placementConfirmed);
 return appendHistoryEntry(applied.state,createEvent('necrons.resurrection_orb_recorded',{
  playerId,sourceId,targetId,roll,rerolled,reanimatorUnitId,reanimatorRoll,projectorUnitId,
  ...Object.fromEntries(Object.entries(applied).filter(([key])=>key!=='state')),
  healing,turnKey:reanimationKey(state),round:state.battle.round,turn:state.turn,phase:state.phase,
  phaseEndConfirmed:true,rangeConfirmed:entry.barge,bonusRangeConfirmed:!!(reanimator||projector)
 }));
}
