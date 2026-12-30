import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {draftOpportunity,reducedDraftDrag,createSpeedRingDraft,isCircuitDraftTest,speedRingWakeOpacity,SPEED_RING_WAKE_ART} from '../src/game/ai/speedRingDraft.js';
import {makeOfflineFourRace,prepareOfflineFourLaunch,offlineFourUsesClassicGhost} from '../src/game/ai/offlineFourRace.js';
import {LEGACY_CIRCUIT_IDS} from '../src/game/tracks/legacyCircuitPresentation.js';
import {returnFromRace} from '../src/game/navigation/gameNavigation.js';
import {classicTrackWidthMultiplier,classicRaceZoomFactor} from '../src/game/tracks/classicRaceFraming.js';
import {createSpeedRingRacecraft,speedRingPassStraight,speedRingTrafficPose} from '../src/game/ai/speedRingRacecraft.js';
import {attainableTopSpeedPxps,kmhToPxps,metersToPx,pxpsToKmh} from '../src/game/cars/speedUnits.js';
import {updateRacePhysicalBot} from '../src/game/ai/raceAiController.js';
import {CAR_SPECS} from '../src/game/cars/carSpecs.js';
import {resolveCarParams} from '../src/game/cars/resolveCarParams.js';
import {stepPlayerDrivetrain} from '../src/game/cars/playerDrivetrain.js';

const config={trackKey:'speed-ring',carId:'helix_spark',draftTest:true};
const venue=key=>({key,closed:true,raceType:'circuit'});
for(const key of ['speed-ring','speed-ring-gp','karting-tenerife','future-oval']){
 const input={...config,trackKey:key},track=venue(key);
 assert.ok(isCircuitDraftTest((await prepareOfflineFourLaunch(input,async()=>true,track)).offlineFourRace,track));
}
assert.equal(isCircuitDraftTest(makeOfflineFourRace({...config,rated:true},venue(config.trackKey)),venue(config.trackKey)),false);
assert.throws(()=>makeOfflineFourRace(config));
for(const trackKey of LEGACY_CIRCUIT_IDS){
 const input={...config,trackKey,contact:'soft'},track=venue(trackKey);
 for(const capacity of [2,4,17]){
   const launch=await prepareOfflineFourLaunch({...input,capacity},async()=>true,track);
   const race=launch.offlineFourRace;
   assert.equal(race.capacity,capacity);
   assert.equal(race.contact,capacity===17?'ghost':'soft');
   assert.equal(race.rated,false,'a classic drafting run stays unrated');
   assert.equal(offlineFourUsesClassicGhost(trackKey,capacity,true),capacity===17);
   let restored;
   returnFromRace({_raceEntryData:{raceProgramOrigin:'circuit-ai'},_offlineFourRace:race,
     scene:{start(key,data){assert.equal(key,'menu');restored=data;}}});
   assert.equal(restored.openProgram,'circuit-ai');
   assert.equal(restored.programSetup.rated,true,'reopen the complete circuit menu, not the practice-only menu');
   assert.equal(restored.programSetup.trackKey,trackKey);
   assert.equal(restored.programSetup.capacity,capacity);
   assert.equal(makeOfflineFourRace(race,track).trackKey,trackKey,'same-grid rematch is valid');
 }
 assert.equal(classicTrackWidthMultiplier(trackKey,true),1.12);
 assert.equal(classicRaceZoomFactor(trackKey,true),.87);
 assert.equal(classicTrackWidthMultiplier(trackKey,false),1);
 assert.equal(classicRaceZoomFactor(trackKey,false),1);
}
for(const key of ['santa-cruz','santa-cruz-inverso','karting-canarias-4096','karting-tenerife','karting-americas',
 'circuito-atlantico','siete-picos','speed-ring','rally-isla-arafo-los-loros']){
 assert.equal(classicTrackWidthMultiplier(key,true),1);
 assert.equal(classicRaceZoomFactor(key,true),1);
 assert.equal(offlineFourUsesClassicGhost(key,17,true),false);
}
assert.equal(makeOfflineFourRace({...config,capacity:17,contact:'soft'},venue(config.trackKey)).contact,'soft');

for(const track of [{...venue(config.trackKey),closed:false},{...venue(config.trackKey),raceType:'stage'},
  {...venue(config.trackKey),meta:{hiddenFromTrackSelect:true}},venue('wrong-track')])
 assert.throws(()=>makeOfflineFourRace(config,track));
const fast=kmhToPxps(67);
const leader={x:0,y:0,fx:1,fy:0,speed:fast};
const follower=(d,l=0)=>({x:-metersToPx(d),y:metersToPx(l),fx:1,fy:0,speed:fast});
const wake=(d,l=0)=>draftOpportunity(follower(d,l),[leader]);
assert.equal(wake(30),null);
assert.equal(wake(10,4),null);
assert.equal(wake(1),null);
assert.equal(draftOpportunity({...follower(10),fx:-1},[leader]),null);
assert.equal(draftOpportunity(follower(10),[leader],()=>false),null);
assert.equal(draftOpportunity(follower(10),[leader],x=>Math.abs(x+metersToPx(2.5))>1),null,
 'no air shortcut across an off-track strip between separate turns');
assert.equal(wake(22).strength,0,'local preview before the wake');
assert.ok(wake(9).strength>.9);
assert.ok(wake(9,1.3).strength<wake(9).strength);
assert.ok(wake(9,1.3).strength>.2,'a slightly offset driver still catches the wake');
assert.ok(wake(9,1.55).strength>0,'wider capture beyond the old edge');
assert.ok(SPEED_RING_WAKE_ART.length<metersToPx(16.8)&&SPEED_RING_WAKE_ART.width>metersToPx(3.28));
assert.ok(SPEED_RING_WAKE_ART.activeAlpha<.18);
assert.equal(speedRingWakeOpacity(0,.5),0);assert.equal(speedRingWakeOpacity(.55,0),0);
assert.ok(speedRingWakeOpacity(.55,.18)<speedRingWakeOpacity(.55,.43));
assert.equal(speedRingWakeOpacity(1,.5),0);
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

// First start both from the actual full-throttle clean-air equilibrium (not
// the higher numerical safety ceiling). Release the wake without resetting
// speed, then check it settles back to the same clean-air equilibrium.
for(const id of ['helix_spark','avenir_gripline']){
 const p=resolveCarParams(CAR_SPECS[id],{});
 const baseline=attainableTopSpeedPxps(p,30);
 const vehicle={...p,carParams:p,car:{rotation:0},_surface:'TRACK',_offlineFourBridge:{drafting:{playerStrength:1}}};
 const body={velocity:{x:baseline,y:0}};
 const step=()=>stepPlayerDrivetrain.call(vehicle,body,1/60,true,false,false,false,{},1,0,body.velocity.x);
 step();
 assert.ok(body.velocity.x>baseline&&pxpsToKmh(body.velocity.x-baseline)<1,'no instant turbo');
 for(let i=1;i<60;i++)step();
 const gain1=pxpsToKmh(body.velocity.x-baseline);
 for(let i=0;i<60;i++)step();
 const gain2=pxpsToKmh(body.velocity.x-baseline);
 assert.ok(gain1>=2&&gain2>=gain1&&gain2<15,id+' gains usable speed without an arcade turbo');
 const before=body.velocity.x;
 vehicle._offlineFourBridge.drafting.playerStrength=0;step();
 assert.ok(body.velocity.x>baseline&&body.velocity.x<before&&pxpsToKmh(before-body.velocity.x)<1,'gradual return to clean-air pace');
 for(let i=0;i<600;i++)step();
 assert.ok(Math.abs(body.velocity.x-baseline)<.05,id+' same steady state after wake');
 console.log(id,JSON.stringify({cleanKmh:pxpsToKmh(baseline),gain1,gain2}));
}
const sprite=(d,l=0,v=fast)=>({x:metersToPx(d),y:metersToPx(l),rotation:0,body:{velocity:{x:v,y:0}}});
const lead={plannerBody:sprite(0)};
const fakeImage={visible:false,color:0,width:0,length:0,setDepth(){return this;},setOrigin(){return this;},
 setVisible(v){this.visible=v;return this;},setPosition(){return this;},setRotation(){return this;},
 setDisplaySize(l,w){this.length=l;this.width=w;return this;},setTint(c){this.color=c;return this;},
 setAlpha(a){this.alpha=a;return this;},destroy(){this.destroyed=true;}};
let textureUploads=0;
const textures={exists:()=>textureUploads>0,createCanvas:()=>({getContext:()=>({
 createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(image){assert.ok(image.data.some(x=>x>0));}
}),refresh(){textureUploads++;}})};
const scene={carBody:sprite(-30),_isOnTrack:()=>true,textures,add:{image:()=>fakeImage}};
const draft=createSpeedRingDraft(scene,[lead]);
draft.step(true,false);
assert.equal(fakeImage.visible,false);
scene.carBody=sprite(-22);draft.step(true,false);
assert.ok(fakeImage.visible&&fakeImage.color===0xc9d8e2&&fakeImage.alpha===SPEED_RING_WAKE_ART.previewAlpha);
assert.equal(draft.playerStrength,0);
scene.carBody=sprite(-9);draft.step(true,false);
assert.ok(fakeImage.color===0x66d7f0&&draft.playerStrength>.9);
assert.equal(fakeImage.length,SPEED_RING_WAKE_ART.length);
assert.equal(fakeImage.width,SPEED_RING_WAKE_ART.width);
scene.carBody=sprite(-9,2.1);draft.step(true,false);
assert.ok(draft.playerStrength>.8,'small movement cannot drop the effect in a single frame');
for(let i=0;i<20;i++)draft.step(true,false);
assert.equal(draft.playerStrength,0,'no stored boost after leaving the physical wake');
scene.carBody=sprite(-9,4);draft.step(true,false);
assert.ok(!fakeImage.visible&&!draft.playerStrength);
scene.carBody=sprite(9);draft.step(true,false);
assert.ok(draft.forBot(lead)>.9,'AI can draft behind the human under the same conditions');
scene.carBody=sprite(-9,0,-fast);draft.step(true,false);
assert.ok(!fakeImage.visible&&!draft.playerStrength,'no benefit in reverse');
scene._pauseModal={isConnected:true};draft.step(true,false);
assert.ok(!fakeImage.visible&&!draft.playerStrength&&!draft.forBot(lead));
draft.destroy();assert.ok(fakeImage.destroyed);
const another=createSpeedRingDraft(scene,[]);another.destroy();
assert.equal(textureUploads,1,'fade texture uploads once per game');
const bridge=readFileSync(new URL('../src/game/ai/offlineFourRaceBridge.js',import.meta.url),'utf8');
assert.match(bridge,/if\(!event&&!careerSaved&&!draftTest\)/);
assert.match(bridge,/!story&&!gp&&!scene\._crafRaceLiveV2RoomId/);
for(const file of ['RaceMileageStatsScene.js','RaceCleanLapScene.js']){
  const source=readFileSync(new URL('../src/game/scenes/'+file,import.meta.url),'utf8');
  assert.ok(source.includes('_offlineFourRace?.draftTest'),'experimental laps cannot advance '+file);
}
console.log('PASS Speed Ring drafting: close-only gray/cyan, progressive longitudinal benefit, shared AI rule, session and save isolation');

const racer=(key,seat,x,y,speed)=>({key,seat,x:metersToPx(x),y:metersToPx(y),fx:1,fy:0,speed,vx:speed,vy:0});
const trailing=racer('me',1,0,0,330),ahead=racer('lead',0,8,0,300);
const left=racer('left',2,2,-3.35,320),right=racer('right',3,2,3.35,320);
const context={dt:1/60,now:1,onTrack:()=>true,straight:true,wake:.8,wakeLead:'lead'};
const racecraft=createSpeedRingRacecraft();
const distant=racer('lead',0,14,0,300);
for(let i=0;i<90;i++)assert.equal(racecraft.command(trailing,[trailing,distant],
 {...context,now:1+i/60}).phase,'follow','stay in the long draft rather than dodging it');
const equal=racer('lead',0,7,0,330);
assert.equal(racecraft.command(trailing,[trailing,equal],{...context,now:2.55}).phase,'follow',
 'do not pull out at equal pace without a clean-air margin');
const blocked=racecraft.command(trailing,[trailing,ahead,left,right],{...context,now:2.6});
assert.equal(blocked.phase,'follow','no turn into an occupied lane');
assert.equal(blocked.offset,0);
const slower=racer('me',1,4,0,330);
assert.ok(racecraft.command(slower,[slower,ahead,left,right],{...context,now:2.65}).speedLimit<330,'lift behind traffic');
const makesPass=racecraft.command(trailing,[trailing,ahead,left],{...context,now:2.7});
assert.equal(makesPass.phase,'pass');
assert.ok(makesPass.offset>0&&makesPass.offset<metersToPx(.2),'take the free side, progressively');

let choice;
for(let i=1;i<=100;i++){
 choice=racecraft.command(trailing,[trailing,ahead,left],{...context,now:2.7+i/60});
}
assert.ok(choice.offset>metersToPx(3));
const alongside=racer('me',1,8,3.35,330);
assert.equal(racecraft.command(alongside,[alongside,ahead],{...context,now:4.5}).phase,'pass','hold line while alongside');
const clear=racer('me',1,16,3.35,330);
assert.equal(racecraft.command(clear,[clear,ahead],{...context,now:4.6}).phase,'return','only merge when clear');
assert.equal(createSpeedRingRacecraft().command(trailing,[trailing,ahead],
 {...context,straight:false}).phase,'follow','no new pass into a bend');
assert.equal(speedRingPassStraight(profile.samples,170,10,330),true);
assert.equal(speedRingTrafficPose({...trailing,fx:.3,fy:.9},profile.samples,170).fx,1,
 'traffic projects onto the road, not the changing heading as a car merges from the grid');
console.log('PASS Speed Ring AI pass: free side, lift if blocked, hold alongside, merge safely');
