import {createRallyCompetition,rallyCompetitionKey} from './rallyCompetition.mjs';

const DB='tdr-rally-competition-saves', STORE='rallies';
function open(indexedDB){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open(DB,1);
    let expired=false;
    const fail=()=>{expired=true;clearTimeout(timer);reject(req.error);};
    const timer=setTimeout(()=>{expired=true;reject(new Error('rally-db-timeout'));},3500);
    req.onupgradeneeded=()=>req.result.createObjectStore(STORE);
    req.onblocked=()=>{expired=true;clearTimeout(timer);reject(new Error('rally-db-blocked'));};
    req.onerror=fail;
    req.onsuccess=()=>{clearTimeout(timer);if(expired)req.result.close();else resolve(req.result);};
  });
}
const unavailable=error=>Object.assign(new Error(
  'No se pudo acceder al guardado del rally. Los resultados anteriores no se han borrado.',
  {cause:error}),{code:'storage_unavailable'});
const writeFailed=error=>Object.assign(new Error(
  'No se pudo guardar el rally. Puedes reintentar sin borrar la partida anterior.',
  {cause:error}),{code:'save_failed'});

// Read the old entry only until the first committed write. The original key is
// kept intact; a blocked/aborted database must not fork a later save back to it.
export async function withRallyCompetition(options,rallyId,write,change,environment={}){
  const key=rallyCompetitionKey(options.ownerId,rallyId,options);
  let db;
  try{db=await open(environment.indexedDB??globalThis.indexedDB);}
  catch(error){throw unavailable(error);}
  return new Promise((resolve,reject)=>{
    let tx;
    try{tx=db.transaction(STORE,write?'readwrite':'readonly');}
    catch(error){db.close();reject(unavailable(error));return;}
    let result, failure;
    const timer=setTimeout(()=>{try{tx.abort();}catch{}},5000);
    const close=()=>{clearTimeout(timer);db.close();};
    tx.oncomplete=()=>{close();resolve(result);};
    tx.onabort=()=>{close();reject(failure||(write?writeFailed(tx.error):unavailable(tx.error)));};
    const store=tx.objectStore(STORE),req=store.get(key);
    req.onsuccess=()=>{
      try{
        let value=req.result===undefined?(environment.legacy??globalThis.localStorage).getItem(key):req.result;
        let dirty=false;
        const storage={
          getItem:k=>{if(k!==key)throw Error('wrong rally key');return value;},
          setItem:(k,v)=>{if(k!==key||!write)throw Error('invalid rally write');value=v;dirty=true;}
        };
        result=change(createRallyCompetition({...options,storage}));
        if(dirty)store.put(value,key);
      }catch(error){failure=typeof error?.code==='string'?error:write?writeFailed(error):unavailable(error);tx.abort();}
    };
  });
}
