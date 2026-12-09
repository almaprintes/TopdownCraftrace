import fs from 'node:fs';
import assert from 'node:assert/strict';
import {buildTrackRibbon} from '../src/game/tracks/TrackBuilder.js';
import {prepareRallyCurveTrack} from '../src/game/tracks/rallyCurveContinuity.js';
import {arcadePortableKeys, arcadeRibbonKey, ARCADE_RIBBON_VERSION} from '../src/game/tracks/arcadeRibbonWidth.js';
import {METERS_PER_PX} from '../src/game/cars/speedUnits.js';
import {PHOTO_RALLY_STAGE_IDS, photoRallyAssetTrackId} from '../src/game/tracks/rallyDrivingProfile.js';
import {makeIsoraAsphaltSections,isoraAuthorLaneMarkings} from '../src/game/tracks/isoraAsphalt.js';
import {roadGateEdges,widenAllRaceGates,widenGateToRoad} from '../src/game/tracks/raceGateWidth.js';
import {sampleCollisionLine} from '../src/game/environment/CollisionPenGeometry.js';

const lib=new URL('../src/game/tracks/library/',import.meta.url);
const inlib=p=>new URL(p,lib);
const read=p=>JSON.parse(fs.readFileSync(inlib(p),'utf8'));
const hypot=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const xy=p=>Array.isArray(p)?p:[p.x,p.y];
const orient=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const box=q=>[Math.min(...q.map(p=>p[0])),Math.min(...q.map(p=>p[1])),Math.max(...q.map(p=>p[0])),Math.max(...q.map(p=>p[1]))];
const touches=(a,b,s=0)=>a[0]-s<=b[2]&&b[0]-s<=a[2]&&a[1]-s<=b[3]&&b[1]-s<=a[3];
const crosses=(a,b,c,d)=>touches(box([a,b]),box([c,d]))&&orient(a,b,c)*orient(a,b,d)<=0&&orient(c,d,a)*orient(c,d,b)<=0;
const inside=(p,v)=>{let hit=false;for(let i=0,j=v.length-1;i<v.length;j=i++){const a=v[i],b=v[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])hit=!hit;}return hit;};
const distSeg=(p,a,b)=>{
  const x=b[0]-a[0],y=b[1]-a[1],l=x*x+y*y,u=l?Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[1]-a[1])*y)/l)):0;
  return Math.hypot(p[0]-a[0]-u*x,p[1]-a[1]-u*y);
};
function intersects(q,v,closed,margin=0){
  if(v.some(p=>inside(p,q))||(closed&&q.some(p=>inside(p,v))))return true;
  for(let i=0;i<q.length;i++)for(let j=0;j<v.length-(closed?0:1);j++){
    const a=q[i],b=q[(i+1)%q.length],c=v[j],d=v[(j+1)%v.length];
    if(crosses(a,b,c,d)||margin>0&&Math.min(distSeg(a,c,d),distSeg(b,c,d),distSeg(c,a,b),distSeg(d,a,b))<=margin)return true;
  }
  return false;
}
function index(items,pad=0,cell=360){
  const grid=new Map();
  function visit(b,fn,s=0){
    for(let x=Math.floor((b[0]-s)/cell);x<=Math.floor((b[2]+s)/cell);x++)
      for(let y=Math.floor((b[1]-s)/cell);y<=Math.floor((b[3]+s)/cell);y++)fn(x+':'+y);
  }
  for(const z of items){
    z.b=box(z.q);
    visit(z.b,key=>{const a=grid.get(key)??[];a.push(z);grid.set(key,a);},pad);
  }
  return q=>{
    const b=box(q),out=new Set();
    visit(b,key=>{for(const z of grid.get(key)??[])if(touches(b,z.b,pad))out.add(z);});
    return out;
  };
}
const quads=g=>g.left.slice(0,-1).map((p,i)=>({i,q:[p,g.right[i],g.right[i+1],g.left[i+1]]}));
const shoulder=(g,w,side,i)=>[g[side][i],w[side][i],w[side][i+1],g[side][i+1]];
const paintSafety=.35/METERS_PER_PX; // Includes crisp shoulders/kerbs protruding slightly beyond asphalt.
const mergeSafety=.35/METERS_PER_PX; // Keep margins even if a pair only touches the asphalt in a later bake.
function obstacles(stage){
  const ids=new Set([stage,photoRallyAssetTrackId(stage)]);
  const out=[];
  for(const id of ids){
    const path=`${id}/${id}.environment.json`;
    if(!fs.existsSync(inlib(path)))continue;
    const env=read(path);
    for(const z of env.collisionZones??[]){
      if(z.solid===false||z.points?.length<3)continue;
      if(z.points?.length>=3)out.push({id:z.id,q:z.points.map(xy),closed:true,buffer:paintSafety,chicane:z.appearance==='rally-chicane'});
    }
    for(const z of env.collisionLines??[]){
      if(z.solid===false||z.appearance==='rally-chicane')continue;
      const pts=sampleCollisionLine(z,18).map(xy);
      for(let i=1;i<pts.length;i++)out.push({id:z.id,q:[pts[i-1],pts[i]],closed:false,buffer:paintSafety+Math.max(4,Math.min(36,Number(z.halfThickness)||9))});
    }
  }
  return out;
}
function runs(d,blocked){
  // Distance-aware envelope, not number-of-samples smoothing. Round towards safety.
  const taper=14/METERS_PER_PX, near=new Float64Array(d.length).fill(Infinity);
  for(let i=0,last=-Infinity;i<d.length;i++){if(blocked.has(i))last=d[i];near[i]=d[i]-last;}
  for(let i=d.length-1,next=Infinity;i>=0;i--){if(blocked.has(i))next=d[i];near[i]=Math.min(near[i],next-d[i]);}
  const out=[];
  for(let i=0;i<d.length;i++){
    const u=Math.min(1,near[i]/taper),v=Math.floor(100*u*u*(3-2*u)+1e-8);
    if(v===100)continue;
    const prev=out.at(-1);
    if(prev&&prev[1]===i-1&&prev[2]===v)prev[1]=i;
    else out.push([i,i,v]);
  }
  return out;
}
const summaries=[];
const write=process.argv.includes('--write');
const check=process.argv.includes('--check');
const chosen=process.argv.slice(2).filter(s=>!s.startsWith('--'));
const stages=chosen.length?chosen:PHOTO_RALLY_STAGE_IDS;
for(const id of stages){
  const sourceTrack=read(id+'/track.json');
  const t=prepareRallyCurveTrack(sourceTrack);
  assert(t.closed===false&&(!t.trackShape||t.meta?.stageArcadeRibbon===true),id+' is not an audited open ribbon');
  const g=buildTrackRibbon(t), d=[0];
  for(let i=1;i<g.center.length;i++)d.push(d[i-1]+hypot(xy(g.center[i]),xy(g.center[i-1])));
  const profile={version:ARCADE_RIBBON_VERSION,ribbonKey:arcadeRibbonKey(g.center),portableKeys:arcadePortableKeys(g.center),left:[],right:[]};
  const full=buildTrackRibbon({...t,arcadeWidth:profile});
  const old=quads(g),wide=quads(full),nearRoad=index(wide,mergeSafety);
  const hits=obstacles(id),nearHits=index(hits,Math.max(paintSafety,...hits.map(z=>z.buffer)));
  const blocked={left:new Set([0,d.length-1]),right:new Set([0,d.length-1])};
  const forbid=(side,i)=>{blocked[side].add(i);blocked[side].add(i+1);};
  const IDs=new Set();
  for(let i=0;i<wide.length;i++)for(const side of ['left','right']){
    const q=shoulder(g,full,side,i);
    // Lock just the shoulder that would eat into a solid location, including reused atlas collisions.
    for(const v of nearHits(q))if(intersects(q,v.q,v.closed,v.buffer)){
      forbid(side,i);
      if(v.chicane)forbid(side==='left'?'right':'left',i);
      IDs.add(v.id);
    }
  }
  const risky=[];
  for(const a of wide)for(const b of nearRoad(a.q)){
    if(b.i<=a.i||d[b.i]-d[a.i+1]<15/METERS_PER_PX||!intersects(a.q,b.q,true,mergeSafety))continue;
    // Near coincident passes are kept at original width. Even an existing contact must not grow.
    for(const side of ['left','right']){forbid(side,a.i);forbid(side,b.i);}
    risky.push([a.i,b.i]);
  }
  profile.left=runs(d,blocked.left);profile.right=runs(d,blocked.right);
  const w=buildTrackRibbon({...t,arcadeWidth:profile});
  assert.deepEqual(w.center,g.center,id+' centers and authored width unchanged');
  assert.deepEqual(w.originalEdges,{left:g.left,right:g.right});
  const after=quads(w), final=index(after,mergeSafety);
  assert.equal(arcadeRibbonKey(g.center),profile.ribbonKey);
  let newObstacle=0,newJoin=0;
  for(let i=0;i<after.length;i++)for(const side of ['left','right']){
    if(hypot(w[side][i],g[side][i])<1e-5&&hypot(w[side][i+1],g[side][i+1])<1e-5)continue;
    const q=shoulder(g,w,side,i);
    for(const v of nearHits(q))if(intersects(q,v.q,v.closed,v.buffer))newObstacle++;
  }
  for(const a of after)for(const b of final(a.q)){
    if(b.i<=a.i||d[b.i]-d[a.i+1]<15/METERS_PER_PX||!intersects(a.q,b.q,true,mergeSafety))continue;
    if(!intersects(old[a.i].q,old[b.i].q,true,mergeSafety))newJoin++;
  }
  if(t!==sourceTrack&&hits.length){
    const baseline=quads(buildTrackRibbon(sourceTrack)), before=index(baseline,paintSafety);
    const added=hits.filter(z=>[...final(z.q)].some(q=>intersects(q.q,z.q,z.closed,0))
      &&![...before(z.q)].some(q=>intersects(q.q,z.q,z.closed,0)));
    assert.deepEqual(Array.from(new Set(added.map(z=>z.id))),[],id+' newly overlaps placed scenery');
  }
  assert.equal(newObstacle,0,`${id} new shoulder/solid intersection`);
  assert.equal(newJoin,0,`${id} new ribbon joins`);
  const sections=makeIsoraAsphaltSections(w),orig=makeIsoraAsphaltSections(g);
  assert.deepEqual(isoraAuthorLaneMarkings(sections,w,t),isoraAuthorLaneMarkings(orig,g,t));
  const edge=roadGateEdges(t,w);
  const origGates=widenAllRaceGates(t,g);
  const gates=[origGates.startLine,origGates.finishLine,...(origGates.checkpoints??[])];
  for(const gate of gates){
    const result=widenGateToRoad(gate,edge,{trackWidth:t.trackWidth,preserveCenter:true});
    assert(result.ok,id+' unmatched gate');
    const gg=result.gate;
    assert(Math.abs(gg.a.x+gg.b.x-gate.a.x-gate.b.x)<1e-8&&Math.abs(gg.a.y+gg.b.y-gate.a.y-gate.b.y)<1e-8,id+' gate center changed');
  }
  const pct=w.left.map((l,i)=>Math.min(1,(hypot(l,w.right[i])/g.center[i].width-1)/.25));
  const fullSamples=pct.filter(x=>x>=.9999).length;
  const avgGain=pct.reduce((a,b)=>a+b,0)/pct.length*25;
  summaries.push({id,samples:d.length,fullSamples,pctFull:+(100*fullSamples/d.length).toFixed(2),avgGain:+avgGain.toFixed(2),riskyPairs:risky.length,protectedObjects:[...IDs],gates:gates.length});
  if(write)fs.writeFileSync(inlib(id+'/arcade-width.json'),JSON.stringify(profile)+'\n');
  if(check)assert.deepEqual(read(id+'/arcade-width.json'),profile,id+' stale arcade limits: regenerate the profile');
}
console.log(JSON.stringify(summaries,null,2));
