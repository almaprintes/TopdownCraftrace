// Local, observational geometry. Coordinates remain in the game's world pixels.
const xy=p=>Array.isArray(p)?[p[0],p[1]]:[p?.x,p?.y];
export const quant=(n,d=1000)=>Number.isFinite(n)?Math.round(n*d)/d:null;
const clamp=t=>Math.max(0,Math.min(1,t));
export function pickGate(g){
 if(!g?.a||!g?.b)return null;
 return {a:xy(g.a),b:xy(g.b),normal:g.normal?xy(g.normal):null};
}
export function crossingFraction(g,x,y,xx,yy){
 if(!g?.a||!g?.b)return null;
 const [ax,ay]=xy(g.a),[bx,by]=xy(g.b),dx=xx-x,dy=yy-y,gx=bx-ax,gy=by-ay;
 const determinant=dx*gy-dy*gx;
 if(Math.abs(determinant)<1e-8)return null;
 const t=((ax-x)*gy-(ay-y)*gx)/determinant;
 return t>=0&&t<=1?t:null;
}
export function makeField002Projection(input,{closed=false,start=null,finish=null}={}){
 const points=input.map(xy).filter(p=>p.every(Number.isFinite));
 if(closed&&points.length>1&&(points[0][0]!==points.at(-1)[0]||points[0][1]!==points.at(-1)[1]))points.push(points[0]);
 const seg=[];let total=0,last=-1;
 for(let i=1;i<points.length;i++){
  const [x,y]=points[i-1],[xx,yy]=points[i],dx=xx-x,dy=yy-y,l=Math.hypot(dx,dy);
  if(l>1e-6){seg.push({x,y,dx,dy,l,s:total});total+=l;}
 }
 function project(x,y,near=-1){
  let best=-1,bestScore=Infinity,bestD=Infinity,s=0,lat=0;
  function check(i,penalty=0){
   const {x:a,y:b,dx,dy,l,s:base}=seg[i],qx=x-a,qy=y-b;
   const t=clamp((qx*dx+qy*dy)/(l*l));
   const u=qx-dx*t,v=qy-dy*t,d=u*u+v*v;
   if(d+penalty>=bestScore)return;
   best=i;bestD=d;bestScore=d+penalty;s=base+l*t;lat=(dx*qy-dy*qx)/l;
  }
  if(near>=0&&seg.length>27){
   check(near);
   for(let j=1;j<=12;j++)for(const raw of [near-j,near+j]){
    const i=closed?(raw+seg.length)%seg.length:raw;
    if(i>=0&&i<seg.length)check(i,j*.01);
   }
   if(bestD<2500)return {i:best,s,lat};
  }
  for(let i=0;i<seg.length;i++)check(i);
  return {i:best,s,lat};
 }
 const station=g=>g?.a&&g?.b?project((g.a[0]+g.b[0])/2,(g.a[1]+g.b[1])/2).s:null;
 const startS=station(closed?finish:start)??0,endS=closed?total:(station(finish)??total);
 const elapsedLength=closed?total:Math.max(0,endS-startS);
 return {startS,endS,total,elapsedLength,sample(x,y){
   if(!total)return null;
   const p=project(x,y,last);last=p.i;
   const d=p.s-startS;
   return {s:p.s,lateral:p.lat,progress:closed?((d%total)+total)%total:Math.max(0,Math.min(elapsedLength,d))};
 }};
}
