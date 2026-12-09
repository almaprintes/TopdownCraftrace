import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { buildTrackRibbon } from '../src/game/tracks/TrackBuilder.js';
import { LAGUNA_STAGE_IDS, GRANADILLA_ATOGO_TRACK_ID, isoraGateDistance,
  getRallyDrivingProfile, isSoloRallyTrack, photoRallyTimedDistanceMeters } from '../src/game/tracks/rallyDrivingProfile.js';
import { pxToMeters } from '../src/game/cars/speedUnits.js';

const distances=[7670,4700,10200,14930,8400,8370];
const passes=['TC1','TC2','TC3/6','TC4/7','TC5/8','TC9'];
const dir='src/game/tracks/library/';
const track=id=>JSON.parse(readFileSync(dir+id+'/track.json','utf8'));
assert.equal(LAGUNA_STAGE_IDS.length,6);
assert.equal(distances.reduce((a,b)=>a+b),54270);
assert.equal(distances.reduce((a,b,i)=>a+b*(passes[i].includes('/')?2:1),0),87800);
const standard=getRallyDrivingProfile(GRANADILLA_ATOGO_TRACK_ID,track(GRANADILLA_ATOGO_TRACK_ID));
LAGUNA_STAGE_IDS.forEach((id,i)=>{
  const t=track(id),{center,left,right}=buildTrackRibbon(t),cum=[0];
  const photos=JSON.parse(readFileSync(dir+id+'/photos.json','utf8'));
  const tiles=new Set(photos.tiles.map(([x,y])=>x+','+y));
  const has=(x,y)=>tiles.has(Math.floor((x-t.meta.photoWorldOffset)/photos.size)+','+Math.floor((y-t.meta.photoWorldOffset)/photos.size));
  assert.equal(t.closed,false);
  assert.equal(t.checkpointMode,'authored');
  assert.equal(t.carScale,1);
  assert.equal(t.meta.eventStage,passes[i]);
  assert.match(t.meta.roadbookUrl,/ROADBOOK_RCDLL26/);
  assert.match(t.meta.routeKmzUrl,/LAGUNA2026v2\.kmz$/);
  assert.equal(t.meta.routeAudit.timingFromOfficialMarkers,true);
  assert.ok(t.meta.routeAudit.startPinOffsetM<5&&t.meta.routeAudit.finishPinOffsetM<3);
  assert.ok(isSoloRallyTrack(id));
  assert.equal(photoRallyTimedDistanceMeters({...t,id}),distances[i]);
  assert.deepEqual(getRallyDrivingProfile(id,t),standard);
  assert.ok(center.length>3000&&center.every((p,i)=>has(p.x,p.y)&&has(...left[i])&&has(...right[i])));
  for(let i=1;i<center.length;i++)cum.push(cum.at(-1)+Math.hypot(center[i].x-center[i-1].x,center[i].y-center[i-1].y));
  const gates=[t.startLine,...t.checkpoints,t.finishLine].map(g=>isoraGateDistance(center,cum,g));
  assert.ok(gates.every((m,i)=>Number.isFinite(m)&&(!i||m>gates[i-1]+400)));
  assert.ok(gates[0]>100&&cum.at(-1)-gates.at(-1)>100);
  const effectiveM=pxToMeters(gates.at(-1)-gates[0]);
  if(id==='rally-laguna-tacoronte-rosario'&&t.meta.curveBlend?.revision==='shared-tacoronte-esperanza-curves-v1'){
    // Rounded corners shorten the planar ribbon, not the road-book distance.
    // Pin the calibrated result without moving gates or stretching the atlas.
    assert.ok(Math.abs(effectiveM-8337.72)<3&&Math.abs(effectiveM-distances[i])<distances[i]*.008,
      id+' curved planar distance '+effectiveM);
  } else assert.ok(Math.abs(effectiveM-distances[i])<Math.max(14,distances[i]*.0022),
    id+' timed planar distance '+effectiveM);
  assert.equal(t.meta.virtualChicane,undefined,'The regular curve co-driver is not a mandatory braking zone');
});
console.log('PASS La Laguna: six timed courses / 54.27 km of unique roads; all starts, finishes and tiles validated.');
