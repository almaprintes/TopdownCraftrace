import {mandatoryTurnPathValid} from '../tracks/mandatoryStageTurns.js';
import {AI_ELO_PILOTS,rollEloAiDie} from '../ai/craftraceAiEloLeague.js';
import {applyRallyDriveProfile,getRallyDrivingProfile} from '../tracks/rallyDrivingProfile.js';
import {METERS_PER_PX,attainableTopSpeedPxps} from '../cars/speedUnits.js';

import {aiRouteFamiliarity} from '../ai/aiPilotCareer.js';

export const RALLY_AI_PACE_VERSION=5;
const RECALVI_STAGE_ID='rally-adeje-karting-club-tenerife-recalvi-short';
export const RALLY_AI_IDS=Object.freeze(AI_ELO_PILOTS.map(p=>p.id));
export const rallyAiTimesValid=times=>!!times&&Object.keys(times).length===RALLY_AI_IDS.length&&
  RALLY_AI_IDS.every(id=>Number.isSafeInteger(times[id])&&times[id]>=1000&&times[id]<=7200000);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function dice(key){
  let h=2166136261;
  for(const c of key)h=Math.imul(h^c.charCodeAt(0),16777619);
  h=Math.imul(h^(h>>>16),0x45d9f3b);
  return ((h^(h>>>16))>>>0)/4294967296;
}

export function timedRallyAiLine(scene){
  // RaceScene keeps the authored/smoothed canvas path on its metadata and
  // centerlinePoints, not directly on the runtime track wrapper.
  let line=scene?.centerlinePoints||scene?.track?.meta?.centerline||[];
  const center=g=>g?.a&&g?.b?{x:(g.a.x+g.b.x)/2,y:(g.a.y+g.b.y)/2}:null;
  const start=center(scene?.track?.meta?.startLine),finish=center(scene?.track?.meta?.finishLine);
  if(!start||!finish||line.length<8)return line;
  const nearest=point=>{
    let pick=0,best=Infinity;
    for(const [i,p] of line.entries()){
      const d=Math.hypot((p.x??p[0])-point.x,(p.y??p[1])-point.y);
      if(d<best){best=d;pick=i;}
    }
    return pick;
  };
  const a=nearest(start),b=nearest(finish);
  if(a>b)line=line.slice(b,a+1).reverse();
  else if(b-a>=7)line=line.slice(a,b+1);
  return line;
}

function sampleRoad(points,distanceM,worldUnits=false,withMotion=false){
  const line=[];
  let s=0;
  for(const p of points??[]){
    const q={x:Number(p.x??p[0]),y:Number(p.y??p[1]),width:Number(p.width)};
    if(!Number.isFinite(q.x)||!Number.isFinite(q.y))continue;
    if(line.length){
      const last=line.at(-1),d=Math.hypot(q.x-last.x,q.y-last.y);
      if(d<1e-6)continue;s+=d;
    }
    line.push({...q,s});
  }
  if(line.length<8||!Number.isFinite(distanceM)||distanceM<100||s<=0)throw Error('Ruta insuficiente para calcular la parrilla IA.');
  // Calibrated opponents use game-space distance, not the roadbook label.
  // Speed and distance must be in the same units as the clocked human run.
  const length=worldUnits?s*METERS_PER_PX:distanceM;
  const steps=Math.max(2,Math.ceil(length/(worldUnits?5:8))),ds=length/steps,scale=length/s;
  let j=0;
  const sampled=Array.from({length:steps+1},(_,i)=>{
    const at=i/steps*s;
    while(j<line.length-2&&line[j+1].s<at)j++;
    const a=line[j],b=line[j+1],t=(at-a.s)/(b.s-a.s);
    return {x:(a.x+(b.x-a.x)*t)*scale,y:(a.y+(b.y-a.y)*t)*scale,
      width:(a.width+(b.width-a.width)*t)*scale};
  });
  const bend=sampled.map((b,i)=>{
    const a=sampled[Math.max(0,i-1)],c=sampled[Math.min(steps,i+1)];
    const ax=b.x-a.x,ay=b.y-a.y,bx=c.x-b.x,by=c.y-b.y;
    const turn=Math.abs(Math.atan2(ax*by-ay*bx,ax*bx+ay*by));
    return turn/Math.max(1,(Math.hypot(ax,ay)+Math.hypot(bx,by))/2);
  });
  return {ds,bend,length,width:sampled.map(p=>p.width),path:withMotion?
    {x:Float32Array.from(sampled,p=>p.x/scale),y:Float32Array.from(sampled,p=>p.y/scale),
      width:Float32Array.from(sampled,p=>p.width/scale)}:null};
}

// Old saved attempts finish using their original pace model. Their results
// and Elo are not recalculated or mixed with the new model.
function legacyGrid({points,distanceM,stockParams,seed,trackId,eloSnapshot={},onPilotMotion}){
  const {ds,bend,path}=sampleRoad(points,distanceM,false,!!onPilotMotion);
  const ceiling=clamp(attainableTopSpeedPxps(stockParams)*METERS_PER_PX,10,75);
  const accel=clamp(Number(stockParams?.accel)*METERS_PER_PX*.24||3.2,2,6);
  const brake=clamp(Number(stockParams?.brakeForce)*METERS_PER_PX*.32||5.3,3.8,9);
  return Object.fromEntries(AI_ELO_PILOTS.map(p=>{
    const elo=Number(eloSnapshot[p.id]??p.elo);
    const face=rollEloAiDie(elo,()=>dice(seed+'|'+trackId+'|'+p.id));
    const roll=(face-.5)/6;
    const skill=clamp((elo-1350)/900,-.65,.65);
    const risk=/agres|arriesg/.test(p.style)?.25:/precis|constante/.test(p.style)?-.08:0;
    const v=bend.map((curvature,i)=>{
      const jitter=dice(seed+'|'+trackId+'|'+p.id+'|'+Math.floor(i/48))-.5;
      const grip=clamp(7.7+skill*1.6+risk+jitter*1.45+(roll-.5)*1.5,4.7,11);
      return Math.min(ceiling*(.91+skill*.055+(roll-.5)*.11),Math.sqrt(grip/Math.max(.0005,curvature)));
    });
    for(let i=v.length-2;i>=0;i--)v[i]=Math.min(v[i],Math.sqrt(v[i+1]**2+2*brake*ds));
    v[0]=0;
    let seconds=0;
    const clock=path?new Float32Array(v.length):null;
    for(let i=1;i<v.length;i++){
      const ease=clamp(1-(v[i-1]/ceiling)**1.8,.12,1);
      v[i]=Math.min(v[i],Math.sqrt(v[i-1]**2+2*accel*ease*ds));
      seconds+=2*ds/Math.max(.55,v[i-1]+v[i]);
      if(clock)clock[i]=seconds*1000;
    }
    const finish=Math.round(seconds*1000);
    if(clock){clock[clock.length-1]=finish;onPilotMotion(p.id,{path,clock,finish,face});}
    return [p.id,finish];
  }));
}
// Movement up to the timed line is not on the stopwatch. Use the same
// staging point as the player to give the virtual car a realistic entry speed.
export function timedRallyAiRunIn(scene){
  const start=scene?.track?.meta?.startLine,spawn=scene?.track?.meta?.start;
  if(!start?.a||!start?.b||!spawn)return 0;
  const midpoint={x:(start.a.x+start.b.x)*.5,y:(start.a.y+start.b.y)*.5};
  const meters=Math.hypot(spawn.x-midpoint.x,spawn.y-midpoint.y)*METERS_PER_PX;
  return Number.isFinite(meters)?clamp(meters,0,45):0;
}

export function simulateLocalRallyGrid(options){
  const {points,distanceM,stockParams,seed,trackId,eloSnapshot={},
    paceVersion=RALLY_AI_PACE_VERSION,trackMeta,runInM=0,chicane,repetitions={},splitFractions,onPilotSplits,onPilotMotion,
    pilots=AI_ELO_PILOTS,storyJudgment,campaignPace=false}=options;
  if(!mandatoryTurnPathValid(trackMeta,points))throw Error('La ruta IA no cumple la maniobra obligatoria del tramo.');
  if(paceVersion===1)return legacyGrid(options);
  const {ds,bend,length,width,path}=sampleRoad(points,distanceM,true,!!onPilotMotion);
  const profile=getRallyDrivingProfile(trackId,trackMeta,true);
  const params=applyRallyDriveProfile(profile,stockParams,profile?.throttleRampSeconds??0);
  const response=clamp(Number(params.longitudinalResponse??1),.05,1);
  const maximum=params.maxFwd*METERS_PER_PX;
  const ceiling=attainableTopSpeedPxps(params)*METERS_PER_PX;
  const engine=params.accel*METERS_PER_PX*response;
  const drag=params.linearDrag*60*response;
  if(!(ceiling>1&&engine>0&&Number.isFinite(drag)))throw Error('No se pudo calcular el ritmo del coche.');
  // Average effective deceleration during a firm press (including brake ramp).
  const massFactor=clamp((4200/Math.max(500,Number(params.massKg)||4200))**.25,1,1.5);
  const serviceBrake=clamp(params.brakeForce*METERS_PER_PX*.31*massFactor,4,28);
  const accelAt=speed=>Math.max(0,engine*(1-clamp(speed/maximum,0,1)**1.8)-speed*drag);
  const zone=chicane&&Number.isFinite(chicane.from)&&Number.isFinite(chicane.to)&&
    chicane.to>chicane.from&&chicane.from>=0&&chicane.to<length&&chicane.limit>5
    ?Math.round((chicane.from+chicane.to)*.5/ds):-1;
  // Recalvi's tight sequences already use several samples for elite
  // drivers. Familiarity also reads a longer arc, but preserves a floor
  // against the original estimate, especially at the tightest apexes.
  const recalvi=paceVersion>=3&&trackId===RECALVI_STAGE_ID;
  const hasPractice=paceVersion>=4&&Object.values(repetitions).some(n=>n>0);
  const averageBends=radius=>bend.map((peak,i)=>{
    let sum=0;
    for(let d=-radius;d<=radius;d++)sum+=(bend[i+d]??peak)*(radius+1-Math.abs(d));
    return sum/(radius+1)**2;
  });
  const recalviBends=recalvi?averageBends(3):null;
  const learnedBends=hasPractice?averageBends(4):null;
  const campaignBends=campaignPace?averageBends(3):null;
  return Object.fromEntries(pilots.map(p=>{
    const elo=Number(eloSnapshot[p.id]??p.elo);
    const skill=clamp((elo-900)/900,0,1.15);
    const key=seed+'|'+trackId+'|'+p.id;
    const face=rollEloAiDie(elo,()=>dice(key));
    // The die only models taking a wider path around the bend; it never
    // touches the engine, corner target speed, braking or race clock directly.
    const extraRadius=(6-face)*.30;
    const seasoned=campaignPace?clamp((elo-1050)/460,0,1):0;
    // Campaign specialists carry more of their available momentum out of
    // corners. The stock car's ceiling stays the same, as does each die face.
    const pace=clamp(.79+.21*skill+.07*seasoned*(1-Math.min(1,skill)),.78,.997);
    // Arcade cornering envelope calibrated against the timed stage geometry.
    // These are estimates, not the actual lateral forces on the player's car.
    const margin=Number(storyJudgment?.[p.id]?.margin)||0;
    const brake=serviceBrake*Math.min(1,.73+.27*Math.min(1,skill)+.10*seasoned)*(1-margin*.65);
    // V5 removes the steep line-reading penalty just below the top rating.
    // Nobody borrows another driver's Elo, straight-line speed or braking.
    const lineSkill=recalvi?clamp((elo-1400)/400,0,1):0;
    const closeRecalviGrid=recalvi&&paceVersion>=5;
    const lineReading=closeRecalviGrid?lineSkill**.30:lineSkill;
    // The middle of the expert band uses more of the stock car's grip
    // through linked bends, without moving the limits at either endpoint.
    const curveSkill=skill+(closeRecalviGrid ? .48*(lineSkill**.46-lineSkill):0);
    const utilization=1+seasoned*(.23-.13*Math.min(1,skill));
    const grip=(11+28*curveSkill)*utilization;
    const familiarity=hasPractice?aiRouteFamiliarity(repetitions[p.id]):0;
    const v=bend.map((curvature,i)=>{
      const peak=Math.max(curvature,(bend[i-1]??0)*.62,(bend[i+1]??0)*.62);
      const relaxed=recalviBends?Math.max(peak*.52,Math.min(peak,recalviBends[i])):peak;
      const original=peak+(relaxed-peak)*lineReading;
      // Use the nearby arc where it only softens a local spike. A sustained
      // tight bend still requires braking; less experienced pilots gain less.
      const base=seasoned>0?Math.max(original*.80,original+.46*seasoned*
        (Math.min(original,campaignBends[i])-original)):original;
      // Knowing the route reduces conservative peak readings across a
      // linked bend. A fully familiar driver still respects its tightest
      // part; no change to the die, the straight-line speed or the chicane.
      const learned=familiarity>0?Math.max(base*.88,Math.min(base,learnedBends[i])):base;
      const corner=base+(learned-base)*familiarity;
      return Math.min(ceiling*pace,Math.sqrt(grip/Math.max(.00025,corner*(1+margin))));
    });
    if(zone>0&&zone<v.length)v[zone]=Math.min(v[zone],(chicane.limit-1)/3.6);
    for(let i=v.length-2;i>=0;i--)v[i]=Math.min(v[i],Math.sqrt(v[i+1]**2+2*brake*ds));
    v[0]=Math.min(v[0],Math.sqrt(2*engine*.80*clamp(runInM,0,45)));
    let seconds=0,splitIndex=0;
    const splits=[],clock=path?new Float32Array(v.length):null;
    for(let i=1;i<v.length;i++){
      const before=v[i-1];
      const trial=Math.sqrt(before**2+2*accelAt(before)*ds);
      const step=Math.sqrt(before**2+2*accelAt((trial+before)*.5)*ds);
      v[i]=Math.min(v[i],step);
      const fade=Math.min(1,i/4,(v.length-i)/4);
      const clearance=Number.isFinite(width[i])?Math.max(0,width[i]*.5-.85):1.5;
      const offset=Math.min(extraRadius,clearance);
      const along=ds*(1+clamp((bend[i-1]+bend[i])*.5*offset*fade,0,.12));
      const segmentSeconds=2*along/Math.max(.55,before+v[i]);
      while(splitIndex<(splitFractions?.length??0)&&splitFractions[splitIndex]*length<=i*ds){
        const fraction=clamp((splitFractions[splitIndex]*length-(i-1)*ds)/ds,0,1);
        splits.push(Math.round((seconds+segmentSeconds*fraction)*1000));
        splitIndex++;
      }
      seconds+=segmentSeconds;
      if(clock)clock[i]=seconds*1000;
    }
    const finish=Math.round(seconds*1000);
    if(onPilotSplits)onPilotSplits(p.id,[...splits,finish]);
    if(clock){clock[clock.length-1]=finish;onPilotMotion(p.id,{path,clock,finish,face});}
    return [p.id,finish];
  }));
}
export function localRallyFinishers(attempt){
  if(!attempt?.rated||!Array.isArray(attempt.stages)||!attempt.stages.length||
       attempt.stages.some(stage=>!rallyAiTimesValid(stage.rivals)))return [];
  return [{id:'human',elapsedMs:attempt.totalMs},...RALLY_AI_IDS.map(id=>({id,
    elapsedMs:attempt.stages.reduce((sum,s)=>sum+s.rivals[id],0)}))]
    .sort((a,b)=>a.elapsedMs-b.elapsedMs||a.id.localeCompare(b.id));
}
