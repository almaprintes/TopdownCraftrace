import assert from 'node:assert/strict';
import {createStory} from '../src/game/story/storyState.js';
import {buildStoryJinamar,currentStoryJinamar,jinamarBracket,nextStoryJinamarHumanHeat,recordStoryJinamarHeat,simulateStoryJinamar} from '../src/game/story/storyJinamar.js';
const fresh=createStory('Prueba',{},'jinamar-campaign-test');
const contestants=(s,excludeHuman=false)=>(excludeHuman?[...s.grid,s.human]:[s.human,...s.grid]);
const result=(s,event,participants,season=1)=>({event,season,slot:event%10,generation:s.human.generation,
 rows:participants.map((p,i)=>({id:p.id,name:p.name,place:i+1,ms:60000+i*500,before:p.elo,after:p.elo}))});
const setup=(excluded=false)=>{
 const players=contestants(fresh,excluded);
 return {...fresh,eventNumber:9,results:[...Array.from({length:5},(_,e)=>result(fresh,e,players)),
  ...Array.from({length:4},(_,e)=>result(fresh,e+5,players.slice().reverse()))]};
};
assert.equal(buildStoryJinamar(fresh),null);
let s=setup();
const t=buildStoryJinamar(s);
assert.equal(t.seeds[0].id,'human:1');
assert.equal(t.seeds.length,16);
assert.deepEqual(jinamarBracket(t)[0].map(h=>h.ids.map(id=>t.seeds.find(p=>p.id===id).seed)),[
 [1,16],[8,9],[4,13],[5,12],[2,15],[7,10],[3,14],[6,11]
]);
assert.equal(nextStoryJinamarHumanHeat(s).h.key,'0:0');
const regularBefore=JSON.stringify([s.results,s.eventNumber,s.human,s.grid]);
s=simulateStoryJinamar(s);
for(let round=0;round<4;round++){
 const h=nextStoryJinamarHumanHeat(s);
 assert.equal(h.h.round,round);
 assert(!recordStoryJinamarHeat(s,'wrong-token',{humanMs:60000,rivalMs:62000}));
 assert(!recordStoryJinamarHeat(s,h.token,{humanMs:NaN,rivalMs:62000}));
 s=recordStoryJinamarHeat(s,h.token,{humanMs:60000,rivalMs:62000});
 assert(!recordStoryJinamarHeat(s,h.token,{humanMs:60000,rivalMs:62000}),'cannot rerun a committed heat');
 s=simulateStoryJinamar(s)??s;
}
assert.equal(currentStoryJinamar(s).champion,'human:1');
assert(jinamarBracket(currentStoryJinamar(s)).flat().every(h=>!!h.result));
assert.equal(JSON.stringify([s.results,s.eventNumber,s.human,s.grid]),regularBefore,'regular season, XP and Elo unchanged');
const lost=simulateStoryJinamar(setup());
const first=nextStoryJinamarHumanHeat(lost);
const subMillisecond=recordStoryJinamarHeat(lost,first.token,{humanMs:68000,rivalMs:68000,playerWon:false});
assert.equal(currentStoryJinamar(subMillisecond).heats[first.h.key].winner,first.rival.id);
assert(!recordStoryJinamarHeat(lost,first.token,{humanMs:67000,rivalMs:68000,playerWon:false}));
const loss=simulateStoryJinamar(recordStoryJinamarHeat(lost,first.token,{humanMs:68000,rivalMs:67000}));
assert.notEqual(currentStoryJinamar(loss).champion,'human:1');
assert.equal(nextStoryJinamarHumanHeat(loss),null);
const excluded=setup(true);
assert.equal(buildStoryJinamar(excluded).seeds.some(p=>p.id==='human:1'),false);
const aiOnlyA=simulateStoryJinamar(excluded),aiOnlyB=simulateStoryJinamar(excluded);
assert.deepEqual(aiOnlyA,aiOnlyB);
assert(currentStoryJinamar(aiOnlyA).champion);
assert.equal(currentStoryJinamar({...s,eventNumber:10}),null);
console.log('PASS Campaign Jinámar: mid-season top 16, mirrored halves, real heat result validation, AI only, loss, final and season isolation.');
