/** Lane-owned swept circle, independent of z draw order. A tagged portal is
 * resolved by caller while retaining both lanes' explicit lane membership. */
const clamp=(v,l,h)=>Math.max(l,Math.min(v,h));
export function corridorProjection(lane,p,anchor,r=18){
 const cs=lane.centerline;
 let best=null,dd=Infinity;
 for(let i=1;i<cs.length;i++){
  const a=cs[i-1],b=cs[i];if(b.s<anchor-r||a.s>anchor+r)continue;
  const dx=b.x-a.x,dy=b.y-a.y,n=dx*dx+dy*dy;
  if(n<1e-12)continue;
  const t=clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/n,0,1);
  const x=a.x+dx*t,y=a.y+dy*t,d=(p.x-x)**2+(p.y-y)**2;
  if(d<dd){
   dd=d;
   const width=a.width+t*(b.width-a.width),dist=Math.sqrt(d);
   best={x,y,dist,s:a.s+t*(b.s-a.s),width,surface:a.surface,z:a.z+t*(b.z-a.z),on:dist<=width/2};
  }
 }
 return best;
}
export function sweepGradeCorridor(lane,a,b,anchor,radius){
 const point=t=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
 const distance=Math.hypot(b.x-a.x,b.y-a.y);
 const quality=t=>{
  const q=corridorProjection(lane,point(t),anchor);
  return {q,clearance:q?q.width/2-q.dist-radius:-Infinity};
 };
 const at0=quality(0),end=quality(1);
 if(at0.clearance < -1e-6)return {kind:'invalid-start',poi:a,t:0,projection:at0.q};
 if(distance<1e-10)return {kind:'free',poi:b,t:1,projection:end.q};
 // Search interior too, even if both endpoints are legal. For wide open
 // straight sections, the clearance bound cheaply rules out an impact.
 // 2× step length is deliberately conservative for authored width gradients.
 function first(lo,hi,s0,s1,depth=0){
  if(s0.clearance>=0&&s1.clearance>=0&&Math.min(s0.clearance,s1.clearance)>distance*(hi-lo)*2)return null;
  if(depth>=12||(hi-lo)*distance<.0005){
   return s1.clearance<0?[lo,hi]:null;
  }
  const m=(lo+hi)/2,sm=quality(m);
  return first(lo,m,s0,sm,depth+1)||first(m,hi,sm,s1,depth+1);
 }
 const span=first(0,1,at0,end);
 if(!span)return {kind:'free',poi:b,t:1,projection:end.q};
 const [safe]=span,t=Math.max(0,safe-.0002/distance),poi=point(t),projection=quality(t).q;
 let nx=poi.x-projection.x,ny=poi.y-projection.y,d=Math.hypot(nx,ny);
 if(d<1e-7){nx=b.x-a.x;ny=b.y-a.y;d=distance;}
 return {kind:'wall',poi,t,projection,outward:{x:nx/d,y:ny/d}};
}
export function removeOutwardVelocity(v,n){
 const away=Math.max(0,v.x*n.x+v.y*n.y);
 return {x:(v.x-away*n.x)*.78,y:(v.y-away*n.y)*.78};
}
