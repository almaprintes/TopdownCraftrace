import { METERS_PER_PX } from '../cars/speedUnits.js';
import { compileJinamarRoutes } from './compile-route.mjs';

export const JINAMAR_NATIVE_TRACK='jinamar-historico-v1';
// World coordinates are the same game pixels as every stock circuit. No
// vehicle scaling, speed multiplier, or camera convention lives in this adapter.
const frame=Object.freeze({x:-70,y:-185,w:570,h:404});
const toPx=metres=>metres/METERS_PER_PX;
export const JINAMAR_ART_FRAME=Object.freeze({
  x:0,y:0,width:toPx(frame.w),height:toPx(frame.h)
});
const project=({x,y})=>({x:toPx(x-frame.x),y:toPx(y-frame.y)});
const worldGate=g=>({...g,a:project(g.a),b:project(g.b),normal:{...g.normal}});
const path=leg=>leg.centerline.map(p=>({...project(p),width:toPx(p.width),s:p.s,z:p.z}));
const stitch=(lead,tail)=>[...lead,...tail.slice(1).map(p=>({...p,s:p.s+lead.at(-1).s}))];

export function createJinamarVenue(guide){
  const rules=compileJinamarRoutes(guide);
  const paths=Object.fromEntries(Object.entries(guide.legs).map(([id,leg])=>[id,path(leg)]));
  const seats=Object.fromEntries(rules.map(rule=>{
    const lead=paths[rule.firstLaneId],tail=paths[rule.returnLaneId];
    const gates=rule.gates.map(worldGate);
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
    trackWidth:toPx(6.3),grassMargin:toPx(3.5),sampleStepPx:18,cellSize:420,shoulderPx:5,
    carScale:1,start:{...A.spawn},centerline:A.raceCenterline,raceCenterline:A.raceCenterline,
    finishAnchor:{...A.raceCenterline[0],r:A.spawn.r},finishLine:first,startLine:null,grid:null,
    checkpoints:[A.gates[20],A.gates.find(g=>g.id==='split')],meta:{
      id:venue.id,hiddenFromTrackSelect:true,carScale:1,trackWidth:toPx(6.3),raceType:'circuit',closed:true}};
}

// Use the next gate, not nearest XY, to decide where each car is on the bridge.
export function makeJinamarClock(seat){
  return {seat,next:0,passes:0,elapsedMs:null,splitMs:null,px:null,py:null,at:null};
}
function signed(p,g){return (p.x-g.a.x)*g.normal.x+(p.y-g.a.y)*g.normal.y;}
function crossing(a,b,g){
  const u=signed(a,g),v=signed(b,g);
  if(u>0||v<=0||v-u<1e-8)return null;
  const t=-u/(v-u),dx=g.b.x-g.a.x,dy=g.b.y-g.a.y;
  const span=((a.x+(b.x-a.x)*t-g.a.x)*dx+(a.y+(b.y-a.y)*t-g.a.y)*dy)/(dx*dx+dy*dy);
  return span>=0&&span<=1?t:null;
}
export function stepJinamarClock(state,point,at,dt,maxSpeed){
  if(state.elapsedMs!==null||!point||![point.x,point.y,at,dt,maxSpeed].every(Number.isFinite))return;
  const a=state.px===null?state.seat.spawn:{x:state.px,y:state.py};
  const prevAt=state.at??Math.max(0,at-dt);
  state.px=point.x;state.py=point.y;state.at=at;
  if(Math.hypot(point.x-a.x,point.y-a.y)>maxSpeed*Math.max(.017,dt/1000)*1.5+4)return;
  // Gates are typically 35 metres apart. The loop also handles adjacent
  // auxiliary bridge checkpoints without counting any gate out of order.
  for(let last=-1;state.next<state.seat.gates.length;){
    const g=state.seat.gates[state.next];
    const t=crossing(a,point,g);
    if(t===null||t<=last)break;
    const stamp=prevAt+t*(at-prevAt);
    ++state.next;last=t;
    if(g.id==='split'){state.passes=1;state.splitMs=stamp;}
    if(g.id==='finish'&&state.passes===1){state.passes=2;state.elapsedMs=stamp;}
  }
}
export function routeGrade(venue,state,point){
  const first=state.passes===0,lane=first?state.seat.firstLaneId:state.seat.returnLaneId;
  const path=venue.paths[lane],station=venue.bridgeStations[lane];
  let nearest=null,best=Infinity;
  for(const p of path){
    if(Math.abs(p.s-station)>22)continue;
    const d=(p.x-point.x)**2+(p.y-point.y)**2;
    if(d<best){best=d;nearest=p;}
  }
  if(best>toPx(12)**2||!nearest)return 0;
  // Some sections approach the crossing before reaching their assigned deck.
  // Limit rendering reorder to progress close to the crossing in that lane.
  const gate=state.seat.gates[Math.max(0,state.next-1)];
  if(!gate)return 0;
  const gap=Math.hypot((gate.a.x+gate.b.x)*.5-nearest.x,(gate.a.y+gate.b.y)*.5-nearest.y);
  return gap<toPx(40)?nearest.z:0;
}
