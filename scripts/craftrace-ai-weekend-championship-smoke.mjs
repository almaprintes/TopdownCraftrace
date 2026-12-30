import assert from 'node:assert/strict';
import {AI_ELO_PILOTS} from '../src/game/ai/craftraceAiEloLeague.js';
import {seedAiWeekendChampionship,submitAiWeekendRaceResult,
 aiWeekendStandings} from '../src/game/ai/craftraceAiWeekendChampionship.js';

const event=seedAiWeekendChampionship(AI_ELO_PILOTS,'weekend-demo');
assert.equal(event.seedSnapshot.length,16);
assert.equal(event.races.length,7);
assert.deepEqual(event.races.map(x=>x.stage),
 ['qualifying','qualifying','qualifying','qualifying','semifinal','semifinal','final']);
assert.deepEqual(event.races.map(x=>x.day),
 ['saturday','saturday','saturday','saturday','sunday','sunday','sunday']);
const all=event.races.slice(0,4).flatMap(x=>x.pilots);
assert.equal(new Set(all).size,16,'Each AI must play exactly one qualifying');
assert.deepEqual(event.races.slice(0,4).map(x=>x.seedRanks),
 [[1,8,9,16],[2,7,10,15],[3,6,11,14],[4,5,12,13]]);
assert.equal(event.stage,'qualifying');
assert.equal(aiWeekendStandings(event).completedRaces,0);
assert.throws(()=>submitAiWeekendRaceResult(event,'S-1',[]),/habilitada/);
assert.throws(()=>submitAiWeekendRaceResult(event,'Q-A',
 event.races[0].pilots.map(id=>({id,elapsedMs:45000}))),/Empate/);
assert.throws(()=>seedAiWeekendChampionship(AI_ELO_PILOTS.slice(0,15),'bad'),/16 IA/);
let state=event;
for(const [index,race] of event.races.slice(0,4).entries()){
 state=submitAiWeekendRaceResult(state,race.id,
  race.pilots.map((id,i)=>({id,elapsedMs:45000+i*1000+index})));
}
assert.equal(state.stage,'semifinals');
const semi=state.races.slice(4,6);
assert.equal(semi[0].pilots.length,4);
assert.equal(semi[1].pilots.length,4);
assert.equal(new Set([...semi[0].pilots,...semi[1].pilots]).size,8);
const q=state.races.slice(0,4);
assert.deepEqual(semi[0].pilots,[q[0].results[0].id,q[1].results[1].id,
 q[2].results[0].id,q[3].results[1].id]);
assert.deepEqual(semi[1].pilots,[q[1].results[0].id,q[0].results[1].id,
 q[3].results[0].id,q[2].results[1].id]);
assert.ok(semi.every(s=>s.pilots.every(id=>q.filter(r=>r.pilots.includes(id)).length===1)));
assert.throws(()=>submitAiWeekendRaceResult(state,'Q-A',q[0].results),/ya tiene/);
const snapshot=JSON.stringify(state.seedSnapshot);
for(const race of semi){
 state=submitAiWeekendRaceResult(state,race.id,
  race.pilots.map((id,i)=>({id,elapsedMs:55000+i*1200})));
}
assert.equal(state.stage,'final');
const f=state.races[6];
assert.equal(f.pilots.length,4);
assert.equal(new Set(f.pilots).size,4);
assert.ok(f.pilots.every(id=>semi.some(r=>r.pilots.includes(id))));
state=submitAiWeekendRaceResult(state,'F',
 f.pilots.map((id,i)=>({id,elapsedMs:64000+i*1000})));
assert.equal(state.stage,'finished');
assert.equal(state.championId,f.pilots[0]);
assert.equal(aiWeekendStandings(state).completedRaces,7);
assert.deepEqual(aiWeekendStandings(state).remainingRaces,[]);
assert.equal(JSON.stringify(state.seedSnapshot),snapshot);
assert.equal(event.championId,null);
assert.equal(state.homologated,false,
 'Local results cannot trigger official rating changes');
assert.throws(()=>submitAiWeekendRaceResult(state,'F',f.results),/ya tiene/);
console.log('PASS weekend 16 AI -> 4 x 4 -> 2 x 4 -> 1 x 4, seed isolation and seven-race progression');

// The actual local exhibition route uses named participants and physical lap
// reports, restores the exact next heat and never homologates an event.
const {AI_EXHIBITION_KEY,AI_EXHIBITION_RULES,startAiExhibition,readAiExhibition,
 nextAiExhibitionRace,aiExhibitionLaunch,resolveAiExhibitionLaunch,recordAiExhibitionRace,
 decodeAiExhibition,aiExhibitionSessionOnly,retryAiExhibitionSave,flushAiExhibition}=await import('../src/game/ai/aiWeekendExhibition.js');
const memory=new Map();
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v)}});
let local=startAiExhibition();
assert.equal(local.bracket.homologated,false);
assert.equal(startAiExhibition().bracket.eventId,local.bracket.eventId,'Start resumes an existing bracket');
const launch=aiExhibitionLaunch(local);
assert.equal(launch.trackKey,AI_EXHIBITION_RULES.trackKey);
assert.equal(launch.carId,AI_EXHIBITION_RULES.carId);
assert.equal(launch.directorLaps,3);
assert.equal(launch.gameMode,'director');
assert.equal(launch.testMode,true);
assert.equal(resolveAiExhibitionLaunch({...launch,carId:'other'}),null);
let context=resolveAiExhibitionLaunch(launch);
assert.equal(context.pilots.length,4);
assert.equal(context.names.length,4);
const makeResults=(ctx,tie=false)=>ctx.pilots.map((aiPilotId,seat)=>({seat,aiPilotId,lapTimes:[12000,12100,12200+(tie?0:seat*200)],elapsedMs:36300+(tie?0:seat*200)})).reverse();
assert.throws(()=>recordAiExhibitionRace(context,makeResults(context).slice(0,3)),/Parrilla/);
assert.throws(()=>recordAiExhibitionRace(context,makeResults(context,true)),/Empate/);
assert.throws(()=>recordAiExhibitionRace(context,makeResults(context).map(r=>({...r,elapsedMs:r.elapsedMs+2}))),/Cronometraje/);
assert.deepEqual([...nextAiExhibitionRace(readAiExhibition()).pilots].sort(),[...context.pilots].sort());
assert.deepEqual(resolveAiExhibitionLaunch(launch).pilots,context.pilots);
assert.equal(context.ratings.falcon,AI_ELO_PILOTS.find(p=>p.id==='falcon').elo);
for(let i=0;i<7;i++){
 context=resolveAiExhibitionLaunch(aiExhibitionLaunch(readAiExhibition()));
 local=recordAiExhibitionRace(context,makeResults(context));
 assert.throws(()=>recordAiExhibitionRace(context,makeResults(context)),/disponible/,'Cannot save same heat twice');
 assert.equal(local.bracket.races.filter(r=>r.results).length,i+1);
 assert.equal(local.bracket.homologated,false);
 assert.deepEqual(decodeAiExhibition(memory.get(AI_EXHIBITION_KEY)),local,'Restore from actual saved lap reports');
 assert.deepEqual(readAiExhibition(),local);
}
assert.equal(nextAiExhibitionRace(local),null);
assert.equal(local.bracket.stage,'finished');
assert.ok(local.bracket.championId);
const freshLocal=startAiExhibition();
assert.notEqual(local.bracket.eventId,freshLocal.bracket.eventId);
assert.equal(nextAiExhibitionRace(freshLocal).id,'Q-A');
assert.equal(decodeAiExhibition({version:1,bracket:{eventId:'bad'},reports:{'F':[]}}),null);
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>null,setItem:()=>{throw Error('quota');}}});
const noDisk=startAiExhibition();
assert.equal(await retryAiExhibitionSave(),false);
assert.equal(aiExhibitionSessionOnly(),true);
assert.equal(readAiExhibition().bracket.eventId,noDisk.bracket.eventId);
recordAiExhibitionRace(resolveAiExhibitionLaunch(aiExhibitionLaunch(noDisk)),makeResults(resolveAiExhibitionLaunch(aiExhibitionLaunch(noDisk))));
assert.equal(nextAiExhibitionRace(readAiExhibition()).id,'Q-B');
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v)}});
assert.equal(await retryAiExhibitionSave(),true);
assert.equal(await flushAiExhibition(),true);
assert.equal(aiExhibitionSessionOnly(),false);
assert.equal(nextAiExhibitionRace(decodeAiExhibition(memory.get(AI_EXHIBITION_KEY))).id,'Q-B');
console.log('PASS local exhibition: seven named heats, valid timing only, resume, duplicate/tie rejection, session-only fallback, no homologation');
