import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createJinamarVenue,makeJinamarTrack,makeJinamarClock,stepJinamarClock,routeGrade} from '../src/game/jinamar/nativeVenue.mjs';
import {METERS_PER_PX} from '../src/game/cars/speedUnits.js';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const venue=createJinamarVenue(JSON.parse(read('src/game/jinamar/roc-jinamar-guide.json')));
const track=makeJinamarTrack(venue);
const {A,B}=venue.seats;
assert.equal(track.meta.hiddenFromTrackSelect,true,'duel-only circuit must not be selectable for records');
assert.equal(track.carScale,1,'ordinary TDR car size');
assert.ok(Math.abs(A.lengthM-B.lengthM)<.001);
assert.ok(Math.abs(A.lengthM-2683.104)<.01);
assert.ok(Math.abs((B.spawn.x-A.spawn.x)*METERS_PER_PX-11.933)<.01);
assert.equal(A.spawn.y,B.spawn.y);
assert.equal(A.spawn.r,B.spawn.r);
assert.equal(A.firstLaneId,B.returnLaneId);
assert.equal(B.firstLaneId,A.returnLaneId);

const dt=1000/60;
for(const seat of [A,B]){
  const lap=[seat.spawn,...seat.raceCenterline];
  const finish=seat.gates.at(-1),end=lap.at(-1);
  lap.push({x:end.x+20*finish.normal.x,y:end.y+20*finish.normal.y});
  const skip=makeJinamarClock(seat);
  const mid=seat.raceCenterline[Math.floor(seat.raceCenterline.length/2)];
  stepJinamarClock(skip,mid,dt,dt,1500);
  assert.equal(skip.next,0,'teleport cannot advance the route');
  const clock=makeJinamarClock(seat);
  let t=0,zSeen=false;
  for(let i=1;i<lap.length;i++){
    const a=lap[i-1],b=lap[i],len=Math.hypot(a.x-b.x,a.y-b.y);
    const count=Math.max(1,Math.ceil(len/9));
    for(let j=1;j<=count;j++){
      const point={x:a.x+(b.x-a.x)*j/count,y:a.y+(b.y-a.y)*j/count};
      t+=dt;
      stepJinamarClock(clock,point,t,dt,1500);
      zSeen ||=routeGrade(venue,clock,point)>3;
    }
  }
  assert.equal(clock.next,seat.gates.length);
  assert.equal(clock.passes,2);
  assert.ok(clock.splitMs>0&&clock.elapsedMs>clock.splitMs);
  assert.equal(zSeen,true);
}
const selector=read('src/game/scenes/TrackGarageProgressionScene.js');
assert.match(selector,/scene\.start\('race',\{trackKey:'jinamar-historico-v1',gameMode:'duel'\}\)/);
assert.doesNotMatch(selector,/duelDialog|makeDuelView/);
const scene=read('src/game/scenes/RaceDuelStandaloneScene.js');
assert.match(scene,/visualCarSprite\(this\)/);
assert.match(scene,/updateDuelPhysicalBot\(bot,this\._duelProfile/);
assert.match(scene,/super\.create\(data\)/);
assert.doesNotMatch(scene,/getContext\(['"]2d/);
console.log('[jinamar-native-duel] shared race entry; both directed heats, grade, no shortcut or records menu OK');
