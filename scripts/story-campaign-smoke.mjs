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

const {storyStandings,storyJournal,storyDriver,storyPoints}=await import('../src/game/story/storyLeague.js');
const {normalizeStoryIdentity}=await import('../src/game/story/storyIdentity.js');
const identity={avatar:'aurora',number:27,home:'Tenerife',style:'smooth'};
const league=createStory('Piloto',{},'league-test',identity);
assert.deepEqual(league.human.identity,identity);
assert.deepEqual(normalizeStoryIdentity({avatar:'<script>',number:100,style:'fake',home:'  Santa   Cruz  '}),
 {avatar:'',number:null,style:'',home:'Santa Cruz'});
const zero=storyStandings(league,1);assert.equal(zero.length,17);
assert.ok(zero.every(p=>p.active&&p.points===0&&p.rank===null));
assert.deepEqual(storyJournal(league),[]);
const win=finish(league,0), first=storyStandings(win,1);
assert.equal(first[0].id,'human:1');assert.equal(first[0].points,25);assert.equal(first[1].points,18);
assert.equal(first[9].points,1);assert.equal(first[10].points,0);assert.equal(storyPoints(17),0);
assert.deepEqual(storyJournal(win).map(r=>r.kind),['result','leader']);
const noIdentity={...win,human:{...win.human}};delete noIdentity.human.identity;
writeStory(scope,noIdentity,storage);
assert.equal(storyStandings(readStory(scope,storage),1)[0].points,25);
assert.equal(storyDriver(league,'human:1').name,'Piloto');
assert.equal(storyDriver(successor,'human:2').name,'Lía');
assert.equal(storyDriver(successor,'human:1').name,'Juan');
let one=league;for(let i=0;i<10;i++)one=finish(one,0);
assert.equal(storyStandings(one,1)[0].points,250);assert.equal(storyStandings(one,1)[0].id,'human:1');
assert.ok(storyStandings(one,2).every(p=>!p.points&&p.rank===null));
assert.ok(storyJournal(one).some(e=>e.kind==='season'&&e.names[0]==='Piloto'));
assert.ok(storyJournal(x,500).some(e=>e.kind==='roster'&&storyDriver(x,e.id)&&storyDriver(x,e.nextId)));
const aged={...x,eventNumber:219,results:x.results.slice(0,219)};
const nextGen=retireStoryHuman(nominateStorySuccessor(aged,{name:'Debutante',skill:'frenada',identity}));
assert.ok(nextGen);assert.deepEqual(nextGen.human.identity,identity);
const ageTable=storyStandings(nextGen,22);
assert.ok(ageTable.some(r=>r.id==='human:1'&&!r.active&&r.starts>0));
assert.ok(ageTable.some(r=>r.id==='human:2'&&r.active&&r.points===0));
assert.ok(storyJournal(nextGen).some(e=>e.kind==='succession'&&e.nextName==='Debutante'));
console.log('PASS Campaign league: legacy saves, 17 zero-point starts, points, next-season reset, news, unique generations, and local identity.');
const {commitStoryReceipt,makeStoryResultReceipt,prepareStoryRecovery,stashStoryResult,pendingStoryResult}=await import('../src/game/story/storyResultRecovery.js');
const folder=new Map();
const pocket={getItem:k=>folder.get(k),setItem:(k,v)=>folder.set(k,v),removeItem:k=>folder.delete(k)};
const recoveredStory=createStory('Piloto de prueba',{},'recover-fixture');
const recoveredRound=storyRound(recoveredStory);
const recoveryOrder=['blaze','sprint','human','comet','rookie','viper','apex','falcon','vector','grip','drift','nova','racer','storm','orbit','pulse','spark'];
const recoveryTimes=Array.from({length:17},(_,i)=>82100+i*1175);
const receipt=makeStoryResultReceipt({state:recoveredStory,round:recoveredRound},recoveryOrder.map((id,i)=>({id,elapsedMs:recoveryTimes[i]})),{consistent:true});
writeStory(scope,recoveredStory,pocket);
stashStoryResult(scope,receipt,pocket);assert.deepEqual(pendingStoryResult(scope,pocket),receipt);
assert.equal(prepareStoryRecovery(recoveredStory,{...receipt,pilot:'Other'}),null);
assert.equal(commitStoryReceipt('guest:other',receipt,pocket),null);
assert.equal(prepareStoryRecovery(recoveredStory,{...receipt,token:'other'}),null);
const rejected={...pocket,setItem(){}};
assert.throws(()=>commitStoryReceipt(scope,receipt,rejected),/not-persisted/);
assert.equal(readStory(scope,pocket).eventNumber,0);
const previousClone=globalThis.structuredClone;globalThis.structuredClone=undefined;
let saved;
try{saved=commitStoryReceipt(scope,receipt,pocket);}finally{globalThis.structuredClone=previousClone;}
assert.equal(saved.results.at(-1).rows.find(r=>r.id==='human').ms,84450);
assert.equal(saved.results.at(-1).rows.find(r=>r.id==='human').place,3);
assert.equal(storyStandings(saved,1).find(r=>r.id==='human:1').points,15);
assert.equal(commitStoryReceipt(scope,receipt,pocket),null);
assert.equal(readStory(scope,pocket).eventNumber,1);
console.log('PASS Campaign persistence: full debut classification, no native clone API, confirmed write, same-pilot recovery and duplicate guard.');
const {mutateStory,currentStory,sameStoryVersion}=await import('../src/game/story/storyPersistence.js');
const oldLocal=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:pocket});
try{
 const localScope='guest:no-indexeddb';
 const first=await mutateStory(localScope,s=>s?null:recoveredStory);
 assert.equal(first.storageRevision,1);
 assert.ok(sameStoryVersion(currentStory(localScope),first));
 const next=await mutateStory(localScope,s=>prepareStoryRecovery(s,receipt));
 assert.equal(next.eventNumber,1);
 assert.equal(next.storageRevision,2);
 assert.equal(await mutateStory(localScope,s=>prepareStoryRecovery(s,receipt)),null);
 assert.equal(readStory(localScope,pocket).results.length,1);
}finally{
 if(oldLocal)Object.defineProperty(globalThis,'localStorage',oldLocal);else delete globalThis.localStorage;
}
console.log('PASS Campaign storage compatibility: legacy storage if database unavailable, revision guard and one result.');
const {storyCircuitConfig,storyCircuitQualifying,buildStoryQualifying,
 finishStoryQualifying,pendingStoryQualifying,persistStoryQualifying}=await import('../src/game/story/storyCircuitWeekend.js');
const rookieWeekend=createStory('Prueba de parrilla',{},'rookie-weekend');
rookieWeekend.grid[0].id='story-rookie-1';
const thisRound=storyRound(rookieWeekend);
const qualReceipt={
 token:thisRound.token,key:thisRound.key,generation:1,
 rows:[{id:'human',seat:0,lapTimes:[54000,40100,39000]},...rookieWeekend.grid.map((p,i)=>
   // Rookie starts at seat 2 and earns pole; index 1 ties the human, so seat breaks the tie.
   ({id:p.id,seat:i+1,lapTimes:[9000,43000+i*500,i===0?38500:i===1?39000:42000+i*100]}))]
};
assert.equal(storyCircuitConfig(rookieWeekend,'race'),null);
assert.deepEqual([storyCircuitConfig(rookieWeekend,'qualifying').laps,storyCircuitConfig(rookieWeekend,'qualifying').contact],[3,'ghost']);
assert.equal(buildStoryQualifying(rookieWeekend,{...qualReceipt,generation:2}),null);
assert.equal(buildStoryQualifying(rookieWeekend,{...qualReceipt,rows:qualReceipt.rows.slice(1)}),null);
const qualified=buildStoryQualifying(rookieWeekend,qualReceipt);
assert.equal(qualified.eventNumber,rookieWeekend.eventNumber);
assert.deepEqual(qualified.human,rookieWeekend.human);
assert.deepEqual(qualified.grid,rookieWeekend.grid);
assert.deepEqual(qualified.results,[]);
assert.equal(storyCircuitQualifying(qualified)[0].id,'story-rookie-1');
assert.deepEqual(storyCircuitQualifying(qualified)[1],{id:'human',seat:0,lapMs:39000});
assert.equal(storyCircuitConfig(qualified,'qualifying'),null);
assert.equal(storyCircuitConfig(qualified,'race').humanSeat,1);
assert.deepEqual([storyCircuitConfig(qualified,'race').laps,storyCircuitConfig(qualified,'race').contact],[5,'soft']);
assert.equal(buildStoryQualifying(qualified,qualReceipt),null);
assert.equal(storyCircuitQualifying({...qualified,eventNumber:1}),null);
assert.equal(storyCircuitQualifying({...qualified,human:{...qualified.human,generation:2}}),null);
const completedWeekend=finish(qualified);
assert.equal(completedWeekend.eventNumber,1);
assert.equal(completedWeekend.circuitQualifying,undefined);
assert.equal(completedWeekend.results.length,1);
const oldSession=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage');
const scratch=new Map();
const session={getItem:k=>scratch.get(k),setItem:(k,v)=>scratch.set(k,v),removeItem:k=>scratch.delete(k)};
Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:session});
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>pocket.getItem(k),setItem(){throw Error('quota');}}});
const gpScope='guest:career-gp';
writeStory(gpScope,rookieWeekend,pocket);
try{
 const ctx={scope:gpScope,phase:'qualifying',state:rookieWeekend,round:thisRound};
 const bridgeRows=qualReceipt.rows.map(r=>({...r,human:r.id==='human',aiId:r.id}));
 await assert.rejects(finishStoryQualifying(ctx,bridgeRows),/campaign-storage-unavailable/);
 assert.equal(pendingStoryQualifying('guest:someone-else',rookieWeekend),null);
 assert.deepEqual(pendingStoryQualifying(gpScope,rookieWeekend),qualReceipt);
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:pocket});
 assert.ok(await persistStoryQualifying(gpScope,pendingStoryQualifying(gpScope,rookieWeekend)));
 const reloaded=readStory(gpScope,pocket);
 assert.equal(storyCircuitConfig(reloaded,'race').humanSeat,1);
 assert.equal(storyCircuitQualifying(reloaded)[0].id,'story-rookie-1');
 assert.equal(pendingStoryQualifying(gpScope,reloaded),null);
 assert.equal(await persistStoryQualifying(gpScope,qualReceipt),null);
}finally{
 if(oldLocal)Object.defineProperty(globalThis,'localStorage',oldLocal);else delete globalThis.localStorage;
 if(oldSession)Object.defineProperty(globalThis,'sessionStorage',oldSession);else delete globalThis.sessionStorage;
}
console.log('PASS Campaign GP: flying laps, 17-person grid with rookies, reload, quota/retry, and no XP/Elo before race.');

const {storySeasonFinale,pendingStorySeasonFinale,acknowledgeStorySeasonFinale}=await import('../src/game/story/storyLeague.js');
let year=league;
const placements=[1,1,1,1,2,3,4,7,11,12];
placements.forEach((place,i)=>{
 const r=storyRound(year);
 const ids=year.grid.map(p=>p.id);
 // Different leaders throughout the season, with Falcón winning the finale.
 const order=i===9?ids:[...ids.slice(i),...ids.slice(0,i)];
 order.splice(place-1,0,'human');
 year=finishStoryRound(year,{track:r.key,token:r.token,finishers:order.map((id,j)=>({id,elapsedMs:54000+j*300}))});
 if(i<9)assert.equal(pendingStorySeasonFinale(year),null);
});
const finale=pendingStorySeasonFinale(year);
assert.equal(finale.player.points,151);
assert.equal(finale.player.rank,1);
assert.deepEqual(finale.podium.map(row=>row.rank),[1,2,3]);
assert.equal(finale.last.rows[0].id,'falcon');
assert.equal(storySeasonFinale(year,2),null);
assert.equal(storySeasonFinale({...year,results:year.results.slice(1)},1),null);
const acknowledged=acknowledgeStorySeasonFinale(year,1);
assert.deepEqual(acknowledged,{...year,seasonFinaleSeen:1});
assert.equal(acknowledgeStorySeasonFinale(acknowledged,1),null);
assert.equal(pendingStorySeasonFinale(JSON.parse(JSON.stringify(acknowledged))),null);
assert.deepEqual(storySeasonFinale(acknowledged,1),finale);
assert.deepEqual(storySeasonFinale(finish(year,16),1),finale);
assert.equal(pendingStorySeasonFinale(finish(year,16)),null);
const second=Array.from({length:10}).reduce(s=>finish(s,16),acknowledged);
assert.equal(pendingStorySeasonFinale(second).season,2);
assert.equal(pendingStorySeasonFinale(second).player.rank,17);
const tie=Array.from({length:10}).reduce(s=>{
 const r=storyRound(s);
 return finishStoryRound(s,{track:r.key,token:r.token,finishers:
  [s.human,...s.grid].map((p,i)=>({id:p.id,elapsedMs:Math.max(1,i)*1000}))});
},league);
assert.deepEqual(pendingStorySeasonFinale(tie).podium.map(p=>p.rank),[1,1,3]);
console.log('PASS Campaign season ceremony: prior saves, 151-point champion vs different finale victor, countback, ties, losses, persistent acknowledgement and no change to records.');
