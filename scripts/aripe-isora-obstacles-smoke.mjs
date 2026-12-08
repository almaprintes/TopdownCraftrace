import {readFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {compileCollisionZone, resolveCollisionZone,pointInsidePolygon} from '../src/game/environment/FreehandCollisionZones.js';
import {sampleCollisionLine} from '../src/game/environment/CollisionPenGeometry.js';
import {buildTrackRibbon} from '../src/game/tracks/TrackBuilder.js';

const id='rally-isora-aripe-chio';
const root='src/game/tracks/library/'+id+'/';
const read=p=>JSON.parse(readFileSync(root+p,'utf8'));
const env=read(id+'.environment.json'),track=read('track.json');
assert.equal(env.trackId,id);
assert.equal(env.coordinateSpace,'race-world');
assert.equal(env.environment.length,0);
assert.ok(env.collisionZones.length>=55 && env.collisionZones.length<85);
assert.ok(env.collisionLines.length>=30 && env.collisionLines.length<60);
const solids=env.collisionZones.map(compileCollisionZone);
assert.ok(solids.every(Boolean),'All visible buildings compile into solid geometry');
const walls=env.collisionLines.map(l=>({half:l.halfThickness, points:sampleCollisionLine(l,14)}));
assert.ok(walls.every(l=>l.points.length>=3&&l.half===6));
const road=buildTrackRibbon(track);
function distanceToEdge(p,a,b){
  const dx=b.x-a.x,dy=b.y-a.y,ll=dx*dx+dy*dy;
  const t=ll?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/ll)):0;
  return Math.hypot(p.x-a.x-dx*t,p.y-a.y-dy*t);
}
const wallDist=(p,w)=>w.points.slice(1).some((b,i)=>distanceToEdge(p,w.points[i],b)<w.half+10);
for(let i=0;i<road.center.length-1;i+=2){
  const l=road.left[i],r=road.right[i];
  for(const off of [.06,.26,.50,.74,.94]){
    const p={x:l[0]+(r[0]-l[0])*off,y:l[1]+(r[1]-l[1])*off};
    assert.ok(!solids.some(z=>resolveCollisionZone(z,p,10)),`House stays clear of playable ribbon at ${i} / ${off}`);
    assert.ok(!walls.some(z=>wallDist(p,z)),`Wall stays outside asphalt at ${i} / ${off}`);
  }
}
let solidContact=0;
for(const zone of solids){
  for(const p of zone.points){
    const hit=resolveCollisionZone(zone,p,10);
    if(hit&&!pointInsidePolygon(zone.points,hit))solidContact++;
  }
}
assert.ok(solidContact>160);
assert.ok(!solids.some(z=>resolveCollisionZone(z,track.start,10)));
assert.ok(!walls.some(z=>wallDist(track.start,z)));
const src=readFileSync('src/game/scenes/raceEnvironmentRuntime.js','utf8');
assert.match(src,/physicalKey===ISORA_RALLY_TRACK_ID[\s\S]*?\?null:createTrackEnvironment\(ISORA_RALLY_TRACK_ID\)/);
console.log(`PASS Aripe: ${solids.length} solid buildings, ${walls.length} individual wall spans, playable ribbon and spawn clear.`);
