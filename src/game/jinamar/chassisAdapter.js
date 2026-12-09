import { FACTORY_JINAMAR_SPARK } from '../cars/carSpecs.js';
import { resolveCarParamsWithTuning } from '../cars/resolveCarParams.js';
import { stepPlayerDrivetrain } from '../cars/playerDrivetrain.js';
import { METERS_PER_PX } from '../cars/speedUnits.js';
import { JINAMAR_DUEL_TRACK_ID, JINAMAR_DUEL_PROFILE_ID, getRallyDrivingProfile } from '../tracks/rallyDrivingProfile.js';
export { METERS_PER_PX };
const meta=Object.freeze({closed:false,raceType:'duel',drivingProfile:JINAMAR_DUEL_PROFILE_ID});
export const vehicleProfile=getRallyDrivingProfile(JINAMAR_DUEL_TRACK_ID,meta);
if(!vehicleProfile)throw Error('Missing explicit Jinámar profile');
export const selectedStockSpec=id=>{
 if(id!==FACTORY_JINAMAR_SPARK.id)throw Error('The Jinámar DEV duel requires stock Spark');
 return Object.freeze(resolveCarParamsWithTuning(FACTORY_JINAMAR_SPARK));
};
export function makeChassis(spec,yaw,{x,y}){
 const {accel,brakeForce,engineBrake,linearDrag,maxFwd,maxRev,turnRate,turnMin}=spec;
 return {key:spec.id,x,y,body:{velocity:{x:0,y:0}},scene:{accel,brakeForce,engineBrake,linearDrag,maxFwd,maxRev,turnRate,turnMin,
  carParams:spec,car:{rotation:yaw},trackKey:JINAMAR_DUEL_TRACK_ID,track:{meta,closed:false},
  _arafoBrakePilot:false,_rallyThrottleHeldSeconds:0,_surface:'TRACK'}};
}
export function chassisVelocityStep(s,controls,dt,material='asphalt'){
 const turn=s.scene.car.rotation,v=s.body.velocity;
 s.scene._surface=material==='off'?'OFF':'TRACK';
 stepPlayerDrivetrain.call(s.scene,s.body,dt,(controls.throttle||0)>.5,(controls.brake||0)>.5,
  !!controls.left,!!controls.right,controls,Math.cos(turn),Math.sin(turn),Math.hypot(v.x,v.y));
 if(![v.x,v.y,s.scene.car.rotation].every(Number.isFinite))throw Error('Nonfinite duel integration');
}
export function integratePosition(s,dt){
 s.x+=s.body.velocity.x*dt*METERS_PER_PX;
 s.y+=s.body.velocity.y*dt*METERS_PER_PX;
}
