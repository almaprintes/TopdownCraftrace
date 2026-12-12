import {followStoryCircuitCar} from '../src/game/story/storyCircuitCamera.js';
import assert from 'node:assert/strict';
import {STORY_EVENTS,STORY_CAR,createStory,readStory,writeStory,storyAge,storyRound,storyEntry,
 finishStoryRound,nominateStorySuccessor,retireStoryHuman,storyRivalJudgment,pickStoryObjective} from '../src/game/story/storyState.js';
import {simulateLocalRallyGrid,timedRallyAiLine} from '../src/game/rally/localRallyAi.js';
import {stageResultFromRace,readRallyStageBests} from '../src/game/stats/rallyStageRecords.js';
import {readFileSync} from 'node:fs';
const slots=STORY_EVENTS.map(x=>x.key);
assert.equal(new Set(slots).size,10);assert.ok(STORY_EVENTS.some(e=>e.kind==='rally')&&STORY_EVENTS.some(e=>e.kind==='circuit'));
const wire=new Map([['tdr2:aiGarageCareer:v1:guest:old','[]'],['tdr2:ttBest:test','unchanged'],['tdr2:garage','unchanged']]);
const storage={getItem:k=>wire.get(k),setItem:(k,v)=>wire.set(k,v)};
const scope='guest:test',s=createStory('  Juan  ',{falcon:1790},'story-test');
assert.equal(s.human.name,'Juan');assert.equal(storyAge(s.human),18);
assert.equal(s.human.elo,1350);assert.equal(s.grid.length,16);assert.equal(s.grid[0].elo,1790);
writeStory(scope,s,storage);assert.deepEqual(readStory(scope,storage),s);assert.equal(readStory('guest:other',storage),null);
const finish=(state,ranks=5)=>{
 const r=storyRound(state),ids=state.grid.map(p=>p.id);ids.splice(ranks,0,'human');
 return finishStoryRound(state,{token:r.token,track:r.key,quality:{clean:true,consistent:true},
   finishers:ids.map((id,i)=>({id,elapsedMs:50000+i*530}))});
};
assert.equal(finishStoryRound(s,{token:storyRound(s).token,track:'wrong',finishers:[]}),null);
const testGoal=pickStoryObjective(s,'podium');
assert.equal(pickStoryObjective(testGoal,'rival'),null);
assert.equal(finish(testGoal,0).results.at(-1).objectiveCompleted,'podium');
assert.ok(finish(testGoal,0).human.skills.frenada>finish(s,0).human.skills.frenada);
let x=s;
for(let i=0;i<220;i++){
 const r=storyRound(x);
 assert.equal(!!storyEntry(x,r.token,r.key,r.kind,STORY_CAR),true);
 assert.equal(storyEntry(x,r.token,r.key,r.kind,'other'),null);
 const n=finish(x,i%16);assert.ok(n);
 assert.equal(finishStoryRound(n,{token:r.token,track:r.key,finishers:n.results.at(-1).rows}),null);
 assert.equal(n.eventNumber,i+1);assert.equal(n.grid.length,16);
 assert.equal(new Set(n.grid.map(p=>p.id)).size,16);
 assert.equal(storyAge(n.human),18+Math.floor((i+1)/10));
 for(const k of Object.keys(s.human.skills))assert.ok(n.human.skills[k]>=x.human.skills[k]);
 if(i===9)assert.equal(storyRound(n).slot,0);
 if(i===169)assert.ok(n.legends.length);
 x=n;
}
assert.ok(!storyRound(x).playable);
assert.equal(finish(x),null);
assert.equal(nominateStorySuccessor(s,{name:'No',skill:'trazada'}),null);
const successor=retireStoryHuman(nominateStorySuccessor(x,{name:'Lía',skill:'frenada'}));
assert.equal(successor.human.generation,2);assert.equal(storyAge(successor.human),18);
assert.equal(successor.human.name,'Lía');assert.ok(successor.human.skills.frenada>successor.human.skills.trazada);
assert.ok(Object.values(successor.human.skills).every(x=>x>0));
assert.equal(successor.lineage[0].name,'Juan');assert.deepEqual(successor.results,x.results);
assert.ok(s.grid.every(p=>x.legends.some(r=>r.id===p.id)));
writeStory(scope,successor,storage);
assert.equal(wire.get('tdr2:ttBest:test'),'unchanged');
assert.equal(wire.get('tdr2:garage'),'unchanged');
assert.equal(wire.get('tdr2:aiGarageCareer:v1:guest:old'),'[]');
assert.equal(readRallyStageBests(storage).length,0);
const route=STORY_EVENTS.find(x=>x.kind==='rally');
const authored=JSON.parse(readFileSync('src/game/tracks/library/'+route.key+'/track.json','utf8'));
const scene={trackKey:route.key,carId:STORY_CAR,track:{closed:false,meta:authored},
 _arafoBrakePilot:true,_testMode:true,_stageWaitingForStart:false,_rallyStageStartCrossed:true,
 _cpState:2,timing:{started:true,s1:18000,s2:37000},_storyRaceContext:{round:route}};
const crossing={timedMs:59000,penaltyMs:0,directedFinish:true};
assert.equal(stageResultFromRace(scene,crossing),null);
assert.equal(stageResultFromRace(scene,{...crossing,story:true,directedFinish:false}),null);
assert.ok(stageResultFromRace(scene,{...crossing,story:true}));
const simulated=simulateLocalRallyGrid({points:timedRallyAiLine(scene),distanceM:route.distanceM,
 stockParams:{maxFwd:760.06,accel:743.3,linearDrag:.032,brakeForce:1114.3,massKg:1085},
 seed:'handover',trackId:route.key,trackMeta:authored,pilots:successor.grid,
 storyJudgment:Object.fromEntries(successor.grid.map(p=>[p.id,storyRivalJudgment(p)]))});
assert.deepEqual(Object.keys(simulated),successor.grid.map(p=>p.id));
assert.ok(Object.values(simulated).every(v=>Number.isSafeInteger(v)&&v>1000&&v<7200000));
console.log('PASS 220 career events, age, succession, isolated saves, real stage gating and new-generation AI grid.');

const cameraOps=[];
const camera=new Proxy({}, {get:(_,key)=>(...args)=>cameraOps.push([key,...args])});
const carRig={scene:true,x:18,y:23},carBody={scene:true,x:25,y:23};
const camScene={cameras:{main:camera},carRig,carBody,_offlineFourRace:{},
 _storyRaceContext:{round:{kind:'circuit'}}};
assert.equal(followStoryCircuitCar(camScene),true);
assert.deepEqual(cameraOps,[
 ['removeBounds'],['setDeadzone'],['startFollow',carRig,false,1,1,0,0],['centerOn',18,23]
]);
assert.equal(followStoryCircuitCar({...camScene,_storyRaceContext:null}),false);
assert.equal(followStoryCircuitCar({...camScene,_storyRaceContext:{round:{kind:'rally'}}}),false);
assert.equal(cameraOps.length,4);
console.log('PASS Campaign camera follows the rendered player, with no view clamp or change to other modes.');
