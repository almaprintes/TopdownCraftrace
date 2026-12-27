import { isSoloRallyTrack,isoraGateDistance,rallyReferenceSpeedPxps } from '../tracks/rallyDrivingProfile.js';
import { buildRallyPacenotes, upcomingRallyPacenote, rallyPacenoteArrow, rallyPacenoteTrack, pacenoteCircuitMetrics, pacenotePresence } from '../tracks/rallyPacenotes.js';
import { pxToMeters, pxpsToKmh } from '../cars/speedUnits.js';
import { IS_PROD_BUILD } from '../buildTarget.js';
import {copilotAdviceEnabled} from './copilotPreferences.js';
import {isIosStageDevice,mountStageDeviceGuide,paintStageDeviceGuide,hideStageDeviceGuide,reportStageDeviceGuide} from './rallyStageDeviceGuide.js';

import {stageDockStyle,STAGE_ARROW_VISUAL_STYLE,mountStageGuideDistance,updateStageGuideDistance,bindStageGuideDock} from './rallyGuideDock.js';
import {advanceStageArrowMorph} from './rallyArrowMorph.js';

const RECALVI_CUES={minimumLead:48,keepAtEntry:14};
const COLOR={bend:0x79ecff,tight:0xffcf64,hairpin:0xff5d68,preview:0xc2d6e0};
const STAGE_PREVIEW_STEP_M=5,STAGE_PREVIEW_DISTANCE_M=55;

// Keep the guide local and DEV/PWA-only. Regular offline circuit races and
// the timed stage share the playable route. Jinámar needs lane-specific notes.
export function pacenoteGuideKind(scene,prod=IS_PROD_BUILD){
  // Some race wrappers expose the shared time-attack stopwatch mode even
  // when the local bridge owns an actual AI grid. Trust the validated grid.
  const offlineCircuit=!!scene._offlineFourRace;
  const stage=isSoloRallyTrack(scene.trackKey);
  // Campaign and Practice deliberately set the legacy test flag to isolate
  // workshop rewards. Those are real player launches, not editor previews.
  const playerStage=stage&&(!!scene._storyRaceContext||scene._practiceSession===true);
  // Offline grid races use the shared QA flag internally, even when launched
  // through the normal player menu. Only exclude actual editor/test sessions.
  if(prod||(scene._testMode&&(!(offlineCircuit||playerStage)||scene._returnSceneData?.fromTrackStudioPreview||scene._raceEntryData?.testMode))||
     scene._tdrEmbeddedReplay||scene.statsEmbeddedReplay||scene._replayActive||
     scene._crafRaceLiveOnlineIntent||scene._crafRaceLiveRoomId||scene._crafRaceLiveV2RoomId||
     scene._crafRaceDirectorPreview||scene._jinamarDuel||
     scene.trackKey==='jinamar-historico-v1')return null;
  const timeAttack=scene._tdrGameMode==='timeattack';
  if(!timeAttack&&!offlineCircuit)return null;
  if(isSoloRallyTrack(scene.trackKey))return timeAttack?'stage':null;
  if(scene.track?.meta?.closed!==false&&scene.track?.closed!==false&&scene.track?.meta?.raceType!=='stage')return 'circuit';
  return null;
}

// Real local stage identity is more reliable than an inherited mode/QA flag.
// This dedicated recovery path is only for iOS; editors/replays remain excluded.
export function wantsStageDeviceGuide(scene,prod=IS_PROD_BUILD){
  const entry=scene._raceEntryData??{};
  return !prod&&copilotAdviceEnabled()&&isIosStageDevice()&&isSoloRallyTrack(scene.trackKey)&&
    !entry.testMode&&!entry.factorySpec&&!scene._isoraStudioTrack&&!scene._useFactorySpec&&
    !scene._returnSceneData?.fromTrackStudioPreview&&!scene._tdrEmbeddedReplay&&!scene.statsEmbeddedReplay&&
    !scene._replayActive&&!scene._tdrStatsReplay&&!scene._crafRaceLiveOnlineIntent&&!scene._crafRaceLiveRoomId&&
    !scene._crafRaceLiveV2RoomId&&!scene._crafRaceDirectorPreview&&!scene._jinamarDuel;
}
function geometryFor(scene,kind){
  let center=scene.track?.meta?.centerline,metrics=scene._ttCl;
  if(!center?.length||!metrics)return null;
  if(kind==='circuit'){
    const circuit=pacenoteCircuitMetrics(center,metrics);
    if(!circuit)return null;
    ({center,metrics}=circuit);
  }
  const worldScale=scene._sharedRallyScale??1;
  const notes=buildRallyPacenotes(center,metrics,worldScale);
  if(!notes.length&&kind!=='stage')return null;
  if(kind==='stage'&&(!Number.isFinite(metrics.stageFrom)||!(metrics.stageTo>metrics.stageFrom)||metrics.cum?.length!==center.length))return null;
  const route=rallyPacenoteTrack(center,metrics,worldScale);
  const gates=[scene.checkpoints?.cp1,scene.checkpoints?.cp2];
  const projectStage=kind==='stage'?route.timedProjector(gates.map(g=>isoraGateDistance(center,metrics.cum,g))):null;
  return {notes,route,projectStage};
}
export function mountRallyPacenoteGuide(scene){
  if(!copilotAdviceEnabled())return null;
  const device=wantsStageDeviceGuide(scene)?mountStageDeviceGuide(scene._raceHudDom?.ownerDocument??globalThis.document,scene._raceHudDom):null;
  const kind=device?'stage':pacenoteGuideKind(scene);
  if(!kind)return null;
  let geometry=null;
  if(device){try{geometry=geometryFor(scene,kind);}catch{}}else geometry=geometryFor(scene,kind);
  // A missing runtime geometry must never be invisible on an iPhone. The
  // device card can visibly report it and retry while the race is running.
  if(!geometry&&!device)return null;
  const svg=device?null:mountHudArrow(scene._raceHudDom,kind);
  const arrow=(svg||device)?null:scene.add.graphics().setDepth(90).setVisible(false);
  if(arrow)scene.uiCam?.ignore(arrow);
  const guide={kind,arrow,svg,device,notes:[],route:null,projectStage:null,...geometry,active:null,drawn:null};
  scene.events.once('shutdown',()=>{
    svg?.disposeDock?.();device?.disposeDock?.();svg?.root.remove();device?.root.remove();
    if(scene._rallyPacenoteGuide===guide)scene._rallyPacenoteGuide=null;
  });
  return guide;
}

function mountHudArrow(hud,kind){
  const doc=hud?.ownerDocument;
  if(!doc)return null;
  const make=tag=>doc.createElementNS('http://www.w3.org/2000/svg',tag);
  const canvas=make('svg'),group=make('g'),outline=make('path'),ink=make('path'),glow=make('path'),highlight=make('path');
  const stage=kind==='stage';
  // The mandatory-turn HTML card is already proven visible on physical
  // iPhone. Use the same non-camera presentation for normal rally notes.
  const root=stage?doc.createElement('div'):canvas;
  canvas.setAttribute('preserveAspectRatio','none');
  root.setAttribute('aria-hidden','true');
  root.setAttribute('data-rally-arrow','');
  if(stage){
    root.style.cssText=stageDockStyle(false);
    // Explicit, positive SVG geometry matches the working roundabout card;
    // avoid relying on intrinsic flex sizing when WebKit reveals a hidden SVG.
    canvas.setAttribute('viewBox','0 0 102 102');
    canvas.setAttribute('width','82');canvas.setAttribute('height','82');
    canvas.style.cssText='display:block;'+STAGE_ARROW_VISUAL_STYLE;
  }else root.style.cssText='position:absolute;top:0;left:0;display:none;pointer-events:none;width:100%;height:100%;overflow:hidden';
  for(const [path,width] of [[outline,15],[ink,9],[glow,29],[highlight,2]]){
    path.setAttribute('stroke-width',String(width));
    path.setAttribute('stroke-linecap','round');
    path.setAttribute('stroke-linejoin','round');
    path.setAttribute('fill','none');
  }
  outline.setAttribute('stroke','#101a22');
  glow.setAttribute('stroke-opacity','0');
  highlight.setAttribute('stroke','#ffffff');
  highlight.setAttribute('stroke-opacity','.28');
  group.append(glow,outline,ink,highlight);
  canvas.append(group);
  let distance=null,disposeDock=null;
  if(stage){distance=mountStageGuideDistance(doc);root.append(canvas,distance);hud.appendChild(root);disposeDock=bindStageGuideDock(root,hud,false);}
  else hud.prepend(root);
  return {root,canvas,stage,group,outline,ink,glow,highlight,distance,disposeDock,screen:{x:0,y:0}};
}

function drawHudArrow(svg,shape,color){
  const d=[shape.line,shape.head].map(points=>points.map((p,i)=>(i?'L':'M')+
    (p.x+(svg.stage?51:0)).toFixed(2)+' '+(p.y+(svg.stage?51:0)).toFixed(2)).join(' ')).join(' ');
  for(const path of [svg.outline,svg.ink,svg.glow,svg.highlight])path.setAttribute('d',d);
  const stroke='#'+color.toString(16).padStart(6,'0');
  svg.ink.setAttribute('stroke',stroke);
  svg.glow.setAttribute('stroke',stroke);
}

function applyHudPresence(svg,level){
  if(svg.level===level)return;
  svg.level=level;
  svg.glow.setAttribute('stroke-opacity',(.05+level*.24).toFixed(3));
  svg.ink.setAttribute('stroke-width',(9+level*3).toFixed(2));
  svg.outline.setAttribute('stroke-width',(15+level*3).toFixed(2));
}

function placeHudArrow(svg,scene,cam,p,scale,stage){
  const {root,screen}=svg;
  const width=scene.scale?.gameSize?.width??cam.width;
  const height=scene.scale?.gameSize?.height??cam.height;
  if(!cam.matrix?.transformPoint||!(width>0&&height>0))return false;
  cam.matrix.transformPoint(p.x-cam.scrollX,p.y-cam.scrollY,screen);
  if(!Number.isFinite(screen.x)||!Number.isFinite(screen.y))return false;
  if(svg.width!==width||svg.height!==height){
    root.setAttribute('viewBox','0 0 '+width+' '+height);
    Object.assign(svg,{width,height});
  }
  // The actual arrow may sit outside the camera, below the clock or behind
  // the timing strip when a rally hairpin folds back across the route.
  // Keep the road-based direction/shape, but bring the presentation point
  // into the visible driving area. This must not change the route projector.
  if(stage){
    const radius=46*scale;
    const minX=Math.min(width/2,radius+8),maxX=width-minX;
    const minY=Math.min(height/2,64+radius),maxY=Math.max(minY,height-104-radius);
    screen.x=Math.max(minX,Math.min(maxX,screen.x));
    screen.y=Math.max(minY,Math.min(maxY,screen.y));
  }
  const position='translate('+screen.x.toFixed(2)+' '+screen.y.toFixed(2)+') scale('+scale.toFixed(3)+')';
  if(svg.position!==position){
    svg.group.setAttribute('transform',position);
    svg.position=position;
  }
  if(root.style.display!=='block')root.style.display='block';
  return true;
}

function hideArrow(g){
  g.stageMorph=null;g.stageRenderedShape=null;g.stageRenderedColor=null;
  g.arrow?.setVisible(false);
  hideStageDeviceGuide(g.device);
  if(g.svg&&g.svg.root.style.display!=='none')g.svg.root.style.display='none';
  if(g.svg?.stage&&g.svg.state!=='hidden'){g.svg.root.setAttribute('data-rally-arrow-state','hidden');g.svg.state='hidden';}
}

function draw(arrow,shape,color,presence) {
  arrow.clear();
  for(const [width,ink,alpha] of [[29,color,.05+presence*.24],[15+presence*3,0x101a22,.94],[9+presence*3,color,1],[2,0xffffff,.28]]){
    arrow.lineStyle(width,ink,alpha);
    arrow.strokePoints(shape.line);
    arrow.strokePoints(shape.head);
    arrow.fillStyle(ink,alpha);
    for(const p of [shape.line[0],...shape.head])arrow.fillCircle(p.x,p.y,width/2);
  }
}

export function updateRallyPacenoteGuide(scene){
  const g=scene._rallyPacenoteGuide;
  if(!g)return;
  const {arrow,svg,device}=g;
  const car=device?(scene.carBody??scene.car):scene.car,body=car?.body,cam=scene.cameras?.main;
  const procedure=scene._recalviProcedure;
  const run=scene._recalviProcedureSetup?procedure?.phase==='run':true;
  const watching=!!scene._rallyBroadcast?.hud;
  const quiet=!scene._openStageFinished&&!scene._sessionReportOpen&&!scene._replayActive&&
    !scene._pauseMenuOpen&&!scene._tdrPauseMenuOpen&&!scene._sessionFinalizing;
  const phase=procedure?.phase;
  const neutralPhase=['control','approach','hold','countdown','stop','done','missed'].includes(phase);
  const deviceOnStage=!!device&&quiet&&!neutralPhase&&scene.timing?.started===true&&
    (!scene._stageWaitingForStart||phase==='run')&&(!watching||phase==='run');
  const eligible=device?deviceOnStage:run&&!watching&&(cam||svg?.stage)&&body&&scene._raceStarted&&scene.timing?.started&&
    quiet&&!scene._devModalOpen&&!scene._stageWaitingForStart;
  if(device&&quiet&&phase==='run'&&scene.timing?.started!==true){g.stageMorph=null;reportStageDeviceGuide(device,'C05');return;}
  if(device&&eligible&&!g.route){
    const now=performance.now();
    if(g.retryAt==null||now>=g.retryAt){g.retryAt=now+1000;try{const next=geometryFor(scene,'stage');if(next)Object.assign(g,next);}catch{}}
    if(!g.route){g.stageMorph=null;reportStageDeviceGuide(device,'C01');return;}
  }
  if(device&&eligible&&(!Number.isFinite(car?.x)||!Number.isFinite(car?.y))){g.stageMorph=null;reportStageDeviceGuide(device,'C02');return;}
  if(!g.route){hideArrow(g);return;}
  const {notes,route}=g;
  let cue=null,meters=NaN,speed=0;
  // Keep the already-authored event notice legible; the advisory guide never
  // changes a chicane, speed, clock or controls.
  const chicane=scene._virtualStageChicane;
  const showingChicane=chicane?.phase&&performance.now()<chicane.phaseUntil;
  // Keep the route cursor moving even while a mandatory manoeuvre owns the
  // HUD. Otherwise a 360° turn can advance beyond its local search window.
  if(eligible){
    // Do not depend on the old stopwatch widgets to track the car on the road.
    if(!g.projectStage&&!scene.ttHud)scene._computeLapProgress01?.(car.x,car.y);
    const index=scene._ttProg?.idx;
    if(g.projectStage||Number.isInteger(index)){
      if(device){try{meters=g.projectStage?.(car.x,car.y,scene._cpState);}catch{meters=NaN;}}
      else meters=g.projectStage?g.projectStage(car.x,car.y,scene._cpState):route.project(car.x,car.y,index);
      speed=pxpsToKmh(rallyReferenceSpeedPxps(scene,Math.hypot(body?.velocity?.x||0,body?.velocity?.y||0)));
      if(!showingChicane&&!scene._mandatoryStageTurnShowing)
        cue=upcomingRallyPacenote(notes,meters,speed,g.active,route.loop?route.length:0,procedure?RECALVI_CUES:null);
    }
  }
  // During a timed stage, silence must no longer look like a broken co-driver.
  // If the next classified turn is distant, trace the actual next 55 metres
  // in neutral ink instead of inventing a warning. A coloured note still takes
  // priority at its original speed-sensitive lead, and special roadbook
  // manoeuvres still own the display while they are active.
  if((svg?.stage||device)&&eligible&&!showingChicane&&!scene._mandatoryStageTurnShowing&&Number.isFinite(meters)){
    const classified=cue?.note??null;
    const station=Math.max(0,Math.min(Math.max(0,route.length-STAGE_PREVIEW_STEP_M),
      Math.floor(meters/STAGE_PREVIEW_STEP_M)*STAGE_PREVIEW_STEP_M));
    const key=classified??station;
    g.active=classified;
    if(g.drawn!==key){
      const shapeNote=classified??{enter:station,end:Math.min(route.length,station+STAGE_PREVIEW_DISTANCE_M)};
      g.shape=rallyPacenoteArrow(route,shapeNote);
      g.color=classified?COLOR[classified.severity]:COLOR.preview;
      g.drawn=key;
    }
    const presence=classified?pacenotePresence(speed):0;
    const state=classified?'cue':'preview';
    // Every stage render keeps one visible arrow. Morph its geometry and glow
    // towards the latest measured target; colour immediately reflects the
    // selected note's severity, including an upcoming red warning.
    const frame=g.stageMorph=advanceStageArrowMorph(g.stageMorph,g.shape,presence,performance.now());
    if(device){paintStageDeviceGuide(device,frame.shape,g.color,frame.presence,state,cue?.meters??null);}
    else{
      if(g.stageRenderedShape!==frame.shape||g.stageRenderedColor!==g.color){
        drawHudArrow(svg,frame.shape,g.color);
        g.stageRenderedShape=frame.shape;g.stageRenderedColor=g.color;
      }
      if(g.presence!==frame.presence){applyHudPresence(svg,frame.presence);g.presence=frame.presence;}
      updateStageGuideDistance(svg,cue?.meters??null);
      if(svg.state!==state){svg.root.setAttribute('data-rally-arrow-state',state);svg.state=state;}
      if(svg.root.style.display!=='flex')svg.root.style.display='flex';
    }
    return;
  }
  if(device&&eligible&&!showingChicane&&!scene._mandatoryStageTurnShowing){g.stageMorph=null;reportStageDeviceGuide(device,'C02');return;}
  if(!cue){
    g.active=null;
    hideArrow(g);
    return;
  }
  const zoom=Math.max(.2,cam.zoom);
  const viewH=cam.height||430;
  const scale=Math.min(1,Math.max(.69,(viewH-270)/160));
  let lead=pxToMeters(Math.min(128,Math.max(86,82+speed*.5))/zoom)/route.worldScale;
  const next=()=>route.loop?meters+lead:Math.min(route.length,meters+lead);
  let ahead=next(),p=route.at(ahead);
  // On descending sections keep clear of the lower instruments. Move the
  // anchor along the same road, not sideways or with the driver's yaw.
  const bottomRoom=Math.max(43,viewH/2-(viewH<=380?96:104)-15-29*scale);
  for(let i=0;i<5;i++){
    const down=(p.y-car.y)*zoom;
    if(down<=bottomRoom)break;
    lead*=bottomRoom/down*.985;
    ahead=next();
    p=route.at(ahead);
  }
  if(g.kind!=='stage'&&Math.hypot(p.x-car.x,p.y-car.y)*zoom<31*scale){
    hideArrow(g);return;
  }
  g.active=cue.note;
  const presence=pacenotePresence(speed);
  if(g.drawn!==cue.note){
    g.shape=rallyPacenoteArrow(route,cue.note);
    g.color=COLOR[cue.note.severity];
    if(svg)drawHudArrow(svg,g.shape,g.color);
    g.drawn=cue.note;
    g.presence=null;
  }
  if(g.presence!==presence){
    if(svg)applyHudPresence(svg,presence);
    else draw(arrow,g.shape,g.color,presence);
    g.presence=presence;
  }
  g.ahead=ahead;
  if(svg){
    if(!placeHudArrow(svg,scene,cam,p,scale,g.kind==='stage'))hideArrow(g);
  }else arrow.setPosition(p.x,p.y).setScale(scale/zoom).setVisible(true);
}


