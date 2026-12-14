import assert from 'node:assert/strict';
import {createStory,finishStoryRound,storyRound,STORY_EVENTS} from '../src/game/story/storyState.js';
import {acknowledgeStorySeasonFinale} from '../src/game/story/storyLeague.js';
import {buildStoryQualifying,consumeStoryQualifyingPress,openStoryQualifyingPress,storyCircuitConfig} from '../src/game/story/storyCircuitWeekend.js';
import {storyPreviewJournal,storyPreviewNews} from '../src/game/story/storyPreviewNews.js';

const s=createStory('juanfrikazo_dev',{},'qa-editorial');
const round=storyRound(s), venue='Karting Canarias';
const news=(state,entry,language='es')=>storyPreviewNews(state,entry,{venue,language});
const entries=storyPreviewJournal(s);
assert.deepEqual(entries,[{kind:'opening',event:1,season:1,slot:1,track:round.key}]);
assert.match(news(s,entries[0]).lead,/Karting Canarias.*10 pruebas/);
const ids=[s.human,...s.grid].map(p=>p.id),pole=34268;
const receipt={token:round.token,generation:1,key:round.key,rows:ids.map((id,seat)=>({
 id,seat,lapTimes:[48000,pole+(seat===1?321:seat*338),pole+8000+seat]
}))};
const q=buildStoryQualifying(s,receipt);
const preview=storyPreviewJournal(q).find(e=>e.live);
const before=JSON.stringify(q),article=news(q,preview);
assert.match(article.headline,/juanfrikazo_dev.*pole.*Karting Canarias/);
assert.match(article.lead,/0:34.268.*0,321 s/);
assert.equal(article.podium[0].name,'juanfrikazo_dev');
assert.equal(storyCircuitConfig(q,'race').humanSeat,0);
assert.equal(JSON.stringify(q),before);
openStoryQualifyingPress({scope:'player',round});
assert(consumeStoryQualifyingPress('player',q));
assert(!consumeStoryQualifyingPress('player',q));
openStoryQualifyingPress({scope:'other',round});
assert(!consumeStoryQualifyingPress('player',q));

const tie=buildStoryQualifying(s,{...receipt,rows:receipt.rows.map(row=>row.seat===1?{...row,lapTimes:[48000,pole,49000]}:row)});
assert.match(news(tie,storyPreviewJournal(tie).find(e=>e.live)).lead,/mismo tiempo.*parrilla oficial/);
assert.match(news(tie,storyPreviewJournal(tie).find(e=>e.live),'en').lead,/same time.*official grid/);
function finish(state,grid){
 const {token,key}=storyRound(state);
 return finishStoryRound(state,{token,track:key,
  finishers:[state.human,...state.grid].map((p,i)=>({id:p.id,elapsedMs:250000+i*430})),quality:{facts:{grid}}});
}
let next=finish(q,q.circuitQualifying.rows);
const archive=storyPreviewJournal(next).filter(e=>e.kind==='qualifying');
assert.equal(archive.length,1);
assert(!archive[0].live);
assert.deepEqual(news(next,archive[0]),article);
for(let i=1;i<10;i++)next=finish(next);
assert(!storyPreviewJournal(next).some(e=>e.season===2));
const started=acknowledgeStorySeasonFinale(next,1);
const opener=storyPreviewJournal(started).find(e=>e.season===2);
assert.equal(opener.track,STORY_EVENTS[3].key);
assert.match(news(started,opener).paragraphs[0],/juanfrikazo_dev.*250 puntos.*cero/);
assert.equal(storyPreviewJournal(started).filter(e=>e.season===2).length,1);
assert.equal(storyPreviewJournal(started).filter(e=>e.kind==='qualifying').length,1);
console.log('PASS Campaign press: season opening, podium gate, exact qualifying and tie, archive, no duplicate/mutation.');
