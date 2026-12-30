import assert from 'node:assert/strict';
// Transaction double with a fresh module on reopening, same durable store.
const disk=new Map();let sequence=Promise.resolve(),failPut=false,failOpen=false,localWrites=0,localOk=false;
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
const indexedDB={open(){const req={result:db};queueMicrotask(()=>failOpen?req.onerror?.():req.onsuccess?.());return req;}};
const local=new Map();
Object.defineProperty(globalThis,'indexedDB',{configurable:true,value:indexedDB});
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
 getItem:key=>local.get(key)||null,
 setItem(key,value){localWrites++;if(!localOk)throw Object.assign(Error('quota'),{name:'QuotaExceededError'});local.set(key,value);}
}});
const load=async key=>import('../src/game/ai/aiWeekendExhibition.js?test='+key);
let mod=await load('initial');await mod.hydrateAiExhibition();
const first=mod.startAiExhibition();
assert.equal(await mod.flushAiExhibition(),true);assert.equal(mod.aiExhibitionSessionOnly(),false);
assert.equal(localWrites,0,'Full localStorage should never be required when IndexedDB works');
const results=ctx=>ctx.pilots.map((aiPilotId,seat)=>({seat,aiPilotId,lapTimes:[20000,21000,22000+seat*100],elapsedMs:63000+seat*100}));
for(let i=0;i<7;i++){
 const before=mod.readAiExhibition(),ctx=mod.resolveAiExhibitionLaunch(mod.aiExhibitionLaunch(before));
 mod.recordAiExhibitionRace(ctx,results(ctx));
 assert.equal(await mod.flushAiExhibition(),true);
 assert.equal(mod.aiExhibitionSessionOnly(),false);
 mod=await load('reopen-'+i);await mod.hydrateAiExhibition();
 const restored=mod.readAiExhibition();
 assert.equal(restored.bracket.eventId,first.bracket.eventId);
 assert.equal(Object.keys(restored.reports).length,i+1);
 assert.equal(restored.bracket.homologated,false);
 assert.throws(()=>mod.recordAiExhibitionRace(ctx,results(ctx)),/no está disponible/);
}
assert.equal(mod.nextAiExhibitionRace(mod.readAiExhibition()),null);
const finished=mod.readAiExhibition();
assert.ok(finished.bracket.championId);
assert.equal(localWrites,0);
const second=mod.startAiExhibition();assert.equal(await mod.flushAiExhibition(),true);
assert.notEqual(second.bracket.eventId,first.bracket.eventId);
failPut=true;
const context=mod.resolveAiExhibitionLaunch(mod.aiExhibitionLaunch(second));
mod.recordAiExhibitionRace(context,results(context));
assert.equal(await mod.flushAiExhibition(),false);
assert.equal(mod.aiExhibitionSessionOnly(),true);
assert.equal(mod.nextAiExhibitionRace(mod.readAiExhibition()).id,'Q-B');
failPut=false;assert.equal(await mod.retryAiExhibitionSave(),true);
assert.equal(mod.aiExhibitionSessionOnly(),false);
const reopened=await load('retry');await reopened.hydrateAiExhibition();
assert.equal(reopened.nextAiExhibitionRace(reopened.readAiExhibition()).id,'Q-B');
// Import valid legacy bracket once, including its original seed and exact reports.
const legacy=new Map();legacy.set(mod.AI_EXHIBITION_KEY,JSON.stringify(finished));
disk.clear();local.set(mod.AI_EXHIBITION_KEY,legacy.get(mod.AI_EXHIBITION_KEY));
const migrated=await load('legacy');await migrated.hydrateAiExhibition();
assert.deepEqual(migrated.readAiExhibition(),finished);
assert.equal(disk.get('active').bracket.championId,finished.bracket.championId);
assert.equal(local.get(mod.AI_EXHIBITION_KEY),legacy.get(mod.AI_EXHIBITION_KEY),'Leave legacy data intact');
// Fallback if IndexedDB is blocked; preserve the score in localStorage.
failOpen=true;localOk=true;
const fallback=await load('fallback');await fallback.hydrateAiExhibition();
const fallbackNew=fallback.startAiExhibition();assert.equal(await fallback.flushAiExhibition(),true);
assert.equal(fallback.aiExhibitionSessionOnly(),false);
assert.equal(JSON.parse(local.get(mod.AI_EXHIBITION_KEY)).bracket.eventId,fallbackNew.bracket.eventId);
failOpen=false;
const recovered=await load('fallback-migration');await recovered.hydrateAiExhibition();
assert.equal(recovered.readAiExhibition().bracket.eventId,fallbackNew.bracket.eventId);
assert.equal(disk.get('active').bracket.eventId,fallbackNew.bracket.eventId);
console.log('PASS exhibition IndexedDB: 7/7 heats with localStorage quota, reload each heat, exact measured times, failed transaction + retry, legacy migration and fallback.');
const {AI_ELO_PILOTS}=await import('../src/game/ai/craftraceAiEloLeague.js');
const {exhibitionGridPilots}=await import('../src/game/ai/aiWeekendExhibitionGrid.js');
const altered=AI_ELO_PILOTS.map(p=>({...p,elo:p.id==='rookie'?1850:p.elo}));
disk.clear();local.clear();
const custom=await load('custom');await custom.hydrateAiExhibition();
const customState=custom.startAiExhibition(altered);assert.equal(await custom.flushAiExhibition(),true);
assert.equal(customState.bracket.seedSnapshot[0].id,'rookie');
const restoredCustom=await load('custom-reload');await restoredCustom.hydrateAiExhibition();
const customContext=restoredCustom.resolveAiExhibitionLaunch(restoredCustom.aiExhibitionLaunch(restoredCustom.readAiExhibition()));
assert.equal(customContext.ratings.rookie,1850);
assert.deepEqual(restoredCustom.readAiExhibition().bracket.seedSnapshot,customState.bracket.seedSnapshot);
const seats=Array.from({length:4},()=>[0,0,0,0]);
const pilots=['a','b','c','d'];
for(let i=0;i<1000;i++){
 const draw=exhibitionGridPilots('local-'+i,'Q-A',pilots);
 assert.deepEqual([...draw].sort(),pilots);
 assert.deepEqual(draw,exhibitionGridPilots('local-'+i,'Q-A',pilots));
 for(let seat=0;seat<4;seat++)seats[pilots.indexOf(draw[seat])][seat]++;
}
assert.ok(seats.flat().every(n=>n>200&&n<300),JSON.stringify(seats));
console.log('PASS frozen actual local ratings survive reload; independent reproducible grid permutations across 1000 events',seats);
