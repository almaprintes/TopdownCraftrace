import assert from 'node:assert/strict';
import {aiCareerKey,saveRatedAiCareerRace,hydrateAiCareer,readAiCareer,readAiRaceHistory,readAiRaceElo,
 readCurrentPlayerAiElo,readAiCircuitRecord,persistAiCareerRace} from '../src/game/ai/aiPilotCareer.js';
import {saveCircuitWorkshopRace} from '../src/game/ai/circuitWorkshopRuntime.js';

// Transaction double: reads and writes in order, commit or abort, persistent
// across fresh storage wrappers. Browser IndexedDB is tested separately.
const disk=new Map();let sequence=Promise.resolve(),failPut=false;
const db={close(){},transaction(){
 let finish;const done=new Promise(r=>finish=r),prior=sequence;sequence=done;
 let aborted=false,pending;
 const tx={abort(){if(aborted)return;aborted=true;queueMicrotask(()=>{tx.onabort?.();finish();});},
 objectStore(){return {get(key){
  const request={};
  void prior.then(()=>{
   request.result=structuredClone(disk.get(key));request.onsuccess?.();
   if(aborted)return;
   if(pending){if(failPut){tx.error=Error('quota-idb');tx.abort();return;}disk.set(pending.key,structuredClone(pending.value));}
   tx.oncomplete?.();finish();
  });
  return request;
 },put(value,key){pending={value,key};}};}};
 return tx;
}};
const indexedDB={open(){const req={result:db};queueMicrotask(()=>req.onsuccess?.());return req;}};
const old=new Map(),storage=()=>({getItem:k=>old.get(k)??null,setItem(){throw Object.assign(Error('quota'),{name:'QuotaExceededError'});}});
const seed={getItem:k=>old.get(k),setItem:(k,v)=>old.set(k,v)};
const scope=aiCareerKey('qa-driver'),other=aiCareerKey('another');
const oldRace={id:'legacy',at:10,track:'Karting Tenerife',routes:['karting-tenerife-horario'],
 finishers:[{id:'human',elapsedMs:125000},{id:'vector',elapsedMs:124000}]};
assert(saveRatedAiCareerRace(scope,oldRace,seed));
const initial=readCurrentPlayerAiElo(scope,seed),legacy=old.get(scope);
const s=storage(),options={storage:s,indexedDB,locks:{}};
const race={id:'iphone-duel',at:20,track:'Karting Tenerife',routes:['karting-tenerife-horario'],
 finishers:[{id:'human',elapsedMs:117471},{id:'vector',elapsedMs:121168}],
 workshop:{version:1,laps:3},circuit:{carId:'helix_spark',contact:'soft',lapTimes:[40602,38909,37960]}};
// Reproduce the old localStorage failure with the actual reported times.
assert.equal(saveRatedAiCareerRace(scope,race,s),false);
assert.deepEqual(await saveCircuitWorkshopRace(scope,race,options),{saved:true,reward:null});
assert.equal(old.get(scope),legacy,'old ledger must remain intact');
assert.equal(readAiCareer(scope,s).length,2);
assert.equal(readAiRaceElo(scope,race.id,s).get('human').before,initial);
assert.ok(readAiRaceElo(scope,race.id,s).get('human').delta>0);
assert.deepEqual(readAiCircuitRecord(scope,race.id,s),{lap:37960,total:117471,newLap:true,newRace:true,bestLap:37960,bestRace:117471});
const rated=readCurrentPlayerAiElo(scope,s);
assert.deepEqual(await Promise.all([saveCircuitWorkshopRace(scope,race,options),saveCircuitWorkshopRace(scope,race,options)]),
 [{saved:true,reward:null},{saved:true,reward:null}]);
assert.equal(readCurrentPlayerAiElo(scope,s),rated);assert.equal(readAiCareer(scope,s).length,2);
const fresh=storage();await hydrateAiCareer(scope,{storage:fresh,indexedDB});
assert.equal(readCurrentPlayerAiElo(scope,fresh),rated);
assert.equal(readAiRaceHistory(scope,fresh).find(r=>r.id===race.id).player.position,1);
assert.deepEqual(readAiCircuitRecord(scope,race.id,fresh),readAiCircuitRecord(scope,race.id,s));
assert.equal((await hydrateAiCareer(other,{storage:fresh,indexedDB})).length,0);
const second={...race,id:'next',at:30,finishers:[{id:'human',elapsedMs:118000},{id:'vector',elapsedMs:121800}],
 circuit:{...race.circuit,lapTimes:[40000,40000,38000]}};
failPut=true;
assert.equal(await persistAiCareerRace(scope,second,{rated:true,storage:fresh,indexedDB}),false);
assert.equal(readCurrentPlayerAiElo(scope,fresh),rated);
failPut=false;
assert.equal(await persistAiCareerRace(scope,second,{rated:true,storage:fresh,indexedDB}),true);
assert.equal(readAiCircuitRecord(scope,second.id,fresh).newRace,false);
assert.equal(readAiCircuitRecord(scope,second.id,fresh).bestLap,37960);
assert.equal(await persistAiCareerRace(scope,{...second,id:'wrong-account'},{rated:true,storage:fresh,indexedDB,activeScope:()=>other}),false);
assert.equal(await persistAiCareerRace(scope,{...second,id:'practice',unrated:true},{storage:fresh,indexedDB}),true);
assert.equal(readAiCircuitRecord(scope,'practice',fresh),null);
console.log('PASS AI career IndexedDB: actual reported duel, full localStorage, Elo and PB, reload, duplicate retries, abort, scope and unrated isolation.');
