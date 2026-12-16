// Alternate trajectories for the rated local Speed Ring GP race only. The
// width on the real road remains authoritative. No vehicle constants or
// clock offsets: all gains come from taking a shorter, smoother path.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const wrap=v=>Math.atan2(Math.sin(v),Math.cos(v));
const weighted=(values,i,r)=>{
  let sum=0;
  for(let d=-r;d<=r;d++)sum+=values[(i+d+values.length)%values.length]*(r+1-Math.abs(d));
  return sum/(r+1)**2;
};
const turns=(line)=>line.map((p,i)=>{
  const a=line.at(i-1),b=line[(i+1)%line.length];
  return wrap(Math.atan2(b.y-p.y,b.x-p.x)-Math.atan2(p.y-a.y,p.x-a.x));
});
export const GP_INSIDE_LEVELS=Object.freeze({
  steady:0.53, quick:0.77, lead:0.97
});
export function speedRingGpInsideLevel(elo){
  return Number(elo)>=1575?'lead':Number(elo)>=1250?'quick':'steady';
}
export function buildSpeedRingGpInsideLine(baseline,level){
  const center=baseline?.centerline,commit=GP_INSIDE_LEVELS[level];
  if(!baseline?.valid||!center?.length||!commit)return null;
  const n=center.length;
  const baseTurns=turns(center);
  const demands=baseTurns.map((_,i)=>Math.tanh(weighted(baseTurns,i,8)/.0105));
  // Transitions spread over ~250 px: no snap from the straight to the kerb.
  const signals=demands.map((_,i)=>weighted(demands,i,18));
  const offsets=center.map((point,i)=>{
    const limit=Math.min(baseline.limits[i],point.width*.5-43);
    return clamp((baseline.offsets[i]||0)*.20+signals[i]*limit*commit,-limit,limit);
  });
  const racingLine=center.map((p,i)=>{
    const a=center[(i+n-2)%n],b=center[(i+2)%n],dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1;
    return {x:p.x-dy/len*offsets[i],y:p.y+dx/len*offsets[i]};
  });
  const curvature=turns(racingLine);
  return {...baseline,racingLine,curvature,offsets,metrics:{...baseline.metrics,
    meanAbsCurvature:curvature.reduce((s,v)=>s+Math.abs(v),0)/n,
    maxAbsCurvature:Math.max(...curvature.map(Math.abs)),
    maxAbsOffset:Math.max(...offsets.map(Math.abs)),
    minBoundaryClearance:Math.min(...center.map((p,i)=>p.width*.5-Math.abs(offsets[i])))
  }};
}
