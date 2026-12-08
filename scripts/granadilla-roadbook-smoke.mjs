import {readFileSync,statSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {buildTrackRibbon} from '../src/game/tracks/TrackBuilder.js';
import {GRANADILLA_STAGE_IDS,GRANADILLA_CISNERA_TRACK_ID,ISORA_RALLY_TRACK_ID,
 isSoloRallyTrack,getRallyDrivingProfile,photoRallyTimedDistanceMeters,isoraGateDistance,sharedRallyWorldScale} from '../src/game/tracks/rallyDrivingProfile.js';
import {useArafoBrakePilot} from '../src/game/tracks/arafoBrakeAndFx.js';
import {arafoRaceCameraZoom} from '../src/game/tracks/raceCameraZoom.js';
import {selectorPhotoPath} from '../src/game/tracks/trackSelectorPhotos.js';
import {METERS_PER_PX} from '../src/game/cars/speedUnits.js';
import {createVirtualStageChicane} from '../src/game/tracks/virtualStageChicane.js';
import {buildRallyPacenotes,upcomingRallyPacenote} from '../src/game/tracks/rallyPacenotes.js';
const expected=[6510,18960,10190];
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const aripe=getRallyDrivingProfile(ISORA_RALLY_TRACK_ID,read('src/game/tracks/library/'+ISORA_RALLY_TRACK_ID+'/track.json'));
for(const [i,id] of GRANADILLA_STAGE_IDS.entries()){
  const dir='src/game/tracks/library/'+id+'/';
  const track=read(dir+'track.json'),photos=read(dir+'photos.json');
  assert.equal(track.meta.trackId,id);
  assert.equal(track.closed,false);
  assert.equal(track.raceType,'stage');
  assert.equal(track.checkpointMode,'authored');
  assert.equal(track.checkpoints.length,2);
  assert.equal(track.carScale,1);
  assert.ok(isSoloRallyTrack(id));
  assert.equal(photoRallyTimedDistanceMeters({...track,id}),expected[i]);
  assert.deepEqual(getRallyDrivingProfile(id,track),aripe);
  assert.equal(sharedRallyWorldScale(id,true),1);
  assert.equal(useArafoBrakePilot(id,false),true);
  assert.equal(useArafoBrakePilot(id,true),false);
  assert.equal(arafoRaceCameraZoom(id,track,0,true),.82);
  assert.ok(statSync('public/'+selectorPhotoPath(id)).size<350000);
  assert.ok(photos.size>3500&&photos.size<3700);
  assert.ok(photos.tiles.length>=30&&photos.tiles.length<=240);
  const keys=new Set(photos.tiles.map(([x,y])=>x+','+y));
  assert.equal(keys.size,photos.tiles.length);
  assert.ok(photos.tiles.every(([x,y,f])=>Number.isInteger(x)&&Number.isInteger(y)&&/^[a-z0-9_-]+\.webp$/i.test(f) &&
    statSync('public/assets/tracks/'+id+'/'+f).size>500));
  const size=photos.size,off=track.meta.photoWorldOffset;
  const tileCoverage=(x,y)=>keys.has(Math.floor((x-off)/size)+','+Math.floor((y-off)/size));
  const {center,left,right}=buildTrackRibbon(track);
  assert.ok(tileCoverage(track.start.x,track.start.y));
  assert.ok(center.length>500);
  assert.ok(center.every((p,i)=>
    tileCoverage(p.x,p.y)&&tileCoverage(...left[i])&&tileCoverage(...right[i])));
  const cumulative=[0];
  for(let i=1;i<center.length;i++)cumulative.push(cumulative[i-1]+Math.hypot(center[i].x-center[i-1].x,center[i].y-center[i-1].y));
  const gates=[track.startLine,...track.checkpoints,track.finishLine].map(g=>isoraGateDistance(center,cumulative,g));
  assert.ok(gates.every((at,i)=>Number.isFinite(at)&&(!i||at>gates[i-1]+250)));
  const length=(gates.at(-1)-gates[0])*METERS_PER_PX;
  assert.ok(Math.abs(length-expected[i])<Math.max(20,expected[i]*.004),id+' timed route length '+length);
  assert.ok(gates[0]>=70&&cumulative.at(-1)-gates.at(-1)>=30);
  const {a,b,normal}=track.startLine;
  assert.ok((track.start.x-(a.x+b.x)*.5)*normal.x+(track.start.y-(a.y+b.y)*.5)*normal.y< -20);
  if(id===GRANADILLA_CISNERA_TRACK_ID){
    const vc=createVirtualStageChicane(track.meta.virtualChicane,center,{cum:cumulative,stageFrom:gates[0]});
    assert.equal(vc,null,'La Cisnera has no mandatory braking zone or hidden time penalty');
    const authored=track.centerline,dist=[0];
    for(let i=1;i<authored.length;i++){
      dist.push(dist.at(-1)+Math.hypot(authored[i].x-authored[i-1].x,authored[i].y-authored[i-1].y));
    }
    const notes=buildRallyPacenotes(authored,{cum:dist,stageFrom:isoraGateDistance(authored,dist,track.startLine),
      stageTo:isoraGateDistance(authored,dist,track.finishLine)});
    const cue=upcomingRallyPacenote(notes,3970,75);
    assert.equal(cue?.note.direction,'right','Keep the normal right-turn arrow on the approach');
    assert.equal(cue?.note.enter,4030);
    assert.equal(cue?.meters,60);
  }
  console.log(`PASS Granadilla ${id}: ${length.toFixed(1)}m, authored timed gates, same driving tune and ${photos.tiles.length} ortho tiles.`);
}
await import('./granadilla-virtual-chicane-smoke.mjs');

await import("./atogo-painted-scenery-smoke.mjs");
await import("./atogo-pacenotes-smoke.mjs");
await import("./rally-illustration-rollout-smoke.mjs");
await import("./laguna-roadbook-smoke.mjs");
await import("./track-selector-rally-groups-smoke.mjs");
await import("./adeje-roadbook-smoke.mjs");
