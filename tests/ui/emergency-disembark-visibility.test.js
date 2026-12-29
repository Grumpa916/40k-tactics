import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderEmergencyDisembarkPanel, handleEmergencyPlacementEvent} from '../../src/ui/emergency-disembark-panel.js';

test('emergency placement is independently reachable during an opponent turn',()=>{
  const state={battle:{status:'active',round:2},phase:'shooting',activePlayer:'p1',turn:3,
    units:[{id:'impulsor',name:'Impulsor',ownerId:'p2',status:'destroyed',position:{x:10,y:10}},
      {id:'erad',name:'Eradicators',ownerId:'p2',status:'embarked',transportId:'impulsor',
        startingStrength:3,currentStrength:3,startingWounds:9,wounds:9,keywords:['INFANTRY']}]};
  const html=renderEmergencyDisembarkPanel(state);
  assert.match(html,/Emergency Disembark required/);
  assert.match(html,/Adjust position on map/);
  assert.match(html,/data-emergency-placement-controls/);
  const page=readFileSync(new URL('../../battle.html',import.meta.url),'utf8');
  const css=readFileSync(new URL('../../src/ui/styles/emergency-disembark-panel.css',import.meta.url),'utf8');
  assert.match(page,/emergency-disembark-panel\.css/);
  assert.match(css,/\[data-emergency-disembark-host\]:not\(:empty\)\s*\{\s*position:\s*fixed/);
  assert.match(css,/:has\(\[data-emergency-pick\]\[data-picking\]\)/);
});

test('map placement keeps the selected position and can be canceled',()=>{
  const attributes=new Map(), status={textContent:''};
  const root={setAttribute:(key,value)=>attributes.set(key,value),querySelector:()=>status};
  const button={textContent:'Adjust position on map',
    setAttribute:(key,value)=>attributes.set(key,value),removeAttribute:key=>attributes.delete(key),
    closest:()=>root,parentElement:{querySelector:()=>status}};
  const container={contains:()=>true,querySelector:()=>attributes.has('data-picking')?button:null};
  const event=target=>({target:{closest:selector=>selector==='[data-emergency-pick]'?target:null},
    preventDefault(){},stopImmediatePropagation(){}});
  assert.equal(handleEmergencyPlacementEvent(event(button),container),true);
  assert.equal(attributes.has('data-picking'),true);
  assert.equal(status.textContent,'Tap the battlefield');
  assert.equal(handleEmergencyPlacementEvent(event(button),container),true);
  assert.equal(attributes.has('data-picking'),false);
  assert.equal(status.textContent,'Map placement canceled');
  handleEmergencyPlacementEvent(event(button),container);
  const board={getBoundingClientRect:()=>({left:0,top:0,width:600,height:440})};
  const mapEvent={target:{closest:selector=>selector==='[data-battlefield-map-board]'?board:null},
    clientX:120,clientY:340,preventDefault(){},stopImmediatePropagation(){}};
  assert.equal(handleEmergencyPlacementEvent(mapEvent,container),true);
  assert.deepEqual(JSON.parse(attributes.get('data-emergency-map-position')),{x:12,y:10});
  assert.equal(status.textContent,'Map position selected');
});
