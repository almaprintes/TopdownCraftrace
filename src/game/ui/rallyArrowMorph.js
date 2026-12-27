// Stage-only visual interpolation. Route, cue selection, colour and speed
// severity remain the source of truth. No timer or physics writes.
const TAU_MS=85;
const MAX_DELTA_MS=34;
const EPSILON=.12;
const mix=(a,b,t)=>a+(b-a)*t;
const angle=shape=>{
  const [a,tip,b]=shape.head;
  return Math.atan2(tip.y-(a.y+b.y)*.5,tip.x-(a.x+b.x)*.5);
};
const rotate=(p,c,s)=>({x:p.x*c-p.y*s,y:p.x*s+p.y*c});
function shapeDistance(a,b){
  let max=0;
  for(const key of ['line','head']){
    if(a[key].length!==b[key].length)return Infinity;
    for(let i=0;i<a[key].length;i++)
      max=Math.max(max,Math.hypot(a[key][i].x-b[key][i].x,a[key][i].y-b[key][i].y));
  }
  return max;
}

// Interpolate in the arrow's own heading frame, then rotate back along the
// shortest angular arc. Opposite headings cannot collapse into a dot.
export function blendStageArrowShape(from,to,t){
  if(t<=0)return from;if(t>=1)return to;
  if(from.line.length!==to.line.length||from.head.length!==to.head.length)return to;
  const a=angle(from),b=angle(to);
  const delta=Math.atan2(Math.sin(b-a),Math.cos(b-a));
  const heading=a+delta*t;
  const ac=Math.cos(a),as=-Math.sin(a),bc=Math.cos(b),bs=-Math.sin(b);
  const c=Math.cos(heading),s=Math.sin(heading);
  const points=(key)=>from[key].map((p,i)=>{
    const x=rotate(p,ac,as),y=rotate(to[key][i],bc,bs);
    return rotate({x:mix(x.x,y.x,t),y:mix(x.y,y.y,t)},c,s);
  });
  return {line:points('line'),head:points('head')};
}

// Re-target from the actually shown frame, not the last completed cue.
// This is continuous even while the 5 m preview advances during a transition.
export function advanceStageArrowMorph(frame,target,presence,now){
  if(!frame)return {shape:target,presence,time:now};
  const dt=Math.max(0,Math.min(MAX_DELTA_MS,now-frame.time));
  frame.time=now;
  const amount=1-Math.exp(-dt/TAU_MS);
  if(frame.shape!==target){
    frame.shape=shapeDistance(frame.shape,target)<=EPSILON?target:
      blendStageArrowShape(frame.shape,target,amount);
  }
  if(frame.presence!==presence){
    frame.presence=Math.abs(frame.presence-presence)<.004?presence:
      mix(frame.presence,presence,amount);
  }
  return frame;
}

