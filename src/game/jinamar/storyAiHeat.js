import {makeJinamarClock,stepJinamarClock,routeGrade,makeJinamarTrack} from './nativeVenue.mjs';
import {jinamarPilotPlan} from '../ai/jinamarPilot.js';
import {buildTrackRacingLineModel} from '../ai/trackRacingLinePlanner.js';
import {buildTrackSpeedProfile} from '../ai/trackSpeedProfilePlanner.js';
import {buildTrackManeuverPlan} from '../ai/trackManeuverPlanner.js';
import {updateSurvivalPhysicalBot} from '../ai/survivalPhysicalBotController.js';
import {CAR_SPECS} from '../cars/carSpecs.js';
import {HANDLING_PROFILES} from '../cars/handlingProfiles.js';

export const JINAMAR_AI_SIM_VERSION='jinamar-ai60-v1';
const FRAME_MS=1000/60,DT=1/60,LIMIT=150*60;
const stock=CAR_SPECS.helix_spark;
const steering={...(HANDLING_PROFILES[stock.handlingProfile||stock.steeringProfile]||HANDLING_PROFILES.ARCADE).steering,...stock.steering};
const maxFwd=stock.maxFwd*1.4;
const models=new WeakMap();
function modelFor(venue,lane){
 let cache=models.get(venue);
 if(!cache)models.set(venue,cache={});
 return cache[lane]??=buildTrackRacingLineModel({raceCenterline:venue.seats[lane].raceCenterline,trackWidth:makeJinamarTrack(venue).trackWidth,offsetScale:1,apexCommitment:.20});
}
const hash=value=>{
 let h=2166136261;
 for(const c of value)h=Math.imul(h^c.charCodeAt(0),16777619);
 return (h>>>0)/4294967296;
};
function run(venue,pilot,seed,lane,record){
 const seat=venue.seats[lane],model=modelFor(venue,lane);
 const plan=jinamarPilotPlan(pilot,()=>hash(seed+':die'));
 const profile=buildTrackManeuverPlan(buildTrackSpeedProfile(model,plan));
 const clock=makeJinamarClock(seat,{recoverEdge:true});
 const body={x:seat.spawn.x,y:seat.spawn.y,rotation:seat.spawn.r,body:{velocity:{x:0,y:0}}};
 const bot={plannerBody:body,_plannerSampleIndex:0};
 // Identical stock chassis and race clock; Elo and form govern throttle use.
 const pace=.985+.055*(hash(seed+':form')-.5)+.035*Math.max(-1,Math.min(1,(pilot.elo-1450)/550));
 const params={dt:DT,spacing:model.spacing,maxFwd:maxFwd*.88,cornerRisk:plan.cornerRisk,
  live4GDriverSkill:plan.cornerSkill,accel:stock.accel*pace,brakeForce:stock.brakeForce,
  linearDrag:.0125,turnRate:stock.turnRate,steering};
 const frames=record?[]:null;
 const capture=(ms,z)=>frames?.push([ms,body.x,body.y,body.rotation,z>=2?1:0,clock.passes]);
 if(record)capture(0,routeGrade(venue,clock,body));
 for(let k=1;k<=LIMIT&&clock.elapsedMs===null&&!clock.invalid;k++){
  const control=updateSurvivalPhysicalBot(bot,profile,params);
  if(!control?.valid)return null;
  body.x+=body.body.velocity.x*DT;body.y+=body.body.velocity.y*DT;
  const ms=k*FRAME_MS;
  stepJinamarClock(clock,body,ms,FRAME_MS,maxFwd,FRAME_MS);
  if(record){
   const z=routeGrade(venue,clock,body);
   if(k%6===0||clock.elapsedMs!==null)capture(ms,z);
  }
 }
 if(!Number.isFinite(clock.elapsedMs)||clock.passes!==2)return null;
 return {timeMs:Math.round(clock.elapsedMs),splitMs:Math.round(clock.splitMs),finishedAt:clock.elapsedMs,frames};
}
export function simulateJinamarAiHeat({venue,pilots,seed,record=false}={}){
 if(!venue?.seats||typeof seed!=='string'||!Array.isArray(pilots)||pilots.length!==2||
  pilots[0]?.id===pilots[1]?.id||pilots.some(p=>typeof p?.id!=='string'||!Number.isFinite(p.elo)||p.id.startsWith('human:')))return null;
 const runners=pilots.map((p,i)=>run(venue,p,seed+':'+p.id,i===0?'A':'B',record));
 if(runners.some(r=>r===null))return null;
 const times=runners.map(r=>r.timeMs),splits=runners.map(r=>r.splitMs);
 return {simulated:true,winner:pilots[runners[0].finishedAt<=runners[1].finishedAt?0:1].id,times,splits,simulationVersion:JINAMAR_AI_SIM_VERSION,
  ...(record?{runners}:null)};
}
export function replayJinamarAiHeat(input,result){
 if(result?.simulationVersion!==JINAMAR_AI_SIM_VERSION||result.simulated!==true)return null;
 const replay=simulateJinamarAiHeat({...input,record:true});
 return replay&&replay.winner===result.winner&&replay.times.every((time,i)=>time===result.times?.[i])&&
  replay.splits.every((time,i)=>time===result.splits?.[i])?replay:null;
}
