import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {createServer} from 'vite';
import {VOLCANO_TRI_OVAL as spec,VOLCANO_TRI_OVAL_ID as id,volcanoTriOvalLine} from '../src/game/tracks/volcanoTriOvalScenery.js';
import {buildTrackRibbon} from '../src/game/tracks/TrackBuilder.js';
import {gateRoadCrossings,roadGateEdges} from '../src/game/tracks/raceGateWidth.js';
import {pxToMeters} from '../src/game/cars/speedUnits.js';
import {makeLive4StartingGrid} from '../src/game/online/craftraceLiveV2GridGeometry.js';

const server=await createServer({appType:'custom',server:{middlewareMode:true},optimizeDeps:{noDiscovery:true,include:[]}});
try{
 const {createTrack}=await server.ssrLoadModule('/src/game/tracks/trackRegistry.js');
 const {createTrackEnvironment}=await server.ssrLoadModule('/src/game/tracks/environmentRegistry.js');
 const t=createTrack(id),g=buildTrackRibbon(t),edges=roadGateEdges(t,g);
 assert.equal(t.closed,true);
 assert.equal(t.checkpoints.length,2);
 assert.ok(t.start.x>t.finishAnchor.x && Math.abs(Math.abs(t.start.r)-Math.PI)<.001);
 const length=g.center.reduce((l,p,i)=>l+Math.hypot(p.x-g.center.at(i-1).x,p.y-g.center.at(i-1).y),0);
 assert.ok(pxToMeters(length)>840&&pxToMeters(length)<860);
 for(const gate of [t.finishLine,...t.checkpoints]){
  const hit=gateRoadCrossings(gate,edges);
  assert.ok(hit && hit.positive.t-hit.negative.t>398);
  assert.ok(Math.hypot(gate.b.x-gate.a.x,gate.b.y-gate.a.y)>spec.width);
 }
 const grid=makeLive4StartingGrid({start:t.start,trackWidth:t.trackWidth,carScale:1,capacity:4,centerline:t.raceCenterline,finishLine:t.finishLine});
 assert.equal(grid.positions.length,4);
 assert.ok(grid.positions.every(p=>p.x>t.finishAnchor.x&&Math.abs(p.y-t.finishAnchor.y)<t.trackWidth/2));
 const [wall]=createTrackEnvironment(id).linearBarriers;
 const outer=volcanoTriOvalLine(spec.width/2+spec.wallGap);
 assert.deepEqual(wall.points.at(-1),wall.points[0]);
 assert.equal(wall.points.length,outer.length+1);
 outer.forEach((v,i)=>assert.ok(Math.hypot(v.x-wall.points[i].x,v.y-wall.points[i].y)<.001));
 assert.ok(existsSync('public/assets/tracks/selector/'+id+'.webp'));
 console.log(`Volcano Tri-Oval: ${pxToMeters(length).toFixed(1)} m × ${pxToMeters(t.trackWidth).toFixed(1)} m, gates, wall and four-driver grid OK.`);
}finally{await server.close();}
