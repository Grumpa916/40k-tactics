import test from 'node:test';
import assert from 'node:assert/strict';
import {ARMY_UNIT_CATALOG} from '../../src/data/army-unit-catalog.js';
import {renderIncomingDamageForecast} from '../../src/ui/incoming-damage-forecast-view.js';

function matchup(shocked) {
  const roster=(id,modelCount)=>({id,modelCount,datasheetId:id,datasheet:ARMY_UNIT_CATALOG.find(u=>u.id===id).datasheet});
  const ac=roster('adeptus-custodes:allarus-custodians',3),neu=roster('tyranids:neurolictor',1);
  const live=(id,unit,wounds,x)=>({id,ownerId:id,name:id,status:'deployed',position:{x,y:5},
    metadata:{rosterUnitId:unit.id,modelCount:unit.modelCount},startingStrength:unit.modelCount,
    currentStrength:unit.modelCount,startingWounds:wounds,wounds});
  const state={phase:'fight',turn:1,activePlayer:'neu',battle:{status:'active',round:1,activePlayerId:'neu'},
    players:[{id:'ac'},{id:'neu'}],history:[],objectives:[],armyRosters:{
      ac:{faction:'Adeptus Custodes',detachments:["Emperor's Chosen"],units:[ac]},neu:{faction:'Tyranids',units:[neu]}},
    units:[{...live('ac',ac,18,4),battleShocked:shocked},live('neu',neu,7,5)]};
  const weapon={id:'axe',name:'Castellan Axe',type:'melee',characteristics:{attacks:6,skill:2,strength:10,ap:-2,damage:4}};
  return {state,options:{attackerId:'ac',targetId:'neu',weapon}};
}

for (const [shock,removed,kill,any,raw] of [[false,'6.3','81%','96%','10.3'],[true,'5.8','69%','93%','8.6']]) {
  test('Incoming axes against 7W Neurolictor, Battle-shocked: '+shock,()=>{
    const {state,options}=matchup(shock);
    const before=JSON.stringify(state);
    const html=renderIncomingDamageForecast(state,options);
    for (const [value,label] of [[removed,'Expected wounds removed'],[kill,'Unit destruction'],
      [any,'Chance of any damage'],[raw,'Raw damage']]) {
      assert.ok(html.includes('<strong>'+value+'</strong> <span>'+label+'</span>'),html);
    }
    assert.equal(html.includes('Psychological Saboteur'),shock);
    assert.equal(JSON.stringify(state),before);
  });
}

test('Unconfirmed allocation labels raw damage without claiming destruction odds',()=>{
  const {state,options}=matchup(false);
  state.units[1].wounds=8;
  const html=renderIncomingDamageForecast(state,options);
  assert.match(html,/Model-aware forecast unavailable/);
  assert.match(html,/Raw damage/);
  assert.doesNotMatch(html,/Unit destruction|Expected wounds removed/);
});
