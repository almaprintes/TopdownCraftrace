import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {createServer} from 'vite';
import {RING as ring,SPEED_RING_ID as id,speedRingOutline} from '../src/game/tracks/speedRingScenery.js';
import {buildTrackRibbon} from '../src/game/tracks/TrackBuilder.js';
import {gateRoadCrossings,roadGateEdges} from '../src/game/tracks/raceGateWidth.js';
import {raceCameraZoomTarget} from '../src/game/tracks/raceCameraZoom.js';
import {pxToMeters} from '../src/game/cars/speedUnits.js';

const server=await createServer({appType:'custom',server:{middlewareMode:true},optimizeDeps:{noDiscovery:true,include:[]}});
try{
  const {createTrack}=await server.ssrLoadModule('/src/game/tracks/trackRegistry.js');
  const {createTrackEnvironment}=await server.ssrLoadModule('/src/game/tracks/environmentRegistry.js');
  const {duelTrackGroups}=await server.ssrLoadModule('/src/game/localDuel/duelCatalog.js');
  const {makeOfflineFourRace}=await server.ssrLoadModule('/src/game/ai/offlineFourRace.js');
  const {selectorPhotoPath}=await server.ssrLoadModule('/src/game/tracks/trackSelectorPhotos.js');
  const t=createTrack(id),g=buildTrackRibbon(t),edges=roadGateEdges(t,g);
  assert.equal(t.closed,true);
  assert.equal(t.startLine,null);
  assert.equal(t.checkpoints.length,2);
  assert.ok(t.start.x<t.finishAnchor.x && t.start.r===0);
  assert.ok(duelTrackGroups().circuits.includes(id));
  assert.ok(!duelTrackGroups().rallies.some(r=>r.tracks.includes(id)));
  assert.equal(makeOfflineFourRace({trackKey:id,carId:'stock',capacity:17,humanSeat:0}).trackKey,id);
  assert.ok(existsSync('public/'+selectorPhotoPath(id)));
  let length=0,greatestStep=0;
  for(let i=0;i<g.center.length;i++){
    const a=g.center[i],b=g.center[(i+1)%g.center.length],d=Math.hypot(a.x-b.x,a.y-b.y);
    length+=d; greatestStep=Math.max(d,greatestStep);
  }
  assert.ok(pxToMeters(length)>690&&pxToMeters(length)<710);
  assert.ok(greatestStep<45, 'No discontinuities in the running ribbon');
  for(const gate of [t.finishLine,...t.checkpoints]){
    const match=gateRoadCrossings(gate,edges);
    assert.ok(match);
    assert.ok(match.positive.t-match.negative.t>348,'Every lane crosses every timing gate');
    assert.ok(Math.hypot(gate.b.x-gate.a.x,gate.b.y-gate.a.y)>ring.w);
  }
  assert.equal(raceCameraZoomTarget(id,1.5),.96);
  assert.equal(raceCameraZoomTarget('santa-cruz',1.5),1.5);
  const [wall]=createTrackEnvironment(id).linearBarriers;
  const outer=speedRingOutline(ring.r+ring.w/2+61);
  assert.deepEqual(wall.points.at(-1),wall.points[0]);
  assert.equal(wall.points.length,outer.length+1);
  outer.forEach((v,i)=>assert.ok(Math.hypot(v.x-wall.points[i].x,v.y-wall.points[i].y)<.001));
  console.log(`Speed Ring: ${pxToMeters(length).toFixed(1)} m × ${pxToMeters(t.trackWidth).toFixed(1)} m, gates, barrier, local modes OK.`);
}finally{await server.close();}
