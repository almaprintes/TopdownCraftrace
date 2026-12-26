// Display-only route preview. Never owns timing, checkpoint validation or
// physics. Distances are along the authored open route, not a radial crop.
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
export const RALLY_MINIMAP_AHEAD_M=150;
export const RALLY_MINIMAP_BEHIND_M=40;
const segmentAt=(cum,d)=>{
  let lo=0,hi=cum.length-1;
  while(lo+1<hi){const mid=(lo+hi)>>1;if(cum[mid]<=d)lo=mid;else hi=mid;}
  return lo;
};
export function createLocalRallyRoute(center,metrics,metersPerUnit){
  const {cum,stageFrom:from,stageTo:to}=metrics??{};
  if(!Number.isFinite(from)||!Number.isFinite(to)||!(to>from)||
      !Number.isFinite(metersPerUnit)||!(metersPerUnit>0)||
      center?.length<2||cum?.length!==center.length)return null;
  const point=(i)=>({x:center[i].x??center[i][0],y:center[i].y??center[i][1]});
  const at=d=>{
    d=clamp(d,from,to);
    const i=segmentAt(cum,d),a=point(i),b=point(i+1);
    const t=clamp((d-cum[i])/Math.max(1e-6,cum[i+1]-cum[i]),0,1);
    return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};
  };
  // Do not sample every point of the stage on every paint; enter the visible
  // window with one binary search, preserve every authored vertex within it.
  function pointsBetween(lo,hi){
    const pts=[at(lo)];
    for(let i=segmentAt(cum,lo)+1;i<cum.length&&cum[i]<hi;i++)pts.push(point(i));
    if(hi>lo)pts.push(at(hi));
    return pts;
  }
  function windowAt(d){
    d=clamp(d,from,to);
    const lo=Math.max(from,d-RALLY_MINIMAP_BEHIND_M/metersPerUnit);
    const hi=Math.min(to,d+RALLY_MINIMAP_AHEAD_M/metersPerUnit);
    return {behind:pointsBetween(lo,d),ahead:pointsBetween(d,hi),player:at(d),
      start:lo===from?at(from):null,finish:hi===to?at(to):null};
  }
  // Tracking is bounded by the distance the car actually travelled since its
  // previous update. A branch crossing cannot substitute a distant arc; a
  // verified sector crossing is the only permitted non-local correction.
  function playerTracker(checkpoints=[],width=100){
    let d=from,prev=at(from),accepted=0;
    const corridor=Math.max(16,width)*1.5;
    return ({x,y,started=false,finished=false,phase=0}={})=>{
      if(finished){d=to;return d;}
      if(!started||!Number.isFinite(x)||!Number.isFinite(y))return from;
      const moved=Math.hypot(x-prev.x,y-prev.y);prev={x,y};
      const nextPhase=clamp(Math.trunc(Number(phase)||0),0,2);
      if(nextPhase>accepted){
        const gate=checkpoints[nextPhase-1];
        if(gate>from&&gate<to&&gate>=d)d=gate;
        accepted=nextPhase;
      }
      if(moved<.02)return d;
      // Refuse stale/teleported positions instead of snapping to another leg.
      if(moved>Math.max(corridor*2,30/metersPerUnit))return d;
      const radius=moved*1.8+0.35/metersPerUnit;
      const lo=Math.max(from,d-radius),hi=Math.min(to,d+radius);
      let best=d,bestCost=corridor*corridor;
      for(let i=segmentAt(cum,lo);i<cum.length-1&&cum[i]<=hi;i++){
        const a=point(i),b=point(i+1),ds=cum[i+1]-cum[i];
        if(!(ds>1e-6))continue;
        const dx=b.x-a.x,dy=b.y-a.y;
        const t=clamp(((x-a.x)*dx+(y-a.y)*dy)/(ds*ds),
          Math.max(0,(lo-cum[i])/ds),Math.min(1,(hi-cum[i])/ds));
        const s=cum[i]+ds*t;
        // Mild continuity bias resolves coincident segments without preventing
        // normal forward/reverse motion within the current bend.
        const cost=(x-a.x-dx*t)**2+(y-a.y-dy*t)**2+.015*(s-d)**2;
        if(cost<bestCost){bestCost=cost;best=s;}
      }
      d=best;return d;
    };
  }
  return {from,to,windowAt,playerTracker,metersPerUnit};
}
// AI broadcast follows an analytical clock on an equally arc-spaced motion
// path. Use that ordered coordinate, not the camera's look-ahead XY.
export function broadcastRallyDistance(scene,route){
  const view=scene?._rallyBroadcast;
  if(!scene?._rallyBroadcastFocus||!view)return null;
  const driver=view.traffic?.drivers?.find(d=>d.id===view.selected);
  const c=driver?.motion?.clock;
  if(!c||c.length<2)return null;
  const elapsed=clamp(view.clock.ms-driver.startsAt,0,driver.motion.finish);
  if(elapsed>=driver.motion.finish)return route.to;
  const lo=segmentAt(c,elapsed);
  const t=clamp((elapsed-c[lo])/Math.max(.1,c[lo+1]-c[lo]),0,1);
  return route.from+(route.to-route.from)*(lo+t)/(c.length-1);
}
// Fixed north-up scale: the full local arc fits inside the compact frame
// without distorting a hairpin, changing zoom at every bend or wrapping.
export function localRallyFrame(window,metersPerUnit,width,height){
  const all=[...window.behind,...window.ahead];
  const scale=Math.min(width-20,height-20)/(RALLY_MINIMAP_AHEAD_M+RALLY_MINIMAP_BEHIND_M)*metersPerUnit;
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  for(const p of all){
    minX=Math.min(minX,p.x);minY=Math.min(minY,p.y);
    maxX=Math.max(maxX,p.x);maxY=Math.max(maxY,p.y);
  }
  const centerX=(minX+maxX)/2,centerY=(minY+maxY)/2;
  const map=p=>({x:width/2+(p.x-centerX)*scale,y:height/2+(p.y-centerY)*scale});
  return {behind:window.behind.map(map),ahead:window.ahead.map(map),
    player:map(window.player),start:window.start&&map(window.start),finish:window.finish&&map(window.finish)};
}
