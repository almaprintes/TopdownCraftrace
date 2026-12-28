// Device-local, transactional career journal. Keep the legacy localStorage
// ledger intact; it is the migration source, not a required concurrent write.
const DB='tdr-ai-career-saves', STORE='careers';
function open(indexedDB){
 return new Promise((resolve,reject)=>{
  let request,expired=false;
  try{request=indexedDB.open(DB,1);}catch(e){reject(e);return;}
  const fail=e=>{expired=true;clearTimeout(timer);reject(e||Error('career-db-unavailable'));};
  const timer=setTimeout(()=>fail(Error('career-db-timeout')),3500);
  request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains(STORE))request.result.createObjectStore(STORE);};
  request.onblocked=()=>fail(Error('career-db-blocked'));
  request.onerror=()=>fail(request.error);
  request.onsuccess=()=>{clearTimeout(timer);if(expired)request.result.close();else resolve(request.result);};
 });
}
export async function useAiCareerDisk(scope,legacy,change,indexedDB=globalThis.indexedDB){
 const db=await open(indexedDB);
 return new Promise((resolve,reject)=>{
  let tx,output,error;
  try{
   if(change){try{tx=db.transaction(STORE,'readwrite',{durability:'strict'});}catch{tx=db.transaction(STORE,'readwrite');}}
   else tx=db.transaction(STORE,'readonly');
  }catch(e){db.close();reject(e);return;}
  const timer=setTimeout(()=>{try{tx.abort();}catch{}},5000);
  const close=()=>{clearTimeout(timer);db.close();};
  tx.oncomplete=()=>{close();resolve(output);};
  tx.onabort=()=>{close();reject(error||tx.error||Error('career-db-aborted'));};
  const store=tx.objectStore(STORE),request=store.get(scope);
  request.onsuccess=()=>{
   try{
    // After migration, the authoritative append order is the database order.
    // Do not append a stale legacy mirror or recalculate earlier ELO.
    const before=request.result===undefined?legacy:request.result;
    if(!Array.isArray(before))throw Error('career-db-invalid');
    output=change?change(before):before;
    if(change)store.put(output,scope);
   }catch(e){error=e;tx.abort();}
  };
 });
}
