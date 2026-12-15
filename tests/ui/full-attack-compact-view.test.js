import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderCompactFullAttack, bindCompactFullAttack } from '../../src/ui/full-attack-compact-view.js';
const scenario=(requiredRoll,expectedDamage,destructionProbability)=>({requiredRoll,expectedDamage,destructionProbability,chargeProbability:.5,meleeKillProbability:.2,exposureProbability:.3,retaliationExpectedDamage:null});
const advice={available:true,exact:false,weaponName:'<Gun>',meleeWeapons:['Blade'],scenarios:[scenario(4,9,.8),scenario(7,7,.6),scenario(10,4,.3)],
  allocationPreview:{available:true,scenarios:[scenario(4,6,.5),scenario(7,5,.4),scenario(10,3,.2)],assumptions:'No spillover.'},mission:{killVp:3,primary:'Hold center'},assumptions:'VP remains manual.'};
test('compact summary prefers nominal model-aware scenario and retains clearly separate baseline detail',()=>{
 const before=JSON.stringify(advice),html=renderCompactFullAttack(advice,{mapDistance:7});
 const summary=html.split('data-full-attack-summary>')[1].split('</div><small>')[0];
 assert.match(summary,/<strong>5.0<\/strong><span>Combined wounds removed/);
 assert.match(summary,/<strong>40%<\/strong><span>Target destroyed/);
 assert.match(summary,/<strong>60%<\/strong><span>Target survives/);
 assert.match(summary,/<strong>30%<\/strong><span>Charge &amp; survives/);
 assert.match(html,/7\+ charge · 50% success · Model-aware/);
 assert.match(html,/<details data-full-attack-detail>/);
 assert.match(html,/Aggregate baseline · comparison only/);
 assert.match(html,/data-model-aware-full-attack/);
 assert.match(html,/Weighted fight-back damage/);
 assert.match(html,/>Unknown<\/td>/);
 assert.match(html,/&lt;Gun&gt;/);
 assert.match(html,/VP remains manual/);
 assert.doesNotMatch(html,/shoot-advisory__grid/);
 assert.equal(JSON.stringify(advice),before);
});
test('nominal distance survives collapsed near scenarios and measured distance',()=>{
 const v={...advice,allocationPreview:null,scenarios:[scenario(2,9,.8),scenario(5,4,.3)]};
 assert.match(renderCompactFullAttack(v,{mapDistance:2}),/2\+ charge · 50% success · Aggregate baseline/);
 assert.match(renderCompactFullAttack({...v,exact:true,scenarios:[scenario(13,2,0)]},{measuredDistance:13}),/Measured · 13\+ charge/);
 assert.match(renderCompactFullAttack({available:false,reason:'No charge'},{}),/No charge/);
 assert.doesNotMatch(renderCompactFullAttack({available:false,reason:'No charge'},{}),/data-full-attack-expand/);
});
test('native dialog moves one read-only detail body, closes and returns focus; no modal support leaves native disclosure',()=>{
 let parent='details',focused='',prevented=false;
 const node=()=>({listeners:{},addEventListener(name,fn){this.listeners[name]=fn;},focus(){focused=this.name;}});
 const details={...node(),open:false,appendChild(body){parent='details';}};
 const launch={...node(),name:'launch'},close={...node(),name:'close'},body={};
 const dialog={...node(),open:false,showModal(){this.open=true;},close(){this.open=false;this.listeners.close();}};
 const destination={appendChild(){parent='dialog';}};
 const elements={'[data-full-attack-detail]':details,'[data-full-attack-expand]':launch,'[data-full-attack-detail-body]':body,'[data-full-attack-dialog]':dialog,'[data-full-attack-dialog-host]':destination,'[data-full-attack-close]':close};
 bindCompactFullAttack({querySelector:s=>elements[s]});
 launch.listeners.click({preventDefault(){prevented=true;}});
 assert.equal(parent,'dialog');assert.equal(dialog.open,true);assert.equal(prevented,true);assert.equal(focused,'close');
 close.listeners.click();
 assert.equal(parent,'details');assert.equal(dialog.open,false);assert.equal(details.open,false);assert.equal(focused,'launch');
 launch.listeners.click({preventDefault(){}});
 dialog.close();assert.equal(parent,'details');
 dialog.showModal=()=>{throw Error('unsupported');};
 prevented=false;launch.listeners.click({preventDefault(){prevented=true;}});
 assert.equal(parent,'details');assert.equal(prevented,false);
 bindCompactFullAttack({querySelector:()=>null});
});
test('expanded reading area has a fixed header, large close target and single scroll host',()=>{
 const css=readFileSync(new URL('../../src/ui/styles/full-attack-compact.css',import.meta.url),'utf8');
 assert.match(css,/\.full-attack-dialog\[open\] \{[^}]*grid-template-rows:auto minmax\(0,1fr\)[^}]*height:94dvh/);
 assert.match(css,/\.full-attack-dialog > header button \{[^}]*min-height:44px/);
 assert.match(css,/\[data-full-attack-dialog-host\] \{overflow:auto;min-height:0/);
});
