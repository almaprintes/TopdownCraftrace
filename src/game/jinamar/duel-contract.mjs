// Private pure contract prototype. No Phaser, wall clock, storage, network,
// historical coordinates, or teleports. The adapter supplies fixed post-
// integration poses from independent, layer-aware physical bodies.
const EPS=1e-8;
const assert=(ok,msg)=>{if(!ok)throw new TypeError(msg);};
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const xy=p=>p&&finite(p.x)&&finite(p.y);
const token=s=>typeof s==='string'&&s.length>0&&s.length<120;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const dot=(a,b)=>a.x*b.x+a.y*b.y;
const v=(a,b)=>({x:a.x-b.x,y:a.y-b.y});
const freeze=o=>Object.freeze(o);
const pair=['A','B'];
const active=p=>p.status==='running';
const terminal=p=>['finished','dnf'].includes(p.status);
const status=(state,phase)=>freeze({...state,phase});
const validPose=p=>xy(p)&&token(p.traversal)&&typeof p.onRoute==='boolean';
const poseCopy=p=>freeze({x:p.x,y:p.y,traversal:p.traversal,onRoute:p.onRoute});
const direction=(f,t)=>f+'→'+t;

function gateCopy(g){
 const {a,b,normal,traversal,toTraversal=null,atTerminal=null}=g||{};
 assert(xy(a)&&xy(b)&&xy(normal)&&token(g.id)&&token(traversal),'invalid gate');
 const axis=v(b,a), span=distance(b,a);
 assert(span>EPS&&Math.abs(distance(normal,{x:0,y:0})-1)<.001,
   'gate must have a finite span and signed unit normal');
 assert(Math.abs(dot(axis,normal)/span)<.02,'gate normal must cross the painted line');
 assert(toTraversal===null||(token(toTraversal)&&toTraversal!==traversal),'invalid transition');
 assert(atTerminal===null||pair.includes(atTerminal),'invalid terminal tag');
 return freeze({id:g.id,a:freeze({...a}),b:freeze({...b}),normal:freeze({...normal}),traversal,toTraversal,atTerminal});
}
function routeCopy(r){
 assert(r&&token(r.id)&&pair.includes(r.from)&&pair.includes(r.to)&&r.from!==r.to&&
  Array.isArray(r.gates)&&r.gates.length>=3&&validPose(r.spawn)&&r.spawn.onRoute&&
  token(r.firstLaneId)&&token(r.returnLaneId)&&r.firstLaneId!==r.returnLaneId,
  'a two-leg A/B heat needs pose plus start, crossover, finish');
 const gates=r.gates.map(gateCopy);
 assert(new Set(gates.map(g=>g.id)).size===gates.length,'gate ids must be unique within route');
 assert(gates[0].traversal===r.spawn.traversal&&dot(v(r.spawn,gates[0].a),gates[0].normal)<-EPS,
  'grid spawn must be before SALIDA on its designated traversal');
 assert(gates[0].toTraversal===null&&gates.at(-1).toTraversal===null,
  'start and finish cannot double as grade transitions');
 const splitGates=gates.slice(1,-1).filter(g=>g.atTerminal!==null);
 assert(gates[0].atTerminal===r.from&&gates.at(-1).atTerminal===r.from&&
   splitGates.length===1&&splitGates[0].atTerminal===r.to,
   'must start at assigned terminal, visit the other exactly once, and finish back at the assigned terminal');
 const splitIndex=gates.indexOf(splitGates[0]);
 for(let i=1;i<gates.length;i++){
  const p=gates[i-1];
  assert(gates[i].traversal===(p.toTraversal??p.traversal),'undeclared or unordered grade transition');
 }
 return freeze({id:r.id,from:r.from,to:r.to,splitIndex,firstLaneId:r.firstLaneId,returnLaneId:r.returnLaneId,legs:freeze([
   freeze({from:r.from,to:r.to,laneId:r.firstLaneId}),freeze({from:r.to,to:r.from,laneId:r.returnLaneId})
 ]),gates:freeze(gates),spawn:poseCopy(r.spawn)});
}
export function createJinamarDuel({routes,pilots,specId,profileId,fixedHz=60,
 maxWorldSpeed,timeoutTicks=fixedHz*180}={}){
 assert(Array.isArray(routes)&&routes.length===2&&Array.isArray(pilots)&&pilots.length===2,'two routes and two pilots required');
 assert(Number.isInteger(fixedHz)&&fixedHz>0&&fixedHz<=240&&Number.isInteger(timeoutTicks)&&
  timeoutTicks>0&&finite(maxWorldSpeed)&&maxWorldSpeed>0&&token(specId)&&token(profileId),'invalid shared physics contract');
 const R=routes.map(routeCopy);
 assert(new Set(R.map(r=>r.id)).size===2&&new Set(R.map(r=>direction(r.from,r.to))).size===2,'one A→B and one B→A, never reverse by lookup');
 assert(R[0].firstLaneId===R[1].returnLaneId&&R[0].returnLaneId===R[1].firstLaneId,
  'both seats must run exactly the same two directed lanes in opposite sequence');
 const P=pilots.map(p=>({id:p?.id,routeId:p?.routeId}));
 assert(new Set(P.map(p=>p.id)).size===2&&P.every(p=>token(p.id))&&
   new Set(P.map(p=>p.routeId)).size===2&&P.every(p=>R.some(r=>r.id===p.routeId)),'drivers must each own one route');
 return newHeat(freeze(R),P,freeze({specId,profileId,fixedHz,maxWorldSpeed,timeoutTicks}),0);
}
function newHeat(routes,pilots,physics,generation){
 return freeze({routes,physics,generation,phase:'grid',lastTick:null,releaseTick:null,result:null,
  pilots:freeze(pilots.map(p=>freeze({id:p.id,routeId:p.routeId,status:'waiting',nextGate:0,
   traversal:routes.find(r=>r.id===p.routeId).spawn.traversal,previous:null,startTick:null,crossoverTick:null,completedLegs:0,finishTick:null,reason:null})))});
}
const curve=(a,b,g)=>{
 const sa=dot(v(a,g.a),g.normal),sb=dot(v(b,g.a),g.normal);
 if(sa>0||sb<=0||sb-sa<=EPS)return null;
 const t=-sa/(sb-sa);
 const u=dot({x:a.x+(b.x-a.x)*t-g.a.x,y:a.y+(b.y-a.y)*t-g.a.y},v(g.b,g.a))/
   Math.pow(distance(g.a,g.b),2);
 return u>=-EPS&&u<=1+EPS?t:null;
};
const dnf=(p,reason)=>freeze({...p,status:'dnf',reason,previous:null});
const byPilot=(state,idx,p)=>freeze(state.pilots.map((a,i)=>i===idx?p:a));
function settled(state,pilots,lastTick){
 if(!pilots.every(terminal))return freeze({...state,pilots,lastTick});
 const order=pilots.filter(p=>p.status==='finished').map(p=>freeze({
  id:p.id,routeId:p.routeId,
  elapsedMs:Math.round((p.finishTick-state.releaseTick)*1000/state.physics.fixedHz),
  stageMs:Math.round((p.finishTick-p.startTick)*1000/state.physics.fixedHz),
  legMs:freeze([
   Math.round((p.crossoverTick-p.startTick)*1000/state.physics.fixedHz),
   Math.round((p.finishTick-p.crossoverTick)*1000/state.physics.fixedHz)
  ])
 })).sort((a,b)=>a.elapsedMs-b.elapsedMs);
 const kind=!order.length?'no-finisher':order.length===2&&order[0].elapsedMs===order[1].elapsedMs?'tie':'winner';
 return freeze({...state,pilots,lastTick,phase:'complete',
  result:freeze({kind,winner:kind==='winner'?order[0].id:null,order:freeze(order),
   dnfs:freeze(pilots.filter(p=>p.status==='dnf').map(p=>freeze({id:p.id,reason:p.reason})))})});
}
function advance(p,route,entry,tick,limit){
 const b=entry?.pose,a=p.previous;let q={...p};
 if(!a||!validPose(b)||typeof entry.sweepValid!=='boolean')return dnf(p,'invalid-sample');
 // Independent world-body position, including a conservative collision
 // impulse margin supplied in the common maxWorldSpeed contract.
 if(distance(a,b)>limit+EPS)return dnf(p,'invalid-motion');
 const gate=route.gates[q.nextGate];
 if(b.traversal!==q.traversal&&b.traversal!==gate?.toTraversal)return dnf(p,'wrong-traversal');
 if(entry.sweepValid&&a.onRoute&&b.onRoute){
  let last=-1;
  for(let i=q.nextGate;i<route.gates.length;i++){
   const g=route.gates[i];
   if(g.traversal!==q.traversal)break;
   const hit=curve(a,b,g);
   if(hit===null||hit<=last+EPS)break; // no hop to a spatially coincident future gate
   if(g.toTraversal!==null&&b.traversal!==g.toTraversal)break;
   const stamp=(tick-1)+hit;
   if(i===0)q.startTick=stamp;
   if(i===route.splitIndex){q.crossoverTick=stamp;q.completedLegs=1;}
   if(i===route.gates.length-1){
    if(q.completedLegs!==1)break;
    q.finishTick=stamp;q.completedLegs=2;q.status='finished';
   }
   q.nextGate=i+1;last=hit;
   if(g.toTraversal!==null){
    q.traversal=g.toTraversal;
    // A portal changes grade at one authoritative boundary. This same
    // sweep must not test any gate on the newly entered deck.
    break;
   }
  }
 }
 if(b.traversal!==q.traversal)return dnf(p,'unverified-transition');
 q.previous=q.status==='finished'?null:poseCopy(b);
 return freeze(q);
}
export function reduceJinamarDuel(state,e){
 if(!e||e.generation!==state.generation||state.phase==='disposed')return state;
 if(e.type==='SHUTDOWN')return status(newHeat(state.routes,state.pilots,state.physics,state.generation+1),'disposed');
 if(e.type==='RESET'){
  const pilots=state.pilots.map((p,i)=>({...p,routeId:e.swapRoutes===true?state.pilots[1-i].routeId:p.routeId}));
  return newHeat(state.routes,pilots,state.physics,state.generation+1);
 }
 if(e.type==='READY'&&state.phase==='grid'){
  const i=state.pilots.findIndex(p=>p.id===e.pilotId);
  if(i<0||state.pilots[i].status!=='waiting')return state;
  const p=state.pilots[i],r=state.routes.find(x=>x.id===p.routeId);
  if(e.specId!==state.physics.specId||e.profileId!==state.physics.profileId||
     !validPose(e.pose)||!e.pose.onRoute||e.pose.traversal!==r.spawn.traversal||
     distance(e.pose,r.spawn)>.01||e.speed!==0)return state;
  return freeze({...state,pilots:byPilot(state,i,freeze({...p,status:'ready',previous:poseCopy(e.pose)}))});
 }
 if(e.type==='RELEASE'&&state.phase==='grid'&&Number.isSafeInteger(e.tick)&&e.tick>=0&&
  state.pilots.every(p=>p.status==='ready')){
  return freeze({...state,phase:'racing',lastTick:e.tick,releaseTick:e.tick,
   pilots:freeze(state.pilots.map(p=>freeze({...p,status:'running'})))});
 }
 if(state.phase!=='racing')return state;
 if(e.type==='DNF'){
  const i=state.pilots.findIndex(p=>p.id===e.pilotId&&active(p));
  if(i<0||!['retired','lost-controller','invalid-collision-state'].includes(e.reason))return state;
  return settled(state,byPilot(state,i,dnf(state.pilots[i],e.reason)),state.lastTick);
 }
 if(e.type!=='FRAME'||!Number.isSafeInteger(e.tick)||e.tick!==state.lastTick+1||
   !Array.isArray(e.samples))return state;
 const expected=state.pilots.filter(active).map(p=>p.id);
 if(e.samples.length!==expected.length||e.samples.some(s=>!s||!token(s.pilotId))||
   new Set(e.samples.map(s=>s.pilotId)).size!==expected.length||
   !e.samples.every(s=>expected.includes(s.pilotId)))return state;
 const limit=state.physics.maxWorldSpeed/state.physics.fixedHz;
 let pilots=state.pilots.map(p=>active(p)?advance(p,state.routes.find(r=>r.id===p.routeId),
  e.samples.find(s=>s.pilotId===p.id),e.tick,limit):p);
 if(e.tick-state.releaseTick>=state.physics.timeoutTicks)
  pilots=pilots.map(p=>active(p)?dnf(p,'timeout'):p);
 return settled(state,freeze(pilots),e.tick);
}
