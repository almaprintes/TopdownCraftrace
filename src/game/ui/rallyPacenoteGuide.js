import { GRANADILLA_ATOGO_TRACK_ID } from '../tracks/rallyDrivingProfile.js';
import { buildRallyPacenotes, upcomingRallyPacenote, rallyPacenoteArrow, rallyPacenoteTrack } from '../tracks/rallyPacenotes.js';
import { metersToPx, pxToMeters, pxpsToKmh } from '../cars/speedUnits.js';
import { IS_PROD_BUILD } from '../buildTarget.js';

const COLOR={bend:0x79ecff,tight:0xffcf64,hairpin:0xff8a78};

export function mountRallyPacenoteGuide(scene){
  if (IS_PROD_BUILD || scene.trackKey!==GRANADILLA_ATOGO_TRACK_ID ||
      scene._tdrGameMode!=='timeattack' || scene._testMode ||
      scene._tdrEmbeddedReplay || scene.statsEmbeddedReplay) return null;
  const center=scene.track?.meta?.centerline,metrics=scene._ttCl;
  const notes=buildRallyPacenotes(center,metrics);
  if(!notes.length)return null;

  // On the main (world) camera only and below the vehicle layer.
  const arrow=scene.add.graphics().setDepth(25).setVisible(false);
  const label=scene.add.text(0,0,'',{
    fontFamily:'system-ui,sans-serif',fontSize:'12px',fontStyle:'bold',
    color:'#fff',stroke:'#101a22',strokeThickness:4,
  }).setOrigin(.5,0).setDepth(25).setVisible(false);
  // Text belongs to the world camera; the fixed UI HTML bridge would misalign it at zoom.
  label.tdrWorldText=true;
  scene.uiCam?.ignore([arrow,label]);
  const guide={arrow,label,notes,route:rallyPacenoteTrack(center,metrics),active:null,drawn:null};
  scene.events.once('shutdown',()=>{scene._rallyPacenoteGuide=null;}); // Scene owns both graphics objects.
  return guide;
}

function draw(arrow,shape,color) {
  arrow.clear();
  for(const [width,ink,alpha] of [[11,0x101a22,.89],[5,color,1]]){
    arrow.lineStyle(width,ink,alpha);
    arrow.strokePoints(shape.line);
    arrow.strokePoints(shape.head);
    arrow.fillStyle(ink,alpha);
    // Give the arrowhead and start rounded caps at rally-camera scale.
    for(const p of [shape.line[0],...shape.head])arrow.fillCircle(p.x,p.y,width/2);
  }
}

export function updateRallyPacenoteGuide(scene){
  const g=scene._rallyPacenoteGuide;
  if(!g)return;
  const {arrow,label,notes,route}=g;
  const car=scene.car,body=car?.body,cam=scene.cameras?.main,index=scene._ttProg?.idx;
  const eligible=cam&&body&&Number.isInteger(index)&&scene._raceStarted&&scene.timing?.started&&
    !scene._openStageFinished&&!scene._sessionReportOpen&&!scene._devModalOpen;
  let cue=null,meters=0,speed=0;
  if(eligible){
    meters=route.project(car.x,car.y,index);
    speed=pxpsToKmh(Math.hypot(body.velocity.x,body.velocity.y));
    cue=upcomingRallyPacenote(notes,meters,speed,g.active);
  }
  if(!cue){
    g.active=null;
    arrow.setVisible(false);
    label.setVisible(false);
    return;
  }
  const zoom=Math.max(.2,cam.zoom);
  // A fixed screen-sized gap, mapped back to the world: the guide rides the
  // road ahead instead of sticking to the windscreen or rotating with the car.
  const leadPx=Math.min(128,Math.max(86,82+speed*.5))/zoom;
  const ahead=Math.min(route.length,meters+pxToMeters(leadPx));
  const p=route.at(ahead);
  const separation=Math.hypot(p.x-car.x,p.y-car.y)*zoom;
  if(separation<49){
    arrow.setVisible(false);label.setVisible(false);return;
  }
  g.active=cue.note;
  if(g.drawn!==cue.note){
    const shape=rallyPacenoteArrow(route,cue.note);
    draw(arrow,shape,COLOR[cue.note.severity]);
    g.drawn=cue.note;
  }
  g.ahead=ahead;
  arrow.setPosition(p.x,p.y).setScale(1/zoom).setVisible(true);
  label.setPosition(p.x,p.y+31/zoom).setScale(1/zoom).setVisible(true);
  const text=cue.meters>5?`${cue.meters} m`:'';
  if(label.text!==text)label.setText(text);
}
