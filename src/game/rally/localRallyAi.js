import {AI_ELO_PILOTS,rollEloAiDie} from '../ai/craftraceAiEloLeague.js';
import {METERS_PER_PX,attainableTopSpeedPxps} from '../cars/speedUnits.js';

export const RALLY_AI_IDS=Object.freeze(AI_ELO_PILOTS.map(p=>p.id));
export const rallyAiTimesValid=times=>!!times&&Object.keys(times).length===RALLY_AI_IDS.length&&
  RALLY_AI_IDS.every(id=>Number.isSafeInteger(times[id])&&times[id]>=1000&&times[id]<=7200000);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function dice(key){
  let h=2166136261;
  for(const c of key)h=Math.imul(h^c.charCodeAt(0),16777619);
  h=Math.imul(h^(h>>>16),0x45d9f3b);
  return ((h^(h>>>16))>>>0)/4294967296;
}

export function timedRallyAiLine(scene){
  // RaceScene keeps the authored/smoothed canvas path on its metadata and
  // centerlinePoints, not directly on the runtime track wrapper.
  let line=scene?.centerlinePoints||scene?.track?.meta?.centerline||[];
  const center=g=>g?.a&&g?.b?{x:(g.a.x+g.b.x)/2,y:(g.a.y+g.b.y)/2}:null;
  const start=center(scene?.track?.meta?.startLine),finish=center(scene?.track?.meta?.finishLine);
  if(!start||!finish||line.length<8)return line;
  const nearest=point=>{
    let pick=0,best=Infinity;
    for(const [i,p] of line.entries()){
      const d=Math.hypot((p.x??p[0])-point.x,(p.y??p[1])-point.y);
      if(d<best){best=d;pick=i;}
    }
    return pick;
  };
  const a=nearest(start),b=nearest(finish);
  if(a>b)line=line.slice(b,a+1).reverse();
  else if(b-a>=7)line=line.slice(a,b+1);
  return line;
}

function sampleRoad(points,distanceM){
  const line=[];
  let s=0;
  for(const p of points??[]){
    const q={x:Number(p.x??p[0]),y:Number(p.y??p[1])};
    if(!Number.isFinite(q.x)||!Number.isFinite(q.y))continue;
    if(line.length){
      const last=line.at(-1),d=Math.hypot(q.x-last.x,q.y-last.y);
      if(d<1e-6)continue;s+=d;
    }
    line.push({...q,s});
  }
  if(line.length<8||!Number.isFinite(distanceM)||distanceM<100||s<=0)throw Error('Ruta insuficiente para calcular la parrilla IA.');
  // Arc-length resampling suppresses variation from authored vertex density.
  const steps=Math.ceil(distanceM/8),ds=distanceM/steps,scale=distanceM/s;
  let j=0;
  const sampled=Array.from({length:steps+1},(_,i)=>{
    const at=i/steps*s;
    while(j<line.length-2&&line[j+1].s<at)j++;
    const a=line[j],b=line[j+1],t=(at-a.s)/(b.s-a.s);
    return {x:(a.x+(b.x-a.x)*t)*scale,y:(a.y+(b.y-a.y)*t)*scale};
  });
  const bend=sampled.map((b,i)=>{
    const a=sampled[Math.max(0,i-1)],c=sampled[Math.min(steps,i+1)];
    const ax=b.x-a.x,ay=b.y-a.y,bx=c.x-b.x,by=c.y-b.y;
    const turn=Math.abs(Math.atan2(ax*by-ay*bx,ax*bx+ay*by));
    return turn/Math.max(1,(Math.hypot(ax,ay)+Math.hypot(bx,by))/2);
  });
  return {ds,bend};
}

// These are virtual runs, not recordings of real drivers. Simulate speed on
// the authored course with the same stock car, curvature, braking, acceleration
// and a bounded seed/style variation. No coupling to the human result.
export function simulateLocalRallyGrid({points,distanceM,stockParams,seed,trackId,eloSnapshot={}}){
  const {ds,bend}=sampleRoad(points,distanceM);
  const ceiling=clamp(attainableTopSpeedPxps(stockParams)*METERS_PER_PX,10,75);
  const accel=clamp(Number(stockParams?.accel)*METERS_PER_PX*.24||3.2,2,6);
  const brake=clamp(Number(stockParams?.brakeForce)*METERS_PER_PX*.32||5.3,3.8,9);
  return Object.fromEntries(AI_ELO_PILOTS.map(p=>{
    const elo=Number(eloSnapshot[p.id]??p.elo);
    const face=rollEloAiDie(elo,()=>dice(seed+'|'+trackId+'|'+p.id));
    const roll=(face-.5)/6;
    const skill=clamp((elo-1350)/900,-.65,.65);
    const risk=/agres|arriesg/.test(p.style)?.25:/precis|constante/.test(p.style)?-.08:0;
    const v=bend.map((curvature,i)=>{
      const jitter=dice(seed+'|'+trackId+'|'+p.id+'|'+Math.floor(i/48))-.5;
      const grip=clamp(7.7+skill*1.6+risk+jitter*1.45+(roll-.5)*1.5,4.7,11);
      return Math.min(ceiling*(.91+skill*.055+(roll-.5)*.11),Math.sqrt(grip/Math.max(.0005,curvature)));
    });
    for(let i=v.length-2;i>=0;i--)v[i]=Math.min(v[i],Math.sqrt(v[i+1]**2+2*brake*ds));
    v[0]=0;
    let seconds=0;
    for(let i=1;i<v.length;i++){
      const ease=clamp(1-(v[i-1]/ceiling)**1.8,.12,1);
      v[i]=Math.min(v[i],Math.sqrt(v[i-1]**2+2*accel*ease*ds));
      seconds+=2*ds/Math.max(.55,v[i-1]+v[i]);
    }
    return [p.id,Math.round(seconds*1000)];
  }));
}
export function localRallyFinishers(attempt){
  if(!attempt?.rated||!Array.isArray(attempt.stages)||!attempt.stages.length||
       attempt.stages.some(stage=>!rallyAiTimesValid(stage.rivals)))return [];
  return [{id:'human',elapsedMs:attempt.totalMs},...RALLY_AI_IDS.map(id=>({id,
    elapsedMs:attempt.stages.reduce((sum,s)=>sum+s.rivals[id],0)}))]
    .sort((a,b)=>a.elapsedMs-b.elapsedMs||a.id.localeCompare(b.id));
}
