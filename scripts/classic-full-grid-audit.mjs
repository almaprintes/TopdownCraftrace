// Full classic grid physical audit: real road ribbons, three car specs, gates,
// AI and slipstream at 60 Hz; a mock Arcade world, not a mobile performance test.
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {createSpeedRingDraft} from '../src/game/ai/speedRingDraft.js';
import {resolveCarParamsWithTuning} from '../src/game/cars/resolveCarParams.js';
import {makeLive4StartingGrid} from '../src/game/online/craftraceLiveV2GridGeometry.js';
import {CrafRaceLive4BotDirector} from '../src/game/online/craftraceLiveV2BotDirector.js';
import {offlineFourRoster,offlineFullPilotIds} from '../src/game/ai/offlineFourRace.js';
import {CAR_SPECS} from '../src/game/cars/carSpecs.js';
import {HANDLING_PROFILES} from '../src/game/cars/handlingProfiles.js';
import {LEGACY_CIRCUIT_IDS} from '../src/game/tracks/legacyCircuitPresentation.js';
import {buildTrackRibbon} from '../src/game/tracks/TrackBuilder.js';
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
function onRibbon(g,x,y) {
 const cell=g.cells.get(Math.floor(x/g.cellSize)+','+Math.floor(y/g.cellSize)); 
 return cell?.polys.some(poly=>{let b=false; for(let i=0,j=poly.length-1;i<poly.length;j=i++){const p=poly[i],q=poly[j];if((p.y>y)!=(q.y>y)&&x<(q.x-p.x)*(y-p.y)/(q.y-p.y)+p.x)b=!b;} return b;})===true;
}
const metrics=[];
let gridChecks=0;
for(const id of LEGACY_CIRCUIT_IDS){
 const track=createTrack(id),g=buildTrackRibbon(track),onTrack=(x,y)=>onRibbon(g,x,y);
 const capacity=17,humanSeat=16, seed='verge-17-audit', laps=2;
 const roster=offlineFourRoster(3,humanSeat,capacity);
 for(const [carId,spec] of Object.entries(CAR_SPECS)){
  const grid=makeLive4StartingGrid({...track,centerline:track.raceCenterline,capacity,compact:true,
    offlineFullGrid:true,offlineSafeGrid:true,offlineClassicGhost:true,vehicleVisualScale:spec.visualScale});
  assert.equal(grid.positions.length,17);
  assert.ok(grid.positions.every(p=>onTrack(p.x,p.y)),id+' '+carId+' every seat starts on the road');
  gridChecks++;
 }

 for(const carId of ['helix_spark','avenir_gripline','forge_colossus']){
  const car=CAR_SPECS[carId],player=makeSprite(0,0,'car');
  const params={...car,...resolveCarParamsWithTuning(car,{}),steering:
   HANDLING_PROFILES[carId==='avenir_gripline'?'AVENIR_GRIPLINE':'ARCADE'].steering};
  const startingGrid=makeLive4StartingGrid({...track,carScale:track.carScale,capacity,centerline:track.raceCenterline,compact:true,offlineFullGrid:true,offlineSafeGrid:true,offlineClassicGhost:true,vehicleVisualScale:car.visualScale});
  assert.equal(startingGrid.positions.length,17);
  assert.ok(startingGrid.positions.every(p=>onTrack(p.x,p.y)),id+' all cars spawn on the track');
  const scene={_offlineFourRace:{capacity,difficulty:3,rated:false,draftTest:true,contact:'ghost'},trackKey:id,
   track:{meta:track,closed:true},_carVisualRotOffset:-Math.PI/2,...params,carParams:params,carRig:{list:[player]},carBody:null,
   _isOnTrack:onTrack,textures:{exists:k=>k==='car'},physics:{add:{sprite:makeSprite}},add:{sprite:makeSprite,container:makeContainer}};
  const director=new CrafRaceLive4BotDirector(scene,{roster,hostId:HOST,localId:HOST,startingGrid,laps,aiIdentitySeed:seed,aiPilotIds:offlineFullPilotIds(roster,seed)});
  const draft=createSpeedRingDraft(scene,director.bots,{});
  let off=0,steps=0;
  for(let f=1;f<=60*480;f++){
   draft.step(true,true,DT);director.update(1000/60,1000+f*1000/60,true,1000/60,draft);
   let active=0;
   for(const bot of director.bots){
     if(bot.finished)continue; active++;
     const b=bot.plannerBody;
     b.x+=b.body.velocity.x*DT;b.y+=b.body.velocity.y*DT;
     if(!onTrack(b.x,b.y))off++;steps++;
   }
   if(!active)break;
  }
  const done=director.bots.filter(b=>b.finished&&b.lapTimes.length===laps).length;
  metrics.push({id,carId,done,off,steps}); console.log(JSON.stringify(metrics.at(-1)));
  draft.destroy();director.destroy();
 }
}
await vite.close();
assert.equal(gridChecks,LEGACY_CIRCUIT_IDS.length*Object.keys(CAR_SPECS).length);
console.log('PASS',gridChecks,'classic full grids');
assert.equal(metrics.length,39);
assert.ok(metrics.every(m=>m.done===16),'all 624 AI entries finish both valid laps');
assert.ok(metrics.filter(m=>m.carId!=='forge_colossus').every(m=>m.off===0),'the two smaller cars stay on the racing surface');
assert.ok(metrics.every(m=>m.off/m.steps<.03),'no sustained excursion caused by the wider ghost grid');
