/* PrediSync v0.23 MEM browser port, published for the CraftRace DEV online beta. */
'use strict';
const WINDOW=.85,DELAY=280,MAX_ROWS=3000;
const lerp=(a,b,f)=>a+(b-a)*f;
const norm=(x,y)=>Math.hypot(x,y);
const finite=Number.isFinite;
let gates=[],rows=[],groups=new Map(),epoch,last=null,sector=0,broken=false;
function center(points){
 let x=0,y=0;
 for(const p of points){x+=p[0];y+=p[1];}
 x/=points.length;y/=points.length;
 for(let i=0;i<100;i++){
  let wx=0,wy=0,w=0;
  for(const p of points){const a=1/Math.max(1e-7,norm(p[0]-x,p[1]-y));wx+=a*p[0];wy+=a*p[1];w+=a;}
  wx/=w;wy/=w;
  if(norm(wx-x,wy-y)<1e-7)return [wx,wy];
  x=wx;y=wy;
 }
 return [x,y];
}
function ahead(row,at){
 let lo=0,hi=rows.length-1;
 while(lo<hi){const mid=(lo+hi)>>1;if(rows[mid].s<at)lo=mid+1;else hi=mid;}
 const b=rows[lo],a=rows[lo-1];
 if(!a||!b||b.s<at||a.s>at||b.s-a.s>.46||row.epoch!==a.epoch||
    (a.lap!==b.lap&&b.lap!==a.lap+1))return null;
 const f=(at-a.s)/(b.s-a.s);
 return [lerp(a.x,b.x,f),lerp(a.y,b.y,f),lerp(a.vx,b.vx,f),lerp(a.vy,b.vy,f)];
}
function forecast(q,dt,lookup=groups,interpolate=ahead){
 const candidates=[],weight=.3*(1-Math.exp(-dt/.3));
 if(!q.broken)for(let l=Math.max(0,q.lap-5);l<q.lap;l++){
  let best=null,low=Infinity;
  for(const row of lookup.get(l+':'+q.sector)||[]){
   if(row.broken||row.s+dt>q.s)continue;
   const cost=(row.x-q.x)**2+(row.y-q.y)**2+.09*((row.vx-q.vx)**2+(row.vy-q.vy)**2);
   if(cost<low){low=cost;best=row;}
  }
  if(best){
   const b=interpolate(best,best.s+dt);if(!b)continue;
   candidates.push([q.x+b[0]-best.x+(q.vx-best.vx)*weight,q.y+b[1]-best.y+(q.vy-best.vy)*weight]);
  }
 }
 return candidates.length?{position:center(candidates),memory:true}
  :{position:[q.x+q.vx*dt,q.y+q.vy*dt],memory:false};
}
function cross(g,a,b){
 const [x,y]=g.a,[xx,yy]=g.b,[nx,ny]=g.normal;
 const d0=(a.x-x)*nx+(a.y-y)*ny,d1=(b.x-x)*nx+(b.y-y)*ny;
 if(!(d0<=0&&d1>0))return false;
 const f=-d0/(d1-d0),gx=xx-x,gy=yy-y;
 const u=((lerp(a.x,b.x,f)-x)*gx+(lerp(a.y,b.y,f)-y)*gy)/(gx*gx+gy*gy);
 return u>=0&&u<=1;
}
function clear(){rows=[];groups=new Map();last=null;sector=0;broken=false;}
function push([t,gen,tick,lap,x,y,a,speed]){
 if(![t,tick,lap,x,y,a,speed].every(finite)||!Number.isInteger(lap)||lap<0||lap>31||speed<0)return;
 if(epoch!==gen){epoch=gen;clear();broken=lap!==0;}
 if(last&&tick<=last.tick)return;
 const s=tick/60,dt=last?s-last.s:0;
 const row={x,y,a,s,t,tick,lap,sector:0,epoch:gen,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,broken};
 if(last){
  const dx=x-last.x,dy=y-last.y,travel=norm(dx,dy);
  // Online has scalar speed, not vx/vy. Use the recent displacement
  // direction when its tick interval and motion are credible.
  if(dt>=.035&&dt<=.42&&travel>.025&&travel<=Math.max(1,speed*dt*2.7)){
   row.vx=speed*dx/travel;row.vy=speed*dy/travel;
  }
  if(lap!==last.lap){sector=0;broken=lap!==last.lap+1||dt>.65;}
  else if(gates[sector]&&cross(gates[sector],last,row))sector++;
  else if(dt>.65&&gates[sector])broken=true;
 }
 row.sector=sector;row.broken=broken;
 last=row;
 if(rows.length>=MAX_ROWS){
  // Drop only oldest observations. Do not reset the current lap or sector
  // when a longer event reaches the memory budget.
  rows.splice(0,512);groups=new Map();
  for(const old of rows){
   const key=old.lap+':'+old.sector;
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push(old);
  }
 }
 rows.push(row);
 const key=lap+':'+sector;
 if(!groups.has(key))groups.set(key,[]);
 groups.get(key).push(row);
}
self.onmessage=({data})=>{
 try{
  if(data.kind==='init'){
   clear();epoch=null;
   const m=data.metresPerPx;
   gates=(data.checkpoints||[]).filter(g=>g?.a?.every(finite)&&g?.b?.every(finite)&&g?.normal?.every(finite))
    .map(g=>({a:g.a.map(v=>v*m),b:g.b.map(v=>v*m),normal:g.normal}));return;
  }
  if(data.kind==='pose'){push(data.pose);return;}
  if(data.kind!=='sample')return;
  const start=performance.now(),now=data.t,dt=last?(now-last.t-DELAY)/1000:0;
  let candidates=null,memory=false;
  if(last&&dt>0&&dt<=WINDOW){
   const q=forecast(last,dt);memory=q.memory;
   const p=[...q.position,last.a],linear=[last.x+last.vx*dt,last.y+last.vy*dt,last.a];
   candidates=[linear,p,linear];
  }
  self.postMessage({id:data.id,t:now,candidates,model:'v0.23',memory,cpuMs:performance.now()-start});
 }catch{if(data.kind==='sample')self.postMessage({id:data.id,t:data.t,candidates:null,model:'v0.23',memory:false,cpuMs:null});}
};
