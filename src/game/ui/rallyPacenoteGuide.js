import { isSoloRallyTrack,isoraGateDistance,rallyReferenceSpeedPxps } from '../tracks/rallyDrivingProfile.js';
import { buildRallyPacenotes, upcomingRallyPacenote, rallyPacenoteArrow, rallyPacenoteTrack, pacenoteCircuitMetrics } from '../tracks/rallyPacenotes.js';
import { pxToMeters, pxpsToKmh } from '../cars/speedUnits.js';
import { IS_PROD_BUILD } from '../buildTarget.js';

const COLOR={bend:0x79ecff,tight:0xffcf64,hairpin:0xff8a78};

// Keep the guide local and DEV/PWA-only. Regular offline circuit races and
// the timed stage share the playable route. Jinámar needs lane-specific notes.
export function pacenoteGuideKind(scene,prod=IS_PROD_BUILD){
  if(prod||scene._testMode||
     scene._tdrEmbeddedReplay||scene.statsEmbeddedReplay||scene._replayActive||
     scene._crafRaceLiveOnlineIntent||scene._crafRaceLiveRoomId||scene._crafRaceLiveV2RoomId||
     scene._crafRaceDirectorPreview||scene._jinamarDuel||
     scene.trackKey==='jinamar-historico-v1')return null;
  const timeAttack=scene._tdrGameMode==='timeattack';
  const offlineCircuit=scene._tdrGameMode==='offline-ai'&&!!scene._offlineFourRace;
  if(!timeAttack&&!offlineCircuit)return null;
  if(isSoloRallyTrack(scene.trackKey))return timeAttack?'stage':null;
  if(scene.track?.meta?.closed!==false&&scene.track?.closed!==false&&scene.track?.meta?.raceType!=='stage')return 'circuit';
  return null;
}

export function mountRallyPacenoteGuide(scene){
  const kind=pacenoteGuideKind(scene);
  if(!kind)return null;
  let center=scene.track?.meta?.centerline,metrics=scene._ttCl;
  if(!center?.length||!metrics)return null;
  if(kind==='circuit'){
    const circuit=pacenoteCircuitMetrics(center,metrics);
    if(!circuit)return null;
    ({center,metrics}=circuit);
  }
  const worldScale=scene._sharedRallyScale??1;
  const notes=buildRallyPacenotes(center,metrics,worldScale);
  if(!notes.length)return null;
  // The installed iPhone PWA can draw the HUD even when a world-canvas
  // overlay is missing. Paint the same road-anchored arrow in that HUD.
  const svg=mountHudArrow(scene._raceHudDom);
  const arrow=svg?null:scene.add.graphics().setDepth(90).setVisible(false);
  if(arrow)scene.uiCam?.ignore(arrow);
  const route=rallyPacenoteTrack(center,metrics,worldScale);
  const gates=[scene.checkpoints?.cp1,scene.checkpoints?.cp2];
  const projectStage=kind==='stage'?route.timedProjector(gates.map(g=>isoraGateDistance(center,metrics.cum,g))):null;
  const guide={arrow,svg,notes,route,projectStage,active:null,drawn:null};
  scene.events.once('shutdown',()=>{
    svg?.root.remove();
    if(scene._rallyPacenoteGuide===guide)scene._rallyPacenoteGuide=null;
  });
  return guide;
}

function mountHudArrow(hud){
  const doc=hud?.ownerDocument;
  if(!doc)return null;
  const make=tag=>doc.createElementNS('http://www.w3.org/2000/svg',tag);
  const root=make('svg'),outline=make('path'),ink=make('path');
  root.setAttribute('viewBox','-40 -40 80 80');
  root.setAttribute('aria-hidden','true');
  root.setAttribute('data-rally-arrow','');
  root.style.cssText='position:absolute;display:none;pointer-events:none;transform:translate(-50%,-50%);overflow:visible';
  for(const [path,width] of [[outline,12],[ink,6]]){
    path.setAttribute('stroke-width',String(width));
    path.setAttribute('stroke-linecap','round');
    path.setAttribute('stroke-linejoin','round');
    path.setAttribute('fill','none');
  }
  outline.setAttribute('stroke','#101a22');
  root.append(outline,ink);
  hud.prepend(root);
  return {root,outline,ink,screen:{x:0,y:0}};
}

function drawHudArrow(svg,shape,color){
  const d=[shape.line,shape.head].map(points=>points.map((p,i)=>(i?'L':'M')+
    p.x.toFixed(2)+' '+p.y.toFixed(2)).join(' ')).join(' ');
  svg.outline.setAttribute('d',d);
  svg.ink.setAttribute('d',d);
  svg.ink.setAttribute('stroke','#'+color.toString(16).padStart(6,'0'));
}

function placeHudArrow(svg,scene,cam,p,scale){
  const {root,screen}=svg;
  const width=scene.scale?.gameSize?.width??cam.width;
  const height=scene.scale?.gameSize?.height??cam.height;
  if(!cam.matrix?.transformPoint||!(width>0&&height>0))return false;
  cam.matrix.transformPoint(p.x-cam.scrollX,p.y-cam.scrollY,screen);
  if(!Number.isFinite(screen.x)||!Number.isFinite(screen.y))return false;
  const size=80*scale;
  root.style.left=(100*screen.x/width).toFixed(3)+'%';
  root.style.top=(100*screen.y/height).toFixed(3)+'%';
  if(svg.size!==size||svg.width!==width||svg.height!==height){
    root.style.width=(100*size/width)+'%';
    root.style.height=(100*size/height)+'%';
    Object.assign(svg,{size,width,height});
  }
  if(root.style.display!=='block')root.style.display='block';
  return true;
}

function hideArrow(g){
  g.arrow?.setVisible(false);
  if(g.svg&&g.svg.root.style.display!=='none')g.svg.root.style.display='none';
}

function draw(arrow,shape,color) {
  arrow.clear();
  for(const [width,ink,alpha] of [[11,0x101a22,.89],[5,color,1]]){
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
  const {arrow,svg,notes,route}=g;
  const car=scene.car,body=car?.body,cam=scene.cameras?.main;
  const eligible=cam&&body&&scene._raceStarted&&scene.timing?.started&&
    !scene._openStageFinished&&!scene._sessionReportOpen&&!scene._devModalOpen&&!scene._replayActive&&
    !scene._stageWaitingForStart&&!scene._pauseMenuOpen;
  let cue=null,meters=0,speed=0;
  // Keep the already-authored event notice legible; the advisory guide never
  // changes a chicane, speed, clock or controls.
  const chicane=scene._virtualStageChicane;
  const showingChicane=chicane?.phase&&performance.now()<chicane.phaseUntil;
  if(eligible&&!showingChicane){
    // Do not depend on the old stopwatch widgets to track the car on the road.
    if(!g.projectStage&&!scene.ttHud)scene._computeLapProgress01?.(car.x,car.y);
    const index=scene._ttProg?.idx;
    if(g.projectStage||Number.isInteger(index)){
      meters=g.projectStage?g.projectStage(car.x,car.y,scene._cpState):route.project(car.x,car.y,index);
      speed=pxpsToKmh(rallyReferenceSpeedPxps(scene,Math.hypot(body.velocity.x,body.velocity.y)));
      cue=upcomingRallyPacenote(notes,meters,speed,g.active,route.loop?route.length:0);
    }
  }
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
  if(Math.hypot(p.x-car.x,p.y-car.y)*zoom<31*scale){
    hideArrow(g);return;
  }
  g.active=cue.note;
  if(g.drawn!==cue.note){
    const shape=rallyPacenoteArrow(route,cue.note),color=COLOR[cue.note.severity];
    if(svg)drawHudArrow(svg,shape,color);
    else draw(arrow,shape,color);
    g.drawn=cue.note;
  }
  g.ahead=ahead;
  if(svg){
    if(!placeHudArrow(svg,scene,cam,p,scale))hideArrow(g);
  }else arrow.setPosition(p.x,p.y).setScale(scale/zoom).setVisible(true);
}
