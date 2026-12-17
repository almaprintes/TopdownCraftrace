import {IS_PROD_BUILD} from '../buildTarget.js';
import {createSpeedRingDraft} from '../ai/speedRingDraft.js';
import {syncLive4CarVisual} from '../online/craftraceLiveV2CarVisual.js';
import {rallyTrafficPhase,rallyTrafficPose} from './rallyTrafficTimeline.js';

const colours=[0xffbd69,0x71dcff,0xfb87bd,0x90f0b3,0xcdabff,0xf78879];
// A maximum of 16 analytical trajectories. No extra physics bodies, tracks,
// networking or updates while the race clock is paused.
export function mountRallyRoadTraffic(scene,order,motions){
 const human=order.find(row=>row.id==='human');
 if(!human||!motions?.size)return null;
 const drivers=order.filter(row=>motions.has(row.id)).map((row,i)=>({
  ...row,i,motion:motions.get(row.id),pose:{},objects:null,shown:false
 }));
 const traffic={human,drivers,drafting:!IS_PROD_BUILD&&scene.track?.closed===false?createSpeedRingDraft(scene,[]):null};
 scene._rallyRoadTraffic=traffic;
 scene.events.once('shutdown',()=>{
  traffic.drafting?.destroy();
  for(const d of drivers)if(d.objects)for(const obj of [d.objects.rig,d.objects.label])obj.destroy();
  if(scene._rallyRoadTraffic===traffic)scene._rallyRoadTraffic=null;
 });
 return traffic;
}
export function tickRallyRoadTraffic(scene,now,dt){
 const traffic=scene._rallyRoadTraffic;
 if(!traffic||!scene.car)return;
 const phase=rallyTrafficPhase(scene._recalviProcedure,scene.timing,now);
 const timeline=scene._rallyBroadcast?.clock.ms??(phase==null?null:traffic.human.startsAt+phase);
 const camera=scene.cameras.main,focus=scene._rallyBroadcastFocus;
 const view=focus?{left:focus.x-camera.width/camera.zoom/2,right:focus.x+camera.width/camera.zoom/2,
   top:focus.y-camera.height/camera.zoom/2,bottom:focus.y+camera.height/camera.zoom/2}:camera.worldView;
 const labelFocus=focus||scene.car;
 const source=scene.carRig?.list?.find(item=>item?.texture?.key);
 const carWidth=Math.min(Number(source?.displayWidth)||40,Number(source?.displayHeight)||40);
 const fallbackWidth=scene.track?.meta?.trackWidth||120;
 const draftActive=!!traffic.drafting&&scene._raceStarted&&scene.timing?.started&&
  !scene._openStageFinished&&!focus&&(!scene._recalviProcedure||scene._recalviProcedure.phase==='run')&&
  (!scene._rallyBroadcast||scene._rallyBroadcast.clock.phase==='run');
 const draftLeaders=[];
 for(const d of traffic.drivers){
  const pos=d.pose;
  const followed=!!focus&&scene._rallyBroadcast?.selected===d.id;
  const dt=followed?Math.max(0,Math.min(d.motion.finish-.04,timeline-d.startsAt)):timeline-d.startsAt;
  const moving=timeline!==null&&rallyTrafficPose(d.motion,dt,d.i,carWidth,fallbackWidth,pos);
  // Camera margins avoid a pop as the chase camera scrolls. Culling and
  // creating sprites on demand keep GPU work proportional to visible cars.
  const inside=moving&&pos.x>=view.left-120&&pos.x<=view.right+120&&pos.y>=view.top-120&&pos.y<=view.bottom+120;
  if(!inside){
   if(d.shown){d.objects.rig.setVisible(false);d.objects.label.setVisible(false);d.shown=false;}
   continue;
  }
  if(!d.objects){
   const sprite=scene.add.sprite(0,0,'__DEFAULT').setVisible(false);
   const rig=scene.add.container(pos.x,pos.y,[sprite]).setDepth(29);
   const label=scene.add.text(pos.x,pos.y-29,d.name||d.id,{
    fontFamily:'system-ui',fontSize:'12px',fontStyle:'bold',color:'#f5fcff',
    stroke:'#08131d',strokeThickness:3
   }).setOrigin(.5,1).setDepth(74);
   scene.uiCam?.ignore?.([rig,label]);
   d.objects={sprite,rig,label,key:null,sx:null,sy:null};
  }
  const {rig,label,sprite}=d.objects;
  if(!d.shown||d.objects.key!==source?.texture?.key||d.objects.sx!==source?.scaleX||d.objects.sy!==source?.scaleY){
   syncLive4CarVisual(scene,sprite,colours[d.i%colours.length]);
   d.objects.key=source?.texture?.key;d.objects.sx=source?.scaleX;d.objects.sy=source?.scaleY;
  }
  d.shown=true;
  rig.setVisible(true);rig.setPosition(pos.x,pos.y);rig.setRotation(pos.angle+(scene._carVisualRotOffset||0));
  const close=(pos.x-labelFocus.x)**2+(pos.y-labelFocus.y)**2<420**2;
  label.setVisible(close&&sprite.visible);
  if(draftActive&&sprite.visible)draftLeaders.push({seat:d.i,pose:pos});
  if(close)label.setPosition(pos.x,pos.y-Math.max(24,carWidth*.7));
 }
 traffic.drafting?.step(draftActive,!draftActive,dt,draftLeaders);
}
