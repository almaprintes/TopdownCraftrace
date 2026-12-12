// Competitive circuit AI pacing audit: actual director, authentic geometry,
// 60 Hz fixed step; no Arcade contact, player controller or network.
// GRID=17 RUNS=8 LAPS=5 node scripts/offline-rated-pace-audit.mjs
// Set COURSES=karting-canarias to run the automatic (non-G) line alone.
// REPS=14 audits a grid familiar with the exact course; default is 0.
// FACE=1 or 6 uses the same fixed die throughout a paired audit.
// CONTROL_ISOLATION=1 runs the screenshot's three pilots twice: with
// stock inputs and with the player's analogue steering/pedal overrides.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {makeLive4StartingGrid} from '../src/game/online/craftraceLiveV2GridGeometry.js';
import {CrafRaceLive4BotDirector} from '../src/game/online/craftraceLiveV2BotDirector.js';
import {buildAtlanticoTrack,unpackAtlanticoSource} from './install-circuito-atlantico-source.mjs';
import {decodeOwnerRebuildBundle,createRebuiltCanariasTrack} from './install-karting-canarias-4096-source.mjs';
import {offlineFourRoster,offlineFullPilotIds} from '../src/game/ai/offlineFourRace.js';
import {AI_ELO_PILOTS} from '../src/game/ai/craftraceAiEloLeague.js';
import {CAR_SPECS} from '../src/game/cars/carSpecs.js';
import {HANDLING_PROFILES} from '../src/game/cars/handlingProfiles.js';
const DT=1/60,HOST='local-player';
const makeSprite=(x,y,key='car')=>({
 x,y,rotation:0,texture:{key},originX:.5,originY:.5,scaleX:1,scaleY:1,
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
const official=unpackAtlanticoSource();
assert.match(readFileSync('src/game/cars/resolveCarParams.js','utf8'),/FACTORY_MAX_FWD_MULT = 1\.40/);
const car=CAR_SPECS.avenir_gripline;
const isolation=process.env.CONTROL_ISOLATION==='1';
const carParams=
 {...car,maxFwd:car.maxFwd*1.40,steering:HANDLING_PROFILES.ARCADE.steering};
const ratings=Object.fromEntries(AI_ELO_PILOTS.map(p=>[p.id,p.elo]));
const field=Number(isolation?4:process.env.GRID||17);
if(isolation)Object.assign(ratings,{falcon:1809,vector:1260,rookie:943});
const id='circuito-atlantico';
function canarias(){
 const bytes=readFileSync('src/game/tracks/library/karting-canarias-4096/source/karting-canarias-4096.tdrtrack');
 return createRebuiltCanariasTrack(decodeOwnerRebuildBundle(bytes).project,createHash('sha256').update(bytes).digest('hex'));
}
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
const results={};
for(const trackKey of (process.env.COURSES||(isolation?'karting-canarias-4096':id+',karting-canarias-4096')).split(',')){
 const raw=trackKey===id&&official?buildAtlanticoTrack(official.t).track:
   trackKey==='karting-canarias-4096'?canarias():
   JSON.parse(readFileSync('src/game/tracks/library/'+(trackKey===id?'track01':trackKey)+'/track.json'));
 const meta={...raw,id:trackKey};
 assert.ok(meta.finishLine?.a&&meta.finishLine?.b,trackKey+' must have a physical finish gate');

 for(let seed=0;seed<Number(process.env.RUNS||(isolation?4:6));seed++){
  const capacity=field,humanSeat=isolation?0:seed%capacity;
  const roster=offlineFourRoster(3,humanSeat,capacity),identity='pace-audit-'+seed;
  const pilotIds=isolation?{1:'vector',2:'rookie',3:'falcon'}:capacity===17?offlineFullPilotIds(roster,identity):null;
  const grid=makeLive4StartingGrid({start:meta.start,trackWidth:meta.trackWidth,carScale:meta.carScale||1,
    capacity,centerline:meta.raceCenterline||meta.centerline,finishLine:meta.finishLine,trackShape:meta.trackShape,
    compact:capacity===17,offlineFullGrid:capacity===17,offlineAtlanticGrid:capacity===17&&trackKey===id,
    offlineSafeGrid:capacity===17&&![id,'santa-cruz'].includes(trackKey),vehicleVisualScale:car.visualScale});
  function run(analogue=false){
   const bodies=[],player=makeSprite(0,0,'car');
   const scene={_offlineFourRace:{capacity,difficulty:3,rated:true},trackKey,track:{meta,closed:true},
    ...carParams,carParams:{...carParams,steering:{...carParams.steering}},carRig:{list:[player]},textures:{exists:k=>k==='car'},
    physics:{add:{sprite:(x,y,key)=>{const s=makeSprite(x,y,key);bodies.push(s);return s;}}},
    add:{sprite:makeSprite,container:makeContainer},simTick:0};
   let state=9219797*(seed+5)>>>0;
   const random=Math.random;Math.random=process.env.FACE==='1'?()=>0:process.env.FACE==='6'?()=>.999999:()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
   const laps=Number(process.env.LAPS||(isolation?3:5)),director=new CrafRaceLive4BotDirector(scene,{roster,hostId:HOST,localId:HOST,
    startingGrid:grid,laps,live4GuidedGTrial:trackKey===id||trackKey==='karting-canarias-4096',
    aiIdentitySeed:identity,aiPilotIds:pilotIds,offlineCareerRatings:ratings,
    offlineRouteRepetitions:Object.fromEntries(AI_ELO_PILOTS.map(p=>[p.id,Number(process.env.REPS||0)]))});
   for(let f=1;f<=60*360;f++){
    if(analogue){
      // The player scene temporarily applies these scalars during super.update
      // for wheel/invisible steering, RC throttle and a proportional brake.
      const phase=f%240;
      scene.turnRate=carParams.turnRate*(phase<110?.08:phase<185?.45:1);
      scene.accel=carParams.accel*(phase<190?1:.55);
      scene.brakeForce=carParams.brakeForce*(phase<210?.35:.85);
     scene.carParams.steering.lateralGrip=carParams.steering.lateralGrip*(phase<190?1:.75);
    }
    director.update(1000/60,1000+f*1000/60,true);
    for(const body of bodies){body.x+=body.body.velocity.x*DT;body.y+=body.body.velocity.y*DT;}
    if(director.bots.every(b=>b.finished))break;
   }
   Math.random=random;
   const rows=director.bots.map(b=>({seat:b.seat,id:b.aiPilot.id,elo:b.aiPilot.elo,
    laps:b.lapTimes,lineError:+(b.cornerDiagnostics.sumError/b.cornerDiagnostics.samples).toFixed(1),offLine:b.cornerDiagnostics.overWide,phase:b.gatePhase,
    elapsed:b.lapTimes.length===laps?b.lapTimes.reduce((a,t)=>a+t,0):null})).sort((a,b)=>(a.elapsed??Infinity)-(b.elapsed??Infinity));
   director.destroy();
   return rows;
  }
  const rows=run();
  if(isolation){
   const variant=run(true);
   assert.ok(rows.every(x=>Number.isFinite(x.elapsed)),'neutral fixture must complete');
   const lapResults=r=>Object.fromEntries(r.map(x=>[x.id,x.laps]));
   assert.deepEqual(lapResults(variant),lapResults(rows),
     'The player control signals must not change any bot lap on '+trackKey+' (seed '+seed+')');
  }
  (results[trackKey]??=[]).push(rows);
 }
}
for(const [id,races] of Object.entries(results)){
 // Standing-start V1 includes the trip from the grid to the stripe.
 const rows=races.flat(),pace=r=>r.laps.length>=2?mean(r.laps.slice(1)):Infinity;
 const diffs=[[50,149],[200,299],[400,1000]].map(([d,max])=>{
  const pairs=races.flatMap(g=>g.flatMap(a=>g.filter(b=>a.elo-b.elo>=d&&a.elo-b.elo<=max&&a.elapsed&&b.elapsed).map(b=>[a,b])));
  return [d,pairs.length,+mean(pairs.map(([a,b])=>Number(a.elapsed<b.elapsed))).toFixed(3),+mean(pairs.map(([a,b])=>Number(pace(a)<pace(b)))).toFixed(3)];
 });
 const missed=rows.filter(r=>!r.elapsed);
 if(process.env.VERIFY==='1'){
   assert.deepEqual(missed,[],id+': all bots must physically finish');
   if(field===17){
     assert.ok(diffs[0][2]>.53&&diffs[0][2]<.92,id+': closely matched pilots still exchange positions');
     assert.ok(diffs[2][2]>=.82,id+': large differences should be apparent over a race');
     if(!process.env.FACE&&Number(process.env.LAPS||5)>1)
       assert.ok(diffs[0][3]>.55&&diffs[0][3]<.91,id+': rolling pace leaves room for close upsets');
   }
 }
 console.log(JSON.stringify({id,comparison:'minEloGap,pairs,totalWinRate,rollingPaceWinRate',capacity:field,missed:rows.filter(r=>!r.elapsed).map(r=>[r.id,r.seat,r.laps.length]),diffs,
 highLap:+mean(rows.filter(r=>r.elo>=1600&&r.laps.length>2).flatMap(r=>r.laps.slice(2))).toFixed(1),
 lowLap:+mean(rows.filter(r=>r.elo<=1200&&r.laps.length>2).flatMap(r=>r.laps.slice(2))).toFixed(1),
 lineError:+mean(rows.map(r=>r.lineError)).toFixed(2),offLine:rows.reduce((s,r)=>s+r.offLine,0),example:races[0]}));
}
