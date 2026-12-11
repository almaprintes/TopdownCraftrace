import { isSoloRallyTrack,rallyReferenceSpeedPxps } from '../tracks/rallyDrivingProfile.js';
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
  // Arrow only, on the world camera but above the roof/vegetation overlays.
  const arrow=scene.add.graphics().setDepth(90).setVisible(false);
  scene.uiCam?.ignore(arrow);
  const guide={arrow,notes,route:rallyPacenoteTrack(center,metrics,worldScale),active:null,drawn:null};
  scene.events.once('shutdown',()=>{if(scene._rallyPacenoteGuide===guide)scene._rallyPacenoteGuide=null;});
  return guide;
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
  const {arrow,notes,route}=g;
  const car=scene.car,body=car?.body,cam=scene.cameras?.main,index=scene._ttProg?.idx;
  const eligible=cam&&body&&Number.isInteger(index)&&scene._raceStarted&&scene.timing?.started&&
    !scene._openStageFinished&&!scene._sessionReportOpen&&!scene._devModalOpen&&!scene._replayActive&&
    !scene._stageWaitingForStart;
  let cue=null,meters=0,speed=0;
  // Keep the already-authored event notice legible; the advisory guide never
  // changes a chicane, speed, clock or controls.
  const chicane=scene._virtualStageChicane;
  const showingChicane=chicane?.phase&&performance.now()<chicane.phaseUntil;
  if(eligible&&!showingChicane){
    meters=route.project(car.x,car.y,index);
    speed=pxpsToKmh(rallyReferenceSpeedPxps(scene,Math.hypot(body.velocity.x,body.velocity.y)));
    cue=upcomingRallyPacenote(notes,meters,speed,g.active,route.loop?route.length:0);
  }
  if(!cue){
    g.active=null;
    arrow.setVisible(false);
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
    arrow.setVisible(false);return;
  }
  g.active=cue.note;
  if(g.drawn!==cue.note){
    draw(arrow,rallyPacenoteArrow(route,cue.note),COLOR[cue.note.severity]);
    g.drawn=cue.note;
  }
  g.ahead=ahead;
  arrow.setPosition(p.x,p.y).setScale(scale/zoom).setVisible(true);
}
