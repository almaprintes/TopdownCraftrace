import {readStory,validStorySave,writeStory} from './storyState.js';

const DB='tdr-campaign-saves', STORE='campaigns';
const warm=new Map();
const rev=s=>Number(s?.storageRevision)||0;
function choose(disk,local){
 if(!validStorySave(disk))return local;
 if(!validStorySave(local)||disk.id!==local.id)return disk;
 for(const n of [disk.eventNumber-local.eventNumber,disk.human.generation-local.human.generation,rev(disk)-rev(local)]){
  if(n)return n>0?disk:local;
 }
 return disk;
}
function open(){
 return new Promise((resolve,reject)=>{
  let request;
  try{request=globalThis.indexedDB.open(DB,1);}catch(e){reject(e);return;}
  let expired=false;
  const fail=(e)=>{expired=true;clearTimeout(timeout);reject(e);};
  const timeout=setTimeout(()=>fail(new Error('campaign-database-timeout')),3500);
  request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains(STORE))request.result.createObjectStore(STORE);};
  request.onblocked=()=>fail(new Error('campaign-database-blocked'));
  request.onerror=()=>fail(request.error);
  request.onsuccess=()=>{clearTimeout(timeout);if(expired)request.result.close();else resolve(request.result);};
 });
}
async function access(scope,change){
 const db=await open();
 return new Promise((resolve,reject)=>{
  let tx, output=null, logicError;
  try{
   if(change){try{tx=db.transaction(STORE,'readwrite',{durability:'strict'});}catch{tx=db.transaction(STORE,'readwrite');}}
   else tx=db.transaction(STORE,'readonly');
  }catch(e){db.close();reject(e);return;}
  const timeout=setTimeout(()=>{try{tx.abort();}catch{}},5000);
  const close=()=>{clearTimeout(timeout);db.close();};
  tx.oncomplete=()=>{close();resolve(output);};
  tx.onabort=()=>{close();reject(logicError||tx.error||new Error('campaign-transaction-aborted'));};
  const store=tx.objectStore(STORE),request=store.get(scope);
  request.onsuccess=()=>{
   try{
    const before=choose(request.result,readStory(scope));
    if(!change){output=before;return;}
    const next=change(before);
    if(!next){output=null;return;}
    if(!validStorySave(next))throw Error('campaign-invalid-state');
    output={...next,storageRevision:rev(before)+1};
    store.put(output,scope);
   }catch(e){
    logicError=e;
    tx.abort();
   }
  };
 });
}

export function currentStory(scope){
 return choose(warm.get(scope),readStory(scope));
}
export async function hydrateStory(scope){
 // In-memory state is kept only for the race scene's synchronous init.
 try{
  const fresh=await access(scope);
  if(fresh)warm.set(scope,choose(fresh,warm.get(scope)));
 }catch{}
 return currentStory(scope);
}
export function sameStoryVersion(a,b){
 return a?.id===b?.id&&a?.eventNumber===b?.eventNumber&&a?.human?.generation===b?.human?.generation&&rev(a)===rev(b);
}
export async function mutateStory(scope,change){
 if(!scope)throw Error('campaign-missing-owner');
 let checked=false, candidate=null, prior=null, saved;
 const project=before=>{
  prior=before;candidate=change(before);checked=true;return candidate;
 };
 try{
  saved=await access(scope,project);
 }catch(databaseError){
  // Fallback only for a storage failure, not a rejected/invalid mutation.
  if(checked&&!candidate)return null;
  const before=currentStory(scope);
  const next=checked&&sameStoryVersion(prior,before)?candidate:change(before);
  if(!next)return null;
  if(!validStorySave(next))throw databaseError;
  saved={...next,storageRevision:rev(before)+1};
  try{
   writeStory(scope,saved);
   if(!sameStoryVersion(readStory(scope),saved))throw Error('campaign-write-not-persisted');
  }catch(localError){
   const failure=new Error('campaign-storage-unavailable');
   failure.storageNames=[databaseError?.name,localError?.name];throw failure;
  }
 }
 if(!saved)return null;
 warm.set(scope,saved);
 // Mirror existing saves only as a forward compatibility copy; IDB succeeded
 // even if the previous localStorage quota is still exhausted.
 try{writeStory(scope,saved);}catch{}
 return saved;
}
