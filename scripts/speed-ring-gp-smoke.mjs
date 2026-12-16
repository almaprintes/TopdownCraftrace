import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {createServer} from 'vite';
import {GP,SPEED_RING_GP_ID as id,speedRingGpOutline,gpOuterWall,gpClosure,gpKerbs} from '../src/game/tracks/speedRingGpScenery.js';
import {buildTrackRibbon} from '../src/game/tracks/TrackBuilder.js';
import {gateRoadCrossings,roadGateEdges} from '../src/game/tracks/raceGateWidth.js';
import {raceCameraZoomTarget} from '../src/game/tracks/raceCameraZoom.js';
import {pxToMeters} from '../src/game/cars/speedUnits.js';
import {makeLive4StartingGrid} from '../src/game/online/craftraceLiveV2GridGeometry.js';
import {buildSpeedRingGpInsideLine,GP_INSIDE_LEVELS,speedRingGpInsideLevel} from '../src/game/ai/speedRingGpInsideLine.js';
import {buildTrackRacingLineModel} from '../src/game/ai/trackRacingLinePlanner.js';
import {offlineRacecraftFitsGates} from '../src/game/ai/offlineRatedTrace.js';
import {raceLoadingSelection} from '../src/game/ui/raceLoadingSelection.js';
import {friendlyCourse} from '../src/game/online/friendlyRoomCourse.js';

const server=await createServer({appType:'custom',server:{middlewareMode:true},optimizeDeps:{noDiscovery:true,include:[]}});
try{
  const {createTrack}=await server.ssrLoadModule('/src/game/tracks/trackRegistry.js');
  const {createTrackEnvironment}=await server.ssrLoadModule('/src/game/tracks/environmentRegistry.js');
  const {duelTrackGroups}=await server.ssrLoadModule('/src/game/localDuel/duelCatalog.js');
  const {makeOfflineFourRace}=await server.ssrLoadModule('/src/game/ai/offlineFourRace.js');
  const {selectorPhotoPath}=await server.ssrLoadModule('/src/game/tracks/trackSelectorPhotos.js');
  const t=createTrack(id),g=buildTrackRibbon(t),edges=roadGateEdges(t,g);
  const original=buildTrackRibbon(createTrack('speed-ring'));
  const length=a=>pxToMeters(a.reduce((l,b,i)=>l+Math.hypot(b.x-a.at(i-1).x,b.y-a.at(i-1).y),0));
  const gpLength=length(g.center),ringLength=length(original.center);
  assert.equal(t.closed,true);
  assert.equal(t.checkpoints.length,2);
  assert.ok(t.start.x<t.finishAnchor.x && t.start.r===0);
  assert.ok(gpLength>760&&gpLength<880&&gpLength>ringLength+60);
  assert.ok(gpKerbs().length>12,'Technical inner section has several marked kerbs');
  const authored=speedRingGpOutline();
  assert.ok(authored.some(({x,y})=>y>1920&&y<2130&&x>2250&&x<3350));
  for (const g0 of [t.finishLine,...t.checkpoints]){
    const match=gateRoadCrossings(g0,edges);
    assert.ok(match);
    assert.ok(match.positive.t-match.negative.t>GP.w-5,'Every timing gate spans the whole course');
    assert.ok(Math.hypot(g0.b.x-g0.a.x,g0.b.y-g0.a.y)>GP.w);
  }
  const grid=makeLive4StartingGrid({start:t.start,trackWidth:t.trackWidth,carScale:1,capacity:4,centerline:t.raceCenterline,finishLine:t.finishLine});
  assert.equal(grid.positions.length,4);
  assert.ok(grid.positions.every(p=>p.x<t.finishAnchor.x&&Math.abs(p.y-t.finishAnchor.y)<t.trackWidth/2));
  const [wall,closed]=createTrackEnvironment(id).linearBarriers;
  assert.deepEqual(wall.points.at(-1),wall.points[0]);
  assert.equal(wall.points.length,gpOuterWall().length+1);
  assert.deepEqual(closed.points,gpClosure());
  const minClearance=Math.min(...g.center.map(p=>Math.hypot(p.x-3330,p.y-Math.max(660,Math.min(p.y,1110)))));
  assert.ok(minClearance>GP.w/2+45,'Run the infield, not the disabled back straight; barrier is off the real track');
  for(const key of [id,'volcano-tri-oval']){
    assert.ok(duelTrackGroups().circuits.includes(key));
    assert.equal(makeOfflineFourRace({trackKey:key,carId:'helix_spark',capacity:17,humanSeat:0}).trackKey,key);
    assert.equal(friendlyCourse(key,3,'forward')?.trackId,key);
    for(const entry of [{practiceSession:true},{gameMode:'offline-ai',offlineFourRace:{}},
      {gameMode:'online',liveV2RoomId:'room'}]){
      assert.equal(raceLoadingSelection({trackKey:'circuito-atlantico',_raceEntryData:{...entry,trackKey:key}})?.key,key);
    }
    assert.ok(existsSync('public/'+selectorPhotoPath(key)));
  }
  const baseline=buildTrackRacingLineModel(t,{apexCommitment:.22});
  const baseDistance=length(baseline.racingLine);
  const routes=Object.keys(GP_INSIDE_LEVELS).map(level=>buildSpeedRingGpInsideLine(baseline,level));
  const lead=routes[2],leadDistance=length(lead.racingLine);
  assert.deepEqual([950,1350,1750].map(speedRingGpInsideLevel),['steady','quick','lead']);
  for(const candidate of routes){
    assert.ok(candidate.valid);
    assert.ok(candidate.metrics.minBoundaryClearance>=43);
    assert.ok(offlineRacecraftFitsGates(candidate.racingLine,[t.finishLine,...t.checkpoints],t.carScale));
  }
  assert.ok(lead.metrics.maxAbsOffset>110);
  assert.ok(Math.max(...lead.offsets)>60&&Math.min(...lead.offsets)<-60,'Both directions of infield turn use the inside');
  assert.ok(baseDistance-leadDistance>25,'The faster line shortens the route, not the clock');
  assert.ok(routes.every((line,i)=>i===0||length(line.racingLine)<length(routes[i-1].racingLine)));
  console.log(`Speed Ring GP: leading rivals’ line is ${(baseDistance-leadDistance).toFixed(1)} m shorter, with physical gates and tyre clearance.`);
  assert.ok(raceCameraZoomTarget(id,1.5)>raceCameraZoomTarget('speed-ring',1.5));
  console.log(`Speed Ring GP: ${gpLength.toFixed(1)} m × ${pxToMeters(t.trackWidth).toFixed(1)} m, gates, infield, closed bypass, four-driver grid and modes OK.`);
}finally{await server.close();}
