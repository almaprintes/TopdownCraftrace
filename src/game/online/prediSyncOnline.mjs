import {METERS_PER_PX} from '../cars/speedUnits.js';
import {pickGate} from '../telemetry/field002Geometry.mjs';
import {validPrediSyncTimestamp} from './prediSyncWire.mjs';

export const prediSyncDevEnabled=(loc=globalThis.location,native=globalThis.Capacitor?.isNativePlatform?.())=>
 !native&&!!loc&&(/\/dev\/$/.test(loc.pathname)||['localhost','127.0.0.1'].includes(loc.hostname))&&
 new URLSearchParams(loc.search??'').get('predisync')!=='off';

const makeWorker=()=>new Worker(new URL('./prediSyncV023.worker.js',import.meta.url),{type:'module',name:'predisync-v023'});
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const MAX_MEMORY_ERROR=1/METERS_PER_PX;

// Tracks authored samples on an estimated local presentation clock and draws
// the whole normal stream near "now". Legacy interpolation stays unchanged
// for drafting, remote AI, race results and the non-DEV presentation path.
export function makePrediSyncOnline(scene,roster,localSeat,
 {createWorker=makeWorker,now=()=>performance.now(),doc=globalThis.document}={}){
 const remotes=new Map();
 let dead=false,applied=0;
 const stopWorker=s=>{
  if(s.worker){s.worker.terminate();s.worker=null;}
  s.pending=null;s.correction=null;
 };
 const clear=()=>{for(const s of remotes.values()){
  s.revision++;s.correction=null;s.sample=null;s.transit=null;s.epoch=null;s.lastStampAt=null;
 }};
 const checkpoints=Object.values(scene.checkpoints??{}).map(pickGate)
  .filter(g=>g?.a.every(Number.isFinite)&&g?.b.every(Number.isFinite)&&g?.normal?.every(Number.isFinite));
 for(const item of roster){
  if(item.seat===localSeat||item.kind!=='human')continue;
  const state={worker:null,pending:null,correction:null,revision:0,seq:0,lastAsk:-Infinity,
   epoch:null,sample:null,transit:null,lastStampAt:null};
  remotes.set(item.seat,state);
  try{
   state.worker=createWorker();
   state.worker.onmessage=({data})=>{
    const p=state.pending;
    if(dead||!p||data?.id!==p.id)return;
    state.pending=null;
    const age=now()-p.createdAt;
    if(p.revision!==state.revision||data.t!==p.targetAt||age<0||age>80||doc?.hidden||
       data.model!=='v0.23'||!data.memory)return;
    const pt=data.candidates?.[1];
    if(!Array.isArray(pt)||!pt.slice(0,2).every(Number.isFinite)||pt.length<2)return;
    const dx=pt[0]/METERS_PER_PX-p.base.x,dy=pt[1]/METERS_PER_PX-p.base.y;
    if(Math.hypot(dx,dy)>MAX_MEMORY_ERROR)return;
    state.correction={dx,dy,at:now()};
   };
   state.worker.onerror=()=>stopWorker(state);
   state.worker.onmessageerror=()=>stopWorker(state);
   state.worker.postMessage({kind:'init',checkpoints,metresPerPx:METERS_PER_PX});
  }catch{stopWorker(state);}
 }
 doc?.addEventListener?.('visibilitychange',clear);
 return {
  received(packet,t,serverNow=null){
   if(dead||doc?.hidden)return;
   const state=remotes.get(packet.seat);
   if(!state)return;
   const p=packet.payload;
   const old=state.epoch===packet.generation?state.sample:null;
   if(!old){state.transit=null;state.lastStampAt=null;}
   state.epoch=packet.generation;
   const travel=Number.isFinite(serverNow)&&validPrediSyncTimestamp(p.psSentAt)?serverNow-p.psSentAt:null;
   if(travel!==null&&travel>=-50&&travel<=260){
    const sample=clamp(travel,0,180);
    state.transit=state.transit===null?sample:.55*state.transit+.45*sample;
    state.lastStampAt=t;
   }
   const transit=state.lastStampAt!==null&&t-state.lastStampAt<2200?state.transit:0;
   const sentAt=Math.max(old?old.sentAt+1:-Infinity,t-transit);
   const elapsed=old&&p.tick>old.tick?(p.tick-old.tick)/60:0;
   const headingDelta=old?wrap(p.angle-old.angle):0;
   let travelAngle=p.angle,turn=0,accel=0;
   if(old&&elapsed>=.05&&elapsed<=.35){
    const dx=p.x-old.x,dy=p.y-old.y;
    const distance=Math.hypot(dx,dy);
    if(distance>.4&&distance<=Math.max(3,Math.max(p.speed,old.speed)*elapsed*2.1)){
     const direction=Math.atan2(dy,dx);
     if(Math.abs(wrap(direction-p.angle))<.8)travelAngle=direction+clamp(headingDelta*.5,-.35,.35);
     turn=clamp(headingDelta/elapsed,-2.8,2.8);
     accel=clamp((p.speed-old.speed)/elapsed,-280,135);
    }
   }
   state.sample={...p,sentAt,travelAngle,turn,accel};
   state.revision++;state.correction=null;
   if(state.worker)try{state.worker.postMessage({kind:'pose',pose:[sentAt,packet.generation,p.tick,p.lap,
    p.x*METERS_PER_PX,p.y*METERS_PER_PX,p.angle,p.speed*METERS_PER_PX]});}
   catch{stopWorker(state);}
  },
  render(item,t){
   const base=item.pose,state=remotes.get(item.seat),p=state?.sample;
   if(dead||!p||!base||doc?.hidden||item.disconnected)return base;
   const elapsed=Math.max(0,(t-p.sentAt)/1000);
   // After 240 ms, taper the motion rather than driving blind through a bend.
   const dt=elapsed<=.24?elapsed:.24+.12*(1-Math.exp(-(elapsed-.24)/.16));
   const stopping=p.accel<0?Math.min(dt,p.speed/-p.accel):dt;
   const distance=Math.max(0,p.speed*stopping+.5*p.accel*stopping**2);
   const middle=p.travelAngle+p.turn*stopping*.5;
   const pose={...base,x:p.x+distance*Math.cos(middle),y:p.y+distance*Math.sin(middle),angle:wrap(p.angle+p.turn*stopping)};
   if(state.pending&&t-state.pending.createdAt>250)stopWorker(state);
   if(state.worker&&elapsed>.22&&elapsed<.76&&!state.pending&&t-state.lastAsk>=48){
    const sample={id:++state.seq,createdAt:t,targetAt:p.sentAt+dt*1000,revision:state.revision,base:pose};
    state.pending=sample;state.lastAsk=t;
    try{state.worker.postMessage({kind:'sample',id:sample.id,t:sample.targetAt});}catch{stopWorker(state);}
   }
   const c=state.correction;
   if(c&&elapsed<.84){
    const blend=clamp((t-c.at)/45,0,1)*clamp((.84-elapsed)/.10,0,1);
    pose.x+=c.dx*blend;pose.y+=c.dy*blend;
   }
   applied++;
   return pose;
  },
  get active(){return !dead&&remotes.size>0;},
  get applied(){return applied;},
  stop(){if(dead)return;dead=true;doc?.removeEventListener?.('visibilitychange',clear);for(const s of remotes.values())stopWorker(s);}
 };
}
