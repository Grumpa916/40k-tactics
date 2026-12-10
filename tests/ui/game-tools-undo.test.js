import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {getGameToolsUndoOptions,applyGameToolsUndo} from '../../src/ui/game-tools-undo.js';
import {createGameState} from '../../src/state/game-state.js';
import {createGameSession} from '../../src/application/game-session.js';
import {clearCommandHandlers} from '../../src/engine/command-engine.js';
import {registerCoreCommandHandlers} from '../../src/engine/register-core-commands.js';

test('only the Game Tools dropdown renders live Undo buttons anywhere in the UI source',()=>{
 const root=new URL('../../src/ui/',import.meta.url);
 for(const name of readdirSync(root,{recursive:true})){
   if(!String(name).endsWith('.js'))continue;
   const html=readFileSync(new URL(String(name),root),'utf8');
   const undoButtons=[...html.matchAll(/<button\b[^>]*data-(?:live-undo|undo-[\w-]+|vp-undo|reset-position|command-reroll-undo)\b/g)];
   assert.equal(undoButtons.length,name==='live-session-tools.js'?1:0,name);
 }
});
test('targeted older movement remains accessible in Game Tools after another independent unit moved',()=>{
 clearCommandHandlers();registerCoreCommandHandlers();
 const unit=(id,x)=>({id,name:id,ownerId:'p1',status:'deployed',wounds:10,position:{x,y:10}});
 const initial=createGameState({phase:'movement',turn:1,activePlayer:'p1',
   battle:{id:'undo-move',status:'active',round:1,activePlayerId:'p1'},players:[{id:'p1'},{id:'p2'}],units:[unit('a',10),unit('b',20)]});
 const session=createGameSession(initial);
 for(const [id,x] of [['a',12],['b',22]])session.dispatch({type:'unit.normal_move',payload:{unitId:id,moves:[{modelId:id,position:{x,y:10}}]}});
 const options=getGameToolsUndoOptions(session);
 assert.ok(options.some(o=>o.id==='latest'));
 assert.ok(options.some(o=>o.id==='movement:a'));
 applyGameToolsUndo(session,'movement:a');
 assert.deepEqual(session.getState().units.find(u=>u.id==='a').position,{x:10,y:10});
 assert.deepEqual(session.getState().units.find(u=>u.id==='b').position,{x:22,y:10});
 assert.ok(!getGameToolsUndoOptions(session).some(o=>o.id==='movement:a'));
 assert.throws(()=>applyGameToolsUndo(session,'movement:a'),/no longer available/);
});
test('legacy VP correction remains available from Game Tools if the saved state lacks a general snapshot',()=>{
 clearCommandHandlers();registerCoreCommandHandlers();
 const initial=createGameState({phase:'command',turn:1,activePlayer:'p1',battle:{id:'undo-vp',status:'active',round:1},players:[{id:'p1'}]});
 const session=createGameSession(initial);
 session.dispatch({type:'victory_points.adjust',payload:{playerId:'p1',amount:3,reason:'manual correction'}});
 const restored=createGameSession(JSON.parse(JSON.stringify(session.getState())));
 const choice=getGameToolsUndoOptions(restored).find(o=>o.id==='vp');
 assert.ok(choice);
 applyGameToolsUndo(restored,'vp');
 assert.equal(getGameToolsUndoOptions(restored).some(o=>o.id==='vp'),false);
 assert.ok(restored.getState().history.some(e=>e.type==='victory_points.adjustment_undone'));
});
