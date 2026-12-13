import assert from 'node:assert/strict';
import {AI_ELO_PILOTS} from '../src/game/ai/craftraceAiEloLeague.js';
import {OFFLINE_FULL_TRACKS,makeOfflineFourRace} from '../src/game/ai/offlineFourRace.js';
import {GP_TRACKS,weeklyGpWeek,gpBestLap,gpGridFromQualifying,gpRoundConfig,readWeeklyGp,acceptWeeklyGp} from '../src/game/weeklyGp/weeklyGpState.js';
assert.equal(weeklyGpWeek(Date.parse('2026-03-29T22:59:59Z')).id,'2026-03-23');
assert.equal(weeklyGpWeek(Date.parse('2026-03-29T23:00:00Z')).id,'2026-03-30');
assert.equal(weeklyGpWeek(Date.parse('2026-10-25T23:59:59Z')).id,'2026-10-19');
assert.equal(weeklyGpWeek(Date.parse('2026-10-26T00:00:00Z')).id,'2026-10-26');
const weeks=Array.from({length:6},(_,i)=>weeklyGpWeek(Date.UTC(2026,11,7+i*7)));
assert.equal(new Set(weeks.map(w=>w.trackKey)).size,GP_TRACKS.length);
assert.ok(GP_TRACKS.every(id=>OFFLINE_FULL_TRACKS.includes(id)&&!id.includes('jinamar')&&!id.startsWith('rally')));
const week=weeks[0],scope='guest:test';
const disk=new Map([['tdr2:story:v1:guest:test','untouched'],['tdr2:carId','unchanged'],['tdr2:aiGarageCareer:v1:guest:test','unchanged']]);
const storage={getItem:k=>disk.get(k),setItem:(k,v)=>disk.set(k,v)};
const config=gpRoundConfig(week,'qualifying');
assert.deepEqual(config,makeOfflineFourRace(config));
assert.equal(config.contact,'ghost');
assert.equal(gpRoundConfig(week,'race'),null);
assert.equal(gpBestLap([1500,8000,9000]),8000);
const names=['human',...AI_ELO_PILOTS.map(p=>p.id)];
const qualifying=names.map((id,seat)=>({id,seat,lapTimes:[1000,seat===0?36500:30000+seat*1000,45000]}));
assert.equal(acceptWeeklyGp({week,scope,phase:'qualifying',rows:qualifying.slice(1),storage}),null);
const q=acceptWeeklyGp({week,scope,phase:'qualifying',rows:qualifying,storage});
assert.ok(q);assert.equal(q.qualifying[6].id,'human');assert.equal(q.qualifying[0].lapMs,31000);
assert.equal(acceptWeeklyGp({week,scope,phase:'qualifying',rows:qualifying,storage}),null);
assert.equal(gpRoundConfig(week,'qualifying',q),null);
const grid=gpGridFromQualifying(q),raceConfig=gpRoundConfig(week,'race',q);
assert.deepEqual(raceConfig,makeOfflineFourRace(raceConfig));
assert.equal(grid.humanSeat,6);assert.equal(raceConfig.humanSeat,6);
assert.equal(grid.aiIds[0],q.qualifying[0].id);
assert.equal(Object.keys(grid.aiIds).length,16);
assert.equal(raceConfig.contact,'soft');
const result=q.qualifying.map(({id},seat)=>({id,seat,lapTimes:Array(5).fill(id==='human'?32000:31000+seat*500)}));
assert.equal(acceptWeeklyGp({week,scope:'guest:other',phase:'race',rows:result,storage}),null);
assert.equal(acceptWeeklyGp({week,scope,phase:'race',rows:result.map(r=>({...r,seat:(r.seat+1)%17})),storage}),null);
const done=acceptWeeklyGp({week,scope,phase:'race',rows:result,storage});
assert.ok(done);assert.equal(done.race.find(row=>row.id==='human').elapsedMs,160000);
assert.equal(done.race.find(row=>row.id==='human').seat,6);
assert.deepEqual(readWeeklyGp(scope,storage)[week.id],done);
assert.equal(gpRoundConfig(week,'race',done),null);
assert.ok(gpRoundConfig(weeks[1],'qualifying'));
assert.equal(disk.get('tdr2:story:v1:guest:test'),'untouched');
assert.equal(disk.get('tdr2:carId'),'unchanged');
assert.equal(disk.get('tdr2:aiGarageCareer:v1:guest:test'),'unchanged');
console.log('PASS weekly GP: Canary DST, six-circuit rotation, valid flying laps, grid ordering, saved finals and isolation.');

const {raceChronicle}=await import('../src/game/ui/raceChronicle.js');
const article=raceChronicle(done.race,{grid:q.qualifying});
assert.ok(article);
assert.equal(article.pole.id,q.qualifying[0].id);
assert.equal(article.pole.lapMs,q.qualifying[0].lapMs);
assert.equal(article.player.grid,7);
assert.equal(article.player.rank,done.race.findIndex(r=>r.id==='human')+1);
assert.equal(article.playerChange,article.player.grid-article.player.rank);
assert.equal(article.podium.length,3);
assert.equal(article.runnerUp.gap,done.race[1].elapsedMs-done.race[0].elapsedMs);
assert.equal(raceChronicle([{id:'human',elapsedMs:64000},{id:'falcon',elapsedMs:63000}]),null);
const tie=raceChronicle([{id:'human',ms:64000,place:1},{id:'falcon',ms:64000,place:1},{id:'comet',ms:65100,place:3}],{timeKey:'ms',honorRanks:true});
assert.equal(tie.leaders.length,2);
assert.equal(tie.podium[2].gap,1100);
assert.equal(tie.playerChange,null);
assert.equal(tie.pole,null);
console.log('PASS race chronicle: recorded grid and pole, gaps, signed position change, shared win and no fabricated result.');

const {currentWeeklyGp,hydrateWeeklyGp,pendingWeeklyGp,persistWeeklyGp,stageWeeklyGp}=
 await import('../src/game/weeklyGp/weeklyGpPersistence.js');
const sessionDisk=new Map(),session={getItem:k=>sessionDisk.get(k),setItem:(k,v)=>sessionDisk.set(k,v),removeItem:k=>sessionDisk.delete(k)};
const descs=Object.fromEntries(['indexedDB','localStorage','sessionStorage'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
const temp=(k,value)=>Object.defineProperty(globalThis,k,{configurable:true,value});
try{
 temp('indexedDB',undefined);
 temp('sessionStorage',session);
 const receipt={week:weeks[1],scope,phase:'qualifying',rows:qualifying};
 temp('localStorage',{...storage,setItem(){throw Error('quota');}});
 stageWeeklyGp({...receipt,rows:[null]});
 assert.equal(pendingWeeklyGp(scope),null);
 stageWeeklyGp(receipt);
 assert.deepEqual(pendingWeeklyGp(scope),receipt);
 assert.equal(pendingWeeklyGp('guest:other'),null);
 assert.equal(await persistWeeklyGp(scope,receipt,()=>false),null);
 await assert.rejects(persistWeeklyGp(scope,receipt),/quota/);
 assert.equal(currentWeeklyGp(scope)[weeks[1].id],undefined);
 assert.ok(pendingWeeklyGp(scope));
 temp('localStorage',storage);
 const recovered=await persistWeeklyGp(scope,receipt);
 assert.deepEqual((await hydrateWeeklyGp(scope))[weeks[1].id],recovered);
 assert.deepEqual(currentWeeklyGp(scope)[week.id],done);
 assert.equal(pendingWeeklyGp(scope),null);
 assert.equal(sessionDisk.size,0);
 assert.deepEqual(await persistWeeklyGp(scope,receipt),recovered);
 assert.equal(await persistWeeklyGp(scope,{...receipt,rows:receipt.rows.map(r=>({...r,lapTimes:[1200,33000,44000]}))}),null);
}finally{
 for(const [k,d] of Object.entries(descs)){if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}
}
console.log('PASS weekly GP durable retry: pending receipt, quota failure, fallback, old archive, duplicate and owner guards.');

const {weeklyGpWorkshopReceipt}=await import('../src/game/weeklyGp/weeklyGpState.js');
const {settleCompetitionWorkshop}=await import('../src/game/ai/circuitWorkshopRuntime.js');
const workshopScope='tdr2:aiGarageCareer:v1:guest:weekly-workshop';
const garageKey='tdr2:garageFusion:v1';
let blockGarage=false;
const guarded={...storage,setItem(k,v){
 if(blockGarage&&k===garageKey)throw Error('quota');
 return storage.setItem(k,v);
}};
const workshopOptions={storage:guarded,locks:{request:(_key,fn)=>Promise.resolve().then(()=>fn({}))}};
try{
 temp('indexedDB',undefined);
 temp('sessionStorage',session);
 temp('localStorage',guarded);
 const qualifyingReceipt={scope:workshopScope,week,phase:'qualifying',rows:qualifying,workshopVersion:1};
 const scoredQ=await persistWeeklyGp(workshopScope,qualifyingReceipt);
 assert.deepEqual(scoredQ,q,'Even a flagged qualifying run cannot award materials.');
 assert.equal(weeklyGpWorkshopReceipt(scoredQ),null);
 assert.equal(weeklyGpWorkshopReceipt(done),null,'No retroactive rewards for old finishes.');
 assert.equal(storage.getItem(garageKey),undefined);
 const official={...qualifyingReceipt,phase:'race',rows:result};
 const invalid={...official,rows:result.slice(1)};
 assert.equal(await persistWeeklyGp(workshopScope,invalid),null);
 assert.equal(weeklyGpWorkshopReceipt(currentWeeklyGp(workshopScope)[week.id]),null);
 stageWeeklyGp(official);
 assert.deepEqual(pendingWeeklyGp(workshopScope),official);
 const scored=await persistWeeklyGp(workshopScope,official);
 const award=weeklyGpWorkshopReceipt(scored);
 assert.ok(award);
 assert.deepEqual(scored.race,done.race,'No change to the finishing order or times.');
 assert.equal(award.id,'weekly-gp:gp-'+week.id+'-'+week.trackKey);
 assert.deepEqual(await persistWeeklyGp(workshopScope,official),scored);
 assert.equal(pendingWeeklyGp(workshopScope),null);
 assert.deepEqual(await settleCompetitionWorkshop(workshopScope,[award],{...workshopOptions,activeScope:()=>scope}),{});
 blockGarage=true;
 assert.deepEqual(await settleCompetitionWorkshop(workshopScope,[award],workshopOptions),{});
 assert.equal(storage.getItem(garageKey),undefined);
 blockGarage=false;
 const recoveredAward=weeklyGpWorkshopReceipt((await hydrateWeeklyGp(workshopScope))[week.id]);
 assert.deepEqual(recoveredAward,award);
 const paid=await settleCompetitionWorkshop(workshopScope,[recoveredAward],workshopOptions);
 assert.ok(paid[award.id].items.scrap>0);
 const saved=storage.getItem(garageKey);
 assert.equal(JSON.parse(saved).circuitWorkshopV1.count,1);
 await settleCompetitionWorkshop(workshopScope,[award],workshopOptions);
 assert.equal(storage.getItem(garageKey),saved);
 // Retrying an identical legacy result after update cannot retrofit an entitlement.
 assert.deepEqual(await persistWeeklyGp(scope,{...official,scope}),done);
}finally{
 for(const [k,d] of Object.entries(descs)){if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}
}
console.log('PASS weekly GP workshop: finish-only, no legacy awards, durable recovery, scope and exact-once credit.');
