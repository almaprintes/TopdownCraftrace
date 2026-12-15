const NAME='tdr-predisync-field002-v1';
function open(){
 return new Promise((ok,fail)=>{
  const req=indexedDB.open(NAME,1);
  req.onupgradeneeded=()=>{
   req.result.createObjectStore('sessions',{keyPath:'id'});
   req.result.createObjectStore('chunks',{keyPath:['id','index']});
  };
  req.onerror=()=>fail(req.error);
  req.onblocked=()=>fail(Error('field002 database blocked'));
  req.onsuccess=()=>ok(req.result);
 });
}
async function run(names,mode,apply){
 const db=await open();
 try{return await new Promise((ok,fail)=>{
   const tx=db.transaction(names,mode);
   let result;
   tx.oncomplete=()=>ok(result);
   tx.onabort=()=>fail(tx.error??Error('field002 write aborted'));
   try{apply(tx,r=>{result=r;});}catch(error){tx.abort();fail(error);}
  });}finally{db.close();}
}
export const saveFieldSession=header=>run(['sessions'],'readwrite',tx=>tx.objectStore('sessions').put(header));
export function appendFieldChunk(header,index,rows){
 const payload=rows.map(row=>JSON.stringify(row)).join('\n')+'\n';
 // Geometry can be large on a rally. Write it once at start and once when
 // finalizing, not on the physics hot path every few seconds.
 return run(['chunks'],'readwrite',tx=>tx.objectStore('chunks').put({
  id:header.id,index,samples:header.samples,events:header.events,
  payload:new Blob([payload],{type:'application/x-ndjson'})
 }));
}
const request=(req,done)=>{req.onsuccess=()=>done(req.result);};
export const listFieldSessions=()=>run(['sessions'],'readonly',(tx,done)=>request(tx.objectStore('sessions').getAll(),done));
const range=id=>IDBKeyRange.bound([id,0],[id,Number.MAX_SAFE_INTEGER]);
export async function exportFieldSession(id,tail=[],fallback=null){
 return run(['sessions','chunks'],'readonly',(tx,done)=>{
  const head=tx.objectStore('sessions').get(id),data=[];let last=null;
  const chunks=tx.objectStore('chunks').openCursor(range(id));
  chunks.onsuccess=()=>{
   const cur=chunks.result;
   if(cur){last=cur.value;data.push(last.payload);cur.continue();return;}
   const stored=head.result;
   const header=fallback??(stored&&!stored.endedReason&&last?.samples!=null?
     {...stored,samples:last.samples,events:last.events,recoveredThroughLastChunk:true}:stored);
   if(!header){done(null);return;}
   if(tail.length)data.push(tail.map(row=>JSON.stringify(row)).join('\n')+'\n');
   done({header,blob:new Blob([JSON.stringify({type:'header',...header})+'\n',...data],{type:'application/x-ndjson'})});
  };
 });
}
export const removeFieldSession=id=>run(['sessions','chunks'],'readwrite',tx=>{
 tx.objectStore('sessions').delete(id);tx.objectStore('chunks').delete(range(id));
});
