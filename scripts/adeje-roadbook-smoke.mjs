import { strict as assert } from 'node:assert';
import { readFileSync, existsSync } from 'node:fs';
import { buildTrackRibbon } from '../src/game/tracks/TrackBuilder.js';
import { ADEJE_STAGE_IDS, GRANADILLA_ATOGO_TRACK_ID, isoraGateDistance,
  getRallyDrivingProfile, isSoloRallyTrack, photoRallyTimedDistanceMeters, photoRallyAssetTrackId } from '../src/game/tracks/rallyDrivingProfile.js';
import { rallySelectorGroupId } from '../src/game/tracks/trackSelectorRallyGroups.js';
import { pxToMeters } from '../src/game/cars/speedUnits.js';

const distances=[8360,19650,1790,6500,7850,8650];
const passes=[1,2,6,7,8,9];
const shorter='rally-adeje-karting-club-tenerife-recalvi-short';
const dir='src/game/tracks/library/';
const track=id=>JSON.parse(readFileSync(dir+id+'/track.json','utf8'));
assert.equal(ADEJE_STAGE_IDS.length,6);
assert.equal(distances.reduce((a,b)=>a+b),52800);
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
  if(id===shorter){
    assert.equal(t.meta.eventStage,'TC6');
    assert.match(t.meta.roadbookUrl,/app-cdn\.sportity\.com.*Complemento%206.*TC6\.pdf$/);
    assert.deepEqual(t.meta.routeAudit.startCoordinatesLonLat,[-16.650611,28.053361]);
    assert.deepEqual(t.meta.routeAudit.finishCoordinatesLonLat,[-16.646917,28.052222]);
    assert.equal(t.meta.routeAudit.officialDistanceM,1790);
    assert.equal(t.meta.routeAudit.orderedRoadbookAnchors.length,7);
    const overlay=JSON.parse(readFileSync(dir+id+'/environment.json','utf8')).environment;
    assert.equal(overlay.length,1);
    assert.equal(overlay[0].z,37);
    assert.ok(existsSync('public/assets/'+overlay[0].path));
  } else assert.match(t.meta.roadbookUrl,/roadbook_26_0[12]\.pdf/);
  assert.match(t.meta.routeKmzUrl,/rallyevilladeadeje_2026\.kmz$/);
  assert.equal(t.meta.routeAudit.timingFromOfficialMarkers,true);
  assert.ok(isSoloRallyTrack(id));
  assert.equal(rallySelectorGroupId({id}),'adeje');
  assert.equal(photoRallyTimedDistanceMeters({...t,id}),distances[i]);
  assert.deepEqual(getRallyDrivingProfile(id,t),standard);
  assert.ok(center.length>(id===shorter?1400:3000)&&center.every((p,i)=>has(p.x,p.y)&&has(...left[i])&&has(...right[i])));
  for(let i=1;i<center.length;i++)cum.push(cum.at(-1)+Math.hypot(center[i].x-center[i-1].x,center[i].y-center[i-1].y));
  const gates=[t.startLine,...t.checkpoints,t.finishLine].map(g=>isoraGateDistance(center,cum,g));
  assert.ok(gates.every((m,i)=>Number.isFinite(m)&&(!i||m>gates[i-1]+400)));
  assert.ok(gates[0]>100&&cum.at(-1)-gates.at(-1)>100);
  const effectiveM=pxToMeters(gates.at(-1)-gates[0]);
  // IGR stitches and ribbon sampling can shorten the 2D planar route slightly.
  // Keep the published distance and checked gates; don't stretch the backdrop.
  if(id===shorter){
    // TC6 bulletin gives an official competition length. On the compact
    // technical section, the surveyed routed line and the ribbon each
    // shorten corners slightly. Never rescale the calibrated photo for this.
    assert.ok(t.meta.routeAudit.sourcePlanarLengthM>1750&&t.meta.routeAudit.sourcePlanarLengthM<1775);
    assert.ok(Math.abs(effectiveM-t.meta.routeAudit.modeledPlanarLengthM)<4,id+' modeled planar distance '+effectiveM);
  } else assert.ok(Math.abs(effectiveM-distances[i])<Math.max(14,distances[i]*.004),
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
console.log('PASS Adeje: six verified timed courses, including the amended TC6, and two shared atlases, distinct timing gates.');
