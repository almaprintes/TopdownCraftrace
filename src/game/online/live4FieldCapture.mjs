// Field Test 001 public instrumentation only. The private predictor is NOT a dependency.
import {METERS_PER_PX} from '../cars/speedUnits.js';

export const FIELD_TRACK='karting-tenerife-horario';
export const FIELD_CUTS=Object.freeze([300,600,1200]);
// Only the audited, locally selected worker may run. No fetch, upload, or unverified code.
const WORKER_SHA='56270f9d75d0da435ddce0a1605a80ce768532224f7df797be81f0e838246fd2';
let privateWorker=null;
export async function selectFieldWorker(file){
 privateWorker=null;
 if(!file?.size||file.size>128000||!globalThis.crypto?.subtle)return false;
 const bytes=await file.arrayBuffer();
 const digest=await crypto.subtle.digest('SHA-256',bytes);
 const hash=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
 if(hash!==WORKER_SHA)return false;
 privateWorker=new Blob([bytes],{type:'text/javascript'});return true;
}
const modes=new Set(['stable','mixed','cuts']);
const LIMIT_MS=12*60*1000,MAX_ROWS=138000;
const finite=Number.isFinite, compact=x=>finite(x)?Math.round(x*1000)/1000:null;

export function fieldMode(loc=globalThis.location,native=globalThis.Capacitor?.isNativePlatform?.()){
 if(native||!loc||!(/\/dev\/$/.test(loc.pathname)||['localhost','127.0.0.1'].includes(loc.hostname)))return null;
 const mode=new URLSearchParams(loc.search).get('field001');
 return modes.has(mode)?mode:null;
}
export function fieldRoom(room){
 return room?.track_id===FIELD_TRACK&&room.laps===5&&room.capacity===2&&!room.fill_ai&&
   (room.direction==null||room.direction==='forward');
}
const pose=p=>p?[compact(p.x),compact(p.y),compact(p.angle),compact(p.speed)]:null;

export function createFieldTrace({mode,seat,raceKey,track,physics,build,car,line,renderAngleOffset},now=()=>performance.now()){
 const origin=now(), rows={truth:[],sender:[],arrivals:[],frames:[],clock:[],link:[],markers:[],cuts:[],shadow:[]};
 const lapBegan=new Map();let total=0,ended=false,truncated=false;
 let physicsStep=0,cutUntil=-Infinity;
 const dt=t=>compact(t-origin);
 function add(k,r,t){
  if(ended)return;
  if(total>=MAX_ROWS||t-origin>LIMIT_MS){truncated=true;return;}
  rows[k].push(r);total++;
 }
 const packet=(p,t)=>[dt(t),p.seat,p.seq,p.generation,p.payload.tick,p.payload.lap,
  ...pose(p.payload),JSON.stringify(p).length];
 function clear(){ended=true;for(const list of Object.values(rows))list.length=0;lapBegan.clear();}
 return {
  truth(t,logicalTick,lap,p){add('truth',[dt(t),++physicsStep,logicalTick,lap,...pose(p)],t);},
  sent(p,t){add('sender',packet(p,t),t);},
  received(p,t){add('arrivals',packet(p,t),t);},
  frame(t,frameMs,lap,ready,prepared,drawn,age,visible){
   if(!lapBegan.has(lap))lapBegan.set(lap,{at:t,marked:false});
   const lapStart=lapBegan.get(lap),cut=FIELD_CUTS[lap-1];
   // Plan an independent silence in each receiver's replay input. LIVE receives
   // every packet as before. Preserve the pristine arrival stream for control.
   if(mode==='cuts'&&cut&&!lapStart.marked&&t-lapStart.at>=8000){
    lapStart.marked=true;cutUntil=t+cut;add('cuts',[dt(t),dt(t+cut),cut,lap+1],t);
   }
   add('frames',[dt(t),dt(t-280),compact(frameMs),lap,+ready,pose(prepared),drawn?.map(compact)??null,
    compact(age),+visible],t);
  },
  shadow(t,candidates,cpuMs){add('shadow',[dt(t),candidates?.map(p=>p.map(compact))??null,compact(cpuMs)],now());},
  shadowAccept(t){return !ended&&!truncated&&t>=cutUntil;},
  anchor(a){if(a?.length===3&&a.every(finite)&&a[2]>=0)add('clock',[dt(a[0]),a[1],compact(a[2])],now());},
  link(t,status){add('link',[dt(t),String(status).slice(0,30)],t);},
  marker(t,status){add('markers',[dt(t),status],t);},
  export(key=raceKey){
   if(ended||!key)return null;
   return {format:'craft-race-field-001/1',mode,seat,raceKey:key,track,physics,build,car,renderAngleOffset,
    metresPerPx:METERS_PER_PX,delayMs:280,maxExtrapolateMs:90,worldline:line,truncated,
    columns:{truth:'t,worldStep,logicalTick,lap,x,y,angle,speed',
     sender:'t,seat,seq,epoch,logicalTick,lap,x,y,angle,speed,jsonBytes',
     arrivals:'t,seat,seq,epoch,logicalTick,lap,x,y,angle,speed,jsonBytes',
     frames:'t,targetT,frameMs,lap,linkReady,interpolated,drawn,ageMs,visible',
     shadow:'t,[v08,v09,v09NoMemory] metres and rad,workerSampleCpuMs',
     clock:'tMid,serverEpochMs,uncertaintyMs',cuts:'from,to,requestedMs,lapDisplay'},
    ...rows};
  },
  clear
 };
}

export function attachFieldRecorder(scene,room,seat,mode){
 const world=scene.physics?.world;
 const line=scene.track?.meta?.centerline??scene.centerlinePoints;
 if(!mode||!fieldRoom(room)||!world?.on||!Array.isArray(line)||line.length<3||
    !globalThis.crypto?.subtle||!room.locked_roster?.every(p=>p.kind==='human')||room.locked_roster.length!==2)return null;
 const points=line.slice(0,12000).map(p=>[compact(p.x??p[0]),compact(p.y??p[1])]);
 const trace=createFieldTrace({mode,seat,track:FIELD_TRACK,physics:room.physics_version??1,
  car:scene.carId,build:globalThis.__tdrDevVersion??null,renderAngleOffset:scene._carVisualRotOffset||0,line:points});
 let key=null,dead=false,started=false,worker=null,workerUrl=null,waiting=null,sequence=0,shadowMiss=0,suppressed=0;
 const endsWorker=()=>{
  worker?.terminate();worker=null;waiting=null;
  if(workerUrl)URL.revokeObjectURL(workerUrl);workerUrl=null;
 };
 if(privateWorker)try{
  workerUrl=URL.createObjectURL(privateWorker);
  worker=new Worker(workerUrl);
  worker.onmessage=({data})=>{
   if(dead||!waiting||data?.id!==waiting.id)return;
   const at=waiting.at;waiting=null;
   const poses=data.candidates;
   const clean=Array.isArray(poses)&&poses.length===3&&
    poses.every(p=>Array.isArray(p)&&p.length===3&&p.every(finite));
   trace.shadow(at,clean?poses:null,data.cpuMs);
  };
  worker.onerror=()=>{trace.marker(performance.now(),'shadow-worker-error');endsWorker();};
  worker.postMessage({kind:'init',line:points,metresPerPx:METERS_PER_PX});
  trace.marker(performance.now(),'shadow-worker-on');
 }catch{endsWorker();trace.marker(performance.now(),'shadow-worker-error');}

 void crypto.subtle.digest('SHA-256',new TextEncoder().encode('field001/'+room.id)).then(hash=>{
  if(!dead)key=Array.from(new Uint8Array(hash).slice(0,12),b=>b.toString(16).padStart(2,'0')).join('');
 }).catch(()=>{});
 const step=()=>{
  const rig=scene.carBody,body=rig?.body;
  if(dead||!scene._raceStarted||!body?.position||!body?.prevFrame)return;
  const t=performance.now();
  if(!started){started=true;trace.marker(t,'start');}
  trace.truth(t,scene.simTick||0,scene.lapCount||0,{
   // Arcade copies this displacement to the sprite during postUpdate.
   // Preserve the same pivot as packet.payload (not the collision body's centre).
   x:rig.x+body.position.x-body.prevFrame.x,y:rig.y+body.position.y-body.prevFrame.y,angle:rig.rotation,
   speed:Math.hypot(body.velocity?.x||0,body.velocity?.y||0)});
 };
 const visibility=()=>trace.marker(performance.now(),document.hidden?'hidden':'visible');
 world.on('worldstep',step);document.addEventListener('visibilitychange',visibility);
 trace.anchor(room.clientFieldClock);
 return {...trace,
 received(p,t){
  trace.received(p,t);
  if(!worker)return;
  if(!trace.shadowAccept(t)){suppressed++;return;}
  if(waiting&&t-waiting.at>1000){trace.marker(t,'shadow-worker-timeout');endsWorker();return;}
  const a=p.payload;
  worker.postMessage({kind:'pose',pose:[t,p.generation,a.tick,a.lap,
   a.x*METERS_PER_PX,a.y*METERS_PER_PX,a.angle,a.speed*METERS_PER_PX]});
 },
 frame(t,...args){
  trace.frame(t,...args);
  if(!worker||!started)return;
  if(waiting){shadowMiss++;return;}
  waiting={id:++sequence,at:t};
  worker.postMessage({kind:'sample',id:sequence,t});
 },
 download(){
  const data=trace.export(key);if(!data)return;
  data.shadowMiss=shadowMiss;data.shadowSuppressed=suppressed;
  const blob=new Blob([JSON.stringify(data)],{type:'application/json'});
  const name='field001-'+mode+'-'+key+'-P'+(seat+1)+'.json';
  const file=new File([blob],name,{type:'application/json'});
  const save=()=>{
   const a=document.createElement('a'),url=URL.createObjectURL(blob);
   a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(url),2000);
  };
  if(navigator.canShare?.({files:[file]})){
   try{void navigator.share({files:[file]}).catch(err=>{if(err.name!=='AbortError')save();});}catch{save();}
  }else save();
 },stop(){
  dead=true;endsWorker();world.off('worldstep',step);document.removeEventListener('visibilitychange',visibility);
  trace.clear();
 }};
}
