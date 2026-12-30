import { METERS_PER_PX } from '../cars/speedUnits.js';
import { compileJinamarRoutes } from './compile-route.mjs';

export const JINAMAR_NATIVE_TRACK='jinamar-historico-v1';
// World coordinates are the same game pixels as every stock circuit. No
// vehicle scaling, speed multiplier, or camera convention lives in this adapter.
const frame=Object.freeze({x:-70,y:-185,w:570,h:404});
const toPx=metres=>metres/METERS_PER_PX;
// The local race already has a 3.5 m driveable shoulder with an off-road
// grip penalty. Use that same corridor for checkpoint evidence instead of
// the earlier 0.85 m edge-only tolerance. Online keeps its strict clock.
const shoulderM=3.5;
const internalGate=id=>/^(out|back)-\d+$/.test(id);
export const JINAMAR_ART_FRAME=Object.freeze({
  x:0,y:0,width:toPx(frame.w),height:toPx(frame.h)
});
const project=({x,y})=>({x:toPx(x-frame.x),y:toPx(y-frame.y)});
const worldGate=g=>({...g,a:project(g.a),b:project(g.b),normal:{...g.normal}});
const path=leg=>leg.centerline.map(p=>({...project(p),width:toPx(p.width),s:p.s,z:p.z,surface:p.surface}));
const stitch=(lead,tail)=>[...lead,...tail.slice(1).map(p=>({...p,s:p.s+lead.at(-1).s}))];

export function createJinamarVenue(guide){
  const rules=compileJinamarRoutes(guide);
  const paths=Object.fromEntries(Object.entries(guide.legs).map(([id,leg])=>[id,path(leg)]));
  const seats=Object.fromEntries(rules.map(rule=>{
    const lead=paths[rule.firstLaneId],tail=paths[rule.returnLaneId];
    const gates=rule.gates.map((raw,i)=>{
      const gate=worldGate(raw),successor=rule.gates[i+1];
      if(internalGate(raw.id)&&successor?.traversal===raw.traversal){
        const corridor=paths[raw.traversal].filter(p=>p.s>=raw.s-8&&p.s<=(successor.s??paths[raw.traversal].at(-1).s)+8);
        if(corridor.length>=2)gate.edgeCorridor=corridor;
      }
      return gate;
    });
    const heading=rule.gates[0].normal;
    const spawn={...project(rule.spawn),r:Math.atan2(heading.y,heading.x)};
    const raceCenterline=stitch(lead,tail);
    return [rule.from,{id:rule.from,spawn,gates,raceCenterline,firstLaneId:rule.firstLaneId,
      returnLaneId:rule.returnLaneId,lengthM:raceCenterline.at(-1).s}];
  }));
  return {id:JINAMAR_NATIVE_TRACK,paths,seats,
    bridgeStations:Object.fromEntries(Object.entries(guide.legs).map(([k,leg])=>[k,leg.bridgeStationM])),
    artFrame:JINAMAR_ART_FRAME};
}

export function makeJinamarTrack(venue){
  const A=venue.seats.A;
  const first=A.gates[0];
  return {id:venue.id,key:venue.id,name:'Circuito Islas Canarias · Jinámar',category:'Circuito',
    difficulty:'Alta',lengthLabel:'Larga',closed:true,raceType:'circuit',raceDirection:'forward',
    worldW:Math.ceil(venue.artFrame.width),worldH:Math.ceil(venue.artFrame.height),
    trackWidth:toPx(6.3),grassMargin:toPx(shoulderM),sampleStepPx:18,cellSize:420,shoulderPx:5,
    carScale:1,start:{...A.spawn},centerline:A.raceCenterline,raceCenterline:A.raceCenterline,
    finishAnchor:{...A.raceCenterline[0],r:A.spawn.r},finishLine:first,startLine:null,grid:null,
    checkpoints:[A.gates[20],A.gates.find(g=>g.id==='split')],meta:{
      id:venue.id,hiddenFromTrackSelect:true,carScale:1,trackWidth:toPx(6.3),raceType:'circuit',closed:true}};
}

// Timing advances only at the expected gate; the visual grade is separate.
export const JINAMAR_AI_FINISH_GRACE_MS=25000;
export function makeJinamarClock(seat,{recoverEdge=false}={}){
  const splitIndex=seat.gates.findIndex(g=>g.id==='split');
  return {seat,next:0,passes:0,elapsedMs:null,splitMs:null,px:null,py:null,at:null,
    splitIndex,finishIndex:seat.gates.length-1,missedGate:null,invalid:null,
    recoverEdge,pendingRecovery:null,recoveredGates:[],firstPassIssue:null,gateEvidence:null};
}
function signed(p,g){return (p.x-g.a.x)*g.normal.x+(p.y-g.a.y)*g.normal.y;}
function gateIntersection(a,b,g){
  const u=signed(a,g),v=signed(b,g);
  if(u>0||v<=0||v-u<1e-8)return null;
  const t=-u/(v-u),dx=g.b.x-g.a.x,dy=g.b.y-g.a.y,width=Math.hypot(dx,dy);
  if(width<=1e-8)return null;
  const span=((a.x+(b.x-a.x)*t-g.a.x)*dx+(a.y+(b.y-a.y)*t-g.a.y)*dy)/(width*width);
  const outside=Math.max(0,-span,span-1)*width;
  return {t,span,outside};
}
// Projection onto the ordered lane between this control and the next.
// A planar test against the previous gate's normal incorrectly rejects
// a valid line around a curved section. Chainage is the relevant axis.
function corridorProjection(point,gate,previousS=null,maxTravelM=Infinity){
  const path=gate.edgeCorridor;if(!path?.length)return null;
  let match=null,best=Infinity;
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],dx=b.x-a.x,dy=b.y-a.y,len2=dx*dx+dy*dy;
    if(!len2)continue;
    const t=Math.max(0,Math.min(1,((point.x-a.x)*dx+(point.y-a.y)*dy)/len2));
    const s=a.s+(b.s-a.s)*t;
    // Do not jump longitudinally where a tight bend or the bridge overlaps.
    if(previousS!==null&&Math.abs(s-previousS)>maxTravelM)continue;
    const distance=Math.hypot(point.x-a.x-t*dx,point.y-a.y-t*dy);
    const half=(a.width+(b.width-a.width)*t)/2;
    if(distance<=half+toPx(shoulderM)&&distance<best){best=distance;match={s,distance};}
  }
  return match;
}
function shoulderCrossing(a,b,gate,hit){
  if(!gate.edgeCorridor||hit.outside>toPx(shoulderM))return null;
  const cross={x:a.x+(b.x-a.x)*hit.t,y:a.y+(b.y-a.y)*hit.t};
  const witness=corridorProjection(cross,gate);
  // An extended line alone is not a gate. Require a witness on that lane
  // near its actual station and a continuous physical approach and exit.
  if(!witness||Math.abs(witness.s-gate.s)>5)return null;
  const travel=Math.hypot(b.x-a.x,b.y-a.y)*METERS_PER_PX*2+2;
  const before=corridorProjection(a,gate,witness.s,travel);
  const after=corridorProjection(b,gate,witness.s,travel);
  if(!before||!after||after.s<before.s-.15)return null;
  return after;
}
export function stepJinamarClock(state,point,at,dt,maxSpeed,motionDtMs=0,observeGate=null){
  if(state.elapsedMs!==null||state.invalid||!point||![point.x,point.y,at,dt,maxSpeed].every(Number.isFinite))return;
  const a=state.px===null?state.seat.spawn:{x:state.px,y:state.py};
  const prevAt=state.at??Math.max(0,at-dt);
  state.px=point.x;state.py=point.y;state.at=at;
  // Actual Arcade substeps can be longer than the current render frame due
  // to its fixed-step accumulator. Only the local physics scene supplies
  // motionDtMs: it is neither the race time nor remote telemetry.
  const actualMs=Number.isFinite(motionDtMs)?Math.max(0,Math.min(250,motionDtMs)):0;
  const move=Math.hypot(point.x-a.x,point.y-a.y);
  if(move>maxSpeed*Math.max(.017,dt/1000,actualMs/1000)*1.5+4){
    const g=state.seat.gates[state.next];
    const hit=g&&gateIntersection(a,point,g);
    if(state.recoverEdge&&hit&&hit.outside<=toPx(12))state.gateEvidence={id:g.id,kind:'motion-gap'};
    state.pendingRecovery=null;return;
  }
  // Capture the active pass before gate processing: an accepted split changes
  // the route, but the segment that crossed it still belongs to the old pass.
  const terminalIndex=state.passes===0?state.splitIndex:state.finishIndex;
  // Gates are typically 35 metres apart. The loop also handles adjacent
  // auxiliary bridge checkpoints without counting any gate out of order.
  let last=-1;
  function recoverWithSuccessor(){
    const pending=state.pendingRecovery,g=state.seat.gates[state.next];
    if(!pending)return;
    const proof=g&&pending.id===g.id?corridorProjection(point,g,pending.station,move*METERS_PER_PX*2+2):null;
    if(!proof){
      if(g)state.gateEvidence={id:g.id,kind:'left-corridor',outsideM:pending.outsideM};
      state.pendingRecovery=null;return;
    }
    pending.station=proof.s;
    const successor=state.seat.gates[state.next+1];
    const confirmation=successor&&gateIntersection(a,point,successor);
    if(!confirmation||confirmation.t<=last)return;
    // Consecutive shoulder crossings are normal on gravel. The following
    // gate can confirm the pending one if it has its own directed lane
    // witness. It then becomes pending itself until the next crossing.
    if(confirmation.outside>0&&!shoulderCrossing(a,point,successor,confirmation))return;
    state.recoveredGates.push({id:g.id,at:pending.at,confirmedAt:prevAt+confirmation.t*(at-prevAt)});
    observeGate?.(g,pending.at,true,null,state.passes);
    state.pendingRecovery=null;state.missedGate=null;state.gateEvidence=null;++state.next;
  }
  recoverWithSuccessor();
  for(;state.next<state.seat.gates.length;){
    const g=state.seat.gates[state.next];
    const hit=gateIntersection(a,point,g);
    if(!hit||hit.t<=last)break;
    if(hit.span<0||hit.span>1){
      if(state.recoverEdge){
        const outsideM=hit.outside*METERS_PER_PX;
        const proof=shoulderCrossing(a,point,g,hit);
        // A turn far away can cross the infinite plane of a future gate.
        // That is not a useful near-control warning or diagnostic.
        if(outsideM>12)break;
        state.missedGate={id:g.id,index:state.next};
        if(proof){
          state.pendingRecovery={id:g.id,at:prevAt+hit.t*(at-prevAt),station:proof.s,outsideM};
          state.gateEvidence={id:g.id,kind:'awaiting-next',outsideM};
          last=hit.t;
          const before=state.next;
          recoverWithSuccessor();
          if(state.next!==before)continue;
        }else state.gateEvidence={id:g.id,kind:outsideM>shoulderM?'outside-shoulder':'unverified-lane',outsideM};
      }else if(hit.outside<=toPx(2))state.missedGate={id:g.id,index:state.next};
      break;
    }
    const stamp=prevAt+hit.t*(at-prevAt);
    observeGate?.(g,stamp,true,hit.t,state.passes);
    ++state.next;last=hit.t;state.pendingRecovery=null;state.gateEvidence=null;
    if(state.missedGate&&state.missedGate.index<state.next)state.missedGate=null;
    if(g.id==='split'){state.passes=1;state.splitMs=stamp;}
    if(g.id==='finish'&&state.passes===1){
      state.passes=2;
      if(state.firstPassIssue)state.invalid={...state.firstPassIssue,finishAt:stamp};
      else state.elapsedMs=stamp;
    }
  }
  if(terminalIndex>=0&&state.next<terminalIndex){
    const terminal=state.seat.gates[terminalIndex];
    const hit=gateIntersection(a,point,terminal);
    if(hit&&hit.span>=0&&hit.span<=1){
      observeGate?.(terminal,prevAt+hit.t*(at-prevAt),false,hit.t,state.passes);
      const issue={reason:'missed-checkpoint',at:prevAt+hit.t*(at-prevAt),
        terminal:terminal.id,gateId:state.seat.gates[state.next].id,
        ...(state.gateEvidence?.id===state.seat.gates[state.next].id?{evidence:{...state.gateEvidence}}:{})};
      // The first terminal changes lanes, it is not the final finish. A
      // missed control may stop classification but must not end pass one.
      if(terminal.id==='split'){
        state.firstPassIssue=issue;state.passes=1;state.splitMs=issue.at;
        state.next=terminalIndex+1;state.pendingRecovery=null;state.missedGate=null;state.gateEvidence=null;
      }else state.invalid=state.firstPassIssue??issue;
    }
  }
}

export function jinamarDuelTiming(player,cpu,at){
  if(player.invalid)return {status:'invalid',reason:player.invalid};
  if(player.elapsedMs===null)return {status:'racing'};
  if(cpu.elapsedMs!==null)return {status:'finished',winner:player.elapsedMs<=cpu.elapsedMs?'player':'cpu1'};
  if(cpu.invalid||at-player.elapsedMs>=JINAMAR_AI_FINISH_GRACE_MS)
    return {status:'finished',winner:'player',rivalDnf:true};
  return {status:'waiting',remainingMs:Math.max(0,JINAMAR_AI_FINISH_GRACE_MS-(at-player.elapsedMs))};
}

const bridgeSegmentsByVenue=new WeakMap();
function bridgeSegments(venue){
  let rows=bridgeSegmentsByVenue.get(venue);
  if(rows)return rows;
  rows=Object.entries(venue.paths).map(([lane,path])=>{
    const station=venue.bridgeStations[lane],segments=[];
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i];
      if(b.s<station-48||a.s>station+48)continue;
      const dx=b.x-a.x,dy=b.y-a.y,len2=dx*dx+dy*dy;
      if(len2>0)segments.push({a,b,dx,dy,len2});
    }
    return {lane,segments};
  });
  bridgeSegmentsByVenue.set(venue,rows);
  return rows;
}
function nearestBridgeSegment(segments,point){
  let result=null,best2=Infinity;
  for(const seg of segments){
    const {a,b,dx,dy,len2}=seg;
    const t=Math.max(0,Math.min(1,((point.x-a.x)*dx+(point.y-a.y)*dy)/len2));
    const distance2=(point.x-a.x-dx*t)**2+(point.y-a.y-dy*t)**2;
    if(distance2<best2){
      best2=distance2;
      result={distance:Math.sqrt(distance2),z:a.z+(b.z-a.z)*t,dx,dy,length:Math.sqrt(len2)};
    }
  }
  return result;
}
export function routeGrade(venue,state,point){
  if(!point||![point.x,point.y].every(Number.isFinite))return 0;
  // Rendering tracks the physical approach; a missed split can leave race
  // passes stale. Do not use any of the clock's gate or pass state here.
  const visual=state.bridgeVisual??={lane:null,x:null,y:null};
  let vx=visual.x===null?0:point.x-visual.x,vy=visual.y===null?0:point.y-visual.y;
  visual.x=point.x;visual.y=point.y;
  let movement=Math.hypot(vx,vy);
  if(movement>toPx(12))visual.lane=null;
  if(movement<toPx(.07)||movement>toPx(12)){
    vx=Number.isFinite(point.rotation)?Math.cos(point.rotation):0;
    vy=Number.isFinite(point.rotation)?Math.sin(point.rotation):0;
    movement=Math.hypot(vx,vy);
  }
  const nearby=bridgeSegments(venue).flatMap(({lane,segments})=>{
    const match=nearestBridgeSegment(segments,point);
    return match&&match.distance<=toPx(12)?[{lane,...match}]:[];
  }).sort((a,b)=>a.distance-b.distance);
  if(!nearby.length){visual.lane=null;return 0;}
  const [closest,other]=nearby;
  let selected=closest;
  if(other&&other.distance-closest.distance<=toPx(4.5)){
    // Stay on the approach at the crossing. If initialized at the exact
    // overlap, use the geometry of the travel heading, in either direction.
    selected=nearby.find(p=>p.lane===visual.lane);
    if(!selected&&movement){
      const alignment=p=>Math.abs(p.dx*vx+p.dy*vy)/(p.length*movement);
      if(Math.abs(alignment(closest)-alignment(other))>.12)
        selected=alignment(closest)>alignment(other)?closest:other;
    }
    selected??=nearby.find(p=>p.lane===state.seat?.firstLaneId)??closest;
  }
  visual.lane=selected.lane;
  return selected.z;
}
