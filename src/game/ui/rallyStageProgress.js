import {isoraGateDistance} from '../tracks/rallyDrivingProfile.js';

const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const pointX=p=>Array.isArray(p)?p[0]:p?.x;
const pointY=p=>Array.isArray(p)?p[1]:p?.y;

function segmentAt(cumulative,distance){
  let lo=0,hi=cumulative.length-1;
  while(lo+1<hi){
    const mid=(lo+hi)>>1;
    if(cumulative[mid]<=distance)lo=mid;
    else hi=mid;
  }
  return lo;
}

// Display only. The actual directed gate and checkpoint logic owns the clock,
// finish, records and classification. Reuse its precomputed arc distances.
export function makeRallyStageProgress({centerline,metrics,checkpoints,width=100}={}){
  const cum=metrics?.cum,from=metrics?.stageFrom,to=metrics?.stageTo;
  if(!Number.isFinite(from)||!Number.isFinite(to)||to<=from||
    (centerline?.length??0)<2||cum?.length!==centerline?.length)return null;

  const startIndex=segmentAt(cum,from);
  const a=centerline[startIndex],b=centerline[startIndex+1];
  const startT=(from-cum[startIndex])/Math.max(1e-6,cum[startIndex+1]-cum[startIndex]);
  const startX=pointX(a)+(pointX(b)-pointX(a))*startT;
  const startY=pointY(a)+(pointY(b)-pointY(a))*startT;
  const gateLine=Array.isArray(centerline[0])?centerline.map(p=>({x:pointX(p),y:pointY(p)})):centerline;
  const cp=[checkpoints?.cp1,checkpoints?.cp2].map(g=>isoraGateDistance(gateLine,cum,g));
  const laneWidth=Math.max(16,Number(width)||100);
  const corridor=laneWidth*1.35;
  let distance=from,xPrev=startX,yPrev=startY,accepted=0;
  let finished=false;

  return ({x,y,started=false,complete=false,phase=0}={})=>{
    if(complete||finished){finished=true;return 100;}
    if(!started||!Number.isFinite(x)||!Number.isFinite(y))return 0;
    const movement=Math.hypot(x-xPrev,y-yPrev);xPrev=x;yPrev=y;
    const phaseNow=clamp(Math.trunc(Number(phase)||0),0,2);
    if(phaseNow>accepted){
      // A verified checkpoint is the only permitted non-local correction.
      const gate=cp[phaseNow-1];
      if(gate>from&&gate<to&&gate>=distance)distance=gate;
      accepted=phaseNow;
    }
    const beforeNext=cp[phaseNow];
    if(movement>.02&&movement<=Math.max(360,laneWidth*3)){
      const radius=Math.min(240,movement*2.35+6);
      const lo=Math.max(from,distance-radius);
      const hi=Math.min(to,distance+radius,beforeNext>from?beforeNext+laneWidth*.30:to);
      let bestD=distance,bestSq=corridor*corridor;
      // Do not run a nearest-neighbour search across the whole route: at a
      // switchback or bridge it can select a branch kilometres away.
      for(let i=segmentAt(cum,lo);i<cum.length-1&&cum[i]<=hi;i++){
        const s0=cum[i],s1=cum[i+1],length=s1-s0;
        if(length<=1e-6)continue;
        const ax=pointX(centerline[i]),ay=pointY(centerline[i]);
        const dx=pointX(centerline[i+1])-ax,dy=pointY(centerline[i+1])-ay;
        const t=clamp(((x-ax)*dx+(y-ay)*dy)/(length*length),
          Math.max(0,(lo-s0)/length),Math.min(1,(hi-s0)/length));
        const error=(x-ax-dx*t)**2+(y-ay-dy*t)**2;
        if(error<bestSq){bestSq=error;bestD=s0+length*t;}
      }
      distance=bestD;
    }
    return clamp(Math.floor(100*(distance-from)/(to-from)),0,99);
  };
}
