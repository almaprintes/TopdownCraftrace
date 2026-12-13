import assert from 'node:assert/strict';
import {createStory} from '../src/game/story/storyState.js';
import {buildStoryJinamar,currentStoryJinamar,jinamarBracket,nextStoryJinamarHumanHeat,recordStoryJinamarHeat,simulateStoryJinamar,jinamarAiHeatInput,jinamarActiveRound} from '../src/game/story/storyJinamar.js';
import {replayJinamarAiHeat} from '../src/game/jinamar/storyAiHeat.js';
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
assert.equal(simulateStoryJinamar(s),null,'AI must wait for the user to run their heat');
for(let round=0;round<4;round++){
 const h=nextStoryJinamarHumanHeat(s);
 assert.equal(h.h.round,round);
 assert(!recordStoryJinamarHeat(s,'wrong-token',{humanMs:115000,rivalMs:123000}));
 assert(!recordStoryJinamarHeat(s,h.token,{humanMs:NaN,rivalMs:123000}));
 s=recordStoryJinamarHeat(s,h.token,{humanMs:115104,rivalMs:122815});
 assert(!recordStoryJinamarHeat(s,h.token,{humanMs:115000,rivalMs:123000}),'cannot rerun a committed heat');
 if(round<3){
  assert.equal(nextStoryJinamarHumanHeat(s),null,'wait for both halves of this round');
  assert.equal(simulateStoryJinamar(s,1,round+1),null,'reject stale or future round');
  s=simulateStoryJinamar(s,1,round);
  assert(jinamarBracket(currentStoryJinamar(s))[round].every(h=>!!h.result));
  assert(jinamarBracket(currentStoryJinamar(s)).slice(round+1).flat().every(h=>!h.result),'no advance simulation');
  assert.equal(simulateStoryJinamar(s),null,'double tap cannot simulate past player');
 }
}
assert.equal(currentStoryJinamar(s).champion,'human:1');
assert(jinamarBracket(currentStoryJinamar(s)).flat().every(h=>!!h.result));
assert.equal(JSON.stringify([s.results,s.eventNumber,s.human,s.grid]),regularBefore,'regular season, XP and Elo unchanged');
const lost=setup();
const first=nextStoryJinamarHumanHeat(lost);
const subMillisecond=recordStoryJinamarHeat(lost,first.token,{humanMs:115104,rivalMs:115104,playerWon:false});
assert.equal(currentStoryJinamar(subMillisecond).heats[first.h.key].winner,first.rival.id);
assert(!recordStoryJinamarHeat(lost,first.token,{humanMs:115104,rivalMs:122815,playerWon:false}));
let loss=recordStoryJinamarHeat(lost,first.token,{humanMs:123000,rivalMs:115000});
for(let i=0;i<4;i++){loss=simulateStoryJinamar(loss,1,i);assert.equal(jinamarActiveRound(currentStoryJinamar(loss)),i<3?i+1:-1);}
assert.notEqual(currentStoryJinamar(loss).champion,'human:1');
assert.equal(nextStoryJinamarHumanHeat(loss),null);
const excluded=setup(true);
assert.equal(buildStoryJinamar(excluded).seeds.some(p=>p.id==='human:1'),false);
const aiOnlyA=simulateStoryJinamar(excluded),aiOnlyB=simulateStoryJinamar(excluded);
assert.deepEqual(aiOnlyA,aiOnlyB);
assert.equal(jinamarActiveRound(currentStoryJinamar(aiOnlyA)),1);
assert.equal(currentStoryJinamar(aiOnlyA).champion,null);
const tr=currentStoryJinamar(s);
const partial={...tr,champion:null,format:undefined,heats:Object.fromEntries(Object.entries(tr.heats)
 .filter(([k,h])=>k==='0:0'||h.simulated).map(([k,h])=>[k,h.simulated?{...h,times:[58000,62000]}:h]))};
const repaired=currentStoryJinamar({...s,jinamarSpecials:{1:partial}});
assert.equal(Object.keys(repaired.heats).length,1);
assert.deepEqual(repaired.heats['0:0'].times,[115104,122815]);
assert.equal(repaired.heats['0:1'],undefined);
const dependent={...partial,heats:{...partial.heats,'1:0':tr.heats['1:0']}};
const dependentRepaired=currentStoryJinamar({...s,jinamarSpecials:{1:dependent}});
assert.deepEqual(dependentRepaired.heats['0:1'].times,[116000,124000]);
assert.equal(dependentRepaired.heats['0:1'].winner,partial.heats['0:1'].winner);
assert.deepEqual(dependentRepaired.heats['1:0'],tr.heats['1:0']);
assert.equal(currentStoryJinamar({...s,eventNumber:10}),null);
for(const h of Object.values(currentStoryJinamar(loss).heats).filter(h=>h.simulated)){
 assert(h.times.every(ms=>ms>104000&&ms<135000),'compare two-pass totals, not one-pass results');
}
console.log('PASS Campaign Jinámar: round locks, shared clock scale, finished human heats preserved and legacy repair.');

const aiMatch=jinamarBracket(currentStoryJinamar(aiOnlyA))[0][0];
const simulationInput=jinamarAiHeatInput(aiOnlyA,currentStoryJinamar(aiOnlyA),aiMatch);
const sample=replayJinamarAiHeat(simulationInput,aiMatch.result);
assert.deepEqual(sample.times,aiMatch.result.times);
for(const runner of sample.runners){
 assert(runner.splitMs<runner.timeMs);
 assert.equal(runner.frames.at(-1)[5],2);
 assert(runner.frames.lastIndexOf(runner.frames.at(-1))>800);
}
assert.equal(replayJinamarAiHeat(simulationInput,{...aiMatch.result,times:aiMatch.result.times.map(ms=>ms+1)}),null);
assert.equal(replayJinamarAiHeat(simulationInput,{...aiMatch.result,simulationVersion:null}),null);
console.log('PASS Simulator/replay share speeds, gates and splits; mismatches and unrecorded estimates cannot open.');
