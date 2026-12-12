import {gateOnLoop,loopPathMetrics} from '../tracks/closedCircuitGateOrder.js';
import {shapeIsValid} from '../studio/trackShapeGeometry.js';
import {makeKartingShapeMask} from '../tracks/localKartingPreview.js';
import {physicalPointSegmentDistance as gateDistance} from '../online/craftraceGuidedDie.js';

const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
// Earlier turn-in needs a line that crosses each actual gate, with a
// full side clearance for the car. A narrow or offset legacy stripe keeps
// the previous conservative controller; do not extend gates or fake passes.
export function offlineRacecraftFitsGates(samples,gates,carScale=1){
 if(!Array.isArray(samples)||samples.length<4||gates?.length!==3)return false;
 const metrics=loopPathMetrics(samples);
 const clearance=Math.max(8,14*(Number(carScale)||1));
 return gates.every(g=>{
   const hit=gateOnLoop(metrics,g);
   if(!hit?.hit)return false;
   const p=hit.position;
   return Math.min(Math.hypot(p.x-g.a.x,p.y-g.a.y),Math.hypot(p.x-g.b.x,p.y-g.b.y))>=clearance;
 });
}

// One steering-only envelope per race. A low die aims wider in corners;
// the normal nearest sample, speed profile and timing gates stay unchanged.
export function buildOfflineRatedTraceOffsets(samples,track,gates,centerline){
 const n=samples.length,shape=track?.trackShape;
 const mask=shape?.closed&&shapeIsValid(shape)&&track.worldW>0&&track.worldH>0
   ?makeKartingShapeMask(shape,track.worldW,track.worldH):null;
 const radius=Math.max(8,14*Number(track?.carScale||1))+8;
 const rim=Array.from({length:8},(_,k)=>{
   const a=k*Math.PI/4;return [Math.cos(a)*radius,Math.sin(a)*radius];
 });
 return samples.map((p,i)=>{
   const a=samples[(i-2+n)%n],b=samples[(i+2)%n],dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1;
   let curve=0;
   for(let k=-6;k<=6;k++)curve+=samples[(i+k+n)%n].curvature*(7-Math.abs(k))/49;
   const avoidGates=clamp((Math.min(...gates.map(g=>gateDistance(p,g.a,g.b)))-18)/50,0,1);
   const outside=-Math.sign(curve)*clamp((Math.abs(curve)-.005)/.04,0,1)*26*avoidGates;
   if(outside===0)return null;
   const ox=-dy/len*outside,oy=dx/len*outside,center=centerline?.[i];
   const half=Number(center?.width||track?.trackWidth)/2;
   // Check both the nominal and shifted samples, with a body-width margin.
   // Legacy tracks without a painted mask use a conservative center ribbon.
   const fits=(x,y)=>mask?rim.every(([rx,ry])=>mask.isOnTrack(x+rx,y+ry)):
     Boolean(center&&half>radius&&Math.hypot(x-center.x,y-center.y)<=half-radius);
   if(!fits(p.x,p.y))return null;
   for(const scale of [1,.5,.25,.125]){
     if(fits(p.x+ox*scale,p.y+oy*scale))return {x:ox*scale,y:oy*scale};
   }
   return null;
 });
}
