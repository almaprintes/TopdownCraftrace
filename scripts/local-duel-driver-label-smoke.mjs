import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {activeDuelDriver,duelDriverLabel} from '../src/game/ui/localDuelDriverLabel.js';
const t1={_localDuelIsolation:true,_localDuelTurn:{leg:0,driver:'Ana Piloto'}};
const t2={...t1,_localDuelTurn:{leg:1,driver:'Lucía <3'}};
assert.deepEqual(activeDuelDriver(t1),{name:'Ana Piloto',turn:1});
assert.deepEqual(activeDuelDriver(t2),{name:'Lucía <3',turn:2});
assert.equal(activeDuelDriver({...t1,_localDuelIsolation:false}),null);
assert.equal(activeDuelDriver({...t1,_localDuelTurn:null}),null);
assert.equal(activeDuelDriver({...t1,_localDuelTurn:{leg:2,driver:'Nobody'}}),null);
const original=globalThis.document;
globalThis.document={createElement(tag){return {tag,dataset:{},children:[],append(...nodes){this.children.push(...nodes)}}}};
try{
  const variants=['hud','loading','ignition'];
  for(const place of variants){
    const node=duelDriverLabel(t2,{place,english:true});
    assert.equal(node.dataset.localDuelDriver,'2');
    assert.equal(node.children[0].textContent,'TURN 2/2');
    assert.equal(node.children[1].textContent,'Lucía <3');
    assert.equal(duelDriverLabel({},{place}),null);
  }
}finally{if(original)globalThis.document=original;else delete globalThis.document;}
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
assert.match(read('src/game/ui/raceInstrumentHud.js'),/if\(!jinamar\)\{[\s\S]{0,185}title\.after\(runner\)/);
assert.match(read('src/game/ui/raceInstrumentHud.js'),/scene\._jinamarLocal\?duelDriverLabel/);
assert.match(read('src/game/ui/raceLoadingExperienceV3.js'),/duelDriverLabel\(scene,\{english:l==='en',place:'loading'\}\)/);
assert.match(read('src/game/scenes/RaceEmbeddedReplaySceneV2.js'),/place:'ignition'\}\);\s*if\(runner\)btn\.prepend/);
console.log('PASS local duel driver labels: both turns, loading/ignition/HUD, Jinámar and non-duel isolation.');
