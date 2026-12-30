// LIVE 4 physical regression: same director, real grid, 4 AI, 3 laps,
// real CP1 -> CP2 -> META crossings. A small mocked Arcade world advances
// velocity at 60 Hz; there are no network, collisions or unofficial rewards.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeLive4StartingGrid} from '../src/game/online/craftraceLiveV2GridGeometry.js';
import {CrafRaceLive4BotDirector} from '../src/game/online/craftraceLiveV2BotDirector.js';
import {CAR_SPECS} from '../src/game/cars/carSpecs.js';
import {resolveCarParamsWithTuning} from '../src/game/cars/resolveCarParams.js';
import {AI_ELO_PILOTS} from '../src/game/ai/craftraceAiEloLeague.js';
import {exhibitionGridPilots} from '../src/game/ai/aiWeekendExhibitionGrid.js';
import {seedAiWeekendChampionship,submitAiWeekendRaceResult} from '../src/game/ai/craftraceAiWeekendChampionship.js';
import {loopPathMetrics,gateOnLoop,sampleLoopAt} from '../src/game/tracks/closedCircuitGateOrder.js';
import {advanceLive4PhysicalLap} from '../src/game/online/craftraceLive4LapGates.js';
import {offlineFourRoster} from '../src/game/ai/offlineFourRace.js';
import {buildTrackRibbon} from '../src/game/tracks/TrackBuilder.js';
import {spawnUpstreamOfFinish} from '../src/game/tracks/imageNativeDriving.js';
import {widenAllRaceGates} from '../src/game/tracks/raceGateWidth.js';
// Mirror the registered Santa Cruz geometry path, including runtime ID,
// smoothed race centerline, real pre-finish spawn, and widened authored gates.
function officialMeta(slug){
 const raw=JSON.parse(readFileSync('src/game/tracks/library/'+slug+'/track.json','utf8'));
 if(slug!=='santa-cruz')return raw;
 const centerline=raw.centerline.map(p=>({...p,width:Number(p.width)||raw.trackWidth}));
 const first=centerline[0],last=centerline.at(-1);
 if(Math.hypot(first.x-last.x,first.y-last.y)>1)centerline.push({...first});
 const ribbon=buildTrackRibbon({...raw,centerline,closed:true});
 const raceCenterline=ribbon.center.map(p=>({x:Number(p.x),y:Number(p.y),width:Number(p.width)||raw.trackWidth}));
 const start=spawnUpstreamOfFinish(raceCenterline,raw.finishLine,Math.max(32,Math.min(100,raw.trackWidth*.60)));
 return widenAllRaceGates({...raw,id:slug,key:slug,centerline,raceCenterline,start:start?{x:start.x,y:start.y,r:start.r}:raw.start},ribbon);
}
const DT=1/60,HOST='local-director-preview';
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
function runCircuit(slug,exhibitionPilots=null,ratings=null,quiet=false,mode=null){
 const meta=officialMeta(slug);
 assert.ok(meta.finishLine?.a&&meta.finishLine?.b,'Physical finish gate required');
 const first=meta.centerline[0],next=meta.centerline[1];
 const start=meta.start||{x:first.x,y:first.y,
  r:Math.atan2(next.y-first.y,next.x-first.x)};
 const grid=makeLive4StartingGrid({
  start,trackWidth:meta.trackWidth,carScale:meta.carScale||1,
  capacity:4,centerline:meta.raceCenterline||meta.centerline,finishLine:meta.finishLine
 });
 assert.equal(grid.trackAligned,true,'Grid must follow the real centreline');
 const metrics=loopPathMetrics(meta.raceCenterline||meta.centerline),finish=gateOnLoop(metrics,meta.finishLine);
 assert.ok(finish.hit,'Finish line must intersect track');
 const nearestDist=pos=>Math.min(...meta.centerline.map(
  p=>Math.hypot(pos.x-p.x,pos.y-p.y)));
 for(let i=0;i<4;i++){
  const pos=grid.positions[i],dist=nearestDist(pos);
  assert.ok(dist<Math.max(30,meta.trackWidth*.4),
   'Grid seat '+i+' is outside asphalt: distance='+dist);
 }
 const bodies=[],player=makeSprite(0,0,'car');
 const car=exhibitionPilots?resolveCarParamsWithTuning(CAR_SPECS.avenir_gripline,{}):null;
 const scene={
  ...(exhibitionPilots?{trackKey:slug,_directorExhibition:{pilots:exhibitionPilots,ratings}}:{}),
  _crafRaceDirectorPreview:true,track:{meta,closed:true},
  maxFwd:420,accel:520,brakeForce:720,linearDrag:.004,turnRate:2.4,
  carParams:{maxFwd:420,accel:520,brakeForce:720,linearDrag:.004,
   turnRate:2.4,steering:{}},
  carRig:{list:[player]},textures:{exists:k=>k==='car'},
  physics:{add:{sprite:(x,y,key)=>{const s=makeSprite(x,y,key);bodies.push(s);return s;}}},
  add:{sprite:makeSprite,container:makeContainer},simTick:0,
  _carVisualRotOffset:Math.PI/2
 };
 if(car)Object.assign(scene,car,{carParams:car});
 const roster=Array.from({length:4},(_,seat)=>({
  kind:'ai',seat,bot_id:'local-ai-'+seat,owner_id:HOST,difficulty:3
 }));
 const director=new CrafRaceLive4BotDirector(scene,{
  roster,hostId:HOST,localId:HOST,startingGrid:grid,laps:3,preview:true,aiPilotIds:exhibitionPilots
 });
 if(exhibitionPilots){assert.deepEqual(director.bots.map(bot=>bot.aiPilot?.id),exhibitionPilots);director.setPreviewLineMode(mode||(director.previewGuidedProfile?'G':'B'));
  for(const bot of director.bots){
   assert.equal(bot._live4GDriverSkill?.elo,ratings?.[bot.aiPilot.id]??bot.aiPilot.elo,'Every named pilot must apply real driving decisions');
   assert.equal(bot._bezierProfile,director.profiles.get(3),'No seat-specific pace plan or racing line');
  }
 }
 assert.equal(director.bots.length,4);
 for(let i=0;i<4;i++)assert.ok(
  Math.hypot(director.bots[i].plannerBody.x-grid.positions[i].x,
    director.bots[i].plannerBody.y-grid.positions[i].y)<1e-7,
  'No hidden 44px shift on the aligned grid');
 let firstMoved=false;
 for(let frame=1;frame<=60*160;frame++){
  const now=1000+frame*1000/60;
  scene.simTick=frame;
  director.update(1000/60,now,true,exhibitionPilots?1000/60:null);
  for(const body of bodies){
   body.x+=body.body.velocity.x*DT;
   body.y+=body.body.velocity.y*DT;
  }
  if(frame===180)firstMoved=director.bots.every(b=>{
   const p=grid.positions[b.seat];
   return Math.hypot(p.x-b.plannerBody.x,p.y-b.plannerBody.y)>35;
  });
  if(director.stats().finished===4)break;
 }
 assert.ok(firstMoved,'Every AI must physically leave its grid slot');
 assert.equal(director.results().length,4,
  'All four Expert bots must physically cross three finish lines');
 const times=director.results().map(r=>r.elapsedMs);
 assert.ok(director.bots.every(b=>b.gatePhase===0&&b.completedLaps===3));
 assert.ok(director.results().every(r=>
  r.lapTimes.length===3&&r.lapTimes.every(ms=>ms>2000)));
 if(!quiet)console.log('PASS physical LIVE 4',slug,JSON.stringify({
  firstGrid: grid.positions[0],finishDistance:finish.routeDistance,
  timesMs:times,completed:director.results().length
 }));
 const result=director.results();
 director.destroy();
 return result;
}
runCircuit('track01');
runParticipant('track01',0);
const santa=JSON.parse(readFileSync(
 'src/game/tracks/library/santa-cruz/track.json','utf8'));
// Official photo source installer provides real finish/start gates in CI.
if(santa.finishLine?.a&&santa.finishLine?.b){runCircuit('santa-cruz');runCircuit('santa-cruz',['falcon','sprint','grip','nova']);
 runExhibitionBalance();
 for(let seat=0;seat<4;seat++)runParticipant('santa-cruz',seat);
 runEventModeParity();}
else console.log('INFO Santa Cruz source not installed; track01 physical check passed');

// Regression for the physical iPhone observation: four named pilots used to
// follow a seat pace bias, so the same colors repeatedly won. Exercise actual
// gate crossings with real car/controller, not a random result generator.
function runExhibitionBalance(){
 const nativeRandom=Math.random;
 const seeded=seed=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const resultOrder=rows=>rows.slice().sort((a,b)=>a.elapsedMs-b.elapsedMs);
 const ids=['falcon','sprint','grip','nova'];
 const baseRatings={falcon:1782,sprint:1370,grip:1280,nova:881};
 const rotations=[];
 try{
  // Every rating drives from every physical start/color. The fastest must no
  // longer be the hard-coded blue/green seat; preserve the real grid penalty.
  for(let i=0;i<4;i++){
   const grid=ids.slice(i).concat(ids.slice(0,i));Math.random=seeded(10+i);
   const rows=resultOrder(runCircuit('santa-cruz',grid,baseRatings,true));
   rotations.push({winner:rows[0].aiPilotId,seat:rows[0].seat,gapMs:rows.at(-1).elapsedMs-rows[0].elapsedMs});
  }
  assert.ok(rotations.filter(r=>r.winner==='falcon').length>=3,'High-rated pace must follow driver across seats');
  assert.ok(new Set(rotations.map(r=>r.seat)).size>=3,'One color/seat must not monopolize wins');
  assert.ok(rotations.every(r=>r.gapMs>1500),'Meaningful differences come from actual driving');
  // Same four drivers, closely matched, all can score favorable laps. This
  // checks that skill is not simply a deterministic sorting by rating.
  const closeRatings={falcon:1450,sprint:1425,grip:1400,nova:1375},closeWinners=[];
  for(let i=0;i<8;i++){
   const grid=exhibitionGridPilots('close-'+i,'Q-A',ids);
   Math.random=seeded(55+i);const rows=resultOrder(runCircuit('santa-cruz',grid,closeRatings,true));
   closeWinners.push(rows[0].aiPilotId);
  }
  assert.ok(new Set(closeWinners).size>=2,'Competitive surprises must remain possible');
  // Run 3 complete brackets, each of 7 races, using frozen local career
  // ratings and a fresh independent grid draw for each heat.
  const pilots=AI_ELO_PILOTS.map((p,i)=>({...p,elo:i===0?1782:i===15?881:p.elo}));
  const ratings=Object.fromEntries(pilots.map(p=>[p.id,p.elo]));
  const events=[],orders=new Set(),seats=new Set();
  let favoriteWins=0,largeGapRaces=0,heats=0;
  for(let i=0;i<3;i++){
   const id='balance-'+i;let bracket=seedAiWeekendChampionship(pilots,id);
   const results=[];
   while(bracket.stage!=='finished'){
    const race=bracket.races.find(r=>r.pilots?.length===4&&r.results===null);
    const grid=exhibitionGridPilots(id,race.id,race.pilots);
    assert.deepEqual(grid.slice().sort(),race.pilots.slice().sort());
    assert.deepEqual(exhibitionGridPilots(id,race.id,race.pilots),grid,'Draw stable on resume');
    Math.random=seeded(1000+i*100+results.length);
    const rows=resultOrder(runCircuit('santa-cruz',grid,ratings,true));
    assert.equal(new Set(rows.map(r=>r.elapsedMs)).size,4,'Four distinct physical arrival times');
    orders.add(rows.map(r=>r.seat).join('-'));seats.add(rows[0].seat);
    if(rows[0].aiPilotElo===Math.max(...race.pilots.map(p=>ratings[p])))favoriteWins++;
    if(rows.at(-1).elapsedMs-rows[0].elapsedMs>1500)largeGapRaces++;
    results.push({heat:race.id,winner:rows[0].aiPilotId,seat:rows[0].seat,gapMs:rows.at(-1).elapsedMs-rows[0].elapsedMs});heats++;
    bracket=submitAiWeekendRaceResult(bracket,race.id,rows.map(r=>({id:r.aiPilotId,elapsedMs:r.elapsedMs})));
   }
   assert.equal(bracket.homologated,false);assert.equal(results.length,7);events.push({event:id,champion:bracket.championId,heats:results});
  }
  assert.equal(heats,21);
  assert.ok(orders.size>=8,'Varied seat/color finishing orders');
  assert.ok(seats.size>=3,'No starting color can monopolize wins');
  assert.ok(favoriteWins>=12,'Elo matters in completed physical heats');
  assert.ok(favoriteWins<21,'Do not predetermine the winner by rating');
  // B fallback must still use named skill if guide metadata is unavailable.
  Math.random=seeded(85);
  const fallback=resultOrder(runCircuit('santa-cruz',ids,baseRatings,true,'B'));
  assert.equal(fallback[0].aiPilotId,'falcon');
  console.log('PASS AI exhibition seat-bias regression',JSON.stringify({rotations,closeWinners,heats,favoriteWins,largeGapRaces,distinctColorOrders:orders.size,winningSeats:[...seats],events,fallback:fallback.map(r=>({id:r.aiPilotId,ms:r.elapsedMs}))}));
 }finally{Math.random=nativeRandom;}
}

// The actual participant director runs three named bots alongside the human.
// The human's instrumented test path uses real ordered gates, not made-up
// finish times; physical iPhone steering remains a device test.
function runParticipant(slug,humanSeat,{gridPilots=null,ratingSnapshot=null}={}){
 const meta=officialMeta(slug);
 const grid=makeLive4StartingGrid({start:meta.start,trackWidth:meta.trackWidth,carScale:meta.carScale||1,
   capacity:4,centerline:meta.raceCenterline||meta.centerline,finishLine:meta.finishLine});
 const pilots=gridPilots?gridPilots.slice():['falcon','sprint','nova'];
 if(gridPilots)pilots[humanSeat]='human';else pilots.splice(humanSeat,0,'human');
 const ratings=ratingSnapshot?{...ratingSnapshot,human:1350}:{falcon:1782,sprint:1370,nova:881,human:1350};
 const bodies=[],player=makeSprite(grid.positions[humanSeat].x,grid.positions[humanSeat].y,'car');
 const car=resolveCarParamsWithTuning(CAR_SPECS.avenir_gripline,{});
 const scene={trackKey:slug,_participantExhibition:{mode:'player',pilots,ratings,humanSeat},
   _offlineFourRace:{capacity:4,difficulty:3,rated:false},track:{meta,closed:true},
   ...car,carParams:car,carRig:{list:[player]},textures:{exists:k=>k==='car'},
   physics:{add:{sprite:(x,y,key)=>{const s=makeSprite(x,y,key);bodies.push(s);return s;}}},
   add:{sprite:makeSprite,container:makeContainer},simTick:0,_carVisualRotOffset:Math.PI/2};
 const roster=offlineFourRoster(3,humanSeat,4);
 const aiPilotIds=Object.fromEntries(roster.filter(row=>row.kind==='ai').map(row=>[row.seat,pilots[row.seat]]));
 const director=new CrafRaceLive4BotDirector(scene,{roster,hostId:'local-player',localId:'local-player',
   startingGrid:grid,laps:3,aiPilotIds});
 assert.equal(director.bots.length,3);assert.equal(director.exhibitionNamed,true);
 if(slug==='santa-cruz'){assert.equal(director.previewMode,'G','Both event entry paths must use the official authored Bézier');assert.ok(director.previewBezierActive);assert.equal(director.profile,director.previewGuidedProfile);}
 assert.ok(director.bots.every(b=>b.seat!==humanSeat&&b.aiPilot.id===pilots[b.seat]&&b.aiPilot.elo===ratings[b.aiPilot.id]&&b._live4GDriverSkill?.elo===ratings[b.aiPilot.id]));
 const metrics=loopPathMetrics(meta.raceCenterline||meta.centerline),start=director.lapGates.finishRouteDistance-90;
 const playerLap={plannerBody:player,gatePhase:0,completedLaps:0,lapTimes:[],lastPhysicalPosition:{x:player.x,y:player.y},lastLapAt:1000,localLapOrigin:1000,finished:false};
 for(let frame=1;frame<=60*160;frame++){
  const now=1000+frame*1000/60;scene.simTick=frame;
  if(!playerLap.finished){
   const p=sampleLoopAt(metrics,start+metrics.total*frame/(40*60));player.x=p.x;player.y=p.y;
   advanceLive4PhysicalLap(playerLap,director.lapGates,now,3,1000/60);
  }
  director.update(1000/60,now,true,1000/60);
  for(const body of bodies){body.x+=body.body.velocity.x*DT;body.y+=body.body.velocity.y*DT;}
  if(playerLap.finished&&director.stats().finished===3)break;
 }
 assert.equal(playerLap.completedLaps,3,'Human gate timing must finish');
 assert.equal(director.results().length,3,'Three physically timed AI finish');
 const rows=director.results().concat({seat:humanSeat,aiPilotId:'human',elapsedMs:playerLap.localLapTotal,lapTimes:playerLap.lapTimes});
 assert.equal(new Set(rows.map(r=>r.seat)).size,4);
 assert.ok(rows.every(r=>r.elapsedMs===r.lapTimes.reduce((a,b)=>a+b,0)));
 console.log('PASS participant physical gates',slug,humanSeat,JSON.stringify(rows.map(r=>({id:r.aiPilotId,ms:r.elapsedMs}))));
 director.destroy();
 return rows;
}

// The same three AI, seats, Elo and die outcomes must drive equally when the
// human replaces the fourth spectator AI. No fake time or physics boosts.
function runEventModeParity(){
 const nativeRandom=Math.random;
 const ids=['storm','drift','pulse','falcon'];
 const ratings={storm:1598,drift:1214,pulse:1121,falcon:1782};
 const gaps=[];
 try{
   Math.random=()=>.55;
   const watching=runCircuit('santa-cruz',ids,ratings,true);
   for(let seat=0;seat<4;seat++){
     const driving=runParticipant('santa-cruz',seat,{gridPilots:ids,ratingSnapshot:ratings});
     for(const row of driving.filter(r=>r.aiPilotId!=='human')){
       const reference=watching.find(a=>a.aiPilotId===row.aiPilotId);
       assert.ok(reference);
       assert.ok(Math.abs(row.elapsedMs-reference.elapsedMs)<100,
         'Participant AI must match spectator pace: '+row.aiPilotId+' '+row.elapsedMs+' vs '+reference.elapsedMs);
       gaps.push({id:row.aiPilotId,seat:row.seat,watching:reference.elapsedMs,driving:row.elapsedMs});
     }
   }
   console.log('PASS participant vs spectator same physical AI pace',JSON.stringify(gaps));
 }finally{Math.random=nativeRandom;}
}
