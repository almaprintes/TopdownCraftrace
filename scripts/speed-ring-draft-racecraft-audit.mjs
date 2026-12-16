// Compare the previous slipstream-only AI with the physical racecraft
// controller. Real circuit, gates, car parameters and the same contact solver;
// fixed 60 Hz with mock Arcade sprites (no human driver or browser).
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {createOfflineContactPhysics} from '../src/game/ai/offlineContactPhysics.js';
import {createSpeedRingDraft} from '../src/game/ai/speedRingDraft.js';
import {resolveCarParamsWithTuning} from '../src/game/cars/resolveCarParams.js';
import {makeLive4StartingGrid} from '../src/game/online/craftraceLiveV2GridGeometry.js';
import {CrafRaceLive4BotDirector} from '../src/game/online/craftraceLiveV2BotDirector.js';
import {offlineFourRoster,offlineFullPilotIds} from '../src/game/ai/offlineFourRace.js';
import {CAR_SPECS} from '../src/game/cars/carSpecs.js';
import {HANDLING_PROFILES} from '../src/game/cars/handlingProfiles.js';
import {metersToPx,pxToMeters} from '../src/game/cars/speedUnits.js';
import {RING} from '../src/game/tracks/speedRingScenery.js';
const DT=1/60,HOST='local-player';
const makeSprite=(x,y,key='car')=>({
 x,y,rotation:0,displayWidth:29,displayHeight:59,texture:{key},frame:{},originX:.5,originY:.5,scaleX:1,scaleY:1,
 alpha:1,visible:true,body:{velocity:{x:0,y:0}},
 setVisible(v){this.visible=v;return this;},
 setTexture(k){this.texture.key=k;return this;},
 setCircle(){return this;},setCollideWorldBounds(){return this;},
 setBounce(){return this;},setDrag(){return this;},
 setVelocity(vx,vy){this.body.velocity.x=vx;this.body.velocity.y=vy;return this;},
 setOrigin(x,y){this.originX=x;this.originY=y;return this;},
 setPosition(x,y){this.x=x;this.y=y;return this;},
 setScale(x,y=x){this.scaleX=x;this.scaleY=y;return this;},
 setRotation(r){this.rotation=r;return this;},
 setAlpha(a){this.alpha=a;return this;},
 setTint(a){this.tint=a;return this;},
 destroy(){this.destroyed=true;}
});
const makeContainer=(x,y)=>({
 x,y,rotation:0,scene:{},setDepth(){return this;},
 setPosition(x,y){this.x=x;this.y=y;return this;},
 setRotation(r){this.rotation=r;return this;},
 destroy(){this.scene=null;}
});
const vite=await createServer({appType:'custom',server:{middlewareMode:true,ws:false},optimizeDeps:{noDiscovery:true,include:[]}});
const {createTrack}=await vite.ssrLoadModule('/src/game/tracks/trackRegistry.js');
const track=createTrack('speed-ring');
await vite.close();
const graphics=Object.fromEntries(['setDepth','setVisible','clear','fillStyle','fillPoints',
 'lineStyle','lineBetween','destroy'].map(m=>[m,function(){return this;}]));
const onTrack=(x,y)=>Math.abs(Math.hypot(x-Math.min(RING.x1,Math.max(RING.x0,x)),y-RING.cy)-RING.r)<RING.w/2;
function run(racecraft,capacity,carId,rolling,blocked=false){
 const bodies=[],player=makeSprite(0,0,'car'),lapCount=3,humanSeat=capacity-1;
 const paced=blocked==='moving';
 const car=CAR_SPECS[carId];
 const params={...car,...resolveCarParamsWithTuning(car,{}),steering:
  HANDLING_PROFILES[carId==='avenir_gripline'?'AVENIR_GRIPLINE':'ARCADE'].steering};
 const roster=offlineFourRoster(3,humanSeat,capacity),seed='racecraft-audit';
 const scene={_offlineFourRace:{capacity,difficulty:3,rated:false},trackKey:'speed-ring',
  track:{meta:track,closed:true},_carVisualRotOffset:-Math.PI/2,...params,carParams:params,carRig:{list:[player]},carBody:blocked?makeSprite(paced?2460:3820,3225):null,_isOnTrack:onTrack,
  textures:{exists:k=>k==='car'},physics:{add:{sprite:(x,y,key)=>{const s=makeSprite(x,y,key);bodies.push(s);return s;}}},
  add:{sprite:makeSprite,container:makeContainer,graphics:()=>graphics}};
 const startingGrid=makeLive4StartingGrid({start:track.start,trackWidth:track.trackWidth,
  capacity,centerline:track.raceCenterline,finishLine:track.finishLine,trackShape:track.trackShape,
  compact:capacity===17,offlineFullGrid:capacity===17,offlineSafeGrid:capacity===17,vehicleVisualScale:car.visualScale});
 const director=new CrafRaceLive4BotDirector(scene,{roster,hostId:HOST,localId:HOST,startingGrid,laps:lapCount,
  aiIdentitySeed:seed,aiPilotIds:capacity===17?offlineFullPilotIds(roster,seed):null});
 const draft=createSpeedRingDraft(scene,director.bots,racecraft?{spacing:director.spacing,profileFor:bot=>director.profiles.get(bot.difficulty)}:{});
 const contacts=createOfflineContactPhysics(scene,director,{contact:'soft',humanSeat});
 if(rolling){
   director.bots.forEach((bot,i)=>{
    const body=bot.plannerBody;body.setPosition((paced?2200:3300)-i*120,RING.cy+RING.r);body.rotation=0;body.setVelocity(paced?323:285,0);
    bot._plannerSampleIndex=Math.max(0,director.profile.samples.findIndex(p=>Math.abs(p.x-body.x)<14&&Math.abs(p.y-body.y)<10));
    bot.lastPhysicalPosition={x:body.x,y:body.y};
   });
 }
 let off=0,close=0,passes=0,attempt=0,firstLaunch=null,passedMoving=false;
 const order=new Map(),maneuvers=new Map();
 for(let frame=1;frame<=60*220;frame++){
   if(paced){
    // Juanfran's scenario: the leader has already pulled away, eases off
    // and lets the AI catch its wake on the straight.
    scene.carBody.body.velocity.x=frame<100?281:268;
    scene.carBody.body.velocity.y=0;
    scene.carBody.x+=scene.carBody.body.velocity.x*DT;
    if(scene.carBody.x>RING.x1-90)break;
   }
   draft.step(true,!blocked,DT);
   director.update(1000/60,1000+frame*1000/60,true,1000/60,draft);
   contacts.update(1000/60,1000+frame*1000/60,!blocked);
   const live=director.bots.filter(b=>!b.finished);
   for(const bot of live){
    const body=bot.plannerBody;
    body.x+=body.body.velocity.x*DT;body.y+=body.body.velocity.y*DT;
    if(!onTrack(body.x,body.y))off++;
    const action=draft.drivingFor(bot)?.phase;
    if(action==='pass'&&maneuvers.get(bot)!=='pass'){
      attempt++;
      if(paced&&firstLaunch==null)firstLaunch=scene.carBody.x-body.x;
    }
    if(paced&&body.x>scene.carBody.x+metersToPx(2)&&Math.abs(body.y-scene.carBody.y)>metersToPx(2))passedMoving=true;
    maneuvers.set(bot,action);
   }
   for(let j=0;j<live.length;j++)for(let k=j+1;k<live.length;k++){
    const a=live[j].plannerBody,b=live[k].plannerBody,key=live[j].seat+':'+live[k].seat;
    const dx=b.x-a.x,dy=b.y-a.y,dir=Math.cos(a.rotation);
    const sameStraight=Math.abs(dir)>.95&&Math.cos(a.rotation-b.rotation)>.92&&
      a.x>RING.x0&&a.x<RING.x1&&b.x>RING.x0&&b.x<RING.x1&&Math.abs(dy)<150;
    if(!sameStraight){order.delete(key);continue;}
    if(Math.abs(dx)<90&&Math.abs(dy)<31)close++;
    if(Math.abs(dx)>40){
      const sign=Math.sign(dx)*Math.sign(dir);
      if(order.has(key)&&order.get(key)!==sign&&Math.abs(dy)>36)passes++;
      order.set(key,sign);
    }
   }
   if(!live.length)break;
 }
 const times=director.bots.map(bot=>bot.lapTimes);
 const finished=times.filter(t=>t.length===lapCount).length;
 draft.destroy();director.destroy();
 return {finished,off,close,passes,attempt,...(blocked?{humanImpacts:contacts.playerImpacts}:{}),...(paced?{firstLaunch,passedMoving}:{})};
}
const fixtures=[
 [4,'helix_spark',true],[4,'avenir_gripline',true],
 [4,'helix_spark',false],[4,'avenir_gripline',false],
 [17,'helix_spark',false],[17,'avenir_gripline',false],
 [4,'helix_spark',true,true]
];
for(const [capacity,car,rolling,blocked=false] of fixtures){
 const prev=run(false,capacity,car,rolling,blocked),next=run(true,capacity,car,rolling,blocked);
 console.log(JSON.stringify({capacity,car,rolling,blocked,prev,next}));
 if(process.env.VERIFY==='1'){
   assert.equal(next.finished,capacity-1,car+' finishes the same real gates');
   assert.equal(next.off,0,car+' stays on the asphalt');
   if(blocked)assert.ok(next.humanImpacts<prev.humanImpacts,'pass a parked human without pushing');
   else{
     if(rolling||capacity===17)assert.ok(next.passes>prev.passes,car+' performs measured side-by-side passes');
     assert.ok(next.close<prev.close*.05,car+' does not ride the rear bumper');
   }
 }
}

const paced=run(true,2,'helix_spark',true,'moving');
console.log(JSON.stringify({fixture:'moving-human-leader',...paced,launchM:pxToMeters(paced.firstLaunch)}));
if(process.env.VERIFY==='1'){
 assert.ok(paced.firstLaunch>metersToPx(4)&&paced.firstLaunch<metersToPx(10),
   'the rival stays in the wake until a close but safe passing window');
 assert.ok(paced.passedMoving,'the close-range manoeuvre actually clears the slower leader');
 assert.equal(paced.humanImpacts,0);
}
