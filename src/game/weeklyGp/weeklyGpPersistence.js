import {buildWeeklyGpEntry,readWeeklyGp,validWeeklyGpLedger,writeWeeklyGp} from './weeklyGpState.js';

const DB='tdr-weekly-gp-saves', STORE='ledgers', warm=new Map(), pending=new Map();
const pendingKey=scope=>'tdr2:weeklyGp-pending:v1:'+scope;
function merge(a,b){
 return Object.fromEntries([...new Set([...Object.keys(a),...Object.keys(b)])].map(id=>
  [id,a[id]?.race||!b[id]||a[id]&&!b[id]?.race?a[id]:b[id]]));
}
function open(){
 return new Promise((resolve,reject)=>{
  const request=globalThis.indexedDB.open(DB,1);
  let expired=false;
  const fail=()=>{expired=true;clearTimeout(timer);reject(request.error||new Error('gp-database-unavailable'));};
  const timer=setTimeout(()=>{expired=true;reject(new Error('gp-database-timeout'));},3500);
  request.onupgradeneeded=()=>request.result.createObjectStore(STORE);
  request.onblocked=()=>{expired=true;clearTimeout(timer);reject(new Error('gp-database-blocked'));};
  request.onerror=fail;
  request.onsuccess=()=>{clearTimeout(timer);if(expired)request.result.close();else resolve(request.result);};
 });
}
async function access(scope,change){
 const db=await open();
 return new Promise((resolve,reject)=>{
  let tx;
  try{tx=db.transaction(STORE,change?'readwrite':'readonly');}catch(e){db.close();reject(e);return;}
  let result,error;
  const timer=setTimeout(()=>{try{tx.abort();}catch{}},5000);
  const close=()=>{clearTimeout(timer);db.close();};
  tx.oncomplete=()=>{close();resolve(result);};
  tx.onabort=()=>{close();reject(error||tx.error||new Error('gp-save-aborted'));};
  const store=tx.objectStore(STORE),req=store.get(scope);
  req.onsuccess=()=>{
   try{
    const ledger=merge(validWeeklyGpLedger(req.result),readWeeklyGp(scope));
    result=change?change(ledger):ledger;
    if(change&&result)store.put(result,scope);
   }catch(e){error=e;tx.abort();}
  };
 });
}
export function currentWeeklyGp(scope){
 return merge(warm.get(scope)??{},readWeeklyGp(scope));
}
export async function hydrateWeeklyGp(scope){
 try{warm.set(scope,await access(scope));}catch{}
 return currentWeeklyGp(scope);
}
export function pendingWeeklyGp(scope){
 let receipt=pending.get(scope);
 try{receipt??=JSON.parse(sessionStorage.getItem(pendingKey(scope))||'null');}catch{}
 return receipt?.scope===scope&&receiptEntry(receipt,currentWeeklyGp(scope))?receipt:null;
}
export function stageWeeklyGp(receipt){
 if(!receiptEntry(receipt,currentWeeklyGp(receipt.scope)))return;
 pending.set(receipt.scope,receipt);
 try{sessionStorage.setItem(pendingKey(receipt.scope),JSON.stringify(receipt));}catch{}
}
const receiptEntry=(receipt,ledger)=>{
 if(!receipt?.week||!['qualifying','race'].includes(receipt.phase))return null;
 const prior=ledger[receipt.week.id];
 if(prior?.week.trackKey===receipt.week.trackKey&&(receipt.phase==='qualifying'||prior.race)){
  // Idempotent only for the same validated result, never overwrite a scored session.
  const baseline=receipt.phase==='qualifying'?{}:{[receipt.week.id]:{...prior,race:undefined}};
  const next=buildWeeklyGpEntry(receipt,baseline);
  const field=receipt.phase==='qualifying'?'qualifying':'race';
  return next&&JSON.stringify(next[field])===JSON.stringify(prior[field])?prior:null;
 }
 return buildWeeklyGpEntry(receipt,ledger);
};
export async function persistWeeklyGp(scope,receipt,owner=()=>true){
 if(!scope||receipt?.scope!==scope||!owner())return null;
 const change=ledger=>{
  if(!owner())return null;
  const next=receiptEntry(receipt,ledger);
  return next?{...ledger,[receipt.week.id]:next}:null;
 };
 let saved;
 try{saved=await access(scope,change);}
 catch{
  saved=change(currentWeeklyGp(scope));
  if(!saved)return null;
  writeWeeklyGp(scope,saved);
  if(JSON.stringify(readWeeklyGp(scope)[receipt.week.id])!==JSON.stringify(saved[receipt.week.id]))
   throw new Error('gp-save-not-confirmed');
 }
 if(!saved)return null;
 warm.set(scope,saved);
 try{writeWeeklyGp(scope,saved);}catch{}
 if(JSON.stringify(pendingWeeklyGp(scope))===JSON.stringify(receipt)){
  pending.delete(scope);
  try{sessionStorage.removeItem(pendingKey(scope));}catch{}
 }
 return saved[receipt.week.id];
}
