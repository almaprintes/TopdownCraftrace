import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {AI_ELO_PILOTS} from '../src/game/ai/craftraceAiEloLeague.js';
import {makeOfflineFourRace,offlineFourRoster} from '../src/game/ai/offlineFourRace.js';
import {returnFromRace} from '../src/game/navigation/gameNavigation.js';
const local=new Map();
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>local.get(k)||null,setItem:(k,v)=>local.set(k,v)}});
let api=await import('../src/game/ai/aiWeekendExhibition.js?player=1');
const ORDER=['Q-A','Q-B','Q-C','Q-D','S-1','S-2','F'];
const pilots=AI_ELO_PILOTS.map(p=>({...p,elo:p.id==='falcon'?500:p.elo}));
const spectator=api.startAiExhibition(pilots,{mode:'spectator'});
await api.flushAiExhibition('spectator');
api.selectAiExhibitionMode('player');
let event=api.startAiExhibition(pilots,{mode:'player',human:{name:'Juanfran',elo:1430}});
assert.equal(event.mode,'player');assert.equal(event.bracket.seedSnapshot.length,16);
assert.ok(!event.bracket.seedSnapshot.some(p=>p.id==='falcon'),'Lowest actual Elo must be excluded, not fixed last driver');
assert.ok(event.bracket.seedSnapshot.some(p=>p.id==='nova'),'Current local ratings select actual top 15');
assert.equal(event.bracket.seedSnapshot.filter(p=>p.id==='human').length,1);
assert.equal(api.readAiExhibition('spectator').bracket.eventId,spectator.bracket.eventId);
const id=event.bracket.eventId;
let humanHeats=0,watchedHeats=0;
const finish=(context,won)=>context.pilots.map((aiPilotId,seat)=>{
 const elapsedMs=aiPilotId==='human'?(won?30000:45000):36000+seat*100;
 return {seat,aiPilotId,lapTimes:[10000,10000,elapsedMs-20000],elapsedMs};
});
for(let i=0;i<7;i++){
 const launch=api.aiExhibitionLaunch(api.readAiExhibition('player'));
 const ctx=api.resolveAiExhibitionLaunch(launch);
 assert.ok(ctx);assert.equal(ctx.mode,'player');assert.equal(ctx.raceId,ORDER[i]);
 assert.equal(new Set(ctx.pilots).size,4);
 if(ctx.pilots.includes('human')){
  humanHeats++;
  assert.equal(launch.gameMode,'offline-ai');assert.equal(launch.directorPreview,undefined);
  assert.equal(launch.offlineFourRace.humanSeat,ctx.pilots.indexOf('human'));
  assert.equal(launch.offlineFourRace.rated,false);
  const roster=offlineFourRoster(3,ctx.humanSeat,4);
  assert.equal(roster.filter(row=>row.kind==='ai').length,3);
  assert.equal(roster.find(row=>row.kind==='human').seat,ctx.humanSeat);
  assert.deepEqual(makeOfflineFourRace(launch.offlineFourRace),launch.offlineFourRace);
  assert.equal(api.resolveAiExhibitionLaunch({...launch,offlineFourRace:{...launch.offlineFourRace,rated:true}}),null);
  assert.equal(api.resolveAiExhibitionLaunch({...launch,offlineFourRace:{...launch.offlineFourRace,humanSeat:(ctx.humanSeat+1)%4}}),null);
  assert.equal(api.resolveAiExhibitionLaunch({...launch,carId:'other'}),null);
 }else{
  watchedHeats++;assert.equal(launch.gameMode,'director');
  assert.equal(launch.directorPreview,true);
 }
 const rows=finish(ctx,true);
 assert.throws(()=>api.recordAiExhibitionRace(ctx,rows.slice(0,3)),/Parrilla/);
 api.recordAiExhibitionRace(ctx,rows);assert.equal(await api.flushAiExhibition('player'),true);
 assert.throws(()=>api.recordAiExhibitionRace(ctx,rows),/disponible/);
 // Reopen both modes, verify exact previously recorded result.
 api=await import('../src/game/ai/aiWeekendExhibition.js?player=reopen'+i);
 await api.hydrateAiExhibition('player');await api.hydrateAiExhibition('spectator');
 assert.equal(api.readAiExhibition('player').bracket.eventId,id);
 assert.equal(Object.keys(api.readAiExhibition('player').reports).length,i+1);
 assert.equal(Object.keys(api.readAiExhibition('spectator').reports).length,0);
}
assert.equal(humanHeats,3);assert.equal(watchedHeats,4);
assert.equal(api.readAiExhibition('player').bracket.championId,'human');
assert.equal(api.aiExhibitionPlayerStatus(api.readAiExhibition('player')),'champion');
// Lose in one's scheduled qualifier, then watch the remaining heats.
api.selectAiExhibitionMode('player');
event=api.startAiExhibition(pilots,{mode:'player',human:{name:'Juanfran',elo:1430}});
let lost=false;
for(let i=0;i<7;i++){
 const launch=api.aiExhibitionLaunch(api.readAiExhibition('player')),ctx=api.resolveAiExhibitionLaunch(launch);
 assert.equal(ctx.raceId,ORDER[i]);
 if(ctx.pilots.includes('human')){
  assert.equal(lost,false);assert.equal(launch.gameMode,'offline-ai');lost=true;
 }else assert.equal(launch.gameMode,'director');
 api.recordAiExhibitionRace(ctx,finish(ctx,false));
 if(lost)assert.equal(api.aiExhibitionPlayerStatus(api.readAiExhibition('player')),'eliminated');
}
assert.ok(lost);
assert.equal(api.aiExhibitionPlayerStatus(api.readAiExhibition('player')),'eliminated');
assert.notEqual(api.readAiExhibition('player').bracket.championId,'human');
assert.equal(api.readAiExhibition('player').bracket.homologated,false);
assert.ok([...local.keys()].every(k=>k===api.AI_EXHIBITION_KEY||k===api.AI_EXHIBITION_PLAYER_KEY),'No Elo/career/reward writes');
// Preserve a real 1.4.449 saved race played out of order, while a new
// tournament never permits Q-D ahead of Q-A. No loss or re-timing.
const {seedAiWeekendChampionship,submitAiWeekendRaceResult}=await import('../src/game/ai/craftraceAiWeekendChampionship.js');
const {exhibitionGridPilots}=await import('../src/game/ai/aiWeekendExhibitionGrid.js');
const pool=[...AI_ELO_PILOTS].sort((a,b)=>b.elo-a.elo).slice(0,15);
const human={id:'human',name:'Juanfran',elo:(pool[2].elo+pool[3].elo)/2};
const oldId='local-'+(Date.now()+1000).toString(36)+'-legacy';
let oldBracket=seedAiWeekendChampionship([...pool,human],oldId);
assert.ok(oldBracket.races.find(r=>r.id==='Q-D').pilots.includes('human'));
const qd=oldBracket.races.find(r=>r.id==='Q-D');
const report=finish({pilots:exhibitionGridPilots(oldId,'Q-D',qd.pilots)},true)
 .map(({aiPilotId:id,elapsedMs,lapTimes})=>({id,elapsedMs,lapTimes})).sort((a,b)=>a.elapsedMs-b.elapsedMs);
oldBracket=submitAiWeekendRaceResult(oldBracket,'Q-D',report);
const prior={version:1,mode:'player',bracket:oldBracket,reports:{'Q-D':report}};
local.set(api.AI_EXHIBITION_PLAYER_KEY,JSON.stringify(prior));
api=await import('../src/game/ai/aiWeekendExhibition.js?player=legacyQD');await api.hydrateAiExhibition('player');
assert.deepEqual(api.readAiExhibition('player').reports['Q-D'],report);
assert.equal(api.nextAiExhibitionRace(api.readAiExhibition('player')).id,'Q-A');
assert.throws(()=>api.recordAiExhibitionRace({eventId:oldId,raceId:'Q-B',mode:'player'},[]),/no está disponible/);
for(const raceId of ['Q-A','Q-B','Q-C','S-1','S-2','F']){
 const launch=api.aiExhibitionLaunch(api.readAiExhibition('player')),ctx=api.resolveAiExhibitionLaunch(launch);
 assert.equal(ctx.raceId,raceId);
 api.recordAiExhibitionRace(ctx,finish(ctx,true));assert.equal(await api.flushAiExhibition('player'),true);
 api=await import('../src/game/ai/aiWeekendExhibition.js?player=legacyRestored'+raceId);await api.hydrateAiExhibition('player');
 assert.deepEqual(api.readAiExhibition('player').reports['Q-D'],report);
}
assert.equal(api.readAiExhibition('player').bracket.championId,'human');
let route;
returnFromRace({_testMode:true,_returnSceneKey:'StatsScene',_returnSceneData:{reopenRaceControl:true,reopenRaceControlDirectory:'events',onlineFromLobby:true},scene:{start:(key,data)=>{route={key,data};}}});
assert.deepEqual(route,{key:'StatsScene',data:{reopenRaceControl:true,reopenRaceControlDirectory:'events',onlineFromLobby:true}});
const read=path=>readFileSync(path,'utf8');
const race=read('src/game/scenes/RaceScene.js'),bridge=read('src/game/ai/offlineFourRaceBridge.js');
assert.match(race,/this\._participantExhibition=data\?\.gameMode==='offline-ai'\?eventExhibition:null/);
assert.match(race,/const stockCarSetup=!!this\._participantExhibition/);
assert.match(race,/else if\(this\._participantExhibition\|\|\(this\._crafRaceDirectorPreview&&this\._directorExhibition\)\)/);
assert.match(bridge,/recordAiExhibitionRace\(event,rows\.map/);
assert.match(bridge,/if\(!event&&!careerSaved&&!draftTest\)/);
assert.match(bridge,/if\(allFinished&&!story&&!gp&&!event\)/);
assert.match(bridge,/event\?event\.names\[entry\.seat\]/);
assert.match(bridge,/back\.disabled=storySaving\|\|workshopSaving\|\|careerSaving\|\|eventSaving/);
assert.match(read('src/game/scenes/StatsRaceControlHubScene.js'),/await import\('\.\.\/ai\/offlineFourRaceBridge\.js'\)/);
console.log('PASS participant: chronological Q-A→Q-D / S-1→S-2 / F; old early Q-D preserved; real local top 15 + player, three playable heats for champion, four spectator heats, elimination prevents further player races, both brackets persist separately, no Elo/reward side effects, verified return.');
