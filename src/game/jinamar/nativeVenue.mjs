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
    return [rule.from,{id:rule.from,spawn,gates,raceCenterline,localLanes:[lead,tail],localBridgeStations:[guide.legs[rule.firstLaneId].bridgeStationM,guide.legs[rule.returnLaneId].bridgeStationM],firstLaneId:rule.firstLaneId,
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
  if(recoverEdge&&seat.localLanes){
    // Strategic local milestones, not the dozens of narrow geometric gates
    // used by the legacy network protocol. Progress between them is checked
    // against the same ordered lane; terminals remain exact.
    const gates=[];
    for(const [pass,prefix] of ['out','back'].entries()){
      const lane=seat.localLanes[pass],length=lane.at(-1).s;
      const candidates=seat.gates.filter(g=>g.id.startsWith(prefix+'-'));
      const stations=[length*.20,length*.45,length*.7,length*.9];
      // Preserve coverage of both sides of the actual grade-separated bridge.
      const bridge=[-14,14].map(offset=>candidates.reduce((a,b)=>Math.abs(a.s-seat.localBridgeStations[pass]-offset)<Math.abs(b.s-seat.localBridgeStations[pass]-offset)?a:b));
      const selected=new Set([...stations.map(st=>candidates.reduce((a,b)=>Math.abs(a.s-st)<Math.abs(b.s-st)?a:b)),...bridge]);
      gates.push(seat.gates.find(g=>g.id===(pass===0?'start':'split')),
        ...[...selected].sort((a,b)=>a.s-b.s).map((g,i)=>({...g,id:prefix+'-'+i,sourceGateId:g.id})));
    }
    gates.push(seat.gates.at(-1));
    seat={...seat,gates};
  }
  const splitIndex=seat.gates.findIndex(g=>g.id==='split');
  return {seat,next:0,passes:0,elapsedMs:null,splitMs:null,px:null,py:null,at:null,
    splitIndex,finishIndex:seat.gates.length-1,missedGate:null,invalid:null,
    recoverEdge,pendingRecovery:null,recoveredGates:[],firstPassIssue:null,gateEvidence:null,
    continuity:recoverEdge&&seat.localLanes?{s:0,frontier:0,gap:false}:null};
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
// Local route coverage is monotonically earned through bounded physical
// movement on the current lane. A brief spin or off-road excursion is not
// itself a missed checkpoint; a shortcut cannot advance the uncovered route.
const localRejoinM=6;
function localProjection(path,point,priorS,maxTravelM){
  let lo=1,hi=path.length-1;
  while(lo<hi){const mid=(lo+hi)>>1;if(path[mid].s<priorS-maxTravelM)lo=mid+1;else hi=mid;}
  let best=null,score=Infinity;
  for(let i=lo;i<path.length&&path[i-1].s<=priorS+maxTravelM;i++){
    const a=path[i-1],b=path[i],dx=b.x-a.x,dy=b.y-a.y,len2=dx*dx+dy*dy;
    if(!len2)continue;
    const t=Math.max(0,Math.min(1,((point.x-a.x)*dx+(point.y-a.y)*dy)/len2));
    const s=a.s+(b.s-a.s)*t;
    if(Math.abs(s-priorS)>maxTravelM)continue;
    const distance=Math.hypot(point.x-a.x-dx*t,point.y-a.y-dy*t);
    const half=(a.width+(b.width-a.width)*t)/2;
    if(distance>half+toPx(shoulderM))continue;
    // At ambiguous hairpins/bridge crossings prefer the nearby chainage.
    const cost=distance+toPx(Math.abs(s-priorS)*.01);
    if(cost<score){score=cost;best={s,distance};}
  }
  return best;
}
function stepLocalContinuity(state,a,point,prevAt,at,observeGate){
  const c=state.continuity,gates=state.seat.gates;
  let from=a,fromAt=prevAt;
  if(state.next===0){
    const start=gates[0],hit=gateIntersection(a,point,start);
    if(!hit||hit.outside>0)return;
    from={x:a.x+(point.x-a.x)*hit.t,y:a.y+(point.y-a.y)*hit.t};
    fromAt=prevAt+(at-prevAt)*hit.t;
    observeGate?.(start,fromAt,true,hit.t,0);state.next=1;
  }
  const pass=state.passes,path=state.seat.localLanes[pass];
  if(!path)return;
  const terminalIndex=pass===0?state.splitIndex:state.finishIndex;
  const terminal=gates[terminalIndex],hit=gateIntersection(from,point,terminal);
  const crosses=hit&&hit.outside===0;
  const end=crosses?{x:from.x+(point.x-from.x)*hit.t,y:from.y+(point.y-from.y)*hit.t}:point;
  const endAt=crosses?fromAt+(at-fromAt)*hit.t:at;
  const travel=Math.hypot(end.x-from.x,end.y-from.y)*METERS_PER_PX;
  if(travel<.001&&!crosses)return;
  const previous=c.s;
  const match=localProjection(path,end,previous,c.gap?localRejoinM:Math.max(2.5,travel*2+.45));
  if(match){
    c.s=match.s;c.frontier=Math.max(c.frontier,match.s);c.gap=false;
    state.missedGate=null;state.gateEvidence=null;
    while(state.next<terminalIndex&&gates[state.next].s<=c.frontier){
      const g=gates[state.next++];
      const f=match.s>previous?Math.max(0,Math.min(1,(g.s-previous)/(match.s-previous))):1;
      observeGate?.(g,fromAt+(endAt-fromAt)*f,true,null,pass);
    }
  }else if(travel>.01||crosses){
    c.gap=true;
    const g=gates[state.next];
    state.gateEvidence={id:g.id,kind:'route-gap',stationM:c.frontier};
    // Do not constantly flash a warning for tiny transient slips. A gap
    // lasting until a terminal still produces a meaningful diagnosis.
  }
  if(!crosses)return;
  // The actual directed terminal crossing is still obligatory. Coverage
  // must extend to its end, not just to the previous sparse milestone.
  const valid=state.next===terminalIndex&&c.frontier>=path.at(-1).s-2.5&&!c.gap;
  observeGate?.(terminal,endAt,valid,hit.t,pass);
  const issue=valid?null:{reason:'missed-checkpoint',at:endAt,terminal:terminal.id,
    gateId:gates[state.next]?.id??terminal.id,evidence:{kind:'route-gap',stationM:c.frontier}};
  state.next=terminalIndex+1;
  if(pass===0){
    state.firstPassIssue=issue;state.splitMs=endAt;state.passes=1;
    state.continuity={s:0,frontier:0,gap:false};state.gateEvidence=null;state.missedGate=null;
    // One physical update can extend a few metres into the next lane.
    const next=localProjection(state.seat.localLanes[1],point,0,Math.hypot(point.x-end.x,point.y-end.y)*METERS_PER_PX*2+.45);
    if(next){state.continuity.s=next.s;state.continuity.frontier=next.s;}
  }else{
    state.passes=2;
    if(state.firstPassIssue||issue)state.invalid={...(state.firstPassIssue??issue),finishAt:endAt};
    else state.elapsedMs=endAt;
  }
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
    state.pendingRecovery=null;
    if(state.continuity)state.continuity.gap=true;
    return;
  }
  if(state.continuity){stepLocalContinuity(state,a,point,prevAt,at,observeGate);return;}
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
