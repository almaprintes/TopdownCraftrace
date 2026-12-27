import { pxToMeters, metersToPx } from '../cars/speedUnits.js';

const STEP_M = 2;
const HALF_CHORD_M = 6;
const MAX_LEAD_M = 185;
const DEG = 180 / Math.PI;
const angleDifference = (a,b) => Math.atan2(Math.sin(b-a),Math.cos(b-a)) * DEG;

const wrapDistance=(m,length)=>((m%length)+length)%length;
const point=(p)=>({x:p.x??p[0],y:p.y??p[1]});

// Keep the authored travel direction, with a real closing segment only for
// closed tracks. Circuit cues are independent of timing/record identifiers.
export function pacenoteCircuitMetrics(center,metrics) {
  if(center.length<3||metrics?.cum?.length!==center.length)return null;
  const samples=center.map(point);
  const a=samples[0],b=samples.at(-1),seam=Math.hypot(a.x-b.x,a.y-b.y);
  const cum=[...metrics.cum];
  if(seam>1e-6){samples.push({...a});cum.push(cum.at(-1)+seam);}
  return {center:samples,metrics:{cum,stageFrom:0,stageTo:cum.at(-1),loop:true}};
}

// Find the shortest continuous piece of this bend that accumulates the
// requested angle. The distance between samples (including quiet parts)
// counts, so one sharp digitised vertex cannot turn a sweeper into a hairpin.
function turnSpan(samples,degrees){
  let sum=0,left=0,best=Infinity;
  for(let right=0;right<samples.length;right++){
    sum+=samples[right][1];
    while(left<right&&sum-samples[left][1]>=degrees)sum-=samples[left++][1];
    if(sum>=degrees){
      const last=samples[right][1];
      best=Math.min(best,samples[right][0]-samples[left][0]+STEP_M*
        Math.max(0,1-(sum-degrees)/last));
    }
  }
  return best;
}

function measuredBend(bend){
  const turnDeg=Math.round(bend.total*10)/10;
  const span125=turnSpan(bend.samples,125),radius50=turnSpan(bend.samples,50)/(50/DEG);
  const radius75=turnSpan(bend.samples,75)/(75/DEG);
  // Red means a tight major change of heading, not just a reversal:
  // a compact right angle also demands strong braking. Require sustained
  // curvature through 75° (about 46 m of road at R=35 m), not one vertex.
  // Keep the existing compact-reversal rule and exclude complete carousels.
  const compactCorner=bend.total>=75&&radius75<=35;
  const compactReversal=bend.total>=135&&span125<=90;
  const severity=bend.total<=240&&(compactCorner||compactReversal)?'hairpin':
    (bend.total>=68&&radius50<=58)||(bend.total>=50&&radius50<=29)?'tight':'bend';
  return {severity,turnDeg,span125M:Number.isFinite(span125)?Math.round(span125*10)/10:null,
    radius50M:Number.isFinite(radius50)?Math.round(radius50*10)/10:null,
    radius75M:Number.isFinite(radius75)?Math.round(radius75*10)/10:null};
}

export function pacenotePresence(kmh){
  const speed=Math.max(0,Number(kmh)||0);
  // Speed is visual only: bounded, smooth gain rather than an alarm or
  // a hidden braking recommendation. Never changes the curve's colour.
  const mix=Math.max(0,Math.min(1,(speed-46)/80));
  return Math.round(mix*20)/20;
}

// Measure the actual playable centreline. A moving heading chord rejects
// digitizing noise before grouping changes of direction. For a closed road
// take context on both sides of the lap seam; an apex can straddle the line.
export function buildRallyPacenotes(center,metrics,worldScale=1) {
  const {cum,stageFrom,stageTo,loop=false}=metrics??{};
  if (!(center?.length>=2)||cum?.length!==center.length||
      !Number.isFinite(stageFrom)||!(stageTo>stageFrom)||!(worldScale>0))return [];
  const route=rallyPacenoteTrack(center,metrics,worldScale);
  const {length}=route;
  const pad=loop?Math.min(140,Math.floor(length/2/STEP_M)*STEP_M):0;
  const points=[];
  for(let m=-pad;m<=length+pad;m+=STEP_M)points.push(route.at(m));
  const half=HALF_CHORD_M/STEP_M;
  const headings=[];
  for(let i=0;i<points.length;i++){
    const [a,b]=[points[Math.max(0,i-half)],points[Math.min(points.length-1,i+half)]];
    headings.push(Math.atan2(b.y-a.y,b.x-a.x));
  }

  const notes = [];
  let bend = null;
  const finish = () => {
    if (!bend) return;
    if (bend.total >= 31 && bend.peak >= 0.85 && bend.end-bend.enter >= 6) {
      // Phaser world y points down: increasing heading means a right turn.
      if(!loop||(bend.enter>=0&&bend.enter<length))
        notes.push({enter:bend.enter,end:bend.end,direction:bend.sign>0?'right':'left',...measuredBend(bend)});
    }
    bend = null;
  };
  for (let i=1;i<headings.length;i++) {
    const turn = angleDifference(headings[i-1],headings[i]);
    const m=i*STEP_M-pad, magnitude=Math.abs(turn), sign=Math.sign(turn);
    if (bend && (m-bend.end > 8 || (magnitude>=1 && bend.sign!==sign))) finish();
    if (magnitude<1) continue;
    if (!bend) bend={sign,enter:m-STEP_M,total:0,peak:0,end:m,samples:[]};
    bend.end=m;
    bend.total+=magnitude;
    bend.samples.push([m,magnitude]);
    bend.peak=Math.max(bend.peak,magnitude/STEP_M);
  }
  finish();
  // Small authored irregularities can split a continuous right-angle into
  // two same-direction notes. Corroborate an amber note with a second
  // measurement: a 44 m window, headings from a shorter ±4 m chord,
  // >=85° net turning and <=5° opposing yaw. Require >=40° of that turn
  // inside the actual note (not just a neighbouring tight corner).
  const shortHeadings=points.map((_,i)=>{
    const a=points[Math.max(0,i-2)],b=points[Math.min(points.length-1,i+2)];
    return Math.atan2(b.y-a.y,b.x-a.x);
  });
  const shortTurns=shortHeadings.slice(1).map((a,i)=>angleDifference(shortHeadings[i],a));
  const window=22;
  for(const note of notes){
    if(note.severity!=='tight'||note.turnDeg<50||note.turnDeg>240)continue;
    const sign=note.direction==='right'?1:-1;
    const first=Math.max(0,Math.floor((note.enter+pad)/STEP_M)-window);
    const last=Math.min(shortTurns.length-window,Math.ceil((note.end+pad)/STEP_M));
    let best=null;
    for(let i=first;i<=last;i++){
      let total=0,opposing=0,inside=0;
      for(let j=i;j<i+window;j++){
        const turn=shortTurns[j]*sign,m=(j+1)*STEP_M-pad;
        total+=turn;
        if(turn<0)opposing-=turn;
        if(m>=note.enter&&m<=note.end)inside+=turn;
      }
      if(total>=85&&total<=220&&opposing<=5&&inside>=40&&(!best||total>best.total))
        best={total,opposing,inside};
    }
    if(best){
      note.severity='hairpin';
      note.contextTurnDeg=Math.round(best.total*10)/10;
      note.contextOpposingDeg=Math.round(best.opposing*10)/10;
      note.contextInsideDeg=Math.round(best.inside*10)/10;
    }
  }
  return notes;
}

// Called with the existing HUD progress. No extra position search or timer.
export function upcomingRallyPacenote(notes,meters,kmh,held=null,loopLength=0,mode=null) {
  if (!notes?.length || !Number.isFinite(meters) || !Number.isFinite(kmh)) return null;
  if(loopLength>0)meters=wrapDistance(meters,loopLength);
  let lo=0, hi=notes.length;
  while (lo<hi) {
    const mid=(lo+hi)>>1;
    if (notes[mid].enter < meters-2) lo=mid+1; else hi=mid;
  }
  const wraps=lo>=notes.length&&loopLength>0;
  const note=wraps?notes[0]:notes[lo];
  const keep=()=>mode?.keepAtEntry&&held&&meters>=held.enter&&meters<=Math.min(held.end,held.enter+mode.keepAtEntry)
    ? {note:held,meters:0}:null;
  if (!note) return keep();
  const distance=Math.max(0,note.enter-meters+(wraps?loopLength:0));
  const speed=Math.max(0,kmh)/3.6;
  const extra=note.severity==='hairpin'?1.3:note.severity==='tight'?0.75:0;
  const lead=Math.min(MAX_LEAD_M,Math.max(mode?.minimumLead??28,speed*(2.9+extra)+18*pacenotePresence(kmh)));
  if (distance>lead && !(held===note && distance<=MAX_LEAD_M)) return keep();
  return {note,meters:Math.ceil(distance/5)*5};
}

// Sample the same open stage centreline from which the cues are derived.
export function rallyPacenoteTrack(center,{cum,stageFrom,stageTo,loop=false},worldScale=1) {
  center=center.map(point);
  const length=pxToMeters(stageTo-stageFrom)/worldScale;
  const at=(meters)=>{
    const d=stageFrom+metersToPx(loop?wrapDistance(meters,length):Math.min(length,Math.max(0,meters)))*worldScale;
    let lo=0, hi=cum.length-1;
    while(hi-lo>1){
      const mid=(hi+lo)>>1;
      if(cum[mid]<=d)lo=mid;else hi=mid;
    }
    const a=center[lo],b=center[hi],t=Math.min(1,Math.max(0,(d-cum[lo])/Math.max(1e-6,cum[hi]-cum[lo])));
    return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};
  };
  // The HUD's cached nearest sample keeps the search local even at hairpins;
  // interpolation on adjacent segments removes jumps between authored nodes.
  const project=(x,y,index)=>{
    let best=Infinity,atDistance=stageFrom;
    const segments=center.length-1;
    for(let k=index-3;k<=index+3;k++){
      const i=loop?((k%segments)+segments)%segments:k;
      if(i<0||i>=segments)continue;
      const a=center[i],b=center[i+1],dx=b.x-a.x,dy=b.y-a.y;
      const t=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/Math.max(1e-6,dx*dx+dy*dy)));
      const d=(x-a.x-dx*t)**2+(y-a.y-dy*t)**2;
      if(d<best){best=d;atDistance=cum[i]+(cum[i+1]-cum[i])*t;}
    }
    return pxToMeters(atDistance-stageFrom)/worldScale;
  };
  function timedProjector(checkpoints=[]){
    const cuts=[stageFrom,...checkpoints.filter(d=>d>stageFrom&&d<stageTo).sort((a,b)=>a-b),stageTo];
    const segmentAt=d=>{
      let lo=0,hi=cum.length-1;
      while(hi-lo>1){const mid=(lo+hi)>>1;if(cum[mid]<=d)lo=mid;else hi=mid;}
      return lo;
    };
    let segment=null,previous=-1;
    return (x,y,checkpoint=0)=>{
      const phase=Math.max(0,Math.min(cuts.length-2,Math.trunc(Number(checkpoint)||0)));
      const from=cuts[phase],to=cuts[phase+1];
      const first=segmentAt(from),last=segmentAt(to);
      const reuse=phase===previous&&segment!==null;
      // Never match a bend from a different timed sector, even when two
      // branches overlap. Search the current sector only once per gate.
      const lo=reuse?Math.max(first,segment-28):first;
      const hi=reuse?Math.min(last,segment+28):last;
      let error=Infinity,distance=from,best=lo;
      for(let i=lo;i<=hi;i++){
        const a=center[i],b=center[i+1],dx=b.x-a.x,dy=b.y-a.y,ds=cum[i+1]-cum[i];
        if(!(ds>1e-6))continue;
        const t=Math.max(Math.max(0,(from-cum[i])/ds),Math.min(Math.min(1,(to-cum[i])/ds),
          ((x-a.x)*dx+(y-a.y)*dy)/(ds*ds)));
        const d=(x-a.x-dx*t)**2+(y-a.y-dy*t)**2;
        if(d<error){error=d;distance=cum[i]+ds*t;best=i;}
      }
      segment=best;previous=phase;
      return pxToMeters(distance-stageFrom)/worldScale;
    };
  }
  return {length,at,project,timedProjector,worldScale,loop};
}

// Draw a miniature trace of the NEXT bend with its real map orientation.
// No mirrored glyphs and no dependency on where the vehicle nose is pointing.
export function rallyPacenoteArrow(route,note) {
  const start=route.loop?note.enter-7:Math.max(0,note.enter-7);
  const end=route.loop?note.end+5:Math.min(route.length,note.end+5);
  const points=Array.from({length:17},(_,i)=>route.at(start+(end-start)*i/16));
  const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
  const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
  const k=52/Math.max(1,x1-x0,y1-y0);
  const line=points.map(p=>({x:(p.x-(x0+x1)/2)*k,y:(p.y-(y0+y1)/2)*k}));
  const tip=line.at(-1),pre=route.at(end-4),post=points.at(-1);
  const theta=Math.atan2(post.y-pre.y,post.x-pre.x);
  const wing=sign=>({x:tip.x-13*Math.cos(theta+sign*.62),y:tip.y-13*Math.sin(theta+sign*.62)});
  return {line,head:[wing(1),tip,wing(-1)]};
}
