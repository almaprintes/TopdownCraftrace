import assert from 'node:assert/strict';
import {stepPlayerDrivetrain} from '../src/game/cars/playerDrivetrain.js';

function drive({dirt=false,surface='TRACK',direction=1,brake=false,stick=false,rate=60}) {
 const state={_looseDirtDriving:dirt,_surface:surface,trackKey:'offroad-raven-hollow',
  car:{rotation:0},carParams:{steering:{yawSpeedMin:12,steerSat:.45,lowSpeedSteer:.35,highSpeedLimit:.75,lateralGrip:6}},
  accel:520,maxFwd:530,maxRev:100,brakeForce:720,engineBrake:200,linearDrag:.004,turnRate:2.4};
 const body={velocity:{x:270,y:0}};
 const slip=()=>{
  const {x,y}=body.velocity,r=state.car.rotation;
  return Math.abs(Math.atan2(-x*Math.sin(r)+y*Math.cos(r),x*Math.cos(r)+y*Math.sin(r))*180/Math.PI);
 };
 function step(turn,up,down) {
  const r=state.car.rotation,a=direction*Math.PI/2;
  stepPlayerDrivetrain.call(state,body,1/rate,up,down,!stick&&turn&&direction<0,!stick&&turn&&direction>0,
   {stickX:stick&&turn?Math.cos(a):0,stickY:stick&&turn?Math.sin(a):0},Math.cos(r),Math.sin(r),
   Math.hypot(body.velocity.x,body.velocity.y));
 }
 for(let i=0;i<rate*(brake?.15:.6);i++)step(!brake,!brake,brake);
 const s0=slip(),v0=Math.hypot(body.velocity.x,body.velocity.y);
 for(let i=0;i<rate;i++)step(false,false,false);
 return {apex:s0,recovered:slip(),speed:v0};
}
const road=drive({}),dirt=drive({dirt:true});
assert.ok(dirt.apex>road.apex*2.2&&dirt.apex>28&&dirt.apex<55);
assert.ok(dirt.recovered<dirt.apex*.35);
assert.ok(dirt.speed>road.speed*.65);
assert.deepEqual(dirt,drive({dirt:true,direction:-1}));
assert.deepEqual(dirt,drive({dirt:true,stick:true}));
for(const surface of ['GRASS','OFF'])assert.deepEqual(drive({surface,dirt:true}),drive({surface}));
const slow=drive({brake:true}),loose=drive({dirt:true,brake:true});
assert.ok(loose.speed>slow.speed);
const fastTick=drive({dirt:true,rate:120});
assert.ok(Math.abs(fastTick.apex-dirt.apex)<1.5);
console.log(JSON.stringify({road,dirt,fastTick,brakeSpeed:{road:slow.speed,dirt:loose.speed}},null,2));
