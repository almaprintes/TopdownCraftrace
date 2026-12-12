import assert from 'node:assert/strict';
import {createStory,storyRound} from '../src/game/story/storyState.js';
import {makeStoryResultReceipt,prepareStoryRecovery} from '../src/game/story/storyResultRecovery.js';

const career=createStory('juanfrikazo_dev',{},'campaign-facts-test');
const circuit=storyRound(career),ids=['human',...career.grid.map(p=>p.id)];
const times=ids.map((id,i)=>({id,elapsedMs:100000+i*123}));
const grid=ids.map((id,i)=>({id,lapMs:20000+i*12}));
const laps=times.map(({id,elapsedMs})=>({id,times:[20000,20000,20000,20000,elapsedMs-80000]}));
const result=(s,round,finishers,facts)=>{
 const stored=JSON.parse(JSON.stringify(makeStoryResultReceipt({state:s,round},finishers,{facts})));
 return prepareStoryRecovery(s,stored);
};
assert.deepEqual(result(career,circuit,times,{grid,laps,humanContacts:0}).results[0].facts,{grid,laps,humanContacts:0});
assert.equal(result(career,circuit,times,{grid:grid.toReversed(),laps:[{id:'human',times:[5,9]}]}).results[0].facts,undefined);
const round2=result(career,circuit,times);
assert.equal(round2.results[0].facts,undefined);
const rally=storyRound(round2);
const facts={humanSplits:[25000,30000,43000],penaltyMs:2000,rallyOrder:ids.toReversed(),rallySplits:times.map(({id,elapsedMs})=>({id,times:[25000,55000,elapsedMs-(id==='human'?2000:0)]}))};
assert.deepEqual(result(round2,rally,times,facts).results[1].facts,facts);
assert.deepEqual(result(round2,rally,times,{...facts,humanSplits:[25000,30000,49000]}).results[1].facts,
 {penaltyMs:2000,rallyOrder:facts.rallyOrder,rallySplits:facts.rallySplits});
console.log('Campaign news preserves exact validated race facts across recovery and accepts legacy results.');
