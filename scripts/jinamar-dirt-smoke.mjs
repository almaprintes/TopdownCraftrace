import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import guide from '../src/game/jinamar/roc-jinamar-guide.json' with {type:'json'};
import painted from '../src/game/jinamar/nativeSceneryManifest.json' with {type:'json'};
import {createJinamarVenue,routeGrade} from '../src/game/jinamar/nativeVenue.mjs';
import {jinamarMaterialAt,mountJinamarDirtDetail} from '../src/game/jinamar/nativeDirt.mjs';
import {stepPlayerDrivetrain} from '../src/game/cars/playerDrivetrain.js';

const venue=createJinamarVenue(guide);
for(const seat of Object.values(venue.seats)){
 for(const [pass,id] of [seat.firstLaneId,seat.returnLaneId].entries()){
  const clock={seat,passes:pass},path=venue.paths[id];
  const at=s=>path.find(p=>p.s>=s);
  for(const [station,expected] of [[15,'asphalt'],[68,'asphalt'],[75,'gravel'],
    [350,'gravel'],[venue.bridgeStations[id],'gravel'],[path.at(-1).s-25,'asphalt']]){
   const p=at(station);
   assert.equal(jinamarMaterialAt(venue,clock,p.x,p.y),expected,`${seat.id} ${id} @ ${p.s}`);
  }
  assert.equal(jinamarMaterialAt(venue,clock,-50,-50),null);
  const a=at(venue.bridgeStations[id]-4),p=at(venue.bridgeStations[id]);
  const grade=routeGrade(venue,clock,{...p,rotation:Math.atan2(p.y-a.y,p.x-a.x)});
  assert.equal(grade>=2,id===guide.bridge.topLeg);
 }
}
function drive(material){
 const state={_looseDirtDriving:material==='gravel',_surface:'TRACK',
  car:{rotation:0},carParams:{steering:{yawSpeedMin:12,steerSat:.45,lowSpeedSteer:.35,highSpeedLimit:.75,lateralGrip:6}},
  accel:520,maxFwd:530,maxRev:100,brakeForce:720,engineBrake:200,linearDrag:.004,turnRate:2.4};
 const body={velocity:{x:270,y:0}}, slip=()=>Math.abs(Math.atan2(body.velocity.y,body.velocity.x)-state.car.rotation);
 function tick(right){
  const r=state.car.rotation;
  stepPlayerDrivetrain.call(state,body,1/60,true,false,false,right,{stickX:0,stickY:0},
   Math.cos(r),Math.sin(r),Math.hypot(body.velocity.x,body.velocity.y));
 }
 for(let i=0;i<36;i++)tick(true);
 const apex=slip();
 for(let i=0;i<60;i++)tick(false);
 return {apex,recovered:slip()};
}
const road=drive('asphalt'),dirt=drive('gravel');
assert.ok(dirt.apex>road.apex*2.2&&dirt.apex>.5&&dirt.apex<1);
assert.ok(dirt.recovered<dirt.apex*.35);
assert.deepEqual(road,drive(null));
const created=new Set(),shown=new Set();
let marks=0,expectedTilePixels=512;
const ctx={
 setTransform(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},
 arc(){marks++;},fill(){}
};
const scene={
 textures:{
   createCanvas(key,w,h){assert.equal(w,expectedTilePixels);assert.equal(h,expectedTilePixels);created.add(key);return {
    getContext:()=>ctx,refresh(){}
   };},
   exists:key=>created.has(key),remove:key=>created.delete(key)
 },
 add:{
   image(x,y,key){assert.ok(created.has(key));shown.add(key);return {
    setOrigin(){return this;},setDisplaySize(){return this;},
    setDepth(z){assert.ok(z>8&&z<30);return this;},destroy(){shown.delete(key);}
   };}
 },
 events:new EventEmitter()
};
mountJinamarDirtDetail(scene,venue,painted.deck);
assert.ok(marks>5000&&shown.size<=24&&shown.size>10);
const tileCount=shown.size;
scene.events.emit('shutdown');
assert.equal(shown.size,0);assert.equal(created.size,0);assert.equal(scene.events.listenerCount('destroy'),0);
expectedTilePixels=256;
mountJinamarDirtDetail(scene,venue,painted.deck,{userAgent:'Mozilla/5.0 (iPhone)'});
assert.equal(shown.size,tileCount);
scene.events.emit('destroy');
assert.equal(shown.size,0);assert.equal(created.size,0);assert.equal(scene.events.listenerCount('shutdown'),0);
console.log('[jinamar-dirt] both passes, bridge grade, paved boundaries, grip/recovery; detail tiles:',tileCount,'slip',road,dirt);
