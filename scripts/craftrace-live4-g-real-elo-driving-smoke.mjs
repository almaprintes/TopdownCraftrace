// Physical G skill A/B: compare the SAME start point with the SAME car.
// No GPS/room/real user data; installed Santa Cruz photo-source geometry.
// The real physical controller integrates rotations/velocity at 60 Hz.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {AI_ELO_PILOTS,eloDieProbabilities,rollEloAiDie}
 from '../src/game/ai/craftraceAiEloLeague.js';
import {live4GDriverSkill,offlineRatedDriverSkill,offlineRatedTraceBlend,live4GCornerDecisions,live4GCornerTiming}
 from '../src/game/ai/craftraceLive4GDriverSkill.js';
import {CrafRaceLive4BotDirector} from '../src/game/online/craftraceLiveV2BotDirector.js';
import {makeLive4StartingGrid} from '../src/game/online/craftraceLiveV2GridGeometry.js';
import {updateRacePhysicalBot} from '../src/game/ai/raceAiController.js';
import {CAR_SPECS} from '../src/game/cars/carSpecs.js';
import {HANDLING_PROFILES} from '../src/game/cars/handlingProfiles.js';
// The app's resolver imports browser-only Vite/garage sources. In this
// Node A/B, reproduce its pure factory baseline from tracked source values.
const factoryResolver=readFileSync('src/game/cars/resolveCarParams.js','utf8');
assert.match(factoryResolver,/FACTORY_MAX_FWD_MULT = 1\.40/);
const spec=CAR_SPECS.avenir_gripline;
const profileId=spec.handlingProfile||spec.steeringProfile||'ARCADE';
const steering=HANDLING_PROFILES[profileId].steering;
const CAR={...spec,maxFwd:spec.maxFwd*1.40,steering};

const round=(v,d=3)=>Number(v.toFixed(d));
const flat=eloDieProbabilities(1350),top=eloDieProbabilities(1800),low=eloDieProbabilities(900);
for(const [name,distribution] of [['flat',flat],['top',top],['low',low]]){
 assert.equal(distribution.length,6);
 assert.ok(Math.abs(distribution.reduce((a,b)=>a+b,0)-1)<1e-12);
 assert.ok(distribution.every(p=>p>=.09&&p<=.25),'Neither Elo must monopolize a face: '+name);
}
assert.ok(top[4]+top[5]>low[4]+low[5]);
assert.ok(top[4]+top[5]<.48,'No excessive top-Elo high-roll stacking');
assert.ok(low[4]+low[5]>.19,'Even a 900-rated rookie can score a high face');
assert.ok(top[4]+top[5]<2.5*(low[4]+low[5]));
assert.ok(flat.every(p=>Math.abs(p-1/6)<1e-12));
const constantRng=()=>.18;
assert.ok(rollEloAiDie(1800,constantRng)>=rollEloAiDie(900,constantRng));
assert.equal(AI_ELO_PILOTS.length,16);

for(const elo of [900,1200,1500,1800]){
 for(let die=1;die<=6;die++){
  const p=live4GDriverSkill(elo,die);
  assert.ok(p&&p.quality>=0&&p.quality<=1);
  const curve=live4GCornerDecisions(p,1),straight=live4GCornerDecisions(p,0);
  assert.deepEqual(straight,{aimFactor:1,steerRateFactor:1,cornerSpeedFactor:1,throttleFactor:1});
  assert.ok(curve.aimFactor>=.85&&curve.aimFactor<=1);
  assert.ok(curve.steerRateFactor>=.88&&curve.steerRateFactor<=1);
  assert.ok(curve.cornerSpeedFactor>=.8&&curve.cornerSpeedFactor<=1);
  assert.ok(curve.throttleFactor>=.35&&curve.throttleFactor<=1);
  if(die<6)assert.ok(p.quality<live4GDriverSkill(elo,die+1).quality);
 }
}
assert.deepEqual(live4GCornerDecisions(null,1),{
 aimFactor:1,steerRateFactor:1,cornerSpeedFactor:1,throttleFactor:1
});
assert.equal(live4GDriverSkill(null,6),null);
assert.equal(offlineRatedDriverSkill(null,6),null);
const ratedRookie=offlineRatedDriverSkill(900,1);
const ratedExpert=offlineRatedDriverSkill(1800,6);
assert.ok(ratedExpert.hesitation<ratedRookie.hesitation);
assert.deepEqual(live4GCornerDecisions(ratedRookie,0),live4GCornerDecisions(null,0),
 'Ranked ratings are not straight-line speed modifiers');
assert.ok(live4GCornerDecisions(ratedRookie,1).throttleFactor<live4GCornerDecisions(ratedExpert,1).throttleFactor);
assert.ok(offlineRatedDriverSkill(1800,1).quality>offlineRatedDriverSkill(900,6).quality);
const wideDie=offlineRatedDriverSkill(1350,1),cleanDie=offlineRatedDriverSkill(1350,6);
assert.equal(wideDie.hesitation,cleanDie.hesitation);
assert.deepEqual(live4GCornerDecisions(wideDie,1),live4GCornerDecisions(cleanDie,1));
assert.ok(offlineRatedTraceBlend(wideDie,1,5,0)>offlineRatedTraceBlend(cleanDie,1,5,0));
assert.equal(offlineRatedTraceBlend(wideDie,0,5,0),0);
assert.equal(offlineRatedTraceBlend(wideDie,1,5,35),0);

// A novice must react to the rising and falling curvature at distinct
// millisecond windows, with no artificial lift on a straight or flat apex.
const pulse=Array.from({length:120},(_,i)=>({
 curvature:i>=45&&i<=65?.11:0
}));
assert.deepEqual(live4GCornerTiming(wideDie,pulse,41,10,480),live4GCornerTiming(cleanDie,pulse,41,10,480));
const noviceTiming=live4GDriverSkill(900,1),expertTiming=live4GDriverSkill(1800,6);
const entry=live4GCornerTiming(noviceTiming,pulse,41,10,480);
const exit=live4GCornerTiming(noviceTiming,pulse,68,10,480);
const straightTiming=live4GCornerTiming(noviceTiming,pulse,5,10,480);
const apexTiming=live4GCornerTiming(noviceTiming,pulse,55,10,480);
const perfectTiming=live4GCornerTiming(expertTiming,pulse,41,10,480);
assert.ok(entry.entryPhase>0&&entry.throttleFactor<1&&
 entry.brakeThresholdRelaxPxS>0,'Novice lifts/anticipates brakes before a curve');
assert.ok(exit.exitPhase>0&&exit.throttleFactor<1,
 'Novice delays reapplying gas after a bend');
assert.equal(straightTiming.throttleFactor,1);
assert.equal(apexTiming.throttleFactor,1);
assert.equal(perfectTiming.throttleFactor,1);
assert.ok(entry.entryLeadMs>=16&&entry.entryLeadMs<=100);
assert.ok(exit.exitLagMs>=12&&exit.exitLagMs<=84);

assert.ok(live4GDriverSkill(1800,1).quality>live4GDriverSkill(900,6).quality,
 'Elo experience matters even if the novice gets a lucky die');

const track=JSON.parse(readFileSync('src/game/tracks/library/santa-cruz/track.json','utf8'));
const host='550e8400-e29b-41d4-a716-446655440000';
function body(x,y){return{x,y,rotation:0,body:{velocity:{x:0,y:0}},
 setVisible(){return this},setCircle(){return this},
 setCollideWorldBounds(){return this},setBounce(){return this},
 setDrag(){return this},setVelocity(x,y){this.body.velocity.x=x;this.body.velocity.y=y;return this},destroy(){}}}
function sprite(x,y,key='car'){return{x,y,texture:{key},scaleX:1,scaleY:1,
 setVisible(){return this},setPosition(){return this},setOrigin(){return this},
 setScale(){return this},setRotation(){return this},setAlpha(){return this},
 setTint(){return this},setTexture(k){this.texture.key=k;return this}}}
const scene={trackKey:'santa-cruz',track:{closed:true,meta:{...track,id:'santa-cruz'}},simTick:1,
 maxFwd:CAR.maxFwd,accel:CAR.accel,brakeForce:CAR.brakeForce,
 linearDrag:CAR.linearDrag,turnRate:CAR.turnRate,
 carParams:CAR,
 carRig:{list:[sprite(0,0)]},textures:{exists:key=>key==='car'},
 physics:{add:{sprite:(x,y)=>body(x,y)}},
 add:{sprite,container:(x,y)=>({x,y,setDepth(){return this},
 setPosition(a,b){this.x=a;this.y=b;return this},setRotation(){return this},destroy(){}})}};
const a=track.centerline[0],b=track.centerline[1];
const grid=makeLive4StartingGrid({
 start:{x:a.x,y:a.y,r:Math.atan2(b.y-a.y,b.x-a.x)},capacity:4,
 centerline:track.centerline,finishLine:track.finishLine,
 trackWidth:track.trackWidth,carScale:track.carScale});
const roster=[{kind:'human',seat:0,player_id:host},
 ...[1,2,3].map(seat=>({kind:'ai',seat,owner_id:host,difficulty:3,bot_id:'bot'+seat}))];
const director=new CrafRaceLive4BotDirector(scene,{
 roster,hostId:host,localId:host,startingGrid:grid,laps:3,
 live4GuidedGTrial:true,aiIdentitySeed:'smoke-elo',
 aiPilotIds:{1:'falcon',2:'nova',3:'comet'}
});
assert.ok(director.previewBezierActive,'Use the actual authored G Bézier');
for(const bot of director.bots)assert.equal(bot._live4GDriverSkill?.elo,bot.aiPilot.elo);
assert.ok(director._bezierProfileForDie(1,6).valid);
assert.ok(director.bots.every(bot=>!bot._live4GDriverSkill.offlineRated),'Existing online G is unchanged');
const ratedG=new CrafRaceLive4BotDirector({...scene,_offlineFourRace:{rated:true,capacity:4,difficulty:3}},{
 roster:roster.map(p=>p.kind==='ai'?{...p,owner_id:'local-player'}:{...p,player_id:'local-player'}),
 hostId:'local-player',localId:'local-player',startingGrid:grid,laps:3,
 live4GuidedGTrial:true,aiIdentitySeed:'smoke-elo-rated',
 aiPilotIds:{1:'falcon',2:'nova',3:'comet'},offlineCareerRatings:{falcon:1800,nova:900,comet:1730}
});
assert.ok(ratedG.bots.every(p=>p._bezierProfile===ratedG.previewGuidedProfile),'A rated die cannot redraw the course');
assert.ok(ratedG.previewGuidedProfile.offlineTraceOffsets.some(v=>v&&Math.hypot(v.x,v.y)>.1));
for(const pilot of ratedG.bots){
 pilot.guidedRoll=1;ratedG._setBezierDieForLap(pilot,2);
 const hesitation=pilot._live4GDriverSkill.hesitation;
 const uncertainty=pilot._live4GDriverSkill.lineUncertainty;
 pilot.guidedRoll=6;ratedG._setBezierDieForLap(pilot,3);
 assert.equal(pilot._live4GDriverSkill.hesitation,hesitation);
 assert.ok(pilot._live4GDriverSkill.lineUncertainty<uncertainty);
 assert.equal(pilot._bezierProfile,ratedG.previewGuidedProfile);
}
ratedG.destroy();
// The local competition path applies career rating and dice even when the
// circuit has no authored G spline. Practice ignores the career snapshot.
const localHost='local-player';
const careerRatings=Object.fromEntries(AI_ELO_PILOTS.map((p,i)=>[p.id,1120+i*30]));
for(const capacity of [2,4,17]){
 const localRoster=Array.from({length:capacity},(_,seat)=>seat===0?{kind:'human',seat,player_id:localHost}:
   {kind:'ai',seat,owner_id:localHost,difficulty:3,bot_id:'local-'+seat});
 const localGrid=makeLive4StartingGrid({start:{x:a.x,y:a.y,r:Math.atan2(b.y-a.y,b.x-a.x)},capacity,
   centerline:track.centerline,finishLine:track.finishLine,trackWidth:track.trackWidth,
   carScale:track.carScale,compact:true,offlineFullGrid:capacity===17});
 const pilotIds=Object.fromEntries(localRoster.slice(1).map((r,i)=>[r.seat,AI_ELO_PILOTS[i].id]));
 const options={roster:localRoster,hostId:localHost,localId:localHost,startingGrid:localGrid,laps:3,
   aiIdentitySeed:'local-rated-smoke',aiPilotIds:pilotIds,offlineCareerRatings:careerRatings};
 const context={...scene,trackKey:'karting-americas',_offlineFourRace:{capacity,rated:true,difficulty:3}};
 const comp=new CrafRaceLive4BotDirector(context,options);
 assert.equal(comp.offlineRated,true);
 assert.equal(comp.live4GuidedGTrial,false);
 assert.equal(comp.bots.length,capacity-1);
 for(const racer of comp.bots){
   assert.equal(racer.aiPilot.elo,careerRatings[racer.aiPilot.id]);
   assert.equal(racer._live4GDriverSkill.elo,racer.aiPilot.elo);
   assert.equal(racer._live4GDriverSkill.offlineRated,true);
   assert.ok(racer.guidedRoll>=1&&racer.guidedRoll<=6);
 }
 comp.update(1000/60,300,true);
 assert.ok(comp.bots.every(r=>Number.isFinite(r.plannerBody.body.velocity.x)));
 const practice=new CrafRaceLive4BotDirector({...context,_offlineFourRace:{capacity,rated:false,difficulty:3}},options);
 assert.equal(practice.offlineRated,false);
 assert.ok(practice.bots.every(r=>!r._live4GDriverSkill));
 comp.destroy();practice.destroy();
}
console.log('PASS rated and practice controllers remain separate across 2, 4 and 17 drivers.');
const DT=1/60;
function simulate(elo,die,lapCount=1){
 // Fixed seat and identical starting point; only die/profile and driver
 // judgment vary. Reuse the actual G director's generated speed profiles.
 const profile=director._bezierProfileForDie(1,die);
 const samples=profile.samples,n=samples.length;
 const origin=samples[0],next=samples[4];
 const physicsBody={x:origin.x,y:origin.y,
  rotation:Math.atan2(next.y-origin.y,next.x-origin.x),
  body:{velocity:{x:0,y:0}}};
 const bot={plannerBody:physicsBody,_plannerSampleIndex:0};
 const skill=live4GDriverSkill(elo,die);
 let progress=0,last=0,errors=0,maxError=0,avgDecision=0,brakes=0;
 let avgThrottle=0,avgCornerThrottleFactor=0;
 let maxEntryPhase=0,maxExitPhase=0;
 const lapEnds=[];
 for(let frame=0;frame<60*130;frame++){
  const control=updateRacePhysicalBot(bot,profile,{
   dt:DT,spacing:director.spacing,maxFwd:CAR.maxFwd,cornerRisk:.35,
   accel:CAR.accel,brakeForce:CAR.brakeForce,
   linearDrag:CAR.linearDrag,turnRate:CAR.turnRate,steering:CAR.steering,
   live4PrecisionCornering:true,
   live4GuidedApex:{continuousOnly:true,guides:[]},
   live4GDriverSkill:skill
  });
  assert.ok(control.valid);
  physicsBody.x+=physicsBody.body.velocity.x*DT;
  physicsBody.y+=physicsBody.body.velocity.y*DT;
  assert.ok(Number.isFinite(physicsBody.x)&&Number.isFinite(physicsBody.y));
  let step=control.nearestIndex-last;
  if(step< -n/2)step+=n;
  if(step>n/2)step-=n;
  if(step>0&&step<Math.min(50,n*.12))progress+=step;
  last=control.nearestIndex;
  errors+=control.distanceToLine;
  maxError=Math.max(maxError,control.distanceToLine);
  avgDecision+=control.live4GCornerSpeedFactor;
  avgThrottle+=control.throttle;
  avgCornerThrottleFactor+=control.live4GCornerThrottleFactor;
  maxEntryPhase=Math.max(maxEntryPhase,control.live4GEntryPhase||0);
  maxExitPhase=Math.max(maxExitPhase,control.live4GExitPhase||0);
  if(control.brake>.001)brakes++;
  if(progress>=n){
   progress-=n;lapEnds.push(round((frame+1)*DT));
   if(lapEnds.length>=lapCount)return{
    seconds:round((frame+1)*DT),
    lapTimes:lapEnds.map((v,i)=>round(v-(lapEnds[i-1]||0))),
    meanError:round(errors/(frame+1)),
    maxError:round(maxError),
    cornerDecisionPct:round(avgDecision/(frame+1)*100,2),
    throttlePct:round(avgThrottle/(frame+1)*100,2),
    cornerThrottlePct:round(avgCornerThrottleFactor/(frame+1)*100,2),
    maxEntryPhase:round(maxEntryPhase),maxExitPhase:round(maxExitPhase),
    brakePct:round(brakes/(frame+1)*100,2)
   };
  }
 }
 throw Error('Physical lap did not complete Elo='+elo+' die='+die);
}
// Same physical car/start: changing the ELO or the die must change decisions
// and produce measurable time deltas, not just rerender a different nickname.
const cases=[
 {name:'rookie die 1',elo:900,die:1},
 {name:'rookie die 6',elo:900,die:6},
 {name:'ace die 1',elo:1800,die:1},
 {name:'ace die 6',elo:1800,die:6},
 {name:'middle die 3',elo:1350,die:3},
 {name:'middle die 5',elo:1350,die:5}
];
const results=cases.map(x=>({...x,...simulate(x.elo,x.die)}));
const byName=Object.fromEntries(results.map(x=>[x.name,x]));
console.info('LIVE4-G-REAL-ELO-AB',JSON.stringify(results));
// Standing-start-only comparisons may exaggerate skill. Diagnose launched
// laps before adjusting gameplay: same continuous physical state, no reset.
const rolling=Array.from({length:6},(_,i)=>i+1).flatMap(die=>[900,1800].map(elo=>{
 const x=simulate(elo,die,3);
 return{elo,die,lapTimes:x.lapTimes,
  movingLapMean:round((x.lapTimes[1]+x.lapTimes[2])/2),
  meanError:x.meanError,brakePct:x.brakePct,throttlePct:x.throttlePct,
  maxEntryPhase:x.maxEntryPhase,maxExitPhase:x.maxExitPhase,
  cornerDecisionPct:x.cornerDecisionPct,cornerThrottlePct:x.cornerThrottlePct};
}));
console.info('LIVE4-G-ROLLING-AB',JSON.stringify({car:{
 maxFwd:CAR.maxFwd,accel:CAR.accel,linearDrag:CAR.linearDrag,
 turnRate:CAR.turnRate},laps:rolling}));

// Protect the actual racing phase. A standing-start gain is not enough:
// EVERY equal-roll matchup must carry an advantage on launched laps, without
// imposing an unrealistic skill gap or changing the car's physical limits.
for(const face of [1,2,3,4,5,6]){
 const novice=rolling.find(x=>x.elo===900&&x.die===face);
 const expert=rolling.find(x=>x.elo===1800&&x.die===face);
 const gap=novice.movingLapMean-expert.movingLapMean;
 assert.ok(gap>.25&&gap<1.5,
  'Real Avenir rolling-lap Elo gap must be noticeable but bounded: face '+face+', '+gap);
 assert.ok(novice.throttlePct<expert.throttlePct,
  'Low Elo must actually lift more gas at the same die: '+face);
 assert.equal(novice.brakePct,0,
  'The Avenir needs no forced braking just to distinguish driver skill');
}
for(const elo of [900,1800]){
 const bad=rolling.find(x=>x.elo===elo&&x.die===1);
 const good=rolling.find(x=>x.elo===elo&&x.die===6);
 assert.ok(bad.movingLapMean>good.movingLapMean+.3,
  'The die must affect the same pilot on LAUNCHED laps: '+elo);
}
// The timing model must run on Santa Cruz's actual sampled curvature.
const slowRoll=rolling.find(x=>x.elo===900&&x.die===1);
assert.ok(slowRoll.maxEntryPhase>.05&&slowRoll.maxExitPhase>.05,
 'Both skill-dependent entry and exit timing windows must occur on Santa Cruz');
const expectedRolling={};
for(const elo of [900,1800]){
 const probs=eloDieProbabilities(elo);
 expectedRolling[elo]=round(probs.reduce((sum,p,i)=>
  sum+p*rolling.find(x=>x.elo===elo&&x.die===i+1).movingLapMean,0));
}
assert.ok(expectedRolling[900]>expectedRolling[1800]+.35 &&
 expectedRolling[900]<expectedRolling[1800]+1.5,
 'Softened dice plus Elo decisions must create a reasonable rolling-lap gap');
console.info('LIVE4-G-ROLLING-EXPECTED',JSON.stringify(expectedRolling));

assert.ok(byName['rookie die 1'].seconds>byName['rookie die 6'].seconds+.15,
 'Dice must affect actual physical lap time for same pilot');
assert.ok(byName['ace die 1'].seconds>byName['ace die 6'].seconds+.08,
 'Die must affect actual expert lap time');
assert.ok(byName['rookie die 1'].seconds>byName['ace die 1'].seconds+.15,
 'ELO must produce physical experience benefit independent of dice');
assert.ok(byName['rookie die 6'].seconds>byName['ace die 6'].seconds+.15,
 'High Elo must have meaningful proficiency even on equal perfect roll');
assert.ok(results.every(x=>x.maxError<110),
 'Skill variation must still follow racing line safely; no teleport or shortcut');
// More than a lucky roll: compare expected physical lap time across ALL SIX
// faces with the newly softened probabilities, fixed grid and same engine.
const expectedByElo={};
for(const elo of [900,1350,1800]){
 const probs=eloDieProbabilities(elo);
 const perFace=Array.from({length:6},(_,i)=>simulate(elo,i+1));
 expectedByElo[elo]=round(perFace.reduce((sum,run,i)=>sum+probs[i]*run.seconds,0));
 assert.ok(perFace.every(x=>x.maxError<110),
  'All six skill choices must remain on track: '+elo);
}
assert.ok(expectedByElo[900]>expectedByElo[1350] &&
 expectedByElo[1350]>expectedByElo[1800],
 'Expected ELO pace must be ordered over all rolls');
assert.ok(expectedByElo[900]-expectedByElo[1800]>.4,
 'Physical skill and softened dice must separate 900 from 1800 ELO');
console.info('LIVE4-G-WEIGHTED-ELO-PACE',JSON.stringify(expectedByElo));
director.destroy();
console.log('PASS LIVE4 G Elo/dice physical driving A/B',JSON.stringify({dice:{
 topHigh:round(top[4]+top[5]),rookieHigh:round(low[4]+low[5]),
 topLow:round(top[0]+top[1]),rookieLow:round(low[0]+low[1])
},track:'santa-cruz',sameStart:true,samePhysics:true,results}));
