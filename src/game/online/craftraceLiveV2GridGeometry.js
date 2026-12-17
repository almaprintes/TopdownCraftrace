// LIVE 4 grid geometry shared by the host and Director.
// Use the directed race path, not the underlying undirected artwork.
import {loopPathMetrics,gateOnLoop,sampleLoopAt} from '../tracks/closedCircuitGateOrder.js';
import {roadGateEdges,gateRoadCrossings} from '../tracks/raceGateWidth.js';

const finite=v=>typeof v==='number'&&Number.isFinite(v);
export const live4CompactGridTrack=id=>id==='karting-tenerife'||id==='karting-tenerife-horario';
export function makeLive4StartingGrid({
 start,trackWidth,carScale=1,capacity=4,centerline=null,finishLine=null,
 compact=false,trackShape=null,vehicleVisualScale=1,offlineFullGrid=false,offlineAtlanticGrid=false,offlineSafeGrid=false,offlineClassicGhost=false
}={}){
 if(!start||![start.x,start.y,start.r].every(finite)||
    !Number.isInteger(capacity)||capacity<2||(capacity>4&&!(offlineFullGrid===true&&capacity===17)))throw Error('Invalid start grid');
 const width=Number(trackWidth),scale=Math.max(.35,Math.min(1.5,Number(carScale)||1));
 const visual=compact?Math.max(.35,Math.min(1.5,Number(vehicleVisualScale)||1)):1;
 const carWidth=48*1.35*scale*visual;
 const carLength=96*1.35*scale*visual;
 const parallelGap=(width-2*carWidth)/3;
 const standardParallel=Number.isFinite(width)&&parallelGap>=Math.max(12,carWidth*.18);
 const rowGap=carLength+Math.max(24,carLength*.25);
 // Prefer the actual finish-line intersection with the directed race path.
 let metrics=null,gate=null;
 if(Array.isArray(centerline)&&centerline.length>=3&&finishLine?.a&&finishLine?.b){
   metrics=loopPathMetrics(centerline);
   gate=gateOnLoop(metrics,finishLine);
   if(!gate?.hit||gate.offset>Math.max(50,width*.55))
     throw Error('LIVE 4 finish gate is not aligned with the circuit centerline');
   // Defensive guard: callers passing the base road in the opposite direction
   // must not spawn the entire grid looking away from the finish normal.
   const n=finishLine.normal;
   if(finite(n?.x)&&finite(n?.y)&&gate.tangent.x*n.x+gate.tangent.y*n.y<0){
     metrics=loopPathMetrics(centerline.slice().reverse());
     gate=gateOnLoop(metrics,finishLine);
   }
 }
 const trackAligned=Boolean(metrics&&gate);
 const sampleRow=along=>{
   const s=trackAligned?sampleLoopAt(metrics,gate.routeDistance-along):null;
   const r=s?Math.atan2(s.tangent.y,s.tangent.x):start.r;
   return {x:s?s.x:start.x-Math.cos(r)*(along-90),
     y:s?s.y:start.y-Math.sin(r)*(along-90),r};
 };
 // Tenerife has a narrow nominal road but real authored borders. Measure
 // the full car envelope in each prospective row. Use a smaller parking
 // clearance only when both unscaled cars actually fit inside the asphalt.
 const road=compact&&trackShape?roadGateEdges({trackShape}):null;
 function compactRow(row,rowSpacing=rowGap){
   const p=sampleRow(90+rowSpacing*row),nx=-Math.sin(p.r),ny=Math.cos(p.r);
   let left=-width/2,right=width/2;
   if(road?.source==='bezier'){
     left=-Infinity;right=Infinity;
     for(const d of [-carLength/2,0,carLength/2]){
       const x=p.x+Math.cos(p.r)*d,y=p.y+Math.sin(p.r)*d;
       const hit=gateRoadCrossings({a:{x:x-nx*width,y:y-ny*width},
         b:{x:x+nx*width,y:y+ny*width}},road);
       if(!hit||Math.max(-hit.negative.t,hit.positive.t)>width*1.5)return null;
       left=Math.max(left,hit.negative.t);right=Math.min(right,hit.positive.t);
     }
   }
   const gap=(right-left-2*carWidth)/3;
   if(!Number.isFinite(gap)||gap<2*scale)return null;
   return {first:left+gap+carWidth/2,second:right-gap-carWidth/2};
 }
 if(offlineFullGrid&&capacity===17&&offlineAtlanticGrid){
   if(!trackAligned||road?.source!=='bezier'||!road.closed)throw Error('Atlántico: falta geometría oficial de parrilla');
   return makeAtlanticFullGrid({metrics,sampleRow,road,carWidth,carLength});
 }
 if(offlineFullGrid&&capacity===17&&offlineSafeGrid&&road?.source==='bezier'&&road.closed){
   if(!trackAligned)throw Error('La parrilla completa requiere una META alineada');
   return makeAtlanticFullGrid({metrics,sampleRow,road,carWidth,carLength,allowSingle:true});
 }
 if(offlineFullGrid&&capacity===17){
   if(!trackAligned)throw Error('La parrilla completa requiere una META alineada');
   function place(spacing,span){
     const positions=[];
     let row=0;
     while(positions.length<capacity){
       const along=90+spacing*row;
       if(along+carLength>metrics.total*span)return null;
       const p=sampleRow(along),nx=-Math.sin(p.r),ny=Math.cos(p.r),lane=compactRow(row,spacing);
       const offsets=lane&&positions.length+1<capacity?[lane.first,lane.second]:[0];
       for(const lateral of offsets)positions.push(Object.freeze({x:p.x+nx*lateral,y:p.y+ny*lateral,r:p.r,seat:positions.length}));
       row++;
     }
     for(let i=0;i<positions.length;i++)for(let j=0;j<i;j++)
       if(Math.hypot(positions[i].x-positions[j].x,positions[i].y-positions[j].y)<carWidth*.9)return null;
     return Object.freeze({parallel:true,trackAligned,positions:Object.freeze(positions),gridBackDistance:90+spacing*(row-1)});
   }
   const regular=place(rowGap,.30);
   if(regular)return regular;
   // Only the unrated classic ghost mode can use tighter longitudinal
   // spacing for wide cars. Keep the queue well behind the finish and
   // short of the preceding lap's first checkpoint.
   const packed=offlineClassicGhost?place(carLength+8,.43):null;
   if(packed)return packed;
   throw Error('La parrilla de 17 coches no cabe en este circuito. Elige un coche más compacto.');
 }
 const compactRows=compact?Array.from({length:Math.ceil(capacity/2)},(_,row)=>compactRow(row)):null;
 const compactParallel=Boolean(compactRows?.every(Boolean));
 const parallel=compact?compactParallel:standardParallel;
 const longitudinal=parallel?rowGap:rowGap*1.05;
 const offset=parallel?(carWidth+parallelGap)/2:0;
 const positions=[];
 for(let seat=0;seat<capacity;seat++){
   const row=parallel?Math.floor(seat/2):seat;
   const lateral=parallel?(compactParallel?(seat%2===0?compactRows[row].first:compactRows[row].second):
     (seat%2===0?-offset:offset)):0;
   const p=sampleRow(90+longitudinal*row),r=p.r;
   const nx=-Math.sin(r),ny=Math.cos(r);
   positions.push(Object.freeze({x:p.x+nx*lateral,y:p.y+ny*lateral,r,seat}));
 }
 return Object.freeze({parallel,trackAligned,positions:Object.freeze(positions)});
}

// Atlantic experimental only. Conservative oriented envelope, including
// clearance. Existing Santa Cruz and online grids remain unchanged.
function insideLoop(p,loop){
 let inside=false;
 for(let i=0,j=loop.length-1;i<loop.length;j=i++){
  const a=loop[i],b=loop[j];
  if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)inside=!inside;
 }
 return inside;
}
function boxAt(p,lateral,halfLength,halfWidth){
 const fx=Math.cos(p.r),fy=Math.sin(p.r),nx=-fy,ny=fx;
 return {x:p.x+nx*lateral,y:p.y+ny*lateral,r:p.r,fx,fy,nx,ny,halfLength,halfWidth};
}
function boxOverlap(a,b){
 const dx=b.x-a.x,dy=b.y-a.y;
 for(const [x,y] of [[a.fx,a.fy],[a.nx,a.ny],[b.fx,b.fy],[b.nx,b.ny]]){
  const radius=c=>c.halfLength*Math.abs(c.fx*x+c.fy*y)+c.halfWidth*Math.abs(c.nx*x+c.ny*y);
  if(Math.abs(dx*x+dy*y)>radius(a)+radius(b))return false;
 }
 return true;
}
function boxOnRoad(b,road){
 const onRoad=p=>insideLoop(p,road.left)!==insideLoop(p,road.right);
 for(const u of [-1,0,1])for(const v of [-1,0,1]){
  const x=b.x+b.fx*u*b.halfLength+b.nx*v*b.halfWidth,
    y=b.y+b.fy*u*b.halfLength+b.ny*v*b.halfWidth;
  if(!onRoad({x,y}))return false;
 }
 // Reject any road-edge segment that enters the rectangle, not just corners.
 for(const loop of [road.left,road.right])for(let i=0;i<loop.length;i++){
  const a=loop[i],c=loop[(i+1)%loop.length];
  const x0=(a.x-b.x)*b.fx+(a.y-b.y)*b.fy,y0=(a.x-b.x)*b.nx+(a.y-b.y)*b.ny;
  const dx=(c.x-a.x)*b.fx+(c.y-a.y)*b.fy,dy=(c.x-a.x)*b.nx+(c.y-a.y)*b.ny;
  let lo=0,hi=1;
  for(const [x,d,h] of [[x0,dx,b.halfLength],[y0,dy,b.halfWidth]]){
   if(Math.abs(d)<1e-9){if(Math.abs(x)>h){lo=1;hi=0;break;}}
   else{const t1=(-h-x)/d,t2=(h-x)/d;lo=Math.max(lo,Math.min(t1,t2));hi=Math.min(hi,Math.max(t1,t2));}
   if(lo>hi)break;
  }
  if(lo<=hi)return false;
 }
 return true;
}
export function makeAtlanticFullGrid({metrics,sampleRow,road,carWidth,carLength,allowSingle=false}){
 const boxes=[];let along=90,last=0;
 while(boxes.length<17&&along+carLength<=metrics.total*.30){
  const p=sampleRow(along);let chosen=null;
  for(const mid of [0,-10,10,-20,20,-30,30]){
   const offsets=boxes.length<16?[mid-(carWidth+8)/2,mid+(carWidth+8)/2]:[mid];
   const candidates=offsets.map(offset=>boxAt(p,offset,carLength/2+2,carWidth/2+2));
   if(candidates.some(b=>!boxOnRoad(b,road)||boxes.some(a=>boxOverlap(a,b))))continue;
   if(candidates.length===2&&boxOverlap(candidates[0],candidates[1]))continue;
   chosen=candidates;break;
  }
  // On narrow new circuits a single safe position is preferable to two
  // overlapping cars or a car parked outside the road.
  if(!chosen&&allowSingle){
   for(const mid of [0,-10,10,-20,20,-30,30]){
    const candidate=boxAt(p,mid,carLength/2+2,carWidth/2+2);
    if(boxOnRoad(candidate,road)&&!boxes.some(a=>boxOverlap(a,candidate))){chosen=[candidate];break;}
   }
  }
  if(chosen){boxes.push(...chosen);last=along;along+=carLength+10;}else along+=5;
 }
 if(boxes.length!==17)throw Error((allowSingle?'':'Atlántico: ')+'Este coche no cabe en una parrilla segura de 17. Elige un coche más compacto.');
 return Object.freeze({parallel:true,trackAligned:true,gridBackDistance:last,
  positions:Object.freeze(boxes.map(({x,y,r},seat)=>Object.freeze({x,y,r,seat})))});
}
