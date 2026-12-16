import assert from 'node:assert/strict';
import {updateRacePhysicalBot as drive} from '../src/game/ai/raceAiController.js';

const samples=Array.from({length:400},(_,i)=>({x:i*10,y:0,curvature:0,targetSpeed:520}));
const profile={valid:true,samples,parameters:{maxSpeed:520},offlineRacecraftSafe:true};
const params={dt:1/60,spacing:10,maxFwd:550,accel:520,brakeForce:720,turnRate:2.4,
  linearDrag:.004,steering:{lateralGrip:6},live4PrecisionCornering:true,
  live4GDriverSkill:{offlineRated:true}};
function makeBot(y,vy,rotation){
  return {_plannerSampleIndex:170,_plannerStraightStable:.5,
    plannerBody:{x:1700,y,rotation,body:{velocity:{x:400,y:vy}}}};
}
function run(enabled,spawn){
  const bot=makeBot(...spawn),body=bot.plannerBody;
  let peak=0,drift=0,control=null;
  for(let i=0;i<240;i++){
    control=drive(bot,profile,{...params,stableStraightSteering:enabled});
    body.x+=body.body.velocity.x/60;body.y+=body.body.velocity.y/60;
    peak=Math.max(peak,Math.abs(body.y));
    drift+=Math.abs(body.y);
  }
  return {peak,drift,y:body.y,control};
}
for(const side of [-1,1]){
  const offset=[2,5,-.05].map(x=>x*side);
  const old=run(false,offset),next=run(true,offset);
  assert.ok(next.control.straightGuidance);
  assert.ok(next.peak<old.peak*.3,'gentle corrections must not cross the whole lane');
  assert.ok(next.drift<old.drift*.5);
  assert.equal(next.control.steer,0,'wheel settles at neutral');
}
assert.equal(run(true,[0,0,0]).peak,0,'stable line never creates steering');

const curved=samples.map((p,i)=>i>=171&&i<195?{...p,curvature:.08,y:4*(i-170)}:p);
for(const [road,spawn] of [[{...profile,samples:curved},[0,7,.1]],[profile,[55,4,.1]]]){
  const a=makeBot(...spawn),b=makeBot(...spawn);
  const legacy=drive(a,road,params),updated=drive(b,road,{...params,stableStraightSteering:true});
  assert.equal(updated.straightGuidance,false,'turn-in and off-line recovery use existing control');
  assert.deepEqual(updated,legacy);
  assert.deepEqual(a.plannerBody,b.plannerBody);
}
console.log('PASS AI straight-line steering: stable, both correction directions, unchanged turns and recovery');

// A clipped reference can mark each sample as curvy despite a geometrically
// straight sector. The short-straight guard must then arm without the old lock.
const fineRipple=samples.map((p,i)=>({...p,y:.75*Math.sin(i*Math.PI/2),
  curvature:.045*Math.sin(i*Math.PI/2)}));
const rippleProfile={...profile,samples:fineRipple};
const short=makeBot(2,5,-.05);
let control;
for(let i=0;i<16;i++){
  control=drive(short,rippleProfile,{...params,stableStraightSteering:true});
  short.plannerBody.x+=short.plannerBody.body.velocity.x/60;
  short.plannerBody.y+=short.plannerBody.body.velocity.y/60;
}
assert.equal(control.straightLock,false);
assert.ok(control.shortStraightBlend>.90,'short geometric straight should still be detected');

// Real changes of bearing must not inherit the short-straight correction.
const strict=drive(short,{...profile,samples:curved},
  {...params,stableStraightSteering:true});
assert.equal(strict.shortStraightBlend,0);
console.log('PASS short straights ignore tiny reference ripples without weakening turn-in');
