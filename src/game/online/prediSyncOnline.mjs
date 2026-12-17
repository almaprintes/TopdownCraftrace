import {METERS_PER_PX} from '../cars/speedUnits.js';
import {pickGate} from '../telemetry/field002Geometry.mjs';
import {fieldVisualCorrection,fieldVisualPose} from './live4FieldCapture.mjs';

export const prediSyncDevEnabled=(loc=globalThis.location,native=globalThis.Capacitor?.isNativePlatform?.())=>
 !native&&!!loc&&(/\/dev\/$/.test(loc.pathname)||['localhost','127.0.0.1'].includes(loc.hostname))&&
 new URLSearchParams(loc.search??'').get('predisync')!=='off';

const makeWorker=()=>new Worker(new URL('./prediSyncV023.worker.js',import.meta.url),{type:'module',name:'predisync-v023'});

// Geometry and validated positions are read-only; the sole output is a
// cosmetic pose. A slow, unsupported or failed worker never blocks a race.
export function makePrediSyncOnline(scene,roster,localSeat,
 {createWorker=makeWorker,now=()=>performance.now(),doc=globalThis.document}={}){
 const remotes=new Map();
 let dead=false,applied=0;
 const stopState=s=>{
  if(s.worker){s.worker.terminate();s.worker=null;}
  s.pending=null;s.correction=null;
 };
 const clear=()=>{for(const s of remotes.values()){s.revision++;s.correction=null;}};
 const checkpoints=Object.values(scene.checkpoints??{}).map(pickGate)
  .filter(g=>g?.a.every(Number.isFinite)&&g?.b.every(Number.isFinite)&&g?.normal?.every(Number.isFinite));
 for(const item of roster){
  if(item.seat===localSeat||item.kind!=='human')continue;
  const state={worker:null,pending:null,correction:null,revision:0,seq:0,lastSample:0};
  try{
   state.worker=createWorker();
   state.worker.onmessage=({data})=>{
    const p=state.pending;
    if(dead||!p||data?.id!==p.id)return;
    state.pending=null;
    const age=now()-p.at;
    if(p.revision!==state.revision||data.t!==p.at||age<0||age>80||doc?.hidden)return;
    state.correction=data.model==='v0.23'?fieldVisualCorrection(p.base,data.candidates?.[1],p.at):null;
   };
   state.worker.onerror=()=>stopState(state);
   state.worker.onmessageerror=()=>stopState(state);
   state.worker.postMessage({kind:'init',checkpoints,metresPerPx:METERS_PER_PX});
   remotes.set(item.seat,state);
  }catch{stopState(state);}
 }
 doc?.addEventListener?.('visibilitychange',clear);
 return {
  received(packet,t){
   if(dead)return;
   const state=remotes.get(packet.seat);
   if(!state?.worker)return;
   state.revision++;state.correction=null;
   const p=packet.payload;
   try{state.worker.postMessage({kind:'pose',pose:[t,packet.generation,p.tick,p.lap,
    p.x*METERS_PER_PX,p.y*METERS_PER_PX,p.angle,p.speed*METERS_PER_PX]});}
   catch{stopState(state);}
  },
  render(item,t){
   const base=item.pose,state=remotes.get(item.seat);
   if(dead||!state?.worker||!base||doc?.hidden||item.disconnected)return base;
   const age=item.ageMs;
   if(state.pending&&t-state.pending.at>250)stopState(state);
   if(!state.worker||!Number.isFinite(age)||age<=280||age>=1000)return base;
   if(!state.pending&&t-state.lastSample>=42){
    const sample={id:++state.seq,at:t,revision:state.revision,base};
    state.pending=sample;state.lastSample=t;
    try{state.worker.postMessage({kind:'sample',id:sample.id,t});}catch{stopState(state);}
   }
   const pose=fieldVisualPose(base,state.correction,t,age);
   if(pose!==base)applied++;
   return pose;
  },
  get active(){return !dead&&[...remotes.values()].some(s=>s.worker);},
  get applied(){return applied;},
  stop(){if(dead)return;dead=true;doc?.removeEventListener?.('visibilitychange',clear);for(const s of remotes.values())stopState(s);}
 };
}
