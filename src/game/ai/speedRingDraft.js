import {createSpeedRingRacecraft,speedRingPassStraight,speedRingTrafficPose} from './speedRingRacecraft.js';
import {attainableTopSpeedPxps,kmhToPxps,metersToPx} from '../cars/speedUnits.js';

// Arcade calibration, not a universal NASCAR coefficient. The clean-air
// motor, safety ceiling and chassis stay untouched.
export const MAX_DRAFT_DRAG_REDUCTION=.24;
const NEAR=metersToPx(3.2),FAR=metersToPx(20),PREVIEW=metersToPx(23.5);
const START_SPEED=kmhToPxps(31),FULL_SPEED=kmhToPxps(62);
const clamp01=n=>Math.max(0,Math.min(1,n));
const smooth=n=>{const x=clamp01(n);return x*x*(3-2*x);};
const band=(x,low,high)=>smooth((x-low)/(high-low));
const widthAt=d=>metersToPx(1.20+1.04*clamp01((d-NEAR)/(FAR-NEAR)));

export function isCircuitDraftVenue(track){
  return track?.closed===true&&track.raceType==='circuit'&&track.meta?.hiddenFromTrackSelect!==true;
}
export function isCircuitDraftTest(config,track){
  return config?.draftTest===true&&config.rated===false&&config.trackKey===track?.key&&isCircuitDraftVenue(track);
}
function pose(sprite,onTrack,key,seat){
  const x=sprite?.x,y=sprite?.y,r=sprite?.rotation,v=sprite?.body?.velocity;
  if(![x,y,r,v?.x,v?.y].every(Number.isFinite)||!onTrack(x,y))return null;
  const fx=Math.cos(r),fy=Math.sin(r),speed=v.x*fx+v.y*fy;
  return {x,y,fx,fy,speed,vx:v.x,vy:v.y,key,seat,
    wakeReady:speed>=START_SPEED&&Math.abs(-v.x*fy+v.y*fx)<=speed*.32};
}

// Both the physics and the rendering query exactly the same wake. No best
// speed boost is stacked across multiple cars, and no global physics is set.
export function draftOpportunity(follower,leaders,onTrack=()=>true){
  if(!follower||follower.wakeReady===false)return null;
  let best=null,priority=-Infinity;
  for(const lead of leaders){
    if(!lead||lead===follower||lead.wakeReady===false)continue;
    const dx=follower.x-lead.x,dy=follower.y-lead.y;
    const gap=-(dx*lead.fx+dy*lead.fy),lateral=Math.abs(-dx*lead.fy+dy*lead.fx);
    const heading=follower.fx*lead.fx+follower.fy*lead.fy;
    if(gap<NEAR||gap>PREVIEW||heading<.875||lateral>widthAt(gap)+metersToPx(1.10)||
      !onTrack((follower.x+lead.x)/2,(follower.y+lead.y)/2))continue;
    // Do not create a wake across an infield or an adjacent switchback.
    if(!onTrack(follower.x-dx*.25,follower.y-dy*.25)||
       !onTrack(follower.x-dx*.75,follower.y-dy*.75))continue;
    const strength=band(gap,NEAR,metersToPx(6))*(1-band(gap,metersToPx(12),FAR))*
      (1-band(lateral,widthAt(gap)*.51,widthAt(gap)))*
      band(Math.min(follower.speed,lead.speed),START_SPEED,FULL_SPEED)*band(heading,.875,.985);
    // Prefer a usable wake. When neither is usable, only preview the closest.
    const score=(strength>.001?2+strength:0)-gap/PREVIEW*.20;
    if(score>priority){priority=score;best={lead,gap,strength};}
  }
  return best;
}

export function reducedDraftDrag(body,dirX,dirY,exponent,strength){
  if(!(strength>0)||!(exponent>0))return;
  // Restore only the part of forward resistance saved in the wake. At low
  // speeds this scales approximately with v² (linear baseline times v/ref).
  // Existing drag naturally bleeds off any gained speed on exit: no clipping
  // to a lower 'clean-air limit', no stored boost and no extra engine power.
  const forward=body.velocity.x*dirX+body.velocity.y*dirY;
  if(forward<=0)return;
  const speedFactor=clamp01(forward/FULL_SPEED);
  const retained=forward*Math.expm1(exponent*MAX_DRAFT_DRAG_REDUCTION*clamp01(strength)*speedFactor);
  body.velocity.x+=dirX*retained;body.velocity.y+=dirY*retained;
}

// Visual only: a shorter, broader footprint than the physics box, with one
// feathered stamp reused by every race. No strokes or layered polygons.
export const SPEED_RING_WAKE_ART=Object.freeze({
  length:metersToPx(12.4),width:metersToPx(4.0),previewAlpha:.075,activeAlpha:.155
});
const WAKE_TEXTURE='tdr-speed-ring-wake-soft-v2';
const WAKE_PIXELS_X=128,WAKE_PIXELS_Y=52;
export function speedRingWakeOpacity(u,v){
  const halfWidth=.68+.32*(1-u);
  const lateral=Math.abs(v*2-1)/halfWidth;
  return band(u,0,.40)*(1-band(u,.82,1))*(1-band(lateral,.40,1));
}
function makeWakeVisual(scene){
  if(!scene.add?.image||!scene.textures?.createCanvas)return null;
  if(!scene.textures.exists(WAKE_TEXTURE)){
    const tex=scene.textures.createCanvas(WAKE_TEXTURE,WAKE_PIXELS_X,WAKE_PIXELS_Y);
    if(!tex)return null;
    const ctx=tex.getContext(),image=ctx.createImageData(WAKE_PIXELS_X,WAKE_PIXELS_Y);
    for(let y=0;y<WAKE_PIXELS_Y;y++)for(let x=0;x<WAKE_PIXELS_X;x++){
      const i=(y*WAKE_PIXELS_X+x)*4;
      image.data[i]=image.data[i+1]=image.data[i+2]=255;
      image.data[i+3]=Math.round(255*speedRingWakeOpacity(x/(WAKE_PIXELS_X-1),y/(WAKE_PIXELS_Y-1)));
    }
    ctx.putImageData(image,0,0);tex.refresh();
  }
  const image=scene.add.image(0,0,WAKE_TEXTURE).setOrigin(1,.5).setDepth(17).setVisible(false);
  scene.uiCam?.ignore?.(image);
  return image;
}
function paintWake(image,wake,onTrack){
  if(!image)return;
  if(!wake){image.setVisible(false);return;}
  const {lead,strength}=wake,{x,y,fx,fy}=lead;
  const px=x-fx*NEAR,py=y-fy*NEAR;
  let length=SPEED_RING_WAKE_ART.length;
  const edge=SPEED_RING_WAKE_ART.width*.40;
  // Bend or road edge: shorten the decorative footprint, never move the
  // aero zone. Test across the footprint, not just down its centre.
  for(const fraction of [.33,.67,1]){
    const distance=SPEED_RING_WAKE_ART.length*fraction,cx=px-fx*distance,cy=py-fy*distance;
    if(!onTrack(cx-fy*edge,cy+fx*edge)||!onTrack(cx+fy*edge,cy-fx*edge)){
      length=distance-SPEED_RING_WAKE_ART.length*.24;break;
    }
  }
  if(length<SPEED_RING_WAKE_ART.length*.28){image.setVisible(false);return;}
  const active=strength>.001;
  const {previewAlpha,activeAlpha,width}=SPEED_RING_WAKE_ART;
  image.setPosition(px,py).setRotation(Math.atan2(fy,fx)).setDisplaySize(length,width)
    .setTint(active?0x66d7f0:0xc9d8e2)
    .setAlpha(active?previewAlpha+(activeAlpha-previewAlpha)*strength:previewAlpha).setVisible(true);
}

export function createSpeedRingDraft(scene,bots,{profileFor,spacing=10}={}){
  const onTrack=(x,y)=>scene._isOnTrack?.(x,y)===true;
  const visual=makeWakeVisual(scene);
  let playerStrength=0;
  const botDraft=new Map(),commands=new Map(),hold=new Map(),potentials=new Map();
  const PLAYER=Symbol('draft-player');
  const strengthFor=(key,wake,dt)=>{
    if(!wake){hold.delete(key);return 0;}
    const old=hold.get(key),target=wake.lead.key;
    // Keep a brief, decaying effect on a small weave within the local
    // envelope. Leaving the envelope, reversing or going off track clears it.
    const residual=old?.target===target?Math.max(0,old.strength-dt/.30):0;
    const strength=Math.max(wake.strength,residual*band(wake.gap,NEAR,metersToPx(5.5)));
    if(strength>0)hold.set(key,{target,strength});else hold.delete(key);
    return strength;
  };
  const racecraft=profileFor?createSpeedRingRacecraft():null;
  if(racecraft)for(const bot of bots){
    const params=scene.carParams??scene;
    const pace=[0,.70,.86,1][bot.difficulty]??1,style=[1,.985,.97][bot.style]??1;
    potentials.set(bot,attainableTopSpeedPxps({...params,
      maxFwd:Number(params.maxFwd)*pace*style,longitudinalResponse:1},8));
  }
  let now=0;
  return {
    get playerStrength(){return playerStrength;},
    forBot:bot=>botDraft.get(bot)||0,
    drivingFor:bot=>commands.get(bot),
    step(racing,playerFinished,dt=1/60,rivals=[]){
      playerStrength=0;botDraft.clear();commands.clear();
      if(!racing||scene.physics?.world?.isPaused||scene._pauseModal?.isConnected){
        hold.clear();visual?.setVisible(false);return;
      }
      dt=Math.max(.001,Math.min(.05,dt));now+=dt;
      const player=playerFinished||scene._surface&&scene._surface!=='TRACK'?null:pose(scene.carBody,onTrack,scene.carBody,-1);
      const positions=bots.map(bot=>bot.finished?null:pose(bot.plannerBody,onTrack,bot,bot.seat));
      for(const {seat,pose:p} of rivals){
        if(!p||p.stale||![p.x,p.y,p.angle,p.speed].every(Number.isFinite)||p.speed<0)continue;
        const vx=Math.cos(p.angle)*p.speed,vy=Math.sin(p.angle)*p.speed;
        positions.push(pose({x:p.x,y:p.y,rotation:p.angle,body:{velocity:{x:vx,y:vy}}},
          onTrack,'rival-'+seat,seat));
      }
      const wake=draftOpportunity(player,positions,onTrack);
      playerStrength=strengthFor(PLAYER,wake,dt);
      paintWake(visual,wake?{...wake,strength:playerStrength}:null,onTrack);
      // The trailing car, human or AI, gets the same drag reduction on gas.
      if(player)positions.push(player);
      const traffic=racecraft?positions.map((car,i)=>car&&i<bots.length?
        {...speedRingTrafficPose(car,profileFor(bots[i])?.samples,bots[i]._plannerSampleIndex),
          cleanAirSpeed:potentials.get(bots[i])}:car):null;
      const field=traffic?.filter(Boolean);
      for(let i=0;i<bots.length;i++){
        const car=positions[i];
        const bot=bots[i];
        if(!car){hold.delete(bot);continue;}
        const opportunity=draftOpportunity(car,positions,onTrack),wake=strengthFor(bot,opportunity,dt);
        if(wake>0)botDraft.set(bot,wake);
        if(racecraft){
          const pilot=traffic[i];
          const straight=speedRingPassStraight(profileFor(bot)?.samples,bot._plannerSampleIndex,spacing,pilot.speed);
          commands.set(bot,racecraft.command(pilot,field,{dt,now,onTrack,straight,wake,wakeLead:opportunity?.lead?.key}));
        }
      }
    },
    destroy(){playerStrength=0;botDraft.clear();commands.clear();racecraft?.clear();hold.clear();visual?.destroy();}
  };
}
