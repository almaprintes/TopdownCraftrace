// Field Test 001 diagnostics and bounded visual adapter. No private predictor is bundled.
import {METERS_PER_PX} from '../cars/speedUnits.js';
import {pickGate} from '../telemetry/field002Geometry.mjs';

export const FIELD_TRACK='karting-tenerife-horario';
export const FIELD_CUTS=Object.freeze([300,600,1200]);
// Only the audited, locally selected worker may run. No fetch, upload, or unverified code.
const WORKERS=new Map([
 ['56270f9d75d0da435ddce0a1605a80ce768532224f7df797be81f0e838246fd2','v0.9'],
 ['19e328efd8a8637702401d6433889436f03ea2470bf0a76f3b2e536c3ba75756','v0.23']
]);
let privateWorker=null,selection=0;
export const fieldWorkerVersion=()=>privateWorker?.version??null;
export async function selectFieldWorker(file){
 const request=++selection;privateWorker=null;
 if(!file?.size||file.size>128000||!globalThis.crypto?.subtle)return false;
 const bytes=await file.arrayBuffer();
 const digest=await crypto.subtle.digest('SHA-256',bytes);
 const hash=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
 const version=WORKERS.get(hash);
 if(!version||request!==selection)return false;
 privateWorker={blob:new Blob([bytes],{type:'text/javascript'}),version};return true;
}
export const FIELD_VISUAL='visual';
const modes=new Set(['stable','mixed','cuts',FIELD_VISUAL]);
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
// The already-audited worker returns three candidates at the same delayed
// target as CraftRace. Candidate 1 is v0.9. Only allow a small visual
// correction during gaps. These deltas have no path to simulation or results.
const VISUAL_GAP_START=280,VISUAL_GAP_END=1000,VISUAL_MAX_AGE=80;
const visualGap=ms=>finite(ms)&&ms>VISUAL_GAP_START&&ms<=VISUAL_GAP_END;
const wrapAngle=a=>Math.atan2(Math.sin(a),Math.cos(a));
export function fieldVisualCorrection(base,candidate,at){
 if(!base||!Array.isArray(candidate)||candidate.length!==3||
    ![base.x,base.y,base.angle,base.speed,at,...candidate].every(finite)||
    base.speed*METERS_PER_PX<.5)return null;
 const x=candidate[0]-base.x*METERS_PER_PX,y=candidate[1]-base.y*METERS_PER_PX;
 const angle=wrapAngle(candidate[2]-base.angle);
 const d=Math.hypot(x,y);
 if(d>5||Math.abs(angle)>Math.PI/4)return null;
 const limit=d>2?2/d:1;
 return {at,x:x*limit/METERS_PER_PX,y:y*limit/METERS_PER_PX,
  angle:Math.max(-Math.PI/9,Math.min(Math.PI/9,angle))};
}
export function fieldVisualPose(base,c,t,age){
 if(!base||!c||!finite(t)||t<c.at||t-c.at>VISUAL_MAX_AGE||!visualGap(age))return base;
 // Fade into extrapolation and back out before the longest unvalidated gaps.
 const mix=Math.min(1,(age-VISUAL_GAP_START)/110,(VISUAL_GAP_END-age)/180);
 if(mix<=0||(!c.x&&!c.y&&!c.angle))return base;
 return {...base,x:base.x+c.x*mix,y:base.y+c.y*mix,angle:base.angle+c.angle*mix};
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
 let key=null,dead=false,started=false,worker=null,workerUrl=null,waiting=null,sequence=0,shadowMiss=0,suppressed=0,receivedCount=0,correction=null,visualFrames=0,memoryVisualFrames=0,beta=false;
 const workerVersion=fieldWorkerVersion();
 const wantsVisual=mode===FIELD_VISUAL;
 const endsWorker=()=>{
  worker?.terminate();worker=null;waiting=null;correction=null;
  if(workerUrl)URL.revokeObjectURL(workerUrl);workerUrl=null;
 };
 if(privateWorker)try{
  workerUrl=URL.createObjectURL(privateWorker.blob);
  worker=new Worker(workerUrl);
  worker.onmessage=({data})=>{
   if(dead||!waiting||data?.id!==waiting.id)return;
   const sample=waiting,at=sample.at;waiting=null;
   const poses=data.candidates;
   const clean=Array.isArray(poses)&&poses.length===3&&
    poses.every(p=>Array.isArray(p)&&p.length===3&&p.every(finite));
   trace.shadow(at,clean?poses:null,data.cpuMs);
   if(wantsVisual){
    const workerMs=performance.now()-at;
    // Ignore out-of-order work from a previous packet or a suspended tab.
    correction=clean&&sample.rx===receivedCount&&data.t===at&&workerMs>=0&&workerMs<=VISUAL_MAX_AGE
     ?fieldVisualCorrection(sample.baseline,poses[1],at):null;
    if(correction)correction.memory=workerVersion==='v0.23'&&data.model===workerVersion&&data.memory===true;
   }
  };
  worker.onerror=()=>{trace.marker(performance.now(),'shadow-worker-error');endsWorker();};
  const checkpoints=workerVersion==='v0.23'?Object.values(scene.checkpoints??{}).map(pickGate)
   .filter(g=>g?.a.every(finite)&&g?.b.every(finite)&&g?.normal?.every(finite)):undefined;
  worker.postMessage({kind:'init',line:points,metresPerPx:METERS_PER_PX,checkpoints});
  beta=wantsVisual;
  trace.marker(performance.now(),beta?'visual-worker-on':'shadow-worker-on');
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
 const visibility=()=>{
  if(wantsVisual){correction=null;receivedCount++;}
  trace.marker(performance.now(),document.hidden?'hidden':'visible');
 };
 world.on('worldstep',step);document.addEventListener('visibilitychange',visibility);
 trace.anchor(room.clientFieldClock);
 return {...trace,
 get visualBeta(){return beta;},
 get workerVersion(){return workerVersion;},
 get visualStatus(){return !beta?'control':worker?'beta':'fallback';},
 get visualFrames(){return visualFrames;},
 get memoryVisualFrames(){return memoryVisualFrames;},
 renderPose(t,baseline,age){
  if(!worker||!beta||document.hidden)return baseline;
  const displayed=fieldVisualPose(baseline,correction,t,age);
  if(displayed!==baseline){visualFrames++;if(correction?.memory)memoryVisualFrames++;}
  return displayed;
 },
 received(p,t){
  if(wantsVisual){receivedCount++;correction=null;}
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
  if(waiting){
   shadowMiss++;
   if(wantsVisual&&t-waiting.at>1000){trace.marker(t,'visual-worker-timeout');endsWorker();}
   return;
  }
  waiting={id:++sequence,at:t,rx:receivedCount,baseline:wantsVisual&&visualGap(args[5])?args[3]:null};
  worker.postMessage({kind:'sample',id:sequence,t});
 },
 download(){
  const data=trace.export(key);if(!data)return;
  if(workerVersion==='v0.23'){
   data.columns.shadow='t,[velocity,mem_v023,velocity] metres and rad,workerSampleCpuMs';
   data.predictorVersion=workerVersion;
  }
  if(wantsVisual){data.visualPreview={worker:beta?workerVersion:null,framesUsed:visualFrames,memoryFrames:memoryVisualFrames};}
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
