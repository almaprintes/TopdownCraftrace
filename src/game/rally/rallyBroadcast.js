import {makeRallyBroadcastClock,finishRallyBroadcastClock,advanceRallyBroadcast,RALLY_VIEW_SPEEDS} from './rallyBroadcastClock.js';
import {rallyTrafficPose} from './rallyTrafficTimeline.js';
import {createRallyBroadcastCamera} from './rallyBroadcastCamera.js';
import {mountRallyBroadcastHud} from '../ui/rallyBroadcastHud.js';
import {hideRaceUi,restoreRaceUi} from '../ui/raceUiVisibility.js';
import {returnFromRace} from '../navigation/gameNavigation.js';

function stopView(view){
 view.hud?.destroy();view.hud=null;
 view.camera?.restore();view.camera=null;
 if(view.savedUi){restoreRaceUi(view.scene,view.savedUi);view.savedUi=null;}
}
function enterView(view){
 const {scene,clock}=view;
 view.camera=createRallyBroadcastCamera(scene);
 view.savedUi=hideRaceUi(scene);
 for(const el of document.querySelectorAll('#tdr-race-controls,#tdr-handbrake,#tdr-rc-controls,#tdr-steering-wheel,#tdr-invisible-steering-zone,#tdr-gamepad-pedals,[data-tdr-steering-button],[data-tdr-touch-controls]')){
  if(view.savedUi.dom.some(item=>item.el===el))continue;
  view.savedUi.dom.push({el,display:el.style.display,priority:el.style.getPropertyPriority('display')});
  el.style.setProperty('display','none','important');
 }
 view.hud=mountRallyBroadcastHud({
  onPilot:id=>{if(view.traffic.drivers.some(d=>d.id===id)){view.selected=id;view.manual=true;view.hudAt=-Infinity;}},
  onSpeed:value=>{if(RALLY_VIEW_SPEEDS.includes(value))clock.speed=value;view.hudAt=-Infinity;},
  onSkip:()=>{
   if(clock.phase==='pre'){clock.ms=clock.turnAt;releaseRallyDriver(view);}
   else if(clock.phase==='post'){clock.ms=Math.max(clock.ms,clock.lastEnd);clock.speed=1;view.hudAt=-Infinity;}
  },
  onExit:()=>{
   if(clock.phase==='post'){stopView(view);clock.phase='results';view.onResults?.();}
   else if(clock.phase==='pre')view.onAbandon?.();
  }
 });
}
function releaseRallyDriver(view){
 if(view.clock.phase!=='pre')return;
 stopView(view);view.clock.speed=1;view.clock.phase='control';
 view.onTurn?.();
}
export function startRallyBroadcast(scene,{onTurn,onAbandon,soloHuman=null}={}){
 // Solo uses the same active-frame clock for time control, countdown and
 // STOP, but has no rendered traffic or spectator phases.
 const traffic=soloHuman?{human:soloHuman,drivers:[]}:scene._rallyRoadTraffic;
 if(!traffic||scene._rallyBroadcast)return null;
 const latest=Math.max(0,...traffic.drivers.map(d=>d.startsAt+d.motion.finish));
 const view={scene,traffic,clock:makeRallyBroadcastClock(traffic.human.startsAt,latest),
  onTurn,onAbandon:onAbandon??(()=>returnFromRace(scene)),selected:null,hudAt:-Infinity,lastWall:null,pose:{}};
 scene._rallyBroadcast=view;
 scene.events.once('shutdown',()=>{
  stopView(view);
  if(scene._rallyBroadcast===view)scene._rallyBroadcast=null;
 });
 if(view.clock.ms>=view.clock.turnAt)releaseRallyDriver(view);
 else enterView(view);
 return view;
}
export function rallyBroadcastTime(scene){
 return scene._rallyBroadcast?.clock.ms??null;
}
export function beginRallyBroadcastRun(scene){
 const view=scene._rallyBroadcast;
 if(!view||view.clock.phase!=='control')return;
 view.clock.humanStart=view.clock.ms;view.clock.phase='run';
}
export function finishRallyBroadcastRun(scene,timedMs,officialMs){
 const view=scene._rallyBroadcast;
 if(view)finishRallyBroadcastClock(view.clock,timedMs,officialMs);
}
export function showRallyBroadcastAfter(scene,onResults){
 const view=scene._rallyBroadcast;
 if(!view||view.clock.phase!=='stop'||view.clock.ms>=view.clock.lastEnd){
  onResults();return false;
 }
 view.clock.phase='post';view.clock.speed=1;view.selected=null;view.manual=false;
 view.hudAt=-Infinity;view.onResults=onResults;
 enterView(view);
 return true;
}
export function cancelRallyBroadcastClock(scene){
 const view=scene._rallyBroadcast;
 if(view){stopView(view);view.clock.phase='results';}
}
export function tickRallyBroadcast(scene,now){
 const view=scene._rallyBroadcast;
 if(!view)return;
 const {clock,traffic}=view;
 // Phaser pause/resume shifts the existing player stopwatch; spectators and
 // links use active rendered frames and never fast-forward across tab sleeps.
 const dt=view.lastWall==null||globalThis.document?.hidden||scene._tdrPauseMenuOpen||scene._pauseMenuOpen?0:Math.min(150,Math.max(0,now-view.lastWall));
 view.lastWall=now;
 if(clock.phase==='run'){
  if(Number.isFinite(scene.timing?.lapStart))
   clock.ms=clock.humanStart+Math.max(0,now-scene.timing.lapStart);
 }else advanceRallyBroadcast(clock,dt);
 if(clock.phase==='pre'&&clock.ms>=clock.turnAt){releaseRallyDriver(view);return;}
 if(!view.hud)return;
 const status=d=>clock.ms<d.startsAt?'waiting':clock.ms>=d.startsAt+d.motion.finish?'finished':'running';
 const picked=traffic.drivers.find(d=>d.id===view.selected);
 const active=picked&&status(picked)==='running'?picked:traffic.drivers.find(d=>status(d)==='running');
 const watched=(view.manual&&picked)||active||traffic.drivers.find(d=>status(d)==='waiting')||
  traffic.drivers.reduce((a,b)=>a.startsAt+a.motion.finish>b.startsAt+b.motion.finish?a:b);
 if(watched){
  view.selected=watched.id;
  const m=watched.motion,pose=view.pose,local=Math.max(0,Math.min(m.finish-.04,clock.ms-watched.startsAt));
  const source=scene.carRig?.list?.find(item=>item?.texture?.key);
  const carWidth=Math.min(Number(source?.displayWidth)||40,Number(source?.displayHeight)||40);
  if(rallyTrafficPose(m,local,watched.i,carWidth,scene.track?.meta?.trackWidth||120,pose))
   view.camera?.follow(pose.x,pose.y,pose.angle);
 }
 if(now-view.hudAt<115)return;
 view.hudAt=now;
 const drivers=traffic.drivers.map(d=>({id:d.id,name:d.name||d.id,status:status(d),startsAt:d.startsAt}));
 view.hud.render({phase:clock.phase,clockMs:clock.ms,officialTimeMs:clock.officialTimeMs,speed:clock.speed,selectedId:view.selected,
  drivers,humanStartsAt:traffic.human.startsAt,handoverAt:clock.turnAt,
  finished:drivers.filter(d=>d.status==='finished').length,total:drivers.length,
  canShowResults:clock.phase==='post'&&clock.ms>=clock.lastEnd});
}
