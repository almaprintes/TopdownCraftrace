/* DEV Pages only. Online always uses the network; only a verified, explicit
   offline download can fall back to a revision-scoped static resource. */
const RELEASE='__TDR_OFFLINE_RELEASE__';
const CACHE='craftrace-local-v1-'+RELEASE;
const SCOPE=new URL(self.registration.scope);
const active=/^[a-f0-9]{40}$/.test(RELEASE)&&SCOPE.pathname.endsWith('/TopdownCraftrace/dev/');
function offlineKey(req){
  if(!active||req.method!=='GET')return null;
  const u=new URL(req.url);
  if(u.origin!==SCOPE.origin||!u.pathname.startsWith(SCOPE.pathname))return null;
  const p=u.pathname.slice(SCOPE.pathname.length);
  if(!p||p==='index.html')return new URL('index.html',SCOPE).href;
  if(!/^(?:assets\/|tracks\/|fonts\/|icons\/|community\/car-overrides\.json$|manifest\.webmanifest$|dev-build\.txt$|offline-manifest\.json$)/.test(p))return null;
  return new URL(p,SCOPE).href;
}
// Audio/video elements may request a single byte range. Store only the full
// verified file; reconstruct the requested range on an offline read.
async function offlineResponse(req,saved){
  const range=req.headers.get('Range');
  if(!range)return saved;
  const match=/^bytes=(\d*)-(\d*)$/.exec(range);
  const bytes=await saved.blob(),length=bytes.size;
  if(!match||(!match[1]&&!match[2])||length===0)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+length}});
  let start=match[1]?Number(match[1]):Math.max(0,length-Number(match[2])),end=match[1]?(match[2]?Math.min(length-1,Number(match[2])):length-1):length-1;
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=length||end<start)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+length}});
  const headers=new Headers({'Content-Range':'bytes '+start+'-'+end+'/'+length,'Accept-Ranges':'bytes','Content-Length':String(end-start+1),'Content-Type':saved.headers.get('Content-Type')||'application/octet-stream'});
  return new Response(bytes.slice(start,end+1),{status:206,headers});
}
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  // Retire only old DEV caches, never another app, account or the new pack.
  try{const keys=await caches.keys();await Promise.all(keys.filter(k=>/(^|[/:._-])dev([/:._-]|$)|tdr2-dev/i.test(k)).map(k=>caches.delete(k)));}catch{}
  try{await self.clients.claim();}catch{}
})()));
self.addEventListener('message',event=>{
  if(event.data?.type==='tdr-offline-version')event.ports?.[0]?.postMessage({release:active?RELEASE:null});
});
self.addEventListener('fetch',event=>{
  const req=event.request,u=new URL(req.url);
  if(req.method!=='GET'||u.origin!==SCOPE.origin)return;
  const key=offlineKey(req);
  if(!key){event.respondWith(fetch(req,{cache:'no-store'}));return;}
  event.respondWith((async()=>{
    try{return await fetch(req,{cache:'no-store'});}
    catch(err){const cache=await caches.open(CACHE),saved=await cache.match(key);if(saved)return offlineResponse(req,saved);throw err;}
  })());
});
