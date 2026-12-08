import { strict as assert } from 'node:assert';
import { readFileSync, existsSync } from 'node:fs';
import { buildTrackRibbon } from '../src/game/tracks/TrackBuilder.js';
import { ADEJE_STAGE_IDS, GRANADILLA_ATOGO_TRACK_ID, isoraGateDistance,
  getRallyDrivingProfile, isSoloRallyTrack, photoRallyTimedDistanceMeters, photoRallyAssetTrackId } from '../src/game/tracks/rallyDrivingProfile.js';
import { rallySelectorGroupId } from '../src/game/tracks/trackSelectorRallyGroups.js';
import { pxToMeters } from '../src/game/cars/speedUnits.js';

const distances=[8360,19650,6500,7850,8650];
const passes=[1,2,7,8,9];
const dir='src/game/tracks/library/';
const track=id=>JSON.parse(readFileSync(dir+id+'/track.json','utf8'));
assert.equal(ADEJE_STAGE_IDS.length,5);
assert.equal(distances.reduce((a,b)=>a+b),51010);
const standard=getRallyDrivingProfile(GRANADILLA_ATOGO_TRACK_ID,track(GRANADILLA_ATOGO_TRACK_ID));
ADEJE_STAGE_IDS.forEach((id,i)=>{
  const t=track(id),{center,left,right}=buildTrackRibbon(t),cum=[0];
  const photos=JSON.parse(readFileSync(dir+id+'/photos.json','utf8'));
  const tiles=new Set(photos.tiles.map(([x,y])=>x+','+y));
  const has=(x,y)=>tiles.has(Math.floor((x-t.meta.photoWorldOffset)/photos.size)+','+Math.floor((y-t.meta.photoWorldOffset)/photos.size));
  assert.equal(t.closed,false);
  assert.equal(t.checkpointMode,'authored');
  assert.equal(t.carScale,1);
  assert.equal(Number(t.meta.eventStage.match(/TC(\d+)/)[1]),passes[i]);
  assert.match(t.meta.roadbookUrl,/roadbook_26_0[12]\.pdf/);
  assert.match(t.meta.routeKmzUrl,/rallyevilladeadeje_2026\.kmz$/);
  assert.equal(t.meta.routeAudit.timingFromOfficialMarkers,true);
  assert.ok(isSoloRallyTrack(id));
  assert.equal(rallySelectorGroupId({id}),'adeje');
  assert.equal(photoRallyTimedDistanceMeters({...t,id}),distances[i]);
  assert.deepEqual(getRallyDrivingProfile(id,t),standard);
  assert.ok(center.length>3000&&center.every((p,i)=>has(p.x,p.y)&&has(...left[i])&&has(...right[i])));
  for(let i=1;i<center.length;i++)cum.push(cum.at(-1)+Math.hypot(center[i].x-center[i-1].x,center[i].y-center[i-1].y));
  const gates=[t.startLine,...t.checkpoints,t.finishLine].map(g=>isoraGateDistance(center,cum,g));
  assert.ok(gates.every((m,i)=>Number.isFinite(m)&&(!i||m>gates[i-1]+400)));
  assert.ok(gates[0]>100&&cum.at(-1)-gates.at(-1)>100);
  const effectiveM=pxToMeters(gates.at(-1)-gates[0]);
  // IGR stitches and ribbon sampling can shorten the 2D planar route slightly.
  // Keep the published distance and checked gates; don't stretch the backdrop.
  assert.ok(Math.abs(effectiveM-distances[i])<Math.max(14,distances[i]*.004),
    id+' timed planar distance '+effectiveM);
  assert.equal(t.meta.virtualChicane,undefined);
  if(photos.assetStageId){
    assert.equal(photoRallyAssetTrackId(id),photos.assetStageId);
    assert.ok(!existsSync('public/assets/tracks/'+id),'Reuse the original atlas without duplicating media');
    assert.equal(track(photos.assetStageId).meta.photoWorldOffset,t.meta.photoWorldOffset);
  }
});
assert.equal(photoRallyAssetTrackId('rally-adeje-atogo'),GRANADILLA_ATOGO_TRACK_ID);
assert.equal(photoRallyAssetTrackId('rally-adeje-granadilla-vilaflor'),'rally-granadilla-fronton-martela');
assert.equal(track('rally-adeje-granadilla-vilaflor').meta.routeAudit.sourceRouteReversed,true);
console.log('PASS Adeje: five verified timed courses and two shared atlases, distinct timing gates.');
