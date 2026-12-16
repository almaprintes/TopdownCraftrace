// src/game/ai/survivalPhysicalBotController.js
// Fase 3: controlador físico de un único bot experimental.
// Produce dirección, gas y freno; nunca teletransporta el cuerpo durante la marcha.
import {reducedDraftDrag} from './speedRingDraft.js';
import {nextGuidedApex,nearestContinuousGuidedSample} from '../online/craftraceGuidedDie.js';
import {live4GCornerDecisions,live4GCornerTiming,offlineRatedTraceBlend} from './craftraceLive4GDriverSkill.js';

const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const wrapAngle=(a)=>{while(a>Math.PI)a-=Math.PI*2;while(a<-Math.PI)a+=Math.PI*2;return a;};
const forwardSteps=(from,to,n)=>((to-from)%n+n)%n;

// A pointwise curvature spike can come from the resampling or from a small
// offset in the planned line, not a real bend. Compare consecutive chords
// across both the current road and turn-in distance (including both S lobes).
const corridorCache=new WeakMap();
function hasStraightCorridor(samples,index){
  const n=samples.length;
  let cache=corridorCache.get(samples);
  if(!cache){cache=new Uint8Array(n);corridorCache.set(samples,cache);}
  if(cache[index])return cache[index]===2;
  const at=step=>samples[(index+step+n)%n];
  const a=at(-3),b=at(0),c=at(4),d=at(7),e=at(12);
  const bearing=(p,q)=>Math.atan2(q.y-p.y,q.x-p.x);
  const axis=bearing(a,d);
  const straight=Math.abs(wrapAngle(bearing(a,b)-axis))<.115&&
    Math.abs(wrapAngle(bearing(b,c)-axis))<.115&&
    Math.abs(wrapAngle(bearing(c,d)-axis))<.115&&
    Math.abs(wrapAngle(bearing(d,e)-axis))<.20;
  cache[index]=straight?2:1;
  return straight;
}

function offsetRacingPoint(samples,point,index,offset){
  const n=samples.length,a=samples[(index-2+n)%n],b=samples[(index+2)%n];
  const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1;
  return {x:point.x-offset*dy/len,y:point.y+offset*dx/len};
}

function nearestSample(samples,x,y,lastIndex){
  const n=samples.length;
  let best=Number.isInteger(lastIndex)?((lastIndex%n)+n)%n:0,bestD=Infinity;
  const scan=(from,to)=>{
    for(let d=from;d<=to;d++){
      const i=((best+d)%n+n)%n,p=samples[i];
      const dx=Number(p.x)-x,dy=Number(p.y)-y,q=dx*dx+dy*dy;
      if(q<bestD){bestD=q;best=i;}
    }
  };
  if(Number.isInteger(lastIndex)){
    const origin=best;bestD=Infinity;
    for(let d=-70;d<=110;d++){
      const i=((origin+d)%n+n)%n,p=samples[i];
      const dx=Number(p.x)-x,dy=Number(p.y)-y,q=dx*dx+dy*dy;
      if(q<bestD){bestD=q;best=i;}
    }
  }
  if(!Number.isInteger(lastIndex)||bestD>240*240){
    bestD=Infinity;
    for(let i=0;i<n;i++){
      const p=samples[i],dx=Number(p.x)-x,dy=Number(p.y)-y,q=dx*dx+dy*dy;
      if(q<bestD){bestD=q;best=i;}
    }
  }
  return{index:best,distance:Math.sqrt(bestD)};
}

export function updateSurvivalPhysicalBot(bot,profile,params={}){
  const samples=profile?.samples;
  const body=bot?.plannerBody;
  if(!profile?.valid||!Array.isArray(samples)||samples.length<4||!body?.body){
    return{valid:false,reason:'controller_not_ready'};
  }

  const dt=clamp(Number(params.dt||0),.001,.05);
  // LIVE 4 expert only: precision mode must not change Survival physics or
  // the existing two-player racing controller.
  const precisionCornering=params.live4PrecisionCornering===true;
  const ratedCircuit=precisionCornering&&params.live4GDriverSkill?.offlineRated===true&&
    profile.offlineRacecraftSafe===true;
  const velocity=body.body.velocity;
  const speed=Math.hypot(Number(velocity.x)||0,Number(velocity.y)||0);
  const guidance=params.live4GuidedApex;
  const guidedMode=precisionCornering&&(
    guidance?.continuousOnly===true||
    (Array.isArray(guidance?.guides)&&guidance.guides.length>0));
  // G only: never jump to an adjacent branch merely because the hairpin's
  // return straight is physically closer than the current road segment.
  const continuous=guidedMode?nearestContinuousGuidedSample(
    samples,Number(body.x),Number(body.y),bot._plannerSampleIndex,{
      speed,dt,spacing:Number(params.spacing||10)}):null;
  const nearest=continuous||nearestSample(samples,Number(body.x),
    Number(body.y),bot._plannerSampleIndex);
  bot._plannerSampleIndex=nearest.index;

  const racecraft=params.draftingRacecraft;
  const laneOffset=Number(racecraft?.offset)||0;
  const lanePoint=laneOffset?offsetRacingPoint(samples,samples[nearest.index],nearest.index,laneOffset):null;
  const trackingDistance=lanePoint?Math.hypot(body.x-lanePoint.x,body.y-lanePoint.y):nearest.distance;
  const spacing=Math.max(1,Number(params.spacing||10));
  // Una chicane real necesita dos lóbulos opuestos de entidad parecida. Exigir
  // energía a ambos lados evita interpretar una sucesión larga de curvas como
  // una chicane permanente.
  let turnSign=0,turnChanges=0,turnEnergy=0,positiveEnergy=0,negativeEnergy=0,peakTurn=0;
  for(let step=2;step<=16;step++){
    const turn=Number(samples[(nearest.index+step)%samples.length].curvature||0);
    peakTurn=Math.max(peakTurn,Math.abs(turn));
    if(Math.abs(turn)<.014)continue;
    const sign=Math.sign(turn);
    const energy=Math.abs(turn);
    turnEnergy+=energy;
    if(sign>0)positiveEnergy+=energy;else negativeEnergy+=energy;
    if(turnSign&&sign!==turnSign)turnChanges++;
    turnSign=sign;
  }
  // Las chicanes cortas pueden quedar suavizadas por debajo del umbral de
  // cada muestra. Comparar dos lóbulos contiguos permite reconocerlas sin
  // relajar la detección de secuencias largas.
  let shortChicane=false;
  for(let split=3;split<=8&&!shortChicane;split++){
    let first=0,second=0;
    for(let step=1;step<=12;step++){
      const turn=Number(samples[(nearest.index+step)%samples.length].curvature||0);
      if(step<=split)first+=turn;else second+=turn;
    }
    const larger=Math.max(Math.abs(first),Math.abs(second));
    const smaller=Math.min(Math.abs(first),Math.abs(second));
    shortChicane=first*second<0&&smaller>.030&&
      smaller/Math.max(.001,larger)>.40&&Math.abs(first-second)>.085;
  }
  const chicaneAhead=(turnChanges===1&&turnEnergy>.12&&
    Math.min(positiveEnergy,negativeEnergy)>.045)||shortChicane;
  // El plan global tiene prioridad: mantiene una salida común para toda la
  // secuencia y evita recentrar el coche entre sus vértices.
  const plannedSample=samples[nearest.index];
  const plannedId=Number(plannedSample?.maneuverId||0);
  let maneuver=bot._plannerManeuver;
  let releaseSeconds=Math.max(0,Number(bot._plannerManeuverRelease||0)-dt);
  if(maneuver){
    const remaining=forwardSteps(nearest.index,maneuver.targetIndex,samples.length);
    if(remaining<=2||remaining>36){
      bot._plannerCompletedManeuverId=maneuver.id;
      releaseSeconds=.48;
      maneuver=null;
    }
  }
  // No rearmar una maniobra cuyo objetivo acaba de quedar detrás. El bloqueo
  // desaparece únicamente al abandonar por completo su zona planificada.
  if(Number(bot._plannerCompletedManeuverId||0)&&
    plannedId!==Number(bot._plannerCompletedManeuverId)){
    bot._plannerCompletedManeuverId=0;
  }
  if(!maneuver&&plannedId>0&&
    plannedId!==Number(bot._plannerCompletedManeuverId||0)&&
    Number.isInteger(plannedSample?.maneuverTargetIndex)){
    maneuver={
      id:plannedId,
      type:String(plannedSample.maneuverType||'linked'),
      targetIndex:Number(plannedSample.maneuverTargetIndex)
    };
  }
  bot._plannerManeuver=maneuver;
  bot._plannerManeuverRelease=releaseSeconds;
  const maneuverActive=Boolean(maneuver);
  const maneuverRelease=releaseSeconds>0;

  // Fallback local para pistas sin secuencia global homologada.
  let shortcut=bot._plannerShortChicane;
  if(shortcut){
    const remaining=forwardSteps(nearest.index,shortcut.targetIndex,samples.length);
    if(remaining<=3||remaining>18)shortcut=null;
  }
  if(!shortcut&&shortChicane)shortcut={
    targetIndex:(nearest.index+12)%samples.length
  };
  bot._plannerShortChicane=shortcut;
  const committedShortChicane=Boolean(shortcut);
  const cornerFactor=clamp((peakTurn-.014)/.12,0,1);

  // En recta, perseguir cada muestra de una línea aprendida roba velocidad punta:
  // el coche convierte aceleración longitudinal en pequeños cambios de rumbo.
  // La recta se reconoce por la geometría local, con histéresis temporal, y se
  // abandona antes de la frenada para que la preparación de curva siga intacta.
  let localStraightPeak=0,approachPeak=0;
  for(let step=-3;step<=7;step++){
    localStraightPeak=Math.max(localStraightPeak,
      Math.abs(Number(samples[(nearest.index+step+samples.length)%samples.length].curvature||0)));
  }
  for(let step=8;step<=14;step++){
    approachPeak=Math.max(approachPeak,
      Math.abs(Number(samples[(nearest.index+step)%samples.length].curvature||0)));
  }
  const straightGeometry=localStraightPeak<.010&&approachPeak<.018&&
    !chicaneAhead&&!maneuverActive&&!maneuverRelease&&!committedShortChicane;
  bot._plannerStraightStable=straightGeometry
    ?Math.min(.5,Number(bot._plannerStraightStable||0)+dt)
    :0;
  const straightLock=bot._plannerStraightStable>=.12;

  const lookaheadPx=chicaneAhead
    ?clamp(48+speed*.18,58,100)
    :(straightLock
      ?clamp(74+speed*.16,84,124)
      :clamp(30+speed*.17-cornerFactor*8,28,76));
  const lookaheadSteps=Math.max(2,Math.round(lookaheadPx/spacing));
  // The old maneuver logic jumps straight to the EXIT of a linked sequence;
  // on Santa Cruz this can aim across an entire hairpin/chicane instead of
  // following the asphalt. LIVE 4 Expert always pursues a nearby point on the
  // physical racing line, with a shorter horizon as curvature increases.
  const curveSeverity=clamp((peakTurn-.018)/.10,0,1);
  // Only G and rated offline races supply a pilot profile. Rated pilots
  // anticipate medium bends too; A/B and ordinary controller callers stay neutral.
  const ratedDemand=params.live4GDriverSkill?.offlineRated
    ?clamp((peakTurn-.007)/.073,0,1):curveSeverity;
  const gDecisions=live4GCornerDecisions(params.live4GDriverSkill,ratedDemand);
  // Anticipation is not just a throttle percentage: per-pilot timing
  // changes when a curve starts to tighten and when it opens again.
  const gTiming=live4GCornerTiming(params.live4GDriverSkill,
    samples,nearest.index,spacing,speed);
  // Complex technical circuits require a longer *visual aiming horizon* to
  // avoid steering too late through continuous bends. This is lookahead only:
  // it does not change engine power, grip, braking or the target speed plan.
  // Lower-complexity circuits retain the identical proven controller.
  const curveComplexity=precisionCornering
    ?Math.max(0,Number(profile.live4CurveComplexity)||0):0;
  // A long sequence of direction changes benefits from early aiming;
  // a short compact circuit must not receive that same longer horizon.
  // Calibrated on actual photographic race geometry, not circuit names.
  const technicality=clamp((curveComplexity-.043)/.005,0,1);
  const sustainedSequence=clamp((samples.length-365)/100,0,1);
  const adaptiveHorizon=technicality*sustainedSequence;
  // At racing speed, waiting for the near sample left the car changing
  // direction all the way through the exit. Anticipate along the very same
  // precision line, still clamped before a guided apex or when recovering.
  const roomToLookAhead=ratedCircuit?clamp(1-peakTurn/.085,0,1):0;
  const anticipation=ratedCircuit?.30+.34*roomToLookAhead:0;
  const precisionAimPx=clamp(
    25+20*adaptiveHorizon+
    speed*(.11+.04*adaptiveHorizon+anticipation)-curveSeverity*26,
    22,ratedCircuit?135+75*roomToLookAhead:110)*gDecisions.aimFactor;
  const precisionSteps=clamp(Math.round(precisionAimPx/spacing),2,ratedCircuit?20:8);
  const recoverySteps=trackingDistance>(ratedCircuit?30:45)?Math.min(3,precisionSteps):precisionSteps;
  // Only the experimental G Realizador provides a die and authored apexes.
  // Use the ordered guide only for local horizon and speed planning, NEVER
  // as a direct steering destination across another bend or a straight.
  const upcoming=guidedMode&&Array.isArray(guidance?.guides)&&guidance.guides.length
    ?nextGuidedApex(guidance.guides,nearest.index,samples.length,22):null;
  const guideAhead=upcoming&&upcoming.stepsAhead>=1&&upcoming.stepsAhead<=18;
  const guideTolerance=Math.max(5,Number(guidance?.tolerancePx)||35);
  const guideUrgency=guideAhead?clamp((19-upcoming.stepsAhead)/15,0,1):0;
  const guidedSteps=guideAhead&&upcoming.stepsAhead<recoverySteps
    ?Math.max(2,upcoming.stepsAhead):recoverySteps;
  const targetIndex=precisionCornering
    ?(nearest.index+guidedSteps)%samples.length
    :(maneuverActive
      ?maneuver.targetIndex
      :(committedShortChicane?shortcut.targetIndex
        :(nearest.index+lookaheadSteps)%samples.length));
  // Aim along the sampled racing line, not at a distant apex across a
  // hairpin. In rated races a poor die can widen this local steering aim.
  const traceBlend=precisionCornering&&!straightLock
    ?offlineRatedTraceBlend(params.live4GDriverSkill,ratedDemand,guidedSteps,nearest.distance):0;
  let target=laneOffset?offsetRacingPoint(samples,samples[targetIndex],targetIndex,laneOffset):samples[targetIndex];
  if(traceBlend>0){
    const sample=profile.offlineTraceOffsets?.[targetIndex];
    if(sample)target={x:target.x+sample.x*traceBlend,y:target.y+sample.y*traceBlend};
  }
  const cornerTrial=ratedCircuit&&params.cornerLearning?params.cornerLearning(bot,{
    index:nearest.index,targetIndex,body,speed,now:params.cornerLearningNow,
    dtMs:params.cornerLearningDtMs,distance:nearest.distance
  }):null;
  if(cornerTrial&&(cornerTrial.x||cornerTrial.y))
    target={x:target.x+cornerTrial.x,y:target.y+cornerTrial.y};
  const desiredHeading=Math.atan2(Number(target.y)-Number(body.y),
    Number(target.x)-Number(body.x));
  const headingError=wrapAngle(desiredHeading-Number(body.rotation||0));
  // On a confirmed straight, follow the chord of the planned line, not
  // a moving waypoint (or a residual learned offset). Damp lateral velocity
  // before the car overshoots. Keep the existing turn-in and off-line recovery.
  let straightGuidance=false,shortCorrection=0;
  let railError=headingError;
  const nearStraight=params.stableStraightSteering===true&&speed>45&&
    trackingDistance<Math.max(28,spacing*3);
  const eligible=nearStraight&&!straightLock&&hasStraightCorridor(samples,nearest.index);
  if(params.stableStraightSteering===true){
    const was=Number(bot._plannerCorridorBlend||0);
    bot._plannerCorridorBlend=eligible?Math.min(1,was+dt*5):Math.max(0,was-dt*12);
    shortCorrection=eligible?bot._plannerCorridorBlend:0;
  }
  if(nearStraight&&(straightLock||shortCorrection>0)){
    const from=samples[(nearest.index-3+samples.length)%samples.length];
    const to=samples[(nearest.index+7)%samples.length];
    const dx=to.x-from.x,dy=to.y-from.y,length=Math.hypot(dx,dy);
    if(length>spacing){
      straightGuidance=straightLock;
      const nx=-dy/length,ny=dx/length;
      const crossTrack=(body.x-from.x)*nx+(body.y-from.y)*ny-laneOffset;
      const lateralSpeed=velocity.x*nx+velocity.y*ny;
      const correction=clamp(Math.atan2(crossTrack+.42*lateralSpeed,
        Math.max(100,speed*.46)),-.25,.25);
      railError=wrapAngle(Math.atan2(dy,dx)-correction-body.rotation);
    }else shortCorrection=0;
  }
  let rawSteer=clamp((straightGuidance?railError:headingError)/(precisionCornering
    ?(straightLock?.50:(ratedCircuit?.27:.33)):(straightLock?.62:.48)),-1,1);
  if(shortCorrection>0){
    // Avoid brisk countersteer from a waypoint hand-off. Near the line the
    // tangent is enough; an actual climb out of the lane still keeps authority.
    const calm=clamp(railError/.70,-1,1);
    rawSteer+=(calm-rawSteer)*shortCorrection*.90;
    const deadband=.025+shortCorrection*.045;
    // Remove sub-threshold alternating corrections continuously, rather
    // than snapping to a large command exactly when leaving the deadzone.
    rawSteer=Math.sign(rawSteer)*Math.max(0,Math.abs(rawSteer)-deadband);
  }
  const previousSteer=Number(bot._plannerSteerCommand||0);
  const oppositeDuringRelease=!precisionCornering&&maneuverRelease&&
    Math.sign(rawSteer)!==Math.sign(previousSteer)&&
    Math.abs(previousSteer)>.04;
  // Use the damped error's deadband. Keep legacy sign hysteresis only
  // for waypoint tracking: it would delay the rail's counter-correction.
  const straightDeadband=straightLock&&Math.abs(straightGuidance?railError:headingError)<
    (straightGuidance?.012:.035);
  const straightOppositeSuppressed=straightLock&&!straightGuidance&&
    Math.sign(rawSteer)!==Math.sign(previousSteer)&&
    Math.abs(headingError)<.12;
  // Al descargar el recorte se permite volver a volante neutro, pero no cruzar
  // inmediatamente al contravolante por una desviación pequeña. Solo un error
  // angular claro puede cancelar esta histéresis de salida.
  const releaseOppositeSuppressed=oppositeDuringRelease&&
    Math.abs(headingError)<.34;
  if(releaseOppositeSuppressed||straightDeadband||straightOppositeSuppressed)rawSteer=0;
  const steerRate=(precisionCornering
    ?(straightLock?3.5:11)
    :(straightLock?2.4:(oppositeDuringRelease?2.2:9)))*
    gDecisions.steerRateFactor;
  let steer=clamp(previousSteer+
    clamp(rawSteer-previousSteer,-steerRate*dt,steerRate*dt),-1,1);
  if(straightLock&&rawSteer===0){
    steer=Math.sign(steer)*Math.max(0,Math.abs(steer)-3.8*dt);
  }
  bot._plannerSteerCommand=steer;

  const maxFwd=Math.max(40,Number(params.maxFwd||420));
  const profileMax=Math.max(1,Number(profile.parameters?.maxSpeed||520));
  let baseProfileSpeed=Number(samples[nearest.index].targetSpeed||0);
  if(cornerTrial?.speedBlend)
    baseProfileSpeed+=((Number(samples[cornerTrial.speedIndex]?.targetSpeed)||baseProfileSpeed)-baseProfileSpeed)*cornerTrial.speedBlend;
  const maneuverProfileSpeed=maneuverActive
    ?Number(plannedSample?.maneuverTargetSpeed||0)
    :0;
  const profileRatio=clamp(
    // In precision mode the planned curve-entry speed takes precedence.
    // The 65%-of-range maneuver fallback must not override a necessary
    // hairpin braking request on the current racing-line sample.
    (precisionCornering?baseProfileSpeed:Math.max(baseProfileSpeed,maneuverProfileSpeed))/profileMax,0,1
  );
  // Riesgo condicionado: si el coche llega bien colocado conserva más velocidad
  // cuanto más cerrada es la curva. Si acumula error angular o transversal,
  // renuncia progresivamente al extra en vez de insistir hasta salirse.
  const cornerRisk=clamp(Math.max(
    Number(params.cornerRisk||0),
    maneuverActive?Number(plannedSample?.maneuverRisk||0):0
  ),0,.35);
  const riskConfidence=clamp(
    1-Math.abs(headingError)/.42-Math.max(0,trackingDistance-10)/34,
    0,1
  );
  const riskScale=1+(1-profileRatio)*cornerRisk*riskConfidence;
  const targetSpeed=clamp(profileRatio*riskScale,0,1)*maxFwd;
  // Si aumenta el error angular o la distancia a la línea, reducir velocidad
  // antes de exigir más volante. Es una decisión física general, no un parche
  // por circuito: entrar algo más lento conserva agarre y evita cortar bordes.
  const controlScale=clamp(
    1-Math.abs(headingError)*.25-
      Math.max(0,trackingDistance-((maneuverActive||maneuverRelease)?28:12))*.003,
    .58,1
  );
  // No preset braking for a guide. Only shed speed if steering error
  // predicts a miss near an exact apex. Physics/grip remain untouched.
  const predictedMiss=Math.abs(headingError)*Math.max(28,speed*.16);
  const missRisk=guideAhead
    ?clamp((predictedMiss-guideTolerance)/55,0,1)*guideUrgency:0;
  // Judgment, not physics: a less experienced driver lifts or slows its
  // corner entry sooner. The exact same acceleration, braking, grip and
  // maximum speed integrate the resulting controls; no timed penalty.
  const controlledTargetSpeed=targetSpeed*controlScale*(1-.28*missRisk)*
    gDecisions.cornerSpeedFactor*(cornerTrial?.speedFactor??1);
  const speedError=Math.min(controlledTargetSpeed,racecraft?.speedLimit??Infinity)-speed;
  // DEV G pilot judgment: a less confident driver deliberately eases off
  // the gas in a bend even when a high-power car cannot reach the planner's
  // nominal speed. The actual motor/grip/drag remain exactly the same.
  const throttle=clamp((speedError-2)/34,0,1)*
    gDecisions.throttleFactor*gTiming.throttleFactor*(racecraft?.throttle??1);
  // More cautious pilots can brake a fraction earlier IF the speed plan
  // genuinely calls for deceleration; never force unnecessary braking.
  const brake=speedError<0?clamp(
    (-speedError-3+gTiming.brakeThresholdRelaxPxS)/30,0,1):0;

  const accel=Math.max(0,Number(params.accel||520));
  const brakeForce=Math.max(0,Number(params.brakeForce||720));
  const linearDrag=Math.max(0,Number(params.linearDrag||.004));
  const turnRate=Math.max(.1,Number(params.turnRate||2.4));
  const steering=params.steering||{};
  const yawSpeedMin=Math.max(1,Number(steering.yawSpeedMin||12));
  const speed01=clamp(speed/maxFwd,0,1);
  const steerSat=Math.max(.05,Number(steering.steerSat||.45));
  const lowSpeedSteer=clamp(Number(steering.lowSpeedSteer||.35),0,1);
  const highSpeedLimit=clamp(Number(steering.highSpeedLimit||.75),.1,1);
  const steerT=clamp(speed01/steerSat,0,1);
  let turnFactor=(lowSpeedSteer+(1-lowSpeedSteer)*steerT)*(1-(1-highSpeedLimit)*speed01);
  if(speed<yawSpeedMin)turnFactor*=speed/yawSpeedMin;
  const yawLimit=turnRate*turnFactor;
  body.rotation+=clamp(steer*1.35,-1,1)*yawLimit*dt;

  const fx=Math.cos(body.rotation),fy=Math.sin(body.rotation);
  const rx=-fy,ry=fx;
  const forward=velocity.x*fx+velocity.y*fy;
  const accelCurve=1-Math.pow(clamp(Math.abs(forward)/maxFwd,0,1),1.8);
  const drive=accel*accelCurve*throttle;
  velocity.x+=fx*drive*dt;
  velocity.y+=fy*drive*dt;
  if(brake>0){
    const next=Math.max(0,forward-brakeForce*brake*dt);
    const dv=next-forward;
    velocity.x+=fx*dv;velocity.y+=fy*dv;
  }

  const exponent=linearDrag*dt*60,drag=Math.exp(-exponent);
  velocity.x*=drag;velocity.y*=drag;
  if(throttle>.05&&brake<=0)reducedDraftDrag(body.body,fx,fy,exponent,params.draftingStrength);

  // El agarre reduce deriva lateral de forma continua, igual que el concepto
  // FRONT-STEER del coche del jugador, pero proporcional al mando aplicado.
  const lateral=velocity.x*rx+velocity.y*ry;
  const grip=Math.max(0,Number(steering.lateralGrip||6));
  // Match the player's front-steer tyre response while actively turning.
  // The opponent uses the same configured grip, never a higher tyre limit.
  const tyreUsage=ratedCircuit?(Math.abs(steer)>.02?1:0):(.25+.75*Math.abs(steer));
  const lateralKeep=1-clamp(grip*tyreUsage*dt,0,1);
  const forwardAfter=velocity.x*fx+velocity.y*fy;
  velocity.x=fx*forwardAfter+rx*lateral*lateralKeep;
  velocity.y=fy*forwardAfter+ry*lateral*lateralKeep;

  const finalSpeed=Math.hypot(velocity.x,velocity.y);
  if(finalSpeed>maxFwd){
    const scale=maxFwd/finalSpeed;velocity.x*=scale;velocity.y*=scale;
  }

  return{
    valid:true,
    nearestIndex:nearest.index,
    targetIndex,
    offlineTraceBlend:traceBlend,
    precisionAimSteps:precisionCornering?guidedSteps:null,
    guidedGuideId:guideAhead?upcoming.id:null,
    guidedTolerancePx:guideAhead?guideTolerance:null,
    guidedPredictedMissPx:guideAhead?predictedMiss:null,
    distanceToLine:nearest.distance,
    speed,
    targetSpeed:controlledTargetSpeed,
    profileTargetSpeed:targetSpeed,
    live4GCornerSpeedFactor:gDecisions.cornerSpeedFactor,
    live4GCornerThrottleFactor:
      gDecisions.throttleFactor*gTiming.throttleFactor,
    live4GEntryLeadMs:gTiming.entryLeadMs,
    live4GExitLagMs:gTiming.exitLagMs,
    live4GEntryPhase:gTiming.entryPhase,
    live4GExitPhase:gTiming.exitPhase,
    live4GDriverQuality:params.live4GDriverSkill?.quality??null,
    cornerRisk,
    riskConfidence,
    riskScale,
    chicaneAhead,
    shortChicane:committedShortChicane,
    maneuverActive,
    maneuverRelease,
    maneuverReleaseSeconds:releaseSeconds,
    releaseOppositeSuppressed,
    straightLock,
    straightDeadband,
    straightGuidance,
    shortStraightBlend:shortCorrection,
    straightLocalCurvature:localStraightPeak,
    straightApproachCurvature:approachPeak,
    maneuverId:maneuver?.id||0,
    maneuverType:maneuver?.type||null,
    maneuverPhase:Number(plannedSample?.maneuverPhase||0),
    headingError,
    steer,
    throttle,
    brake
  };
}
