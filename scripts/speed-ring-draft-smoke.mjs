import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {draftOpportunity,reducedDraftDrag,createSpeedRingDraft,isSpeedRingDraftTest} from '../src/game/ai/speedRingDraft.js';
import {makeOfflineFourRace,prepareOfflineFourLaunch} from '../src/game/ai/offlineFourRace.js';
import {createSpeedRingRacecraft,speedRingPassStraight,speedRingTrafficPose} from '../src/game/ai/speedRingRacecraft.js';
import {kmhToPxps,metersToPx} from '../src/game/cars/speedUnits.js';
import {updateRacePhysicalBot} from '../src/game/ai/raceAiController.js';
import {stepPlayerDrivetrain} from '../src/game/cars/playerDrivetrain.js';

const config={trackKey:'speed-ring',carId:'helix_spark',draftTest:true};
assert.ok(isSpeedRingDraftTest((await prepareOfflineFourLaunch(config,async()=>true)).offlineFourRace));
for(const overrides of [{trackKey:'speed-ring-gp'},{rated:true},{draftTest:false}])
  assert.equal(isSpeedRingDraftTest(makeOfflineFourRace({...config,...overrides})),false);
const fast=kmhToPxps(67);
const leader={x:0,y:0,fx:1,fy:0,speed:fast};
const follower=(d,l=0)=>({x:-metersToPx(d),y:metersToPx(l),fx:1,fy:0,speed:fast});
const wake=(d,l=0)=>draftOpportunity(follower(d,l),[leader]);
assert.equal(wake(30),null);
assert.equal(wake(10,4),null);
assert.equal(wake(1),null);
assert.equal(draftOpportunity({...follower(10),fx:-1},[leader]),null);
assert.equal(draftOpportunity(follower(10),[leader],()=>false),null);
assert.equal(wake(22).strength,0,'local preview before the wake');
assert.ok(wake(9).strength>.9);
assert.ok(wake(9,1).strength<wake(9).strength);
assert.ok(wake(19).strength<wake(14).strength);
const second={...leader,x:metersToPx(8)};
assert.equal(draftOpportunity(follower(9),[second,leader]).lead,leader);
const velocity={velocity:{x:200,y:15}};
reducedDraftDrag(velocity,1,0,.03,1);
assert.ok(velocity.velocity.x>200);
assert.equal(velocity.velocity.y,15,'lateral velocity is not boosted');

function drive(strength,{gas=true,brake=false,surface='TRACK'}={}){
 const car={rotation:0,maxFwd:550,maxRev:120,turnRate:2.4,accel:520,brakeForce:720,linearDrag:.03,
   _surface:surface,_offlineFourBridge:{drafting:{playerStrength:strength}}};
 const body={velocity:{x:290,y:0}};
 for(let i=0;i<60;i++)stepPlayerDrivetrain.call(car,body,1/60,gas,brake,false,false,{},1,0,body.velocity.x);
 return body.velocity.x;
}
assert.ok(drive(1)>drive(0)+15,'less drag yields a meaningful gain at equal throttle');
for(const options of [{brake:true},{gas:false},{surface:'GRASS'},{surface:'OFF'}])
 assert.equal(drive(1,options),drive(0,options),'no assist off gas, on brakes or off track');

const profile={valid:true,parameters:{maxSpeed:550},samples:Array.from({length:400},(_,i)=>
 ({x:i*10,y:0,curvature:0,targetSpeed:550}))};
function botStep(strength,speed){
 const plannerBody={x:1700,y:0,rotation:0,body:{velocity:{x:speed,y:0}}};
 const bot={plannerBody,_plannerSampleIndex:170};
 return updateRacePhysicalBot(bot,profile,{dt:1/60,spacing:10,maxFwd:550,
   accel:520,brakeForce:720,linearDrag:.03,draftingStrength:strength})&&plannerBody.body.velocity.x;
}
assert.ok(botStep(1,305)>botStep(0,305));
assert.equal(botStep(1,560),botStep(0,560),'same hard cap and braking');
const sprite=(d,l=0,v=fast)=>({x:metersToPx(d),y:metersToPx(l),rotation:0,body:{velocity:{x:v,y:0}}});
const lead={plannerBody:sprite(0)};
const fakeGraphics={visible:false,paints:0,color:0,setDepth(){return this;},setVisible(v){this.visible=v;return this;},
 clear(){this.paints=0;return this;},fillStyle(c){this.color=c;return this;},fillPoints(){this.paints++;return this;},
 lineStyle(){return this;},lineBetween(){return this;},destroy(){this.destroyed=true;}};
const scene={carBody:sprite(-30),_isOnTrack:()=>true,add:{graphics:()=>fakeGraphics}};
const draft=createSpeedRingDraft(scene,[lead]);
draft.step(true,false);
assert.equal(fakeGraphics.visible,false);
scene.carBody=sprite(-22);draft.step(true,false);
assert.ok(fakeGraphics.visible&&fakeGraphics.paints===6&&fakeGraphics.color===0xcedce8);
assert.equal(draft.playerStrength,0);
scene.carBody=sprite(-9);draft.step(true,false);
assert.ok(fakeGraphics.color===0x60dcff&&draft.playerStrength>.9);
scene.carBody=sprite(-9,4);draft.step(true,false);
assert.ok(!fakeGraphics.visible&&!draft.playerStrength);
scene.carBody=sprite(9);draft.step(true,false);
assert.ok(draft.forBot(lead)>.9,'AI can draft behind the human under the same conditions');
scene.carBody=sprite(-9,0,-fast);draft.step(true,false);
assert.ok(!fakeGraphics.visible&&!draft.playerStrength,'no benefit in reverse');
scene._pauseModal={isConnected:true};draft.step(true,false);
assert.ok(!fakeGraphics.visible&&!draft.playerStrength&&!draft.forBot(lead));
draft.destroy();assert.ok(fakeGraphics.destroyed);
const bridge=readFileSync(new URL('../src/game/ai/offlineFourRaceBridge.js',import.meta.url),'utf8');
assert.match(bridge,/if\(!careerSaved&&!draftTest\)/);
assert.match(bridge,/!story&&!gp&&!scene\._crafRaceLiveV2RoomId/);
for(const file of ['RaceMileageStatsScene.js','RaceCleanLapScene.js']){
  const source=readFileSync(new URL('../src/game/scenes/'+file,import.meta.url),'utf8');
  assert.ok(source.includes('_offlineFourRace?.draftTest'),'experimental laps cannot advance '+file);
}
console.log('PASS Speed Ring drafting: close-only gray/cyan, progressive longitudinal benefit, shared AI rule, session and save isolation');

const racer=(key,seat,x,y,speed)=>({key,seat,x:metersToPx(x),y:metersToPx(y),fx:1,fy:0,speed,vx:speed,vy:0});
const trailing=racer('me',1,0,0,330),ahead=racer('lead',0,8,0,300);
const left=racer('left',2,2,-3.35,320),right=racer('right',3,2,3.35,320);
const context={dt:1/60,now:1,onTrack:()=>true,straight:true,wake:.8};
const racecraft=createSpeedRingRacecraft();
const blocked=racecraft.command(trailing,[trailing,ahead,left,right],context);
assert.equal(blocked.phase,'follow','no turn into an occupied lane');
assert.equal(blocked.offset,0);
const slower=racer('me',1,4,0,330);
assert.ok(racecraft.command(slower,[slower,ahead,left,right],context).speedLimit<330,'lift behind traffic');
const makesPass=racecraft.command(trailing,[trailing,ahead,left],context);
assert.equal(makesPass.phase,'pass');
assert.ok(makesPass.offset>0&&makesPass.offset<metersToPx(.2),'take the free side, progressively');

let choice;
for(let i=1;i<=100;i++){
 choice=racecraft.command(trailing,[trailing,ahead,left],{...context,now:1+i/60});
}
assert.ok(choice.offset>metersToPx(3));
const alongside=racer('me',1,8,3.35,330);
assert.equal(racecraft.command(alongside,[alongside,ahead],{...context,now:3}).phase,'pass','hold line while alongside');
const clear=racer('me',1,16,3.35,330);
assert.equal(racecraft.command(clear,[clear,ahead],{...context,now:4}).phase,'return','only merge when clear');
assert.equal(createSpeedRingRacecraft().command(trailing,[trailing,ahead],
 {...context,straight:false}).phase,'follow','no new pass into a bend');
assert.equal(speedRingPassStraight(profile.samples,170,10,330),true);
assert.equal(speedRingTrafficPose({...trailing,fx:.3,fy:.9},profile.samples,170).fx,1,
 'traffic projects onto the road, not the changing heading as a car merges from the grid');
console.log('PASS Speed Ring AI pass: free side, lift if blocked, hold alongside, merge safely');
