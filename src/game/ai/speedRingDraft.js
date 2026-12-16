import {kmhToPxps,metersToPx} from '../cars/speedUnits.js';

export const DRAFT_TEST_TRACK='speed-ring';
const MAX_DRAG_REDUCTION=.20;
const NEAR=metersToPx(3.2),FAR=metersToPx(20),PREVIEW=metersToPx(23.5);
const START_SPEED=kmhToPxps(34),FULL_SPEED=kmhToPxps(62);
const clamp01=n=>Math.max(0,Math.min(1,n));
const smooth=n=>{const x=clamp01(n);return x*x*(3-2*x);};
const band=(x,low,high)=>smooth((x-low)/(high-low));
const widthAt=d=>metersToPx(.86+.78*clamp01((d-NEAR)/(FAR-NEAR)));

export function isSpeedRingDraftTest(config){
  return config?.draftTest===true&&config?.trackKey===DRAFT_TEST_TRACK&&config?.rated===false;
}
function pose(sprite,onTrack){
  const x=sprite?.x,y=sprite?.y,r=sprite?.rotation,v=sprite?.body?.velocity;
  if(![x,y,r,v?.x,v?.y].every(Number.isFinite)||!onTrack(x,y))return null;
  const fx=Math.cos(r),fy=Math.sin(r),speed=v.x*fx+v.y*fy;
  if(speed<START_SPEED||Math.abs(-v.x*fy+v.y*fx)>speed*.32)return null;
  return {x,y,fx,fy,speed};
}

// Both the physics and the rendering query exactly the same wake. No best
// speed boost is stacked across multiple cars, and no global physics is set.
export function draftOpportunity(follower,leaders,onTrack=()=>true){
  if(!follower)return null;
  let best=null,priority=-Infinity;
  for(const lead of leaders){
    if(!lead||lead===follower)continue;
    const dx=follower.x-lead.x,dy=follower.y-lead.y;
    const gap=-(dx*lead.fx+dy*lead.fy),lateral=Math.abs(-dx*lead.fy+dy*lead.fx);
    const heading=follower.fx*lead.fx+follower.fy*lead.fy;
    if(gap<NEAR||gap>PREVIEW||heading<.92||lateral>widthAt(gap)+metersToPx(1.05)||
      !onTrack((follower.x+lead.x)/2,(follower.y+lead.y)/2))continue;
    const strength=band(gap,NEAR,metersToPx(6))*(1-band(gap,metersToPx(12),FAR))*
      (1-band(lateral,widthAt(gap)*.44,widthAt(gap)))*
      band(Math.min(follower.speed,lead.speed),START_SPEED,FULL_SPEED)*band(heading,.92,.99);
    // Prefer a usable wake. When neither is usable, only preview the closest.
    const score=(strength>.001?2+strength:0)-gap/PREVIEW*.20;
    if(score>priority){priority=score;best={lead,gap,strength};}
  }
  return best;
}

export function reducedDraftDrag(body,dirX,dirY,exponent,strength){
  if(!(strength>0)||!(exponent>0))return;
  // This is the difference to normal *longitudinal* drag, applied just before
  // the existing speed cap. It cannot change tyre grip, engine power or yaw.
  const forward=body.velocity.x*dirX+body.velocity.y*dirY;
  if(forward<=0)return;
  const retained=forward*Math.expm1(exponent*MAX_DRAG_REDUCTION*clamp01(strength));
  body.velocity.x+=dirX*retained;body.velocity.y+=dirY*retained;
}

function paintWake(graphics,wake,onTrack){
  graphics.clear();
  if(!wake)return;
  const {lead,strength}=wake,{x,y,fx,fy}=lead,nx=-fy,ny=fx;
  const active=strength>.001;
  const color=active?0x60dcff:0xcedce8,length=FAR-NEAR;
  const edge=(distance,side)=>{
    const w=widthAt(distance)*side;
    return {x:x-fx*distance+nx*w,y:y-fy*distance+ny*w};
  };
  // Six tapered, fading sections read as a soft strip, not another lane.
  for(let i=0;i<6;i++){
    const a=NEAR+length*i/6,b=NEAR+length*(i+1)/6;
    const points=[edge(a,-1),edge(a,1),edge(b,1),edge(b,-1)];
    if(!points.every(p=>onTrack(p.x,p.y)))continue;
    const alpha=(active?.18+.10*strength:.12)*(1-i*.135);
    graphics.fillStyle(color,alpha).fillPoints(points,true);
    if(active)graphics.lineStyle(2,color,alpha*1.35).lineBetween(points[0].x,points[0].y,points[3].x,points[3].y)
      .lineBetween(points[1].x,points[1].y,points[2].x,points[2].y);
  }
}

export function createSpeedRingDraft(scene,bots){
  const onTrack=(x,y)=>scene._isOnTrack?.(x,y)===true;
  const graphics=scene.add.graphics().setDepth(17).setVisible(false);
  scene.uiCam?.ignore?.(graphics);
  let playerStrength=0;
  const botDraft=new Map();
  return {
    get playerStrength(){return playerStrength;},
    forBot:bot=>botDraft.get(bot)||0,
    step(racing,playerFinished){
      playerStrength=0;botDraft.clear();
      if(!racing||scene.physics?.world?.isPaused||scene._pauseModal?.isConnected){
        graphics.setVisible(false);return;
      }
      const player=playerFinished?null:pose(scene.carBody,onTrack);
      const positions=bots.map(bot=>bot.finished?null:pose(bot.plannerBody,onTrack));
      const wake=draftOpportunity(player,positions,onTrack);
      playerStrength=wake?.strength||0;
      graphics.setVisible(!!wake);
      if(wake)paintWake(graphics,wake,onTrack);
      // The trailing car, human or AI, gets the same drag reduction on gas.
      if(player)positions.push(player);
      for(let i=0;i<bots.length;i++){
        const s=draftOpportunity(positions[i],positions,onTrack)?.strength;
        if(s>0)botDraft.set(bots[i],s);
      }
    },
    destroy(){botDraft.clear();graphics.destroy();}
  };
}
