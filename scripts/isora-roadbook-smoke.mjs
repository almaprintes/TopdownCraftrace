import {readFileSync,statSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {buildTrackRibbon} from '../src/game/tracks/TrackBuilder.js';
import {ISORA_STAGE_IDS,ISORA_RALLY_TRACK_ID,ISORA_CUEVA_TRACK_ID,ISORA_ALCALA_TRACK_ID,
 isSoloRallyTrack,getRallyDrivingProfile,photoRallyTimedDistanceMeters,isoraGateDistance,sharedRallyWorldScale} from '../src/game/tracks/rallyDrivingProfile.js';
import {useArafoBrakePilot} from '../src/game/tracks/arafoBrakeAndFx.js';
import {arafoRaceCameraZoom} from '../src/game/tracks/raceCameraZoom.js';
import {selectorPhotoPath} from '../src/game/tracks/trackSelectorPhotos.js';
import {METERS_PER_PX} from '../src/game/cars/speedUnits.js';

const distances={[ISORA_CUEVA_TRACK_ID]:6630,[ISORA_RALLY_TRACK_ID]:6050,[ISORA_ALCALA_TRACK_ID]:13600};
const paths=new Set();
let baseline=null;
for(const id of ISORA_STAGE_IDS){
  const dir='src/game/tracks/library/'+id+'/';
  const track=JSON.parse(readFileSync(dir+'track.json'));
  const photos=JSON.parse(readFileSync(dir+'photos.json'));
  assert.equal(track.meta.trackId,id);
  assert.equal(track.closed,false);
  assert.equal(track.raceType,'stage');
  assert.equal(track.checkpointMode,'authored');
  assert.equal(track.checkpoints.length,2);
  assert.equal(track.carScale,1);
  assert.ok(isSoloRallyTrack(id));
  assert.equal(photoRallyTimedDistanceMeters({...track,id}),distances[id]);
  const profile=getRallyDrivingProfile(id,track);
  assert.ok(profile&&profile.forwardSpeed>1);
  if(!baseline)baseline=profile;
  assert.deepEqual(profile,baseline,'One handling profile, independent of stage');
  assert.equal(sharedRallyWorldScale(id,true),1);
  assert.equal(useArafoBrakePilot(id,false),true);
  assert.equal(useArafoBrakePilot(id,true),false);
  assert.equal(arafoRaceCameraZoom(id,track,0,true),.82);
  const selector=selectorPhotoPath(id);
  assert.ok(statSync('public/'+selector).size<350000);
  assert.ok(!paths.has(selector));paths.add(selector);
  assert.equal(photos.size,3600);
  assert.ok(photos.tiles.length>=30&&photos.tiles.length<=190);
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
  assert.ok(Math.abs(length-distances[id])<18,id+' timed route length '+length);
  assert.ok(gates[0]>=70&&cumulative.at(-1)-gates.at(-1)>=30);
  const {a,b,normal}=track.startLine;
  assert.ok((track.start.x-(a.x+b.x)*.5)*normal.x+(track.start.y-(a.y+b.y)*.5)*normal.y< -20);
  console.log(`PASS Isora ${id}: ${length.toFixed(1)}m, route complete with start, CP1, CP2, finish and ${photos.tiles.length} ortho tiles.`);
}
assert.ok(!isSoloRallyTrack('karting-tenerife'));
const alcalaRoot='src/game/tracks/library/'+ISORA_ALCALA_TRACK_ID+'/';
const alcala=JSON.parse(readFileSync(alcalaRoot+'track.json'));
const props=JSON.parse(readFileSync(alcalaRoot+ISORA_ALCALA_TRACK_ID+'.environment.json')).collisionZones;
const {compileCollisionZone,resolveCollisionZone}=await import('../src/game/environment/FreehandCollisionZones.js');
const {isoraAuthorLaneMarkings,makeIsoraAsphaltSections}=await import('../src/game/tracks/isoraAsphalt.js');
const barriers=props.filter(p=>p.appearance==='rally-chicane');
assert.deepEqual(barriers.map(b=>b.side),['left','right','left']);
assert.ok(alcala.meta.temporaryChicane.status==='modeled-approximate');
for(let i=0;i<barriers.length;i++){
  const barrier=barriers[i], hit=compileCollisionZone(barrier);
  assert.ok(hit&&barrier.openGapM>2.65);
  if(i)assert.ok(Math.abs(barrier.projectedStationM-barriers[i-1].projectedStationM-11)<.01);
  const [a,b,c,d]=barrier.points, outer={x:(a.x+d.x)*.5,y:(a.y+d.y)*.5},inner={x:(b.x+c.x)*.5,y:(b.y+c.y)*.5};
  assert.ok(resolveCollisionZone(hit,{x:(inner.x+outer.x)*.5,y:(inner.y+outer.y)*.5},10));
  const move=barrier.openGapM/2/METERS_PER_PX/Math.hypot(inner.x-outer.x,inner.y-outer.y);
  assert.equal(resolveCollisionZone(hit,{x:inner.x+(inner.x-outer.x)*move,y:inner.y+(inner.y-outer.y)*move},10),null);
}
const alcalaGeom=buildTrackRibbon(alcala),sections=makeIsoraAsphaltSections(alcalaGeom);
const marks=isoraAuthorLaneMarkings(sections,alcalaGeom,alcala);
assert.ok(marks.some(Boolean));
assert.ok(sections[marks.findIndex(Boolean)].d*METERS_PER_PX>=9780);
assert.ok(sections[marks.findIndex(Boolean)].d*METERS_PER_PX<9830);
console.log('PASS Alcalá: 3 visible solid chicane barriers, alternating 11 m spacing and clear passages; marked TF-463 after junction only.');
