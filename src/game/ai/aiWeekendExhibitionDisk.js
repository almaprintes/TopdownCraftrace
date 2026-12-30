// Device-only persistence for the tiny spectator bracket. No cloud writes,
// no eviction of existing history or offline resources.
const DB='tdr2-ai-weekend-exhibition',STORE='exhibitions',KEY='active';
function openDisk(indexedDB){
 return new Promise((resolve,reject)=>{
  let request,settled=false;
  const fail=error=>{if(settled)return;settled=true;clearTimeout(timer);reject(error);};
  const timer=setTimeout(()=>fail(Error('Exhibition disk unavailable')),3500);
  try{request=indexedDB.open(DB,1);}catch(error){fail(error);return;}
  request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains(STORE))db.createObjectStore(STORE);};
  request.onblocked=()=>fail(Error('Exhibition disk blocked'));
  request.onerror=()=>fail(request.error||Error('Exhibition disk error'));
  request.onsuccess=()=>{const db=request.result;if(settled){db.close();return;}
   settled=true;clearTimeout(timer);db.onversionchange=()=>db.close();resolve(db);};
 });
}
export async function readExhibitionDisk(indexedDB,key=KEY){
 const db=await openDisk(indexedDB);
 try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction(STORE,'readonly'),request=tx.objectStore(STORE).get(key);
  const timer=setTimeout(()=>{try{tx.abort();}catch{}},5000);
  tx.oncomplete=()=>{clearTimeout(timer);resolve(request.result??null);};
  tx.onabort=()=>{clearTimeout(timer);reject(tx.error||Error('Exhibition read failed'));};
 });}finally{db.close();}
}
export async function writeExhibitionDisk(indexedDB,state,choose,key=KEY){
 const db=await openDisk(indexedDB);
 try{return await new Promise((resolve,reject)=>{
  let tx;try{tx=db.transaction(STORE,'readwrite',{durability:'strict'});}catch{tx=db.transaction(STORE,'readwrite');}
  const store=tx.objectStore(STORE),request=store.get(key);
  const timer=setTimeout(()=>{try{tx.abort();}catch{}},5000);
  let selected=null,failure=null;
  request.onsuccess=()=>{try{selected=choose(request.result,state);store.put(selected,key);}catch(error){failure=error;tx.abort();}};
  tx.oncomplete=()=>{clearTimeout(timer);resolve(selected);};
  tx.onabort=()=>{clearTimeout(timer);reject(failure||tx.error||Error('Exhibition save failed'));};
 });}finally{db.close();}
}
