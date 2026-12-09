/** Steering/pedal decisions only; called after a real body's world update.
 * Metres/seconds in, canonical touch controls out. This does not move the car.
 */
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
const cross=(a,b)=>a.x*b.y-a.y*b.x;
const point=(x,y)=>({x,y});
const sub=(a,b)=>point(a.x-b.x,a.y-b.y);
const mix=(x,y,t)=>x+(y-x)*t;
const valid=x=>Number.isFinite(x);
const noop=()=>({throttle:0,brake:1,targetAngle:null,steering:0,stickX:0,stickY:0,leftActive:false});
function stationPoint(a,s){
  if (s<=0) return a[0];
  if(s>=a.at(-1).s)return a.at(-1);
  let lo=1, hi=a.length-1;
  while (lo<hi) {const mid=(lo+hi)>>1; if(a[mid].s<s)lo=mid+1;else hi=mid;}
  const u=a[lo-1],v=a[lo],t=(s-u.s)/(v.s-u.s);
  return {...u,x:mix(u.x,v.x,t),y:mix(u.y,v.y,t),z:mix(u.z,v.z,t),s};
}
function project(a,p,lo,hi){
  let best=null, dist2=Infinity;
  for(let i=1;i<a.length;i++){
    const u=a[i-1],v=a[i];
    if(v.s<lo||u.s>hi)continue;
    const axis=sub(v,u), pri=sub(p,u), n=axis.x*axis.x+axis.y*axis.y;
    if(n===0)continue;
    const t=clamp((pri.x*axis.x+pri.y*axis.y)/n,clamp((lo-u.s)/(v.s-u.s),0,1),clamp((hi-u.s)/(v.s-u.s),0,1));
    const dx=u.x+t*axis.x-p.x,dy=u.y+t*axis.y-p.y,d2=dx*dx+dy*dy;
    if(d2<dist2){dist2=d2;best={s:mix(u.s,v.s,t),d2,width:mix(u.width,v.width,t)};}
  }
  return best;
}
function radius(a,b,c){
  const u=sub(b,a),v=sub(c,b),w=sub(c,a);
  const two=Math.abs(2*cross(u,v));
  return two<1e-4?Infinity:Math.hypot(u.x,u.y)*Math.hypot(v.x,v.y)*Math.hypot(w.x,w.y)/two;
}
export function jinamarBotControls({guide,route,pose,cursor,vehicle}){
  // Caller gets the traversal token from the passed-gate reducer, not XY.
  // An old cursor from another leg must be reset exactly at the seam.
  const neutral=(cursor)=>({cursor,controls:noop(),diagnostic:null});
  if(!route||!pose||![pose.x,pose.y,pose.yaw,pose.speedMps].every(valid)||!vehicle)return neutral(null);
  const legId=pose.traversal;
  if(legId!==route.firstLaneId&&legId!==route.returnLaneId)return neutral(null);
  if(![vehicle.maxSpeedMps,vehicle.brakeMps2,vehicle.asphaltLateralMps2,vehicle.gravelLateralMps2].every(x=>valid(x)&&x>0))return neutral(null);
  const lane=guide.legs[legId], a=lane.centerline;
  if(cursor?.legId===route.returnLaneId&&legId===route.firstLaneId)return neutral(cursor);
  const s0=cursor?.legId===legId?cursor.s:0;
  const u=project(a,pose,Math.max(0,s0-4),Math.min(lane.distanceM,s0+12));
  if(!u||!valid(u.d2)||u.d2>36)return neutral(cursor);
  const returning=legId===route.returnLaneId, after=returning?null:guide.legs[route.returnLaneId];
  const sample=s=>{
    if(s<=lane.distanceM)return stationPoint(a,s);
    if(after)return stationPoint(after.centerline,s-lane.distanceM);
    const h=stationPoint(a,lane.distanceM-3), q=a.at(-1),v=sub(q,h);
    const n=Math.hypot(v.x,v.y), advance=clamp(s-lane.distanceM,0,3);
    return {...q,x:q.x+v.x/n*advance,y:q.y+v.y/n*advance};
  };
  const max=vehicle.maxSpeedMps, speed=Math.max(0,pose.speedMps);
  const look=clamp(2+speed*.28,2.4,11), brake=vehicle.brakeMps2*.63;
  let vlim=max;
  for(let d=0;d<=clamp(speed*speed/(2*brake)+12,18,85);d+=2){
    const s=u.s+d, p=sample(s);
    const r=radius(sample(Math.max(0,s-2)),p,sample(s+2));
    const lateral=p.surface==='gravel'?vehicle.gravelLateralMps2:vehicle.asphaltLateralMps2;
    const safe=Math.min(max,Math.sqrt(Math.max(4,r)*lateral*.68));
    vlim=Math.min(vlim,Math.sqrt(safe*safe+2*brake*Math.max(0,d-look*.4)));
  }
  const p=sample(u.s+look), direction=Math.atan2(p.y-pose.y,p.x-pose.x);
  const heading=wrap(direction-pose.yaw);
  vlim=Math.min(vlim,Math.max(2.5,vlim/(1+1.6*Math.abs(heading))));
  if(returning)vlim=Math.min(vlim,Math.sqrt(4*4+2*brake*Math.max(0,lane.distanceM-u.s+2)));
  return {cursor:{legId,s:Math.max(s0,u.s)},controls:{
    throttle:speed<vlim-.35?clamp((vlim-speed)*.65,.18,1):0,
    brake:speed>vlim+.5?clamp((speed-vlim)*.26,.15,1):0,
    targetAngle:direction, steering:clamp(heading/.9,-1,1),
    stickX:Math.cos(direction),stickY:Math.sin(direction),leftActive:true},
    diagnostic:{progressM:u.s,speedTargetMps:vlim,roadOffsetM:Math.sqrt(u.d2)}};
}
