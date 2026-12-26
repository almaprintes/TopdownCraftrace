import {METERS_PER_PX} from '../cars/speedUnits.js';
import {isoraGateDistance} from './rallyDrivingProfile.js';

// Display-only road surface: the photograph is scenery, not the asphalt.
// Follow the exact authored ribbon, with extra scenery-only run-in/run-out.
const CHUNK_SEGMENTS=52;
const RUNOUT_PX=720;
const RUNOUT_STEP=24;
const BORDER=0xd4d0c3;
const KERB_RED=0xb13830;
const KERB_WHITE=0xeee7d9;
const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
const noise=seed=>((Math.imul(seed^0x148bba61,2654435761)>>>16)&0xffff)/65535;
const offset=(p,x,y)=>[p[0]+x,p[1]+y];

export function makeIsoraAsphaltSections(geom){
  const n=geom.center.length;
  if(n<2||geom.left.length!==n||geom.right.length!==n)return [];
  const d=new Float64Array(n);
  for(let i=1;i<n;i++){
    const a=geom.center[i-1],b=geom.center[i];
    d[i]=d[i-1]+Math.hypot(b.x-a.x,b.y-a.y);
  }
  let prev=0,next=1;
  const road=geom.center.map((p,i)=>{
    while(prev+1<i&&d[i]-d[prev+1]>=82)prev++;
    while(next+1<n&&d[next]-d[i]<82)next++;
    const a=geom.center[prev],b=geom.center[next];
    const x0=p.x-a.x,y0=p.y-a.y,x1=b.x-p.x,y1=b.y-p.y;
    const turn=Math.atan2(x0*y1-y0*x1,x0*x1+y0*y1);
    const inside=i<3||i>n-4||Math.abs(turn)<.23?0:Math.sign(turn);
    const tone=42+Math.round(2*Math.sin(d[i]/470)+1.4*Math.sin(d[i]/1750));
    return {d:d[i],left:geom.left[i],right:geom.right[i],paintLeft:geom.originalEdges?.left[i]??geom.left[i],paintRight:geom.originalEdges?.right[i]??geom.right[i],tone,inside};
  });
  const extend=(atStart)=>{
    const i=atStart?0:n-1,j=atStart?1:n-2,p=geom.center[i],q=geom.center[j],s=road[i];
    const length=Math.hypot(p.x-q.x,p.y-q.y);
    if(length<.001)return [];
    const items=[];
    for(let delta=RUNOUT_STEP;delta<=RUNOUT_PX;delta+=RUNOUT_STEP){
      const x=(p.x-q.x)*delta/length,y=(p.y-q.y)*delta/length;
      items.push({d:s.d+(atStart?-delta:delta),left:offset(s.left,x,y),right:offset(s.right,x,y),paintLeft:offset(s.paintLeft,x,y),paintRight:offset(s.paintRight,x,y),tone:s.tone,inside:0});
    }
    return atStart?items.reverse():items;
  };
  return [...extend(true),...road,...extend(false)];
}

const gray=n=>(n<<16)|((n+1)<<8)|(n+5);
const points=(s,l,r)=>[mix(s.left,s.right,l),mix(s.left,s.right,r)];
function strip(g,a,b,l,r,color,alpha=1){
  const [a0,a1]=points(a,l,r),[b0,b1]=points(b,l,r);
  g.fillStyle(color,alpha);
  if(g.fillCaptureQuad){g.fillCaptureQuad(a0,a1,b1,b0);return;}
  g.fillTriangle(...a0,...a1,...b1);
  g.fillTriangle(...a0,...b1,...b0);
}
function clipSection(a,b,d){
  const t=(d-a.d)/(b.d-a.d);
  return {left:mix(a.left,b.left,t),right:mix(a.right,b.right,t)};
}
function clipCanonicalSection(a,b,d){
  const t=(d-a.d)/(b.d-a.d);
  return {left:mix(a.paintLeft,b.paintLeft,t),right:mix(a.paintRight,b.paintRight,t)};
}
function pattern(g,a,b,period,paint){
  if(b.d<=a.d)return;
  for(let k=Math.floor(a.d/period);k*period<b.d;k++){
    const lo=Math.max(a.d,k*period),hi=Math.min(b.d,(k+1)*period);
    if(hi>lo)paint(k,lo,hi);
  }
}

// Paint a centre line only where the local ribbon can read as two lanes.
const LANE_MARK_MIN_METERS=6.4;
const LANE_MARK_RESUME_METERS=6.8;
const LANE_MARK_MIN_RUN_METERS=10;
const LANE_DASH_PERIOD=84;
const LANE_DASH_LENGTH=47;

export function isoraLaneMarkingRuns(sections){
  const tags=new Array(sections.length).fill(null);
  let start=-1;
  for(let i=0;i<sections.length;i++){
    const s=sections[i];
    const left=s.paintLeft??s.left,right=s.paintRight??s.right;
    const width=Math.hypot(right[0]-left[0],right[1]-left[1])*METERS_PER_PX;
    if(start<0&&width>=LANE_MARK_RESUME_METERS)start=i;
    const narrow=width<LANE_MARK_MIN_METERS;
    if(start<0||(!narrow&&i<sections.length-1))continue;
    const end=narrow?i-1:i;
    const fromD=sections[start].d,toD=sections[end].d;
    if((toD-fromD)*METERS_PER_PX>=LANE_MARK_MIN_RUN_METERS){
      const run={fromD,toD};
      for(let j=start;j<=end;j++)tags[j]=run;
    }
    start=-1;
  }
  return tags;
}

export function isoraAuthorLaneMarkings(sections,geom,track){
  const authored=track?.meta?.laneMarkingMeters;
  if(!Array.isArray(authored))return isoraLaneMarkingRuns(sections);
  const cumulative=geom.center.map((p,i)=>i===0?0:Math.hypot(p.x-geom.center[i-1].x,p.y-geom.center[i-1].y));
  for(let i=1;i<cumulative.length;i++)cumulative[i]+=cumulative[i-1];
  const start=isoraGateDistance(geom.center,cumulative,track.startLine)??0;
  const finish=isoraGateDistance(geom.center,cumulative,track.finishLine)??cumulative.at(-1);
  const runs=authored.filter(([from,to])=>Number.isFinite(from)&&from>=0&&(to===null||Number.isFinite(to)&&to>from))
    .map(([from,to])=>({fromD:start+from/METERS_PER_PX,toD:to===null?finish:Math.min(finish,start+to/METERS_PER_PX)}));
  return sections.map(s=>runs.find(r=>s.d>=r.fromD&&s.d<=r.toD)??null);
}

// A mandatory full turn reuses part of the same ribbon on the way out.
// Paint its local road as one union of the exact visual strips instead of
// each traversal putting its own shoulder, kerb and edge line across the
// other. This is purely graphics: the geometry and all gates stay unchanged.
export function isoraRoundaboutVisualRange(sections,track){
  const turn=track?.meta?.mandatoryTurns?.find(t=>t.id==='boqueron-roundabout-360');
  if(!turn?.entry?.a||!turn.entry.b||!turn?.exit?.a||!turn.exit.b||sections.length<2)return null;
  const centre=s=>mix(s.left,s.right,.5);
  const nearest=gate=>{
    const point=[(gate.a.x+gate.b.x)/2,(gate.a.y+gate.b.y)/2];
    let best=-1,distance=Infinity;
    for(let i=0;i<sections.length;i++){
      const [x,y]=centre(sections[i]),d=Math.hypot(x-point[0],y-point[1]);
      if(d<distance){best=i;distance=d;}
    }
    return distance<100?best:-1;
  };
  const entry=nearest(turn.entry),exit=nearest(turn.exit);
  if(entry<0||exit<=entry)return null;
  const from=Math.max(0,entry-5),to=Math.min(sections.length-1,exit+5);
  const local=sections.slice(Math.max(0,from-1),Math.min(sections.length-1,to+1)+1);
  const blendM=Number(track?.meta?.curveBlend?.edgeBlendM);
  const formerEdge=Number.isFinite(blendM)&&blendM>0?Math.min(.9,blendM)/METERS_PER_PX:0;
  let x1=Infinity,y1=Infinity,x2=-Infinity,y2=-Infinity;
  for(const s of local)for(const [x,y] of [...points(s,-.021,1.021),...(formerEdge?[s.paintLeft,s.paintRight]:[])]){
    x1=Math.min(x,x1);y1=Math.min(y,y1);x2=Math.max(x,x2);y2=Math.max(y,y2);
  }
  const pad=3+Math.ceil(formerEdge*1.14);
  x1=Math.floor(x1)-pad;y1=Math.floor(y1)-pad;x2=Math.ceil(x2)+pad;y2=Math.ceil(y2)+pad;
  // Never create a large texture for accidental/malformed metadata.
  if(x2-x1>2048||y2-y1>2048)return null;
  return {from,to,local,formerEdge,x1,y1,x2,y2};
}

export function paintIsoraRoundaboutUnion(ctx,local,formerEdge=0){
  const css=color=>'#'+color.toString(16).padStart(6,'0');
  // Same orientation for every triangle, so the nonzero fill makes a union
  // even where routes overlap or a very tight segment folds. One fill per
  // layer: no antialias seams between individual asphalt triangles.
  function triangle(a,b,c){
    if((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])<0)[b,c]=[c,b];
    ctx.moveTo(...a);ctx.lineTo(...b);ctx.lineTo(...c);ctx.closePath();
  }
  const first=mix(local[0].left,local[0].right,.5);
  const last=mix(local.at(-1).left,local.at(-1).right,.5);
  const asphalt=delta=>{
    const gradient=ctx.createLinearGradient(...first,...last);
    gradient.addColorStop(0,css(gray(local[0].tone+delta)));
    gradient.addColorStop(1,css(gray(local.at(-1).tone+delta)));
    return gradient;
  };
  function union(l,r,fill,canonicalMargin=0){
    const edges=s=>{
      if(!canonicalMargin)return points(s,l,r);
      const p={left:s.paintLeft,right:s.paintRight};
      const margin=canonicalMargin/Math.max(1,Math.hypot(p.right[0]-p.left[0],p.right[1]-p.left[1]));
      return points(p,-margin,1+margin);
    };
    ctx.beginPath();
    for(let i=0;i<local.length-1;i++){
      const [a0,a1]=edges(local[i]),[b0,b1]=edges(local[i+1]);
      triangle(a0,a1,b1);triangle(a0,b1,b0);
    }
    ctx.fillStyle=fill;ctx.fill('nonzero');
  }
  ctx.save();
  ctx.globalAlpha=1;
  if(formerEdge){
    ctx.globalAlpha=.42;union(0,1,css(0x80735e),formerEdge*1.14);
    ctx.globalAlpha=.94;union(0,1,css(0x827866),formerEdge);
    ctx.globalAlpha=1;
  }
  union(-.021,1.021,css(0x8c8170));
  union(0,1,asphalt(-5));
  // The white line is only the difference between two nested unions.
  // Therefore it never crosses the drivable junction or cuts the island.
  union(.014,.986,css(BORDER));
  union(.032,.968,asphalt(-5));
  union(.065,.935,asphalt(0));
  ctx.restore();
}

function mountIsoraRoundaboutUnion(scene,range){
  if(scene.captureRoundabout){
    return {capture:()=>scene.captureRoundabout(range.local,range.formerEdge)};
  }
  if(typeof document==='undefined'||!scene.textures?.addCanvas||!scene.add.image)return null;
  const canvas=document.createElement('canvas');
  canvas.width=range.x2-range.x1;canvas.height=range.y2-range.y1;
  const ctx=canvas.getContext('2d');
  if(!ctx)return null;
  ctx.translate(-range.x1,-range.y1);
  paintIsoraRoundaboutUnion(ctx,range.local,range.formerEdge);
  const key='isora-roundabout-union-'+Math.random().toString(36).slice(2);
  scene.textures.addCanvas(key,canvas);
  const image=scene.add.image(range.x1,range.y1,key).setOrigin(0,0).setDepth(-19.9).setVisible(false);
  scene.uiCam?.ignore(image);
  image.once('destroy',()=>scene.textures.remove(key));
  return {chunk:{...range,g:image}};
}

export function paintIsoraAsphaltChunks(scene,geom,track=null){
  const sections=makeIsoraAsphaltSections(geom);
  const laneRuns=isoraAuthorLaneMarkings(sections,geom,track);
  // The rally’s baked backdrop retains the surveyed ribbon. Feather a narrow
  // gravel shoulder over previous edge paint when a curve is locally eased.
  // This strip is visual: no collision, extra asphalt, or gate widening.
  const blendM=Number(track?.meta?.curveBlend?.edgeBlendM);
  const formerEdge=Number.isFinite(blendM)&&blendM>0?Math.min(.9,blendM)/METERS_PER_PX:0;
  const range=isoraRoundaboutVisualRange(sections,track);
  const patch=range?mountIsoraRoundaboutUnion(scene,range):null;
  const chunks=[];
  for(let from=0;from<sections.length-1;from+=CHUNK_SEGMENTS){
    const to=Math.min(sections.length-1,from+CHUNK_SEGMENTS);
    let x1=Infinity,y1=Infinity,x2=-Infinity,y2=-Infinity;
    const g=scene.add.graphics().setDepth(-20).setVisible(false);
    for(let i=from;i<=to;i++){
      const a=sections[i];
      for(const [x,y] of [a.left,a.right]){
        x1=Math.min(x,x1); y1=Math.min(y,y1); x2=Math.max(x,x2); y2=Math.max(y,y2);
      }
      if(i===to||(patch&&i>=range.from&&i<range.to))continue;
      const b=sections[i+1],tone=a.tone;
      // Narrow shoulder and a dark, completely opaque road, no photo bleed.
      if(formerEdge){
        const original=s=>({left:s.paintLeft,right:s.paintRight});
        const ca=original(a),cb=original(b);
        const widthAt=s=>Math.hypot(s.right[0]-s.left[0],s.right[1]-s.left[1]);
        const margin=formerEdge/Math.max(1,Math.min(widthAt(ca),widthAt(cb)));
        strip(g,ca,cb,-margin*1.14,1+margin*1.14,0x80735e,.42);
        strip(g,ca,cb,-margin,1+margin,0x827866,.94);
      }
      strip(g,a,b,-.021,1.021,0x8c8170);
      strip(g,a,b,0,1,gray(tone-5));
      strip(g,a,b,.065,.935,gray(tone));
      strip(g,a,b,.36,.64,gray(tone+2),.48);

      // A dusting of grain, not repetitive raster bands; no extra texture.
      for(let k=0;k<2;k++){
        const side=.075+.85*noise(i*67+k*17+2);
        const [x,y]=mix(mix(a.left,a.right,side),mix(b.left,b.right,side),noise(i*43+k*11+3));
        g.fillStyle(k===0?0xc0ad99:0x151719,k===0?.12:.29);
        g.fillRect(x,y,1+2*noise(i*59+k*29+17),1.25);
      }

      // Paint the regular edges, then a short alternating kerb on the apex.
      strip(g,a,b,.014,.032,BORDER);
      strip(g,a,b,.968,.986,BORDER);
      if(a.inside&&a.inside===b.inside){
        const lo=a.inside===1?-.012:.935,hi=a.inside===1?.065:1.012;
        pattern(g,a,b,21,(k,fromD,toD)=>{
          const s=clipSection(a,b,fromD),t=clipSection(a,b,toD);
          strip(g,s,t,lo,hi,k%2===0?KERB_WHITE:KERB_RED);
        });
      }
      const lane=laneRuns[i];
      if(lane&&lane===laneRuns[i+1])pattern(g,a,b,LANE_DASH_PERIOD,(k,fromD,toD)=>{
        const dashStart=k*LANE_DASH_PERIOD,dashEnd=dashStart+LANE_DASH_LENGTH;
        if(dashStart<lane.fromD||dashEnd>lane.toD)return; // Never leave a half dash on a pinch point.
        const end=Math.min(toD,dashEnd);
        if(end<=fromD)return;
        strip(g,clipCanonicalSection(a,b,fromD),clipCanonicalSection(a,b,end),.489,.511,0xb7b7ad,.88);
      });
    }
    scene.uiCam?.ignore(g);
    chunks.push({g,x1:x1-9,y1:y1-9,x2:x2+9,y2:y2+9});
  }
  if(patch?.chunk)chunks.push(patch.chunk);
  patch?.capture?.();
  return chunks;
}

// Use the same shoulders, asphalt and lane decisions as the live ribbon,
// without mounting Graphics, disabling culling or moving the race camera.
export function paintIsoraAsphaltOnCanvas(ctx,geom,track,scale){
  const colors=new Map();
  const graphics={
    setDepth(){return this;},
    setVisible(){return this;},
    fillStyle(color,alpha){
      if(!colors.has(color))colors.set(color,'#'+color.toString(16).padStart(6,'0'));
      ctx.fillStyle=colors.get(color);
      ctx.globalAlpha=alpha;
    },
    fillCaptureQuad(a,b,c,d){
      ctx.beginPath();
      ctx.moveTo(...a);ctx.lineTo(...b);ctx.lineTo(...c);ctx.lineTo(...d);
      ctx.closePath();ctx.fill();
    },
    fillRect(...rect){ctx.fillRect(...rect);}
  };
  ctx.save();
  try{
    ctx.scale(scale,scale);
    paintIsoraAsphaltChunks({add:{graphics:()=>graphics},captureRoundabout:(local,formerEdge)=>paintIsoraRoundaboutUnion(ctx,local,formerEdge)},geom,track);
  }finally{ctx.restore();}
}
