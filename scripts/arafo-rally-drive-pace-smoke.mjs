// Rally profile regression: track isolation, reverse-like feel, and frame independence.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CAR_SPECS} from '../src/game/cars/carSpecs.js';
import {ARAFO_RALLY_TRACK_ID,ISORA_RALLY_TRACK_ID,RALLY_DRIVING_PROFILE,getRallyDrivingProfile,sharedRallyWorldScale,rallyReferenceSpeedPxps,
  nextRallyThrottleHeld,applyRallyDriveProfile} from '../src/game/tracks/rallyDrivingProfile.js';
import {ARAFO_RALLY_PACE,isArafoRallyPace,
  nextArafoThrottleHeld,arafoRallyDrivePace} from '../src/game/tracks/arafoRallyDrivePace.js';
const p=RALLY_DRIVING_PROFILE;
assert.equal(ARAFO_RALLY_TRACK_ID,'rally-arafo-los-loros');
assert.strictEqual(ARAFO_RALLY_PACE,p);
assert.strictEqual(getRallyDrivingProfile(ARAFO_RALLY_TRACK_ID),p);
assert.ok(isArafoRallyPace(ARAFO_RALLY_TRACK_ID));
assert.deepEqual([p.acceleration,p.forwardSpeed,p.reverseSpeed,p.brakeForce,
  p.throttleRampSeconds,p.initialThrottleFraction,p.steering,p.artificialBrakeYaw],
  [1,.22,.6,1.15,.22,.75,1.35,false]);
assert.strictEqual(getRallyDrivingProfile('next-rally',
  {closed:false,raceType:'stage',drivingProfile:'RALLY'}),p);
for(const other of ['karting-canarias','karting-americas','karting-tenerife',
  'santa-cruz','trackstudio','rally-other',null])
  assert.strictEqual(getRallyDrivingProfile(other),null,'Normal track: '+other);
for(const meta of [
  {closed:true,raceType:'circuit',drivingProfile:'RALLY'},
  {closed:false,raceType:'stage'},
  {closed:true,raceType:'stage',drivingProfile:'RALLY'},
  {closed:false,raceType:'circuit',drivingProfile:'RALLY'}
])assert.strictEqual(getRallyDrivingProfile('other',meta),null,'No accidental opt-in');
const base=Object.freeze({accel:640,maxFwd:460,maxRev:260,brakeForce:980});
assert.strictEqual(applyRallyDriveProfile(null,base,1),base);
const start=applyRallyDriveProfile(p,base,0),full=applyRallyDriveProfile(p,base,p.throttleRampSeconds);
assert.equal(start.accel,base.accel*.75);
assert.equal(full.accel,base.accel);
assert.equal(full.maxFwd,base.maxFwd*.22);
assert.equal(full.maxRev,base.maxRev*.60);
assert.equal(full.brakeForce,base.brakeForce*1.15);
assert.equal(nextRallyThrottleHeld(p,.15,false,1/60),0);
for(const hz of [30,40,60,120]){
  let held=0;
  for(let i=0;i<hz;i++)held=nextRallyThrottleHeld(p,held,true,1/hz);
  assert.equal(held,p.throttleRampSeconds,'Time based ramp at '+hz+' fps');
}
assert.strictEqual(arafoRallyDrivePace('other',base,1),base);
assert.equal(nextArafoThrottleHeld(ARAFO_RALLY_TRACK_ID,0,true,.1),.1);
assert.equal(arafoRallyDrivePace(ARAFO_RALLY_TRACK_ID,base,.22).maxFwd,base.maxFwd*.22);
const cars=[CAR_SPECS.helix_spark,CAR_SPECS.helix_comet,CAR_SPECS.helix_vortex];
for(const car of cars){
  const frame=applyRallyDriveProfile(p,{accel:car.accel,maxFwd:car.maxFwd*1.4,
    maxRev:car.maxRev,brakeForce:car.brakeForce},p.throttleRampSeconds);
  assert.ok(frame.accel>0&&frame.maxFwd>0);
  assert.ok(Math.abs(frame.maxFwd/(car.maxFwd*1.4)-p.forwardSpeed)<1e-10);
  assert.ok(Math.abs(frame.accel/car.accel-p.acceleration)<1e-10);
}
assert.ok(cars[1].maxFwd>cars[0].maxFwd,'Car hierarchy preserved');
const spark=cars[0];
assert.ok(Math.abs(spark.maxFwd*1.4*p.forwardSpeed-spark.maxRev*p.reverseSpeed)<12,
  'Spark forward maximum is near the comfortably handled reverse maximum');
assert.deepEqual(base,{accel:640,maxFwd:460,maxRev:260,brakeForce:980});
assert.ok(Object.isFrozen(p));
const track=JSON.parse(readFileSync('src/game/tracks/library/rally-arafo-los-loros/track.json','utf8'));
assert.equal(track.closed,false);assert.equal(track.raceType,'stage');
assert.equal(track.carScale,.35);assert.equal(track.centerline.length,2241);
assert.deepEqual([track.worldW,track.worldH],[1882,3344]);
assert.equal(track.checkpoints.length,2);
for(const key of ['startLine','finishLine'])assert.ok(track[key]?.a&&track[key]?.b);
const src=readFileSync('src/game/scenes/RaceScene.js','utf8');
const drivetrain=readFileSync('src/game/cars/playerDrivetrain.js','utf8');
assert.match(src,/import \{ stepPlayerDrivetrain \} from '\.\.\/cars\/playerDrivetrain\.js';/);
assert.match(src,/stepPlayerDrivetrain\.call\(this, body, dt, up, down, left, right, t, dirX, dirY, speed\);/);
const brake=readFileSync('src/game/scenes/RaceProgressiveBrakeScene.js','utf8');
assert.match(drivetrain,/const rallyProfile = getRallyDrivingProfile\(this\.trackKey, this\.track\?\.meta, this\._arafoBrakePilot\)/);
assert.match(drivetrain,/this\._rallyThrottleHeldSeconds = nextRallyThrottleHeld\(/);
assert.match(drivetrain,/const rallyDrive = applyRallyDriveProfile\(/);
assert.match(drivetrain,/if \(rallyProfile\) turnFactor \*= rallyProfile\.steering;/);
assert.match(drivetrain,/if \(!rallyProfile && \(this\.track\?\.meta\?\.closed === false/);
assert.match(brake,/getRallyDrivingProfile\(this\.trackKey, this\.track\?\.meta, this\._arafoBrakePilot\)/);
assert.match(brake,/\(rallyProfile\?\.brakeForce \?\? 1\)/);
assert.match(drivetrain,/if \(newSpeed > maxSpeed\)/);
console.log('RALLY smoke OK: physics, legacy shim, individual cars, 30-120fps, opt-in and Arafo geometry.');

const {useArafoBrakePilot,arafoBrakeDeceleration,brakeArafoForwardSpeed,arafoBrakeLongitudinalDragScale,
  arafoVisualStage,arafoWheelMarkLayout}=await import('../src/game/tracks/arafoBrakeAndFx.js');
assert.ok(useArafoBrakePilot(ARAFO_RALLY_TRACK_ID,false));
assert.equal(useArafoBrakePilot(ARAFO_RALLY_TRACK_ID,true),false);
assert.equal(useArafoBrakePilot(ARAFO_RALLY_TRACK_ID,false,'?arafoBrake=legacy'),false);
assert.equal(useArafoBrakePilot('karting-tenerife',false),false);
assert.equal(arafoVisualStage({trackKey:ARAFO_RALLY_TRACK_ID,track:{closed:true}}),false);
const force=1050*1.15, mass=1.35;
assert.ok(arafoBrakeDeceleration(force,0,mass)<20);
assert.equal(arafoBrakeDeceleration(force,0,mass),arafoBrakeDeceleration(force,.12,mass));
assert.ok(arafoBrakeDeceleration(force,.62,mass)>450);
assert.equal(arafoBrakeLongitudinalDragScale(.10),0);
assert.equal(arafoBrakeLongitudinalDragScale(.62),12);
for(const hz of [30,60,120]){
 const run=(initial,seconds)=>{
  let v=initial;
  for(let n=1;n<=Math.round(seconds*hz);n++)v=brakeArafoForwardSpeed(v,force,n/hz,1/hz,mass);
  return v;
 };
 const tap=run(95,.1);
 assert.ok(tap>92&&tap<95,`Gentle 100 ms tap at ${hz}fps: ${tap}`);
 assert.ok(run(12,.1)>10,'Do not lock a slow car with a short tap');
 assert.ok(run(2,.1)>0.8,'No abrupt stop creeping forward');
 assert.equal(run(120,1.15),0,'Hold the brake to stop; never produce reverse velocity');
}
const rig={x:100,y:110,rotation:Math.PI/2};
const wheel=arafoWheelMarkLayout({displayWidth:12,displayHeight:28,x:0,y:0,rotation:0},rig);
assert.ok(Math.abs(wheel.leftX-(100-28*.27))<1e-10);
assert.ok(Math.abs(wheel.rightY-wheel.leftY-12*.64)<1e-10);
const offsetWheel=arafoWheelMarkLayout({displayWidth:18,displayHeight:35,x:2,y:4,rotation:Math.PI/2},rig);
assert.ok(Math.abs(offsetWheel.leftX-(96+18*.32))<1e-10);
assert.ok(offsetWheel.scale > wheel.scale);
assert.equal(arafoWheelMarkLayout({displayWidth:30,displayHeight:14},rig),null);
const wide=readFileSync('src/game/scenes/RaceWideCameraPreviewScene.js','utf8');
assert.match(src,/if\(this\._arafoBrakePilot\)this\.ttHistKey=null/);
assert.match(src,/if\(this\._arafoBrakePilot\)this\.ttKey=null/);
assert.match(src,/this\.ttHistory && \(this\.ttHistKey \|\| this\._arafoBrakePilot\)/);
assert.match(wide,/this\.ttKey = this\._arafoBrakePilot \? null/);
assert.match(brake,/fwdBefore > 2 \* worldScale && !this\._arafoForwardBrakeThisFrame/);
assert.match(readFileSync('src/game/scenes/RaceTop10ReplayScene.js','utf8'),/if\(this\._arafoBrakePilot\).*return;/);
assert.match(readFileSync('src/game/scenes/RaceSessionReportScene.js','utf8'),/if\(this\._arafoBrakePilot\)\{[\s\S]*?TIEMPO SOLO DE ESTA SESIÓN[\s\S]*?\}else\{\s*mountNewPersonalBestOffer/);
assert.match(readFileSync('src/game/scenes/RaceTransientTireMarksScene.js','utf8'),/gfx\.lineStyle\(width\*markScale/);
assert.match(readFileSync('src/game/scenes/RaceBrakeLightsSpeedTrailScene.js','utf8'),/gfx\.setRotation\(sprite\.rotation/);
console.log('PASS Arafo: calibrated skin transforms, light taps and sustained braking, isolated stage times.');

// Matching means the same dynamics in road-widths/second, not copying raw
// velocities from the full-size stage onto a 40 px ribbon.
const isora=JSON.parse(readFileSync('src/game/tracks/library/'+ISORA_RALLY_TRACK_ID+'/track.json','utf8'));
const aripe=getRallyDrivingProfile(ISORA_RALLY_TRACK_ID,isora);
const arafo=getRallyDrivingProfile(ARAFO_RALLY_TRACK_ID,track,true);
const scale=track.trackWidth/isora.trackWidth;
assert.equal(arafo.worldScale,scale);
assert.notEqual(arafo,p);
assert.equal(sharedRallyWorldScale(ARAFO_RALLY_TRACK_ID,true),scale);
assert.equal(sharedRallyWorldScale(ISORA_RALLY_TRACK_ID,true),1);
assert.equal(sharedRallyWorldScale(ARAFO_RALLY_TRACK_ID,false),undefined);
assert.equal(sharedRallyWorldScale('karting-tenerife',true),undefined);
assert.ok(Math.abs(rallyReferenceSpeedPxps({_sharedRallyScale:scale},500*scale)-500)<1e-9);
assert.equal(rallyReferenceSpeedPxps({},500),500);
assert.equal(arafoWheelMarkLayout({displayWidth:16,displayHeight:32},rig,scale).scale,scale);
assert.equal(getRallyDrivingProfile(ARAFO_RALLY_TRACK_ID,track,false),p);
assert.equal(getRallyDrivingProfile(ARAFO_RALLY_TRACK_ID,{...track,closed:true},true),p);
assert.equal(getRallyDrivingProfile('karting-tenerife',track,true),null);
const {worldScale,...arafoTune}=arafo;
assert.deepEqual(arafoTune,aripe);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} vs ${b}`);
for(const held of [0,.10,.18,.22,.62,1]){
  const a=applyRallyDriveProfile(arafo,base,held);
  const i=applyRallyDriveProfile(aripe,base,held);
  for(const key of Object.keys(base))close(a[key]/scale,i[key]);
  for(const speed of [2,12,120,600]){
    const iNext=brakeArafoForwardSpeed(speed,i.brakeForce,held,1/60,mass);
    const aNext=brakeArafoForwardSpeed(speed*scale,a.brakeForce,held,1/60,mass,scale);
    close(aNext/scale,iNext);
  }
}
assert.match(drivetrain,/fwdSpeedNow>0.5\*worldScale/);
assert.match(drivetrain,/yawSpeedMin = S.yawSpeedMin \* worldScale/);
console.log('PASS Aripe/Arafo: equal relative throttle, steering, coast scale and pedal response; legacy records isolated.');
