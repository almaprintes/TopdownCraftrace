// Device-local sector learning for rated circuit AI. Bounded experiments,
// not a different engine, a lap-time bonus, or a handicap against the player.
import {shapeIsValid} from '../studio/trackShapeGeometry.js';
import {makeKartingShapeMask} from '../tracks/localKartingPreview.js';
import {physicalPointSegmentDistance as gateDistance} from '../online/craftraceGuidedDie.js';

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const ARM_COUNT=5, MAX_ZONES=6, MAX_ROUTES=24, MIN_PAIRS=3;
const STORAGE='tdr2:offlineCornerLearning:v1:';
const latArm=[0,1,-1,0,0];
const median=(values)=>values.slice().sort((a,b)=>a-b)[Math.floor(values.length/2)];
const stable=(values)=>values.length>=MIN_PAIRS&&median(values)<=-20&&
  values.filter(x=>x<=-20).length>=Math.ceil(values.length*2/3);
const bounded=(values,value,limit=5)=>[...values.slice(1-limit),value];
const indexed=(i,n)=>((i%n)+n)%n;

export function cornerLearningCalibration(meta,samples,centerline,gates,spacing,{lap=false}={}){
 if(samples?.length<100||gates?.length!==3)return null;
 const n=samples.length,shape=meta.trackShape;
 const mask=shape?.closed&&shapeIsValid(shape)&&meta.worldW>0&&meta.worldH>0
   ?makeKartingShapeMask(shape,meta.worldW,meta.worldH):null;
 if(!mask&&centerline?.length!==n)return null;
 const radius=Math.max(8,14*(Number(meta.carScale)||1));
 const clear=(index,x,y,pad=0)=>{
   const r=radius+pad;
   if(mask)return mask.isOnTrack(x,y)&&mask.isOnTrack(x-r,y)&&mask.isOnTrack(x+r,y)&&
     mask.isOnTrack(x,y-r)&&mask.isOnTrack(x,y+r)&&
     [-1,1].every(s=>[-1,1].every(t=>mask.isOnTrack(x+s*r*.707,y+t*r*.707)));
   const c=centerline[index],half=Number(c?.width||meta.trackWidth)/2;
   return half>r&&Math.hypot(x-c.x,y-c.y)<=half-r;
 };
 // Discrete apexes by sustained direction change, not isolated vertices.
 const turns=samples.map((_,i)=>{
   let a=0;
   for(let j=-4;j<=4;j++)a+=Number(samples[indexed(i+j,n)].curvature)||0;
   return a;
 });
 const lead=lap?Math.max(14,Math.round(175/spacing)):Math.max(24,Math.round(235/spacing));
 const tail=lap?Math.max(13,Math.round(165/spacing)):Math.max(23,Math.round(230/spacing));
 const peaks=turns.map((turn,i)=>[i,turn]).filter(([i,turn])=>
   i>lead+5&&i<n-tail-5&&Math.abs(turn)>.14&&
   Math.abs(turn)>=Math.abs(turns[i-1])&&Math.abs(turn)>=Math.abs(turns[i+1]))
   .sort((a,b)=>Math.abs(b[1])-Math.abs(a[1]));
 const plane=(a,b)=>{
   const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1;
   return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,nx:dx/len,ny:dy/len};
 };
 const zones=[],indexMap=new Int16Array(n).fill(-1);
 const side=new Float32Array(n*2), cue=new Float32Array(n);
 for(const [apex,turn] of peaks){
   if(zones.length===(lap?16:MAX_ZONES))break;
   const start=apex-lead,end=apex+tail;
   if(zones.some(z=>start<z.end+(lap?3:23)&&end>z.start-(lap?3:23)))continue;
   // Validate the nominal trace AND both trial offsets in the road mask.
   // Keep the learning interval away from real timing stripes.
   const candidates=[];
   for(let i=start;i<=end;i++){
     const p=samples[i],a=samples[i-2],b=samples[i+2];
     const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1;
     const w=Math.sin(Math.PI*(i-start)/(end-start))**2;
     const d=(lap?Math.min(31,Math.max(17,radius*1.50)):Math.min(11,Math.max(6,radius*.65)))*Math.sign(turn)*w;
     const x=-dy/len*d,y=dx/len*d;
     if(!clear(i,p.x,p.y,5)||(!lap&&(!clear(i,p.x+x,p.y+y,5)||!clear(i,p.x-x,p.y-y,5)))||
        gates.some(g=>gateDistance(p,g.a,g.b)<radius+17))break;
     candidates.push([i,x,y,w]);
   }
   if(candidates.length!==end-start+1)continue;
   const id=zones.length;
   zones.push({id,start,end,apex,
     entryPlane:plane(samples[start-1],samples[start]),
     exitPlane:plane(samples[end],samples[end+1])});
   for(const [i,x,y,w] of candidates){
     indexMap[i]=id;side[i*2]=x;side[i*2+1]=y;cue[i]=w;
   }
 }
 if(!zones.length)return null;
 let hash=2166136261;
 const mix=(v)=>{hash=Math.imul(hash^(Number(v)|0),16777619)>>>0;};
 mix(n);
 for(const p of samples){mix(Math.round(p.x*4));mix(Math.round(p.y*4));}
 for(const z of zones){mix(z.start);mix(z.apex);mix(z.end);}
 return {zones,indexMap,side,cue,clear,spacing,samples,fingerprint:hash.toString(36)};
}

export function newCornerLearningZone(){
 return {refs:Array(6).fill(null),scores:Array.from({length:ARM_COUNT},()=>[]),round:0};
}

export function chooseCornerArm(zone,die){
 if(!zone?.refs[die-1])return 0;
 const stableArms=zone.scores.map((a,i)=>[i,a]).slice(1).filter(([,a])=>stable(a));
 stableArms.sort((a,b)=>median(a[1])-median(b[1]));
 const best=stableArms[0]?.[0]??0;
 // Rotate challengers and refresh the stock comparison. Once proven,
 // exploit the fastest setup on most clean opportunities.
 if(zone.round%7===6)return 0;
 if(best&&zone.round%3!==0)return best;
 return 1+(Math.floor(zone.round/(best?3:1))+die)% (ARM_COUNT-1);
}

export function recordCornerObservation(zone,obs){
 const {die,arm,ms,entry,exit}=obs;
 if(!Number.isInteger(die)||die<1||die>6||!Number.isInteger(arm)||arm<0||
    arm>=ARM_COUNT||!Number.isFinite(ms)||ms<180||ms>15000||
    !Number.isFinite(entry)||entry<35||!Number.isFinite(exit)||exit<35)return false;
 const ref=zone.refs[die-1];
 if(arm===0){
   zone.refs[die-1]={ms,entry,exit};zone.round++;return true;
 }
 // Only compare against the same roll and similar speed at entry;
 // a tow, collision or a fortunate launch is not a better line.
 if(!ref||Math.abs(entry-ref.entry)>Math.max(9,ref.entry*.035)) {
   zone.refs[die-1]=null;return true;
 }
 const difference=Math.round(ms-ref.ms);
 // A quicker apex that gives the time back on the next straight is not a win.
 const poorExit=exit<ref.exit-Math.max(9,ref.exit*.035);
 zone.scores[arm]=bounded(zone.scores[arm],poorExit?Math.max(20,difference):difference);
 zone.round++;
 return true;
}

const safeRead=(storage,key,fallback)=>{
 try{const parsed=JSON.parse(storage?.getItem(key)||'null');
  return parsed&&typeof parsed==='object'&&!Array.isArray(parsed)?parsed:fallback;
 }catch{return fallback;}
};
const newPilot=()=>({});
function validateZone(raw){
 const z=newCornerLearningZone();
 if(!raw||typeof raw!=='object')return z;
 z.round=Number.isSafeInteger(raw.round)&&raw.round>0?raw.round:0;
 for(let i=0;i<6;i++){
   const ref=raw.refs?.[i];
   if(Number.isFinite(ref?.ms)&&ref.ms>=180&&ref.ms<=15000&&Number.isFinite(ref.entry)&&ref.entry>=35&&Number.isFinite(ref.exit)&&ref.exit>=35)
     z.refs[i]={ms:ref.ms,entry:ref.entry,exit:ref.exit};
 }
 for(let i=1;i<ARM_COUNT;i++){
   if(Array.isArray(raw.scores?.[i]))z.scores[i]=raw.scores[i].slice(-5).filter(v=>Number.isFinite(v)&&Math.abs(v)<15000);
 }
 return z;
}
export function createOfflineCornerLearner({scope,trackKey,carId,vehicle,calibration,storage}){
 if(!scope||!calibration?.zones.length)return null;
 try{storage??=globalThis.localStorage;}catch{return null;}
 if(!storage)return null;
 const key=STORAGE+scope,steering=vehicle?.steering||{};
 const tune=[vehicle?.accel,vehicle?.brakeForce,vehicle?.maxFwd,vehicle?.linearDrag,
   vehicle?.turnRate,steering.yawSpeedMin,steering.steerSat,steering.lowSpeedSteer,
   steering.highSpeedLimit,steering.lateralGrip].map(v=>Number(v||0).toPrecision(8)).join(',');
 const route=[trackKey,carId,calibration.fingerprint,tune].join('|');
 const snapshot=safeRead(storage,key,{}),saved=Object.hasOwn(snapshot,route)?snapshot[route]?.pilots:{};
 const byPilot=new Map(),pending=[];
 function row(id){
   if(!byPilot.has(id)){
     const raw=saved&&Object.hasOwn(saved,id)?saved[id]:null;
     byPilot.set(id,Object.fromEntries(calibration.zones.map(z=>[z.id,validateZone(raw?.[z.id])])));
   }
   return byPilot.get(id);
 }
 const {zones,indexMap,side,cue,clear,spacing}=calibration;
 function crossing(plane,previousX,previousY,body,before,after){
   if(!plane)return (before+after)/2;
   const a=(previousX-plane.x)*plane.nx+(previousY-plane.y)*plane.ny;
   const b=(body.x-plane.x)*plane.nx+(body.y-plane.y)*plane.ny;
   // At most a few px of tolerance for a sampled tangent on a bend.
   if(b<=a||a>4||b< -4)return null;
   return before+(after-before)*clamp(-a/(b-a),0,1);
 }
 function drive(bot,{index,targetIndex,body,speed,now,dtMs,distance}){
   const id=bot.aiPilot?.id,die=bot.guidedRoll;
   if(!id||!Number.isInteger(die)||bot.completedLaps<1)return null;
   let lap=bot._offlineCornerLap;
   if(!lap||lap.lap!==bot.completedLaps){
     lap=bot._offlineCornerLap={lap:bot.completedLaps,previous:null,clock:null,x:0,y:0,active:null,observations:[],dirty:false};
   }
   const i=indexMap[index],old=lap.previous,priorTime=lap.clock;
   const previousX=lap.x,previousY=lap.y;
   lap.previous=index;lap.clock=now;lap.x=body.x;lap.y=body.y;
   // An app suspension or ambiguous jump is not measured as a valid run.
   if(dtMs>80||dtMs<=0||!Number.isFinite(now)){lap.dirty=true;return null;}
   if(lap.dirty)return null;
   if(i>=0&&old!==null&&indexMap[old]!==i&&old<zones[i].start&&
      zones[i].start-old<=Math.max(2,Math.ceil(speed*.08/spacing))){
     const start=crossing(zones[i].entryPlane,previousX,previousY,body,priorTime,now);
     if(start!==null)lap.active={zone:i,arm:chooseCornerArm(row(id)[i],die),start,entry:speed,die};
   }
   const a=lap.active;
   if(!a)return null;
   if(i!==a.zone){
     if(index>zones[a.zone].end&&index-zones[a.zone].end<=Math.max(2,Math.ceil(speed*.08/spacing))){
       const finish=crossing(zones[a.zone].exitPlane,previousX,previousY,body,priorTime,now);
       if(finish!==null)lap.observations.push({...a,exit:speed,ms:finish-a.start});
     }
     lap.active=null;return null;
   }
   if(distance>Math.max(19,spacing*3)||!clear(index,body.x,body.y)||speed<20||
      (old!==null&&Math.abs(index-old)>Math.max(4,Math.ceil(speed*.08/spacing)))){
     // Recover on the published line immediately; discard this lap's trials.
     lap.dirty=true;return null;
   }
   if(!a.arm)return null;
   const sideScale=latArm[a.arm],targetInZone=indexMap[targetIndex]===i;
   const exit=index>=zones[i].apex;
   return {x:targetInZone?side[targetIndex*2]*sideScale:0,
     y:targetInZone?side[targetIndex*2+1]*sideScale:0,
     // Just pedal choice; no change to steering, braking or motor limits.
     speedFactor:a.arm===3&&exit?1+.045*cue[index]:a.arm===4&&!exit?1-.035*cue[index]:1};
 }
 function finishLap(bot){
   const lap=bot._offlineCornerLap,id=bot.aiPilot?.id;
   if(!lap||!id||lap.lap!==bot.completedLaps-1||lap.dirty||lap.touched)return;
   for(const o of lap.observations){
     if(recordCornerObservation(row(id)[o.zone],o))
       pending.push({id,o});
   }
   bot._offlineCornerLap=null;
 }
 function save(){
   if(!pending.length)return false;
   try{
     const fresh=safeRead(storage,key,{}),raw=fresh[route]?.pilots;
     const pilots=Object.assign(newPilot(),raw);
     const zonesCopied=new Map();
     for(const {id,o} of pending){
       if(!zonesCopied.has(id)){
         const pilot=Object.fromEntries(zones.map(z=>[z.id,validateZone(pilots[id]?.[z.id])]));
         zonesCopied.set(id,pilot);pilots[id]=pilot;
       }
       recordCornerObservation(pilots[id][o.zone],o);
     }
     delete fresh[route];
     fresh[route]={pilots};
     const entries=Object.entries(fresh).slice(-MAX_ROUTES);
     storage.setItem(key,JSON.stringify(Object.fromEntries(entries)));
     pending.length=0;return true;
   }catch{return false;}
 }
 return {drive,finishLap,save};
}
