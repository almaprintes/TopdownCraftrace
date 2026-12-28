// Download only on an explicit player action. Static files are scoped to a
// single DEV SHA, hashed against the published manifest, never API responses.
const BASE=import.meta.env.BASE_URL;
const PIN=/^[a-f0-9]{40}$/;
const CACHE_PREFIX='craftrace-local-v1-';
const quick=new Set(['common','selector','illustrated-classics','track01','karting-tenerife','karting-canarias','rally-adeje-karting-club-tenerife-recalvi-short']);
const rally=g=>g.startsWith('rally-')||g.startsWith('jinamar');
export function selectOfflineFiles(manifest,pack){
 return manifest.files.filter(f=>f[3]==='common'||f[3]==='selector'||f[3]==='illustrated-classics'||(pack==='all'||(pack==='quick'&&quick.has(f[3]))||(pack==='circuits'&&!rally(f[3]))||(pack==='rallies'&&rally(f[3]))||(pack.startsWith('track:')&&f[3]===pack.slice(6))));
}
export function validateOfflineManifest(m,version){
 if(!m||m.schema!==1||!PIN.test(m.release)||m.version!==version||!Array.isArray(m.files)||!m.files.length)throw Error('La versión ha cambiado. Cierra y vuelve a abrir DEV.');
 const seen=new Set();
 for(const f of m.files){
  if(!Array.isArray(f)||f.length!==4||typeof f[0]!=='string'||f[0].includes('..')||f[0].startsWith('/')||/[?#\\]/.test(f[0])||!Number.isSafeInteger(f[1])||f[1]<0||!/^[a-f0-9]{64}$/.test(f[2])||typeof f[3]!=='string'||seen.has(f[0]))throw Error('Lista de descarga no válida.');
  seen.add(f[0]);
 }
 if(!seen.has('index.html')||!seen.has('dev-build.txt'))throw Error('Faltan archivos iniciales.');
 return m;
}
export async function checksumResponse(response,row){
 if(!response.ok||response.redirected)throw Error('No se pudo descargar '+row[0]);
 const b=await response.clone().arrayBuffer();
 if(b.byteLength!==row[1])throw Error('Archivo incompleto: '+row[0]);
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
 if(hash!==row[2])throw Error('La versión cambió durante la descarga. Vuelve a abrir DEV.');
}
function size(n){return n>=1073741824?(n/1073741824).toFixed(2)+' GB':Math.ceil(n/1048576)+' MB';}
function key(p){return new URL(BASE+p,location.origin).href;}
// A new DEV build can reuse unchanged files from a previous verified pack.
 // Never serve entries from an old release directly: copy only SHA-matched bytes.
export async function findReusableOfflineEntries(storage,manifest,rows,urlFor=key){
 const wanted=new Map(rows.map(f=>[f[0],f])), reusable=new Map();
 for(const name of await storage.keys()){
  if(!name.startsWith(CACHE_PREFIX)||name===CACHE_PREFIX+manifest.release)continue;
  try{
   const old=await storage.open(name),response=await old.match(urlFor('offline-manifest.json'));
   if(!response)continue;
   const prior=await response.json();
   if(name!==CACHE_PREFIX+prior.release)continue;
   validateOfflineManifest(prior,prior.version);
   const present=new Set((await old.keys()).map(x=>x.url));
   for(const f of prior.files){
    const row=wanted.get(f[0]);
    if(row&&row[1]===f[1]&&row[2]===f[2]&&present.has(urlFor(f[0])))reusable.set(f[0],old);
   }
  }catch{} // An incomplete or evicted previous pack is not an error.
 }
 return reusable;
}
export async function verifiedOfflineResponse(row,old,fetchFile,urlFor=key){
 if(old){
  try{const response=await old.match(urlFor(row[0]));if(response){await checksumResponse(response,row);return response;}}catch{}
 }
 const response=await fetchFile(urlFor(row[0]),{cache:'no-store'});
 await checksumResponse(response,row);
 return response;
}
function controllerRelease(){
 return new Promise((resolve,reject)=>{
  const w=navigator.serviceWorker?.controller;if(!w){reject(Error('Cierra y vuelve a abrir DEV una vez para activar el modo sin conexión.'));return;}
  const ch=new MessageChannel(),timer=setTimeout(()=>{ch.port1.close();reject(Error('Cierra y vuelve a abrir DEV para actualizar el cargador.'));},3000);
  ch.port1.onmessage=e=>{clearTimeout(timer);ch.port1.close();resolve(e.data?.release);};w.postMessage({type:'tdr-offline-version'},[ch.port2]);
 });
}
export function supportsDevOffline(){
 return typeof location!=='undefined'&&location.pathname.startsWith('/TopdownCraftrace/dev/')&&'serviceWorker'in navigator&&'caches'in window&&!!globalThis.crypto?.subtle;
}
let running=null;
export function mountDevOfflineDownload(body,language='es'){
 if(!supportsDevOffline())return;
 const en=language==='en',section=document.createElement('section');section.className='s2card wide';section.dataset.offlineDownload='1';
 const title=document.createElement('div');title.className='s2label';title.textContent=en?'PLAY OFFLINE':'JUGAR SIN CONEXIÓN';
 const desc=document.createElement('div');desc.className='s2desc';desc.textContent=en?'Download the local modes and selected tracks before disconnecting. Wi‑Fi recommended.':'Descarga los recursos necesarios antes de activar el modo avión. Recomendado por Wi-Fi.';
 const row=document.createElement('div');row.className='s2row';
 const sel=document.createElement('select');sel.style.cssText='max-width:100%;min-height:36px;background:#101828;color:#e8f4ff;border:1px solid #536a7b;border-radius:10px;padding:6px 10px;font:700 12px system-ui;';
 const btn=document.createElement('button');btn.className='s2cta';btn.type='button';btn.textContent=en?'Prepare download':'Preparar descarga';btn.disabled=true;
 const status=document.createElement('p');status.className='s2desc';status.setAttribute('role','status');status.textContent=en?'Checking available files…':'Comprobando archivos de esta versión…';
 const progress=document.createElement('progress');progress.hidden=true;progress.style.cssText='width:100%;accent-color:#58e8ff;margin-top:8px';
 row.append(sel,btn);section.append(title,desc,row,status,progress);body.querySelector('.s2grid')?.prepend(section);
 const version=document.querySelector('meta[name="tdr-dev-version"]')?.content;
 function show(text){if(section.isConnected)status.textContent=text;}
 function add(v,label){const o=document.createElement('option');o.value=v;o.textContent=label;sel.append(o);}
 let manifest=null;
 const options=[['quick',en?'Quick test · Tenerife, Canarias, Recalvi':'Prueba rápida · Tenerife, Canarias, Recalvi'],['circuits',en?'All circuits':'Todos los circuitos'],['rallies',en?'All rallies':'Todos los rallies'],['all',en?'All local game':'Todo el juego local']];
 async function readManifest(){
  try{
   if(running){show(en?'Download in progress; wait before leaving the game.':'Descarga en curso. Espera sin cerrar el juego.');btn.disabled=true;running.finally(()=>{if(section.isConnected)readManifest()}).catch(()=>{});return;}
   const response=await fetch(key('offline-manifest.json'),{cache:'no-store'});
   if(!response.ok)throw Error('Conéctate a internet y vuelve a abrir DEV.');
   manifest=validateOfflineManifest(await response.json(),version);
   sel.replaceChildren();for(const [v,label]of options)add(v,label);
   const names=[...new Set(manifest.files.map(f=>f[3]))].filter(g=>!['common','selector','illustrated-classics'].includes(g)).sort();
   for(const g of names)add('track:'+g,g.replaceAll('-',' '));
   btn.disabled=false;await describe();
  }catch(e){show(e.message);btn.disabled=true;}
 }
 async function describe(){
  if(!manifest)return;
  const files=selectOfflineFiles(manifest,sel.value),cache=await caches.open(CACHE_PREFIX+manifest.release);
  const existing=new Set((await cache.keys()).map(x=>x.url));
  const pending=files.filter(f=>!existing.has(key(f[0])));
  const reusable=await findReusableOfflineEntries(caches,manifest,pending);
  const bytes=pending.filter(f=>!reusable.has(f[0])).reduce((n,f)=>n+f[1],0);
  btn.textContent=pending.length?(reusable.size?(en?'Update · '+size(bytes):'Actualizar · '+size(bytes)):(en?'Download '+size(bytes):'Descargar '+size(bytes))):(en?'Verify download':'Verificar descarga');
  show(pending.length?(en?'Keep the game open until ready.':'Mantén el juego abierto hasta que aparezca «Listo sin conexión».'):(en?'Files already downloaded; verify before leaving.':'Archivos descargados. Verifica antes de desconectar.'));
 }
 sel.onchange=()=>describe().catch(e=>show(e.message));
 btn.onclick=async()=>{
  if(running||!manifest)return;
  btn.disabled=true;sel.disabled=true;progress.hidden=false;
  const work=(async()=>{
   if(!navigator.onLine)throw Error('Activa internet para preparar la descarga.');
   if(await controllerRelease()!==manifest.release)throw Error('Cierra y vuelve a abrir DEV una vez para activar esta versión.');
   const cache=await caches.open(CACHE_PREFIX+manifest.release);
   const files=selectOfflineFiles(manifest,sel.value),existing=new Set((await cache.keys()).map(x=>x.url));
   const reusable=await findReusableOfflineEntries(caches,manifest,files.filter(f=>!existing.has(key(f[0]))));
   // Existing entries were written only after verifying their SHA in this release.
   let completed=0,bytes=0;const total=files.reduce((n,f)=>n+f[1],0);progress.max=total||1;progress.value=0;
   let cursor=0,error=null;
   const worker=async()=>{while(!error&&cursor<files.length){
    const f=files[cursor++];try{
     if(!existing.has(key(f[0]))){const res=await verifiedOfflineResponse(f,reusable.get(f[0]),fetch);await cache.put(key(f[0]),res);}
     completed++;bytes+=f[1];progress.value=bytes;
     show((en?'Downloading ':'Descargando ')+completed+' / '+files.length+' · '+Math.floor(bytes/Math.max(1,total)*100)+'%');
    }catch(e){error=e;}
   }};
   await Promise.all(Array.from({length:4},worker));if(error)throw error;
   if(await controllerRelease()!==manifest.release)throw Error('La versión cambió. Vuelve a abrir DEV y verifica otra vez.');
   // Also verify the actual entries still exist; Safari can evict storage.
   const saved=new Set((await cache.keys()).map(x=>x.url));if(files.some(f=>!saved.has(key(f[0]))))throw Error('No hay espacio suficiente para conservar todo el paquete.');
   const res=await fetch(key('offline-manifest.json'),{cache:'no-store'}),latest=validateOfflineManifest(await res.clone().json(),version);
   if(latest.release!==manifest.release)throw Error('La versión cambió durante la descarga. Vuelve a abrir DEV.');
   await cache.put(key('offline-manifest.json'),res);
   // Remove only other release packs after a successful download. Never touch personal data.
   try{for(const k of await caches.keys())if(k.startsWith(CACHE_PREFIX)&&k!==CACHE_PREFIX+manifest.release)await caches.delete(k);}catch{}
   show(en?'Ready offline. Local progress stays on this device.':'✓ Listo sin conexión. Ya puedes activar el modo avión y jugar en las pistas descargadas.');
   btn.textContent=en?'Verify download':'Verificar descarga';
  })();running=work;
  try{await work;}catch(e){show((e?.name==='QuotaExceededError'?'No hay espacio suficiente. Prueba un paquete más pequeño.':e?.message||String(e)));btn.textContent=en?'Retry':'Reintentar';}
  finally{running=null;btn.disabled=false;sel.disabled=false;}
 };
 readManifest();
}
