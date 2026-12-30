import {buildSpeedRingGpInsideLine,GP_INSIDE_LEVELS,speedRingGpInsideLevel} from '../ai/speedRingGpInsideLine.js';
import {aiRouteFamiliarity} from '../ai/aiPilotCareer.js';
import {matchesAtlanticoAuthorWorld} from './craftraceAtlanticoAuthorBezier.js';
// DEV-only physical AI pilot director. ONLY the room host owns bot physics.
// All levels use the player's car parameters and the same Arcade integration;
// easy/medium simply choose less ambitious pace, expert has no extra grip/power.
import {buildTrackRacingLineModel} from '../ai/trackRacingLinePlanner.js';
import {buildGuidedTrackRacingLineModel} from '../ai/trackGuidedRacingLinePlanner.js';
import {buildBezierAiRacingLineModel,buildBezierDieVariant} from '../ai/trackBezierAiRacingLinePlanner.js';
import {resolveDirectorGuideSource} from './craftraceDirectorGuideSource.js';
import {isLive4GuidedGSupported} from './craftraceLive4GuidedGExperiment.js';
import {buildTrackSpeedProfile} from '../ai/trackSpeedProfilePlanner.js';
import {buildTrackManeuverPlan} from '../ai/trackManeuverPlanner.js';
import {updateRacePhysicalBot} from '../ai/raceAiController.js';
import {syncLive4CarVisual} from './craftraceLiveV2CarVisual.js';
import {makeLive4LapGates,advanceLive4PhysicalLap} from './craftraceLive4LapGates.js';
import {measureLateralUse} from './craftraceRacingLineTelemetry.js';
import {summarizePlannedLateral,samplePlannedVsReal} from './craftraceLive4LineTrackingAudit.js';
import {makeLive4TimingAudit,observeLive4Timing,summarizeLive4Timing} from './craftraceLive4TimingAudit.js';
import {rollGuidedDie,GUIDED_DIE_TOLERANCE_PX,measureGuidedPass,closeGuidedLap} from './craftraceGuidedDie.js';
import {live4AiPilotForSeat} from './craftraceLive4AiIdentity.js';
import {live4AiPilotById} from './craftraceLive4AiSelection.js';
import {buildOfflineRatedTraceOffsets,offlineRacecraftFitsGates} from '../ai/offlineRatedTrace.js';
import {rollEloAiDie} from '../ai/craftraceAiEloLeague.js';
import {makeAiLabLayout,newAiLabLap,observeAiLabLap,closeAiLabLap} from './craftraceAiLab.js';
import {cornerLearningCalibration,createOfflineCornerLearner} from '../ai/offlineCornerLearning.js';
import {createOfflineLapLearner,offlineLapLearningRecipe} from '../ai/offlineLapLearning.js';
import {live4GDriverSkill,offlineRatedDriverSkill} from '../ai/craftraceLive4GDriverSkill.js';

const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const TINTS=[0xffc35b,0x73d7ff,0xee81ce,0x9affbb];
// The G experiment compares die skills on equal car physics. Ordinary A/B
// retains its existing seat-dependent variety until evaluated separately.
export function live4AiSeatPaceBias({guidedG=false,difficulty=3,style=0}={}){
 if(guidedG===true&&Number(difficulty)===3)return 1;
 return [1,.985,.97][Number(style)]??1;
}
export const newLive4GPhysicalLap=()=>({
 samples:0,sumLineErrorPx:0,maxLineErrorPx:0,sumSpeed:0,sumBrake:0,
 brakeActiveSamples:0,peakBrake:0,sumAbsSteer:0,
 sumCornerDecision:0,sumCornerThrottleDecision:0,sumThrottle:0,
 sumEntryPhase:0,sumExitPhase:0,entryLeadMs:0,exitLagMs:0
});
export function measureLive4GPhysicalLap(lap,control){
 if(!lap||!control?.valid)return;
 lap.samples++;
 const error=Math.max(0,Number(control.distanceToLine)||0);
 lap.sumLineErrorPx+=error;
 lap.maxLineErrorPx=Math.max(lap.maxLineErrorPx,error);
 lap.sumSpeed+=Math.max(0,Number(control.speed)||0);
 const brake=Math.max(0,Number(control.brake)||0);
 lap.sumBrake+=brake;
 if(brake>0.001)lap.brakeActiveSamples++;
 lap.peakBrake=Math.max(lap.peakBrake,brake);
 lap.sumAbsSteer+=Math.abs(Number(control.steer)||0);
 lap.sumCornerDecision+=Number(control.live4GCornerSpeedFactor)||1;
 lap.sumCornerThrottleDecision+=Number(control.live4GCornerThrottleFactor)||1;
 lap.sumThrottle+=Number(control.throttle)||0;
 lap.sumEntryPhase+=Number(control.live4GEntryPhase)||0;
 lap.sumExitPhase+=Number(control.live4GExitPhase)||0;
 lap.entryLeadMs=Number(control.live4GEntryLeadMs)||0;
 lap.exitLagMs=Number(control.live4GExitLagMs)||0;
}
export function summarizeLive4GPhysicalLap(lap,number){
 const n=Math.max(1,Number(lap?.samples)||0);
 const round=value=>Math.round(value*100)/100;
 return {lap:number,samples:lap?.samples||0,
  meanLineErrorPx:round((lap?.sumLineErrorPx||0)/n),
  maxLineErrorPx:round(lap?.maxLineErrorPx||0),
  meanSpeedPxS:round((lap?.sumSpeed||0)/n),
  meanBrake:round((lap?.sumBrake||0)/n),
  brakeActivePct:round((lap?.brakeActiveSamples||0)/n*100),
  peakBrake:round(lap?.peakBrake||0),
  meanAbsSteer:round((lap?.sumAbsSteer||0)/n),
  meanCornerDecisionPct:round((lap?.sumCornerDecision||n)/n*100),
  meanCornerThrottleDecisionPct:round((lap?.sumCornerThrottleDecision||n)/n*100),
  meanThrottlePct:round((lap?.sumThrottle||0)/n*100),
  meanEntryPhasePct:round((lap?.sumEntryPhase||0)/n*100),
  meanExitPhasePct:round((lap?.sumExitPhase||0)/n*100),
  entryLeadMs:round(lap?.entryLeadMs||0),
  exitLagMs:round(lap?.exitLagMs||0)};
}
export const LIVE4_AI_LEVELS=Object.freeze({
  1:Object.freeze({title:'Principiante',pace:0.70,cornerRisk:0,plannerLateralAccel:1050,plannerDrive:.58,plannerBrake:.67}),
  2:Object.freeze({title:'Competitivo',pace:0.86,cornerRisk:0.17,plannerLateralAccel:1450,plannerDrive:.80,plannerBrake:.85}),
  3:Object.freeze({title:'Experto',pace:1,cornerRisk:0.35,plannerLateralAccel:2050,plannerDrive:1,plannerBrake:1})
});
const speedOf=body=>Math.hypot(body?.body?.velocity?.x||0,body?.body?.velocity?.y||0);

export class CrafRaceLive4BotDirector{
 constructor(scene,{roster,hostId,localId,startingGrid,laps=3,preview=false,live4GuidedGTrial=false,aiIdentitySeed=null,aiPilotIds=null,offlineCareerRatings=null,offlineRouteRepetitions=null,offlineLearningScope=null,offlineLearningStorage,storyPilots}={}){
  if(!scene?.physics?.add?.sprite||!Array.isArray(roster)||hostId!==localId)
    throw Error('Only a physics-ready host can drive LIVE AI');
  const ai=roster.filter(x=>x.kind==='ai');
  // Four AI may run only in this device's off-grid director preview.
  // The authenticated LIVE 4 room keeps its original 1-3 bot restriction.
  const offlineFull=!preview&&scene?._offlineFourRace?.capacity===17&&
    !scene._crafRaceLiveV2RoomId&&hostId==='local-player'&&
    roster.length===17&&roster.filter(x=>x.kind==='human').length===1&&
    new Set(roster.map(x=>x.seat)).size===17&&roster.every(x=>Number.isInteger(x.seat)&&x.seat>=0&&x.seat<17);
  if((preview&&scene?._crafRaceDirectorPreview!==true)||
     ai.length>(offlineFull?16:preview?4:3)||
     ai.some(x=>!LIVE4_AI_LEVELS[x.difficulty]||x.owner_id!==hostId))
    throw Error('Invalid AI assignment');
  this.scene=scene;this.bots=[];this.laps=clamp(Math.floor(laps),1,30);
  this.lastUpdated=0;this.lastCpuMs=0;this.cpuTotalMs=0;this.cpuSamples=0;
  this.profiles=new Map();
  this.preview=preview===true;this.raceStarted=false;
  this.aiIdentitySeed=typeof aiIdentitySeed==='string'?aiIdentitySeed:null;
  this.aiPilotIds=aiPilotIds;
  const exhibition=this.preview?scene._directorExhibition:
    ((!scene._crafRaceLiveV2RoomId&&hostId==='local-player'&&scene._offlineFourRace?.capacity===4)?scene._participantExhibition:null);
  this.exhibitionNamed=exhibition?.pilots?.length===4;
  // Both entry paths of the same local bracket must use the same validated
  // driving line. Participant heats are not ordinary offline A/B races.
  const exhibitionLine=this.exhibitionNamed&&scene.trackKey==='santa-cruz';
  this.exhibitionLine=exhibitionLine;
  // Competition skills must never leak into online or the director preview.
  this.offlineRated=!this.preview&&hostId==='local-player'&&
    scene._offlineFourRace?.rated===true&&!scene._crafRaceLiveV2RoomId&&offlineCareerRatings!=null;
  // The offline bridge runs inside the human scene's input wrappers. Those
  // temporarily scale scene.accel, brakeForce and turnRate for analogue
  // controls. Use the same prepared car, not the human's live pedal/steering.
  if(hostId==='local-player'&&scene._offlineFourRace&&!scene._crafRaceLiveV2RoomId){
    const car=scene.carParams||{};
    this.offlineVehicle=Object.freeze({
      maxFwd:car.maxFwd??scene.maxFwd,accel:car.accel??scene.accel,
      brakeForce:car.brakeForce??scene.brakeForce,linearDrag:car.linearDrag??scene.linearDrag,
      turnRate:car.turnRate??scene.turnRate,steering:Object.freeze({...car.steering})
    });
  }
  this.live4GuidedGTrial=!this.preview&&live4GuidedGTrial===true&&
    (isLive4GuidedGSupported({trackId:scene.trackKey,dev:true,aiDifficulty:3})||(hostId==='local-player'&&!scene._crafRaceLiveV2RoomId&&scene._offlineFourRace?.difficulty===3&&matchesAtlanticoAuthorWorld(scene.track?.meta)));
  this.timingAudit=makeLive4TimingAudit();
  if(ai.length===0){this.profile=null;return;}
  if(scene.track?.closed===false||scene.track?.meta?.closed===false)
    throw Error('Live AI currently requires a closed circuit');
  const centerline=scene.track?.meta?.raceCenterline||scene.track?.meta?.centerline;
  const width=Number(scene.track?.meta?.trackWidth||140);
  this.lapGates=makeLive4LapGates({
    centerline,trackWidth:width,
    finishLine:scene.track?.meta?.finishLine||scene.track?.meta?.finish,
    checkpoints:scene.track?.meta?.checkpoints
  });
  const trackGeometry={raceCenterline:centerline,trackWidth:width};
  const line=buildTrackRacingLineModel(trackGeometry);
  const expertLine=buildTrackRacingLineModel(trackGeometry,{apexCommitment:.22});
  this.standardExpertLine=expertLine;
  this.previewExpertLine=(preview||exhibitionLine)?buildTrackRacingLineModel(trackGeometry,{
    apexCommitment:.22,racecraftPreview:true
  }):null;
  this.previewGuidedLine=null;this.previewGuidedProfile=null;this.previewGuideReport=null;
  this.previewGuideTargets=[];
  this.previewBezierActive=false;
  this.previewBezierOptions=null;
  this.previewMode='A';
  if(preview||this.live4GuidedGTrial||exhibitionLine){
    const authored=resolveDirectorGuideSource(scene.track);
    if(authored.bezier){
      const opts={carRadius:Math.max(8,Math.round(14*Number(authored.carScale||1)))};
      const result=buildBezierAiRacingLineModel(this.standardExpertLine,
        authored.bezier,authored.shape,authored.dimensions,opts);
      this.previewGuideReport={...result.report,source:'trackstudio-bezier'};
      if(result.report.active){
        this.previewGuidedLine=result.model;
        this.previewBezierActive=true;
        this.previewBezierOptions={...opts,shape:authored.shape,
          dimensions:authored.dimensions};
      }
    }else if(authored.guides?.points?.length){
      const result=buildGuidedTrackRacingLineModel(
        this.standardExpertLine,authored.guides,authored.shape,
        authored.dimensions,
        {carRadius:Math.max(8,Math.round(14*Number(authored.carScale||1)))});
      this.previewGuideReport={...result.report,source:authored.source};
      if(result.report.active){
        this.previewGuidedLine=result.model;
        this.previewGuideTargets=result.report.targets||[];
      }
    }else{
      // Distinguish a genuinely guide-free circuit from a missing/invalid plan.
      this.previewGuideReport={active:false,reason:'no-guides',accepted:0,
        total:0,source:authored.source,entries:[]};
    }
  }
  if(this.live4GuidedGTrial&&!this.previewBezierActive)
    throw Error('LIVE 4 G: no se ha validado la Bézier de este circuito');
  if(!expertLine.valid||expertLine.racingLine.length!==line.racingLine.length||
     ((preview||exhibitionLine)&&(!this.previewExpertLine?.valid||
       this.previewExpertLine.racingLine.length!==line.racingLine.length)))
    throw Error('Expert racing line invalid');
  // Previously the planner assumed 520px/s while the actual car was limited
  // to ~420px/s. The controller normalized twice and drove every bot too slowly.
  // Plan against the host's actual car envelope; never grant extra physics.
  const maxFwd=Math.max(80,Number(this.offlineVehicle?.maxFwd||scene.maxFwd||scene.carParams?.maxFwd||420));
  const driveAccel=Math.max(20,Number(this.offlineVehicle?.accel||scene.accel||scene.carParams?.accel||520));
  const brakeDecel=Math.max(20,Number(this.offlineVehicle?.brakeForce||scene.brakeForce||scene.carParams?.brakeForce||720));
  // Steering physics limits speed in tight corners; lateral grip alone
  // overestimates hairpin entry speed. LIVE4-only expert envelope.
  // Planner uses the nominal steering bound. Physical steering continues
  // respecting speed-dependent grip and turn factors inside the controller.
  const yawAtSpeed=Math.max(.1,Number(this.offlineVehicle?.turnRate||scene.turnRate||scene.carParams?.turnRate||2.4));
  for(const [level,settings] of Object.entries(LIVE4_AI_LEVELS)){
    const expert=Number(level)===3;
    const profile=buildTrackManeuverPlan(buildTrackSpeedProfile(expert?expertLine:line,{
      maxSpeed:maxFwd,lateralAccel:settings.plannerLateralAccel,
      minCornerSpeed:expert?80:125,
      ...(expert?{maxYawRate:yawAtSpeed,curvatureSmoothWindow:21}:{}),
      driveAccel:driveAccel*settings.plannerDrive,
      brakeDecel:brakeDecel*settings.plannerBrake
    }));
    if(expert)profile.live4CurveComplexity=expertLine.metrics.meanAbsCurvature;
    if(!profile.valid||!Array.isArray(profile.samples)||profile.samples.length<12)
      throw Error('No se puede preparar IA física para este circuito');
    this.profiles.set(Number(level),profile);
  }
  this.standardExpertProfile=this.profiles.get(3);
  this.previewExpertProfile=null;this.previewRacecraft=false;
  if(preview||exhibitionLine){
    this.previewExpertProfile=buildTrackManeuverPlan(buildTrackSpeedProfile(
      this.previewExpertLine,{
        maxSpeed:maxFwd,lateralAccel:LIVE4_AI_LEVELS[3].plannerLateralAccel,
        minCornerSpeed:80,maxYawRate:yawAtSpeed,curvatureSmoothWindow:21,
        driveAccel,brakeDecel
      }));
    if(!this.previewExpertProfile.valid)throw Error('Preview racecraft plan invalid');
    this.previewExpertProfile.live4CurveComplexity=
      this.previewExpertLine.metrics.meanAbsCurvature;
  }
  if((preview||this.live4GuidedGTrial||exhibitionLine)&&this.previewGuidedLine){
    const guidedProfile=buildTrackManeuverPlan(buildTrackSpeedProfile(
      this.previewGuidedLine,{
        maxSpeed:maxFwd,lateralAccel:LIVE4_AI_LEVELS[3].plannerLateralAccel,
        minCornerSpeed:80,maxYawRate:yawAtSpeed,curvatureSmoothWindow:21,
        driveAccel,brakeDecel
      }));
    if(guidedProfile.valid&&guidedProfile.samples?.length>=12){
      guidedProfile.live4CurveComplexity=this.previewGuidedLine.metrics.meanAbsCurvature;
      this.previewGuidedProfile=guidedProfile;
    }else{
      this.previewGuideReport={...this.previewGuideReport,active:false,
        reason:'invalid-guided-speed-profile'};
      this.previewGuidedLine=null;
    }
  }
  if(this.live4GuidedGTrial){
    if(!this.previewBezierActive||!this.previewGuidedProfile)
      throw Error('LIVE 4 G: perfil Bézier no válido; salida bloqueada');
    this.profiles.set(3,this.previewGuidedProfile);
    this.previewMode='G';
  }
  if(exhibitionLine){
    // Match G (authored Bézier) or B fallback across both event entry paths.
    // Do so before constructing AI bodies so initial sample indices agree.
    this.previewMode=this.previewGuidedProfile?'G':'B';
    this.profiles.set(3,this.previewGuidedProfile||this.previewExpertProfile);
  }
  this._bezierSpeedOptions={
    maxSpeed:maxFwd,lateralAccel:LIVE4_AI_LEVELS[3].plannerLateralAccel,
    minCornerSpeed:80,maxYawRate:yawAtSpeed,curvatureSmoothWindow:21,
    driveAccel,brakeDecel
  };
  this.aiLabLayout=this.live4GuidedGTrial?makeAiLabLayout(this.previewGuidedProfile?.samples):null;
  this.profile=this.profiles.get(3);this.spacing=Number(line.spacing||10);
  if(this.offlineRated){
    const attachRatedLine=(profile,racingLine)=>{
      profile.offlineTraceOffsets=buildOfflineRatedTraceOffsets(
        profile.samples,scene.track.meta,this.lapGates.gates,racingLine.centerline);
      profile.offlineRacecraftSafe=offlineRacecraftFitsGates(
        profile.samples,this.lapGates.gates,scene.track.meta?.carScale);
      if(!offlineLearningScope||!profile.offlineRacecraftSafe)return null;
      const config=scene._offlineFourRace;
      const recipe=offlineLapLearningRecipe(scene.trackKey,config,this.offlineVehicle);
      const calibration=cornerLearningCalibration(scene.track.meta,profile.samples,
        racingLine.centerline,this.lapGates.gates,this.spacing,{lap:recipe==='broad'});
      const options={scope:offlineLearningScope,trackKey:scene.trackKey,carId:config.carId,
        vehicle:this.offlineVehicle,calibration,trace:profile.offlineTraceOffsets,
        storage:offlineLearningStorage,contact:config.contact,capacity:config.capacity};
      return recipe?createOfflineLapLearner(options):createOfflineCornerLearner(options);
    };
    this.cornerLearner=attachRatedLine(this.profile,this.standardExpertLine);
    if(scene.trackKey==='speed-ring-gp'&&!scene._storyRaceContext&&!scene._weeklyGpContext){
      this.gpInsideProfiles=new Map();
      for(const level of Object.keys(GP_INSIDE_LEVELS)){
        const line=buildSpeedRingGpInsideLine(this.standardExpertLine,level);
        const profile=buildTrackManeuverPlan(buildTrackSpeedProfile(line,this._bezierSpeedOptions));
        if(!profile.valid)continue;
        profile.live4CurveComplexity=line.metrics.meanAbsCurvature;
        const learner=attachRatedLine(profile,line);
        if(profile.offlineRacecraftSafe)this.gpInsideProfiles.set(level,{line,profile,learner});
      }
    }
  }
  const sprite=scene.carRig?.list?.find?.(item=>item?.texture?.key);
  if(!sprite)throw Error('Player car visuals unavailable');
  for(const item of ai){
   const profile=this.profiles.get(item.difficulty);
   const grid=startingGrid?.positions?.[item.seat];
   if(!grid)throw Error('Missing AI start position');
   const spawnBack=startingGrid.trackAligned?0:44;
   const x=grid.x-Math.cos(grid.r)*spawnBack,
     y=grid.y-Math.sin(grid.r)*spawnBack;
   const body=scene.physics.add.sprite(x,y,'__BODY__');
   body.setVisible(false);
   body.setCircle(Math.max(7,Math.round(14*Number(scene.track?.meta?.carScale||1))));
   body.setCollideWorldBounds(true);body.setBounce(0);body.setDrag(0,0);
   body.rotation=grid.r;body.setVelocity(0,0);
   // The player's real skin may not be loaded yet. Hide the placeholder
   // until a verified texture exists, then follow any async skin/fit changes.
   const visual=scene.add.sprite(0,0,'__DEFAULT').setVisible(false);
   const rig=scene.add.container(x,y,[visual]).setDepth(29);
   syncLive4CarVisual(scene,visual,TINTS[item.seat%TINTS.length]);
   rig.rotation=grid.r+(scene._carVisualRotOffset||0);
   let best=0,bd=Infinity;
   for(let i=0;i<profile.samples.length;i++){
    const p=profile.samples[i],dist=(p.x-x)**2+(p.y-y)**2;
    if(dist<bd){best=i;bd=dist;}
   }
   const identity=(this.offlineRated?storyPilots?.[item.seat]:null)||
     ((this.live4GuidedGTrial||offlineFull||this.exhibitionNamed)?live4AiPilotById(this.aiPilotIds?.[item.seat]):null)||
     (this.aiIdentitySeed?live4AiPilotForSeat(this.aiIdentitySeed,item.seat):null);
   const careerElo=this.offlineRated?offlineCareerRatings[identity?.id]:
     this.exhibitionNamed?exhibition.ratings?.[identity?.id]:null;
   const bot={seat:item.seat,difficulty:item.difficulty,
     aiPilot:Number.isFinite(careerElo)?{...identity,elo:careerElo}:identity,
     gpInside:this.gpInsideProfiles?.get(speedRingGpInsideLevel(careerElo??identity?.elo)),
     plannerBody:body,rig,visual,style:(item.seat*2+1)%3,
     _plannerSampleIndex:best,
     _live4GDriverSkill:null,
     routeFamiliarity:this.offlineRated?aiRouteFamiliarity(offlineRouteRepetitions?.[identity?.id]):0,
     lastIndex:best,sampleProgress:0,completedLaps:0,
     gatePhase:0,lastPhysicalPosition:{x,y},
     finished:false,finishAt:null,lapTimes:[],lastLapAt:null,
     lastPoseAt:0,lastPose:null,
     guidedRoll:null,guidedTolerancePx:null,guidedLapHistory:[],bezierDieHistory:[],
     bezierLapTelemetry:[],_bezierLapTelemetry:newLive4GPhysicalLap(),
     _aiLabLap:newAiLabLap(this.aiLabLayout),
     _guidedNearestPx:{},_guidedPrevPosition:{x,y},
     cornerDiagnostics:{samples:0,sumError:0,maxError:0,overWide:0,lastAimSteps:null,
       lateralCount:0,lateralSum:0,lateralMax:0,lateralNearEdge:0,
       targetSum:0,followErrorSum:0,followErrorMax:0}};
   this.bots.push(bot);
  }
  if(this.live4GuidedGTrial||this.offlineRated||(this.exhibitionNamed&&!this.preview))for(const bot of this.bots){
    if(bot.difficulty!==3)continue;
    const die=this._rollBotDie(bot);
    bot.guidedRoll=die.face;bot.guidedTolerancePx=die.tolerancePx;
    this._setBezierDieForLap(bot,1);
  }
 }
 // G and local competition use the profile's Elo-biased die.
 // Neither path grants enhanced vehicle physics.
 _rollBotDie(bot){
  if((!this.live4GuidedGTrial&&!this.offlineRated&&!this.exhibitionNamed)||!bot.aiPilot)return rollGuidedDie();
  const face=rollEloAiDie(bot.aiPilot.elo);
  return{face,tolerancePx:GUIDED_DIE_TOLERANCE_PX[face]};
 }
 // LIVE 4 host G is opt-in per server-authorized room. A/B remain unchanged.
 previewActiveLine(){
  return (this.preview||this.live4GuidedGTrial||this.exhibitionLine)&&this.previewMode==='G'&&this.previewGuidedLine
    ?this.previewGuidedLine
    :(this.preview||this.exhibitionLine)&&this.previewMode==='B'
      ?this.previewExpertLine:this.standardExpertLine;
 }
 _bezierProfileForDie(seat,face){
  if(!this.previewBezierActive||!this.previewBezierOptions)return null;
  const options=this.previewBezierOptions;
  const line=buildBezierDieVariant(this.previewGuidedLine,face,seat,
    options.shape,options.dimensions,{
      carRadius:options.carRadius,
      // Only authorized DEV LIVE 4 G rooms use calibrated dice.
      // Ordinary A/B, non-G online and local Realizador retain their planners.
      monotoneCalibration:this.live4GuidedGTrial===true
    });
  const profile=buildTrackManeuverPlan(buildTrackSpeedProfile(
    line,this._bezierSpeedOptions));
  if(!profile.valid)return this.previewGuidedProfile;
  profile.live4CurveComplexity=line.metrics.meanAbsCurvature;
  // Actual selected, asphalt-safe modification (may be zero for a narrow
  // curve): a roll is NOT proof that the physical car reached the target.
  profile.live4DieVariationPx=Number(line.metrics?.dieVariationPx)||0;
  return profile;
 }
 _setBezierDieForLap(bot,lap){
  const driverSkill=this.offlineRated
    ?offlineRatedDriverSkill(bot.aiPilot?.elo,bot.guidedRoll,bot.routeFamiliarity)
    :(this.live4GuidedGTrial||this.exhibitionNamed)?live4GDriverSkill(bot.aiPilot?.elo,bot.guidedRoll):null;
  bot._live4GDriverSkill=driverSkill&&Number.isFinite(bot.aiPilot?.storyMargin)?
    {...driverSkill,hesitation:Math.min(1,driverSkill.hesitation+bot.aiPilot.storyMargin)}:driverSkill;
  // Ranked pilots share the validated line and speed plan. The die affects
  // steering precision, not their pace decisions or path geometry.
  const profile=this.exhibitionNamed
    ?this.profiles.get(bot.difficulty)
    :this.offlineRated&&this.previewBezierActive
     ?this.previewGuidedProfile:this._bezierProfileForDie(bot.seat,bot.guidedRoll);
  bot._bezierProfile=profile;
  if(!Number.isInteger(lap)||lap<1||lap>this.laps)return;
  bot.bezierDieHistory.push({
    lap,face:bot.guidedRoll,
    plannedVariationPx:Number(profile?.live4DieVariationPx)||0
  });
 }
 setPreviewLineMode(mode){
  if(!this.preview||this.raceStarted||!['A','B','G'].includes(mode))return false;
  const chosen=mode==='A'?this.standardExpertProfile
    :mode==='B'?this.previewExpertProfile:this.previewGuidedProfile;
  if(!chosen)return false;
  this.previewMode=mode;
  this.previewRacecraft=mode!=='A'; // backwards-compatible A/B diagnostics
  this.profiles.set(3,chosen);this.profile=chosen;
  for(const bot of this.bots){
    bot._bezierProfile=null;
    bot.bezierDieHistory=[];
    if((mode!=='G'&&!this.exhibitionNamed)||bot.difficulty!==3)continue;
    // Every new pre-start selection of G creates its own independent dice
    // sequence. No visible pause, button or roll animation.
    const die=this.exhibitionNamed?this._rollBotDie(bot):rollGuidedDie();
    bot.guidedRoll=die.face;bot.guidedTolerancePx=die.tolerancePx;
    if(this.previewBezierActive||this.exhibitionNamed)this._setBezierDieForLap(bot,1);
  }
  return true;
 }
 setPreviewRacecraft(enabled){
  return this.setPreviewLineMode(enabled?'B':'A');
 }
 diagnosticLines(){
  const line=this.previewActiveLine();
  return{centerline:line?.centerline||[],target:line?.racingLine||[]};
 }
 update(deltaMs,now,started,localFrameMs=null,drafting=null){
  if(!this.bots.length)return [];
  const scene=this.scene;
  // Refresh even during countdown, after the host's skin promise resolves.
  for(const bot of this.bots)syncLive4CarVisual(scene,bot.visual,TINTS[bot.seat%TINTS.length]);
  if(!started)return [];
  this.raceStarted=true;
  observeLive4Timing(this.timingAudit,Number(deltaMs));
  const startedCpu=performance.now();
  const dt=clamp((Number(deltaMs)||16.667)/1000,.001,.05),packets=[];
  const maxSpeed=Math.max(80,Number(this.offlineVehicle?.maxFwd||scene.maxFwd||scene.carParams?.maxFwd||420));
  for(const bot of this.bots){
   if(bot.finished)continue;
   const settings=LIVE4_AI_LEVELS[bot.difficulty];
   const profile=bot.gpInside?.profile||bot._bezierProfile||this.profiles.get(bot.difficulty);
   const learner=bot.gpInside?bot.gpInside.learner:this.cornerLearner;
   const bezierActive=(this.preview||this.live4GuidedGTrial||this.exhibitionLine)&&this.previewMode==='G'&&
     bot.difficulty===3&&this.previewBezierActive;
   const guidedActive=(this.preview||this.live4GuidedGTrial||this.exhibitionLine)&&this.previewMode==='G'&&
     bot.difficulty===3&&this.previewGuideTargets.length>0;
   // In G, all seats share equal max speed: the die must not be masked by
   // a fixed 1.5–3% seat penalty. A/B keeps the proven legacy behavior.
   const paceBias=live4AiSeatPaceBias({
     guidedG:(this.live4GuidedGTrial||this.offlineRated||this.exhibitionNamed),difficulty:bot.difficulty,style:bot.style});
   const control=updateRacePhysicalBot(bot,profile,{
     dt,spacing:this.spacing,maxFwd:maxSpeed*settings.pace*paceBias,
     live4PrecisionCornering:bot.difficulty===3,
     // Exhibition decisions must not depend on whether a human is present.
     stableStraightSteering:Boolean(this.offlineVehicle)&&!this.exhibitionLine,
     draftingStrength:drafting?.forBot(bot),
     draftingRacecraft:this.offlineVehicle?drafting?.drivingFor?.(bot):undefined,
     live4GDriverSkill:(bezierActive||this.offlineRated||this.exhibitionNamed)?bot._live4GDriverSkill:null,
     live4GuidedApex:guidedActive?{
       guides:this.previewGuideTargets,tolerancePx:(this.offlineRated||this.exhibitionNamed)?12:bot.guidedTolerancePx}:
       bezierActive?{continuousOnly:true,guides:[]}:null,
     cornerLearning:learner?.drive,cornerLearningNow:now,
     cornerLearningDtMs:Number(deltaMs),
     cornerRisk:settings.cornerRisk,
     accel:Number(this.offlineVehicle?.accel||scene.accel||scene.carParams?.accel||520),
     brakeForce:Number(this.offlineVehicle?.brakeForce||scene.brakeForce||scene.carParams?.brakeForce||720),
     linearDrag:Number(this.offlineVehicle?.linearDrag||scene.linearDrag||scene.carParams?.linearDrag||.004),
     turnRate:Number(this.offlineVehicle?.turnRate||scene.turnRate||scene.carParams?.turnRate||2.4),
     steering:this.offlineVehicle?.steering||scene.carParams?.steering||{}
   });
   const body=bot.plannerBody;
   bot.rig.setPosition(body.x,body.y).setRotation(body.rotation+(scene._carVisualRotOffset||0));
   if(!control.valid)continue;
   if(bezierActive)measureLive4GPhysicalLap(bot._bezierLapTelemetry,control);
   if(bezierActive&&this.aiLabLayout)observeAiLabLap(bot._aiLabLap,control,dt,profile.samples.length);
   if(guidedActive){
     measureGuidedPass(bot,this.previewGuideTargets,bot._guidedPrevPosition,
       {x:body.x,y:body.y},control.nearestIndex,profile.samples.length);
     bot._guidedPrevPosition={x:body.x,y:body.y};
   }
   // Record real cross-track errors, not just nominal plan speed. Useful for
   // identifying overrun sectors on devices without an intrusive debug HUD.
   if(bot.difficulty===3&&(!bot._cornerDiagnosticAt||now-bot._cornerDiagnosticAt>=125)){
     bot._cornerDiagnosticAt=now;
     const d=bot.cornerDiagnostics;
     d.samples++;d.sumError+=control.distanceToLine;
     d.maxError=Math.max(d.maxError,control.distanceToLine);
     if(control.distanceToLine>this.spacing*6)d.overWide++;
     d.lastAimSteps=control.precisionAimSteps;
     // Compare physical cars to the CURRENT CENTERLINE, independent of their
     // chosen race line. This is how we detect centerline hugging in practice.
     const candidate=bot.gpInside?.line||(guidedActive?this.previewGuidedLine:this.previewActiveLine());
     const occupied=measureLateralUse(candidate,body.x,body.y,control.nearestIndex);
     if(occupied){
       d.lateralCount++;
       d.lateralSum+=occupied.absoluteFraction;
       d.lateralMax=Math.max(d.lateralMax,occupied.absoluteFraction);
       if(occupied.absoluteFraction>=.70)d.lateralNearEdge++;
       const follow=samplePlannedVsReal(candidate,occupied);
       if(follow){
         d.targetSum+=Math.abs(follow.targetFraction);
         d.followErrorSum+=follow.errorFraction;
         d.followErrorMax=Math.max(d.followErrorMax,follow.errorFraction);
       }
     }
   }
   if(bot.lastLapAt===null)bot.lastLapAt=now;
   const n=profile.samples.length,next=control.nearestIndex;
   let step=next-bot.lastIndex;
   if(step< -n/2)step+=n;
   if(step>n/2)step-=n;
   if(step>0&&step<Math.min(50,n*.12))bot.sampleProgress+=step;
   bot.lastIndex=next;
   // Sample progress remains telemetry only. Require swept physical crossings
   // of both checkpoints and the REAL finish gate, in race direction.
   const lapPassed=advanceLive4PhysicalLap(bot,this.lapGates,now,this.laps,localFrameMs);
   if(lapPassed)learner?.finishLap(bot);
   if((guidedActive||bezierActive)&&lapPassed){
     if(bezierActive){
       const lapMeasure=summarizeLive4GPhysicalLap(bot._bezierLapTelemetry,bot.completedLaps);
       const zones=closeAiLabLap(bot._aiLabLap);
       if(zones)lapMeasure.zonasIA=zones;
       bot.bezierLapTelemetry.push(lapMeasure);
       bot._aiLabLap=newAiLabLap(this.aiLabLayout);
       bot._bezierLapTelemetry=newLive4GPhysicalLap();
     }
     if(guidedActive)closeGuidedLap(bot,this.previewGuideTargets);
     if(!bot.finished){
       const die=this._rollBotDie(bot);
       bot.guidedRoll=die.face;bot.guidedTolerancePx=die.tolerancePx;
       if(bezierActive||this.offlineRated||this.exhibitionNamed)
         this._setBezierDieForLap(bot,bot.completedLaps+1);
     }
   }
   else if((this.offlineRated||this.exhibitionNamed)&&lapPassed&&!bot.finished){
     // Same lap gate, without opting ordinary circuits into the G-line mode.
     const die=this._rollBotDie(bot);
     bot.guidedRoll=die.face;bot.guidedTolerancePx=die.tolerancePx;
     this._setBezierDieForLap(bot,bot.completedLaps+1);
   }
   const pose={x:body.x,y:body.y,angle:body.rotation,
     speed:speedOf(body),lap:bot.completedLaps,
     tick:Math.max(0,Math.floor(scene.simTick||0))};
   bot.lastPose=pose;
   if(now-bot.lastPoseAt>=150){bot.lastPoseAt=now;packets.push({seat:bot.seat,pose});}
  }
  this.lastCpuMs=performance.now()-startedCpu;
  this.cpuTotalMs+=this.lastCpuMs;this.cpuSamples++;
  return packets;
 }
 results(){
  return this.bots.filter(bot=>bot.finished).map(bot=>({
   seat:bot.seat,lapTimes:bot.lapTimes.slice(),
   ...(bot.aiPilot?{aiPilotId:bot.aiPilot.id,aiPilotName:bot.aiPilot.name,aiPilotElo:bot.aiPilot.elo}:{}),
   guidedLapHistory:bot.guidedLapHistory.slice(),
   ...((this.preview||this.live4GuidedGTrial)?{
     bezierDieHistory:bot.bezierDieHistory.map(x=>({...x})),
     bezierLapTelemetry:bot.bezierLapTelemetry.map(x=>({...x}))
   }:{}),
   elapsedMs:bot.lapTimes.reduce((sum,ms)=>sum+ms,0),difficulty:bot.difficulty
  }));
 }
 stats(){return {
  count:this.bots.length,botCpuMeanMs:this.cpuSamples?this.cpuTotalMs/this.cpuSamples:0,
  botCpuLastMs:this.lastCpuMs,finished:this.bots.filter(x=>x.finished).length,
  timing:summarizeLive4Timing(this.timingAudit),
  plan:summarizePlannedLateral(this.previewActiveLine()),
   live4GuidedGTrial:this.live4GuidedGTrial,
  ...(this.preview?{guided:this.previewGuideReport,previewMode:this.previewMode,
    dice:this.bots.map(b=>({seat:b.seat,face:b.guidedRoll,
      tolerancePx:b.guidedTolerancePx,laps:b.guidedLapHistory.length}))}:{}),
  cornerDiagnostics:this.bots.filter(b=>b.difficulty===3).map(b=>({
   seat:b.seat,samples:b.cornerDiagnostics.samples,
   meanError:b.cornerDiagnostics.samples
     ?b.cornerDiagnostics.sumError/b.cornerDiagnostics.samples:0,
   maxError:b.cornerDiagnostics.maxError,wideSamples:b.cornerDiagnostics.overWide,
   aimSteps:b.cornerDiagnostics.lastAimSteps,
   lateralSamples:b.cornerDiagnostics.lateralCount,
   lateralMeanPct:b.cornerDiagnostics.lateralCount
     ?Math.round(b.cornerDiagnostics.lateralSum/b.cornerDiagnostics.lateralCount*100):0,
   lateralMaxPct:Math.round(b.cornerDiagnostics.lateralMax*100),
   targetMeanPct:b.cornerDiagnostics.lateralCount
     ?Math.round(b.cornerDiagnostics.targetSum/b.cornerDiagnostics.lateralCount*100):0,
   followMeanErrorPct:b.cornerDiagnostics.lateralCount
     ?Math.round(b.cornerDiagnostics.followErrorSum/b.cornerDiagnostics.lateralCount*100):0,
   followMaxErrorPct:Math.round(b.cornerDiagnostics.followErrorMax*100),
   lateralNearEdgePct:b.cornerDiagnostics.lateralCount
     ?Math.round(b.cornerDiagnostics.lateralNearEdge/b.cornerDiagnostics.lateralCount*100):0
  }))
 };}
 saveOfflineLearning(){
  this.cornerLearner?.save();
  for(const {learner} of this.gpInsideProfiles?.values()??[])learner?.save();
 }
 destroy(){
  for(const bot of this.bots){bot.rig?.destroy?.();bot.plannerBody?.destroy?.();}
  this.bots=[];this.profiles.clear();this.gpInsideProfiles?.clear();this.scene=null;
 }
}
