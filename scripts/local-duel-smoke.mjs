import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DUEL_STORAGE,DUEL_CAR,duelEnabled,readDuels,duelTurn,createDuel,cancelDuel,rankDuel,clock,formatGap,saveDuelFinish,duelCrossing,launchSavedDuel} from '../src/game/localDuel/duelState.js';

const store=new Map([['tdr2:trackKey','santa-cruz'],['tdr2:ttBest:karting-tenerife','{"lapMs":45000}'],['tdr2:garage','preserved']]);
const initial=[...store.entries()];
const storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
const info={pathname:'/TopdownCraftrace/dev/'};
assert.equal(duelEnabled(false,info),true);
assert.equal(duelEnabled(true,info),false);
assert.equal(duelEnabled(false,info,{isNativePlatform:()=>true}),false);
assert.equal(duelEnabled(false,{pathname:'/TopdownCraftrace/'}),false);
assert.equal(createDuel(['Juan',' JUAN '],'karting-tenerife',storage),null);
assert.equal(createDuel(['Juan','Lucía'],'../jinamar',storage),null);
const actualGateTurn=(turn,ms,closed)=>{
  const finish={_cpState:2,_raceStarted:true,_lapCooldownMs:0,track:{closed},timing:{started:true,lapStart:100},
    _completeLocalDuelLap:time=>{finish.result=saveDuelFinish(turn,{track:turn.track,car:DUEL_CAR,ms:time},storage);}};
  assert.equal(duelCrossing(finish,{directed:false,now:100+ms}),false);
  if(!closed)assert.equal(duelCrossing(finish,{directed:true,now:100+ms}),false);
  Object.assign(finish,{_cpState:2,_rallyStageStartCrossed:true,_lapCooldownMs:0});
  assert.equal(duelCrossing(finish,{directed:true,now:100+ms}),true);
  assert.equal(duelCrossing(finish,{directed:true,now:100+ms}),false);
  assert.equal(finish.lapCount,undefined);
  return finish.result;
};
for(const track of ['karting-tenerife','karting-americas-inverso','karting-canarias-4096','karting-canarias-4096-inverso','rally-isora-aripe-chio','jinamar-historico-v1']){
  const entry=createDuel(['Juan','Lucía'],track,storage);
  const old=duelTurn(entry);
  assert.equal(saveDuelFinish(old,{track,car:'stock',ms:40513},storage),null);
  const r=actualGateTurn(old,40513,!track.startsWith('rally-'));
  assert.equal(r.next.driver,'Lucía');
  assert.equal(readDuels(storage).pending.times[0],40513);
  assert.equal(saveDuelFinish(old,{track,car:DUEL_CAR,ms:40513},storage),null);
  assert.equal(actualGateTurn(duelTurn(readDuels(storage).pending),40418,!track.startsWith('rally-')).next,null);
  assert.equal(readDuels(storage).pending,null);
  assert.deepEqual(rankDuel(readDuels(storage).history[0]).map(x=>[x.name,x.rank,x.gap]),[['Lucía',1,0],['Juan',2,95]]);
}
const extra=createDuel(['Uno','Dos'],'karting-tenerife',storage);
const turn=duelTurn(extra);
const t=saveDuelFinish(turn,{track:turn.track,car:DUEL_CAR,ms:41023},storage);
assert.equal(saveDuelFinish(t.next,{track:turn.track,car:DUEL_CAR,ms:41023},storage).next,null);
assert.deepEqual(rankDuel(readDuels(storage).history[0]).map(x=>x.rank),[1,1]);
assert.equal(readDuels(storage).history.length,7);
assert.equal(clock(40513),'0:40.513');
assert.equal(formatGap(95),'0,095 s');
const abandoned=createDuel(['Uno','Tres'],'karting-tenerife',storage);
assert.equal(cancelDuel(extra.id,storage),false);
assert.equal(cancelDuel(abandoned.id,storage),true);
assert.deepEqual([...store.entries()].filter(x=>x[0]!==DUEL_STORAGE),initial);
const canarias=duelTurn(createDuel(['Juan','Lucía'],'karting-canarias-4096',storage));
let starts=0,active=true,release;
const launch={storage,isCurrent:()=>active,start:data=>{
  starts++;
  assert.equal(data.trackKey,'karting-canarias-4096');
  assert.equal(data.gameMode,'timeattack');
  assert.equal(data.carId,DUEL_CAR);
  assert.deepEqual(data.localDuelTurn,canarias);
}};
assert.equal(await launchSavedDuel(canarias,{...launch,warmRace:()=>false}),'unavailable');
assert.equal(await launchSavedDuel(canarias,{...launch,warmRace:()=>{throw Error('load failed');}}),'unavailable');
assert.equal(await launchSavedDuel(canarias,{...launch,warmRace:()=>new Promise(()=>{}),timeoutMs:5}),'unavailable');
const waiting=launchSavedDuel(canarias,{...launch,warmRace:()=>new Promise(r=>{release=r;})});
await Promise.resolve();
assert.equal(starts,0);
active=false;release(true);
assert.equal(await waiting,'left');
assert.equal(starts,0);
assert.deepEqual(duelTurn(readDuels(storage).pending),canarias);
active=true;
assert.equal(await launchSavedDuel(canarias,{...launch,warmRace:()=>true}),'started');
assert.equal(starts,1);
cancelDuel(canarias.id,storage);
assert.equal(await launchSavedDuel(canarias,{...launch,warmRace:()=>true}),'changed');
assert.equal(starts,1);
assert.deepEqual([...store.entries()].filter(x=>x[0]!==DUEL_STORAGE),initial);
const penalty={_cpState:2,_raceStarted:true,_lapCooldownMs:0,_rallyStageStartCrossed:true,
  _virtualStageChicane:{penaltyMs:3000},track:{closed:false},timing:{started:true,lapStart:100},
  _completeLocalDuelLap:ms=>{penalty.result=ms;}};
assert.equal(duelCrossing(penalty,{directed:true,now:40100}),true);
assert.equal(penalty.result,43000);
const jinamar=readFileSync('src/game/scenes/RaceDuelStandaloneScene.js','utf8');
assert.match(jinamar,/cpu:\(this\._jinamarLocal\|\|this\._jinamarPractice\)\?null:makeJinamarClock/);
assert.match(jinamar,/_updateJinamarDuel\(this\.carBody,null,delta/);
assert.match(jinamar,/_completeLocalDuelLap\?\.\(a\.invalid\?NaN:a\.elapsedMs\)/);
const race=readFileSync('src/game/scenes/RaceScene.js','utf8');
assert.match(race,/if\(!this\._localDuelIsolation&&!this\._practiceSession&&!this\._storyRaceContext&&!this\._weeklyGpContext&&!data\?\.lapChallenge/);
assert.match(race,/duelCrossing\(this,[\s\S]{0,300}if \(!this\._offlineFourRace && \(!this\._localDuelIsolation\|\|this\._recalviProcedureSetup\) && !this\._jinamarDuel/);
console.log('Duelo local: stock, checkpoint y salida, sin doble llegada, reanudación, empate, margen exacto y almacenamiento independiente.');

await import('./race-program-choices-smoke.mjs');
await import('./predisync-field002-smoke.mjs');

await import('./local-duel-driver-label-smoke.mjs');
await import('./local-duel-workshop-smoke.mjs');

await import('./ai-pilot-career-smoke.mjs');
await import('./circuit-workshop-economy-smoke.mjs');
await import('./competition-workshop-phase-two-smoke.mjs');

await import("./story-campaign-smoke.mjs");
await import('./story-handling-smoke.mjs');
await import('./story-result-facts-smoke.mjs');
await import('./story-rally-procedure-smoke.mjs');
await import('./rally-road-traffic-smoke.mjs');
await import('./rally-broadcast-clock-smoke.mjs');
await import('./rally-broadcast-camera-smoke.mjs');
await import('./story-jinamar-smoke.mjs');
await import('./story-chronicle-smoke.mjs');

await import('./weekly-gp-smoke.mjs');
await import('./jinamar-online-race-smoke.mjs');
await import('./offline-finish-shared-smoke.mjs');

await import("./game-navigation-smoke.mjs");
