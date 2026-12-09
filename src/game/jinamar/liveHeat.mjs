import {corridorProjection as ribbonAt,sweepGradeCorridor,removeOutwardVelocity} from './grade-corridor.mjs';
import {compileJinamarRoutes} from './compile-route.mjs';
import {createJinamarDuel,reduceJinamarDuel} from './duel-contract.mjs';
import {jinamarBotControls} from './duel-pilot.mjs';
import {makeChassis,chassisVelocityStep,integratePosition,selectedStockSpec,METERS_PER_PX,vehicleProfile} from './chassisAdapter.js';

import guide from './roc-jinamar-guide.json';
export {guide};
const routes=compileJinamarRoutes(guide);
const dt=1/60;
const forward=(p,g)=>(p.x-g.a.x)*g.normal.x+(p.y-g.a.y)*g.normal.y;
const speed=s=>Math.hypot(s.body.velocity.x,s.body.velocity.y)*METERS_PER_PX;
function withAprons(lane){
 const cs=lane.centerline,p=cs[0],q=cs.at(-1),d=4;
 // Trace real authored apron gate normal, never used for road interior.
 // Contract author chose physical paved apron; off-end margin is prototype.
 return {...lane,centerline:[{...p,y:p.y+d,s:-d},...cs,{...q,y:q.y-d,s:q.s+d}]};
}
const lanes=Object.fromEntries(Object.entries(guide.legs).map(([id,l])=>[id,withAprons(l)]));
function evaluateSlice(lane,a,b,anchor){
 const probes=[a,{x:(a.x+b.x)/2,y:(a.y+b.y)/2},b].map(p=>ribbonAt(lane,p,anchor));
 return {onRoute:!!probes[2]?.on,sweepValid:probes.every(p=>p?.on),actual:probes[2]};
}
export function createLiveHeat(Phaser,{carId='helix_spark',timeoutS=480,heatOptions={},engine='arcade'}={}){
 const spec=selectedStockSpec(carId);
 const steerLat=23, fallbackBrake=spec.brakeForce*vehicleProfile.brakeForce*METERS_PER_PX;
 const vehicle=Object.freeze({
  maxSpeedMps:spec.maxFwd*METERS_PER_PX*vehicleProfile.forwardSpeed,
  brakeMps2:fallbackBrake,
  asphaltLateralMps2:steerLat,
  gravelLateralMps2:steerLat*.78,
  ...heatOptions,
 });
 let race=createJinamarDuel({routes,pilots:routes.map(r=>({id:r.from,routeId:r.id})),
  specId:spec.id,profileId:'JINAMAR_DUEL',maxWorldSpeed:vehicle.maxSpeedMps*1.1,timeoutTicks:Math.round(timeoutS/dt)});
 const world=engine==='arcade'?new Phaser.Physics.Arcade.World({sys:{scale:{width:1,height:1}}},{fps:60,useTree:false}):null;
 if(!world&&engine!=='euler')throw Error('Unknown engine');
 const actors=Object.fromEntries(routes.map(r=>[r.from,{
  route:r,chassis:makeChassis(spec,Math.atan2(r.gates[0].normal.y,r.gates[0].normal.x),r.spawn),
  cursor:null,surface:'asphalt',offTicks:0,tracked:0,distanceM:0,maxSpeedMps:0,trace:[],bridge:null,wallContacts:0}]));
 if(world)for(const {chassis:s} of Object.values(actors)){
  const body=new Phaser.Physics.Arcade.Body(world);body.setCircle(10);body.setAllowGravity(false);
  body.position.set(s.x/METERS_PER_PX-body.halfWidth,s.y/METERS_PER_PX-body.halfHeight);
  body.updateCenter();world.add(body);s.body=body;
 }
 const emit=(type,p={})=>race=reduceJinamarDuel(race,{...p,type,generation:race.generation});
 for(const r of routes)emit('READY',{pilotId:r.from,specId:race.physics.specId,profileId:race.physics.profileId,speed:0,pose:r.spawn});
 function release(){emit('RELEASE',{tick:0});}
 function step(playerControls=null){
  if(race.phase!=='racing')return;
  const tick=race.lastTick+1;
  const samples=[],planned=[];
  for(const p of race.pilots){
   if(p.status!=='running')continue;
   const a=actors[p.id],s=a.chassis,r=a.route;
   const prior={x:s.x,y:s.y};
   const cue={...prior,traversal:p.traversal,yaw:s.scene.car.rotation,speedMps:speed(s)};
   const plan=jinamarBotControls({guide,route:r,pose:cue,cursor:a.cursor,vehicle});
   a.cursor=plan.cursor;
   chassisVelocityStep(s,p.id===routes[0].from&&playerControls?playerControls:plan.controls,dt,a.surface);
   planned.push({p,a,s,r,prior,plan});
  }
  if(world)world.step(dt);
  for(const {p,a,s,r,prior,plan} of planned){
   if(world){s.x=s.body.center.x*METERS_PER_PX;s.y=s.body.center.y*METERS_PER_PX;}
   else integratePosition(s,dt);
   const maxAnchor=(p.id===routes[0].from&&playerControls&&a.lastLane===p.traversal?a.lastStation:null)??(a.cursor?.legId===p.traversal?a.cursor.s:0);
   let pending=p.traversal,evidence;
   const g=r.gates[p.nextGate];
   if(g?.toTraversal&&forward(prior,g)<=0&&forward(s,g)>0){
    const t=-forward(prior,g)/(forward(s,g)-forward(prior,g));
    const at={x:prior.x+(s.x-prior.x)*t,y:prior.y+(s.y-prior.y)*t};
    const norm=Math.hypot(g.b.x-g.a.x,g.b.y-g.a.y),
     u=((at.x-g.a.x)*(g.b.x-g.a.x)+(at.y-g.a.y)*(g.b.y-g.a.y))/(norm*norm);
    if(u>=0&&u<=1){
     const first=evaluateSlice(lanes[p.traversal],prior,at,maxAnchor),
      last=evaluateSlice(lanes[g.toTraversal],at,s,0);
     if(first.sweepValid&&last.sweepValid&&
      sweepGradeCorridor(lanes[p.traversal],prior,at,maxAnchor,10*METERS_PER_PX).kind==='free'&&
      sweepGradeCorridor(lanes[g.toTraversal],at,s,0,10*METERS_PER_PX).kind==='free'){
      pending=g.toTraversal;
      evidence=last;
     }
    }
   }
   if(pending===p.traversal){
    const wall=sweepGradeCorridor(lanes[p.traversal],prior,s,maxAnchor,10*METERS_PER_PX);
    if(wall.kind==='invalid-start')evidence={onRoute:false,sweepValid:false,actual:null};
    if(wall.kind==='wall'){
     a.wallContacts++;
     const velocity=removeOutwardVelocity(s.body.velocity,wall.outward);
     s.body.velocity.x=velocity.x;s.body.velocity.y=velocity.y;
     s.x=wall.poi.x;s.y=wall.poi.y;
     // This is a solved first-contact correction within this same integration
     // step, not a lane projection/reset or a target-seeking teleport.
     if(world){s.body.position.set(s.x/METERS_PER_PX-s.body.halfWidth,s.y/METERS_PER_PX-s.body.halfHeight);s.body.updateCenter();}
    }
   }
   evidence??=evaluateSlice(lanes[p.traversal],prior,s,maxAnchor);
   if(evidence.actual){a.lastStation=evidence.actual.s;a.lastLane=pending;a.z=evidence.actual.z;}
   a.surface=evidence.onRoute?evidence.actual.surface:'off';
   if(!evidence.onRoute)a.offTicks++;
   const leg=guide.legs[p.traversal];a.tracked++;
   const bDist=Math.abs((evidence.actual?.s??Infinity)-leg.bridgeStationM);
   if(bDist<1.6&&!a.bridge?.some(x=>x.lane===p.traversal)){
    a.bridge??=[];
    a.bridge.push({lane:p.traversal,s:evidence.actual.s,z:evidence.actual.z,tick});
   }
   a.distanceM+=Math.hypot(prior.x-s.x,prior.y-s.y);
   a.maxSpeedMps=Math.max(a.maxSpeedMps,speed(s));
   samples.push({pilotId:p.id,pose:{x:s.x,y:s.y,traversal:pending,onRoute:evidence.onRoute},sweepValid:evidence.sweepValid});
  }
  emit('FRAME',{tick,samples});
  if(race.lastTick!==tick)throw Error('Rejected physical frame');
  if(world)for(const p of race.pilots)if(p.status!=='running')actors[p.id].chassis.body.enable=false;
 }
 return {release,step,actors,world,speed,get race(){return race;},retire:(id)=>emit('DNF',{pilotId:id,reason:'retired'})};
}
