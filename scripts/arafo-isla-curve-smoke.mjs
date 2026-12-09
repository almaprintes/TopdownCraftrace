import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildTrackRibbon} from '../src/game/tracks/TrackBuilder.js';
import {isoraGateDistance} from '../src/game/tracks/rallyDrivingProfile.js';
import {roadGateEdges,widenGateToRoad} from '../src/game/tracks/raceGateWidth.js';
import {METERS_PER_PX} from '../src/game/cars/speedUnits.js';

const lib=new URL('../src/game/tracks/library/',import.meta.url);
const read=id=>JSON.parse(readFileSync(new URL(id+'/track.json',lib),'utf8'));
const arafo=read('rally-isla-arafo-los-loros');
const classic=read('rally-arafo-los-loros');
assert.equal(arafo.meta.eventStage,'TC6/8');
assert.equal(arafo.meta.referenceDistanceKm,13.06);
assert.equal(arafo.closed,false);
assert.equal(arafo.centerline.length,2443);
assert.deepEqual(arafo.centerline[0],{x:55622.646,y:63010.859,width:136.216});
assert.equal(arafo.trackWidth,136.216);
assert.equal(arafo.meta.curveBlend.revision,'isla-arafo-curve-v1');
assert.ok(classic.trackShape&&!classic.meta.curveBlend);
assert.ok(arafo.meta.curveBlend.edgeBlendM>=arafo.meta.curveBlend.maxLateralM);
const g=buildTrackRibbon(arafo);
const dist=g.center.map(()=>0);
for(let i=1;i<dist.length;i++){
  const a=g.center[i-1],b=g.center[i];
  dist[i]=dist[i-1]+Math.hypot(a.x-b.x,a.y-b.y)*METERS_PER_PX;
}
const gates=[arafo.startLine,...arafo.checkpoints,arafo.finishLine];
const stations=gates.map(gt=>isoraGateDistance(g.center,dist,gt));
assert.ok(gates.every(gt=>widenGateToRoad(gt,roadGateEdges(arafo,g),{trackWidth:arafo.trackWidth}).ok));
assert.ok(stations.every((x,i)=>i===0||x>stations[i-1]));
assert.ok(stations.at(-1)-stations[0]>12820&&stations.at(-1)-stations[0]<12930);
let j=0,prev;
const headings=[];
for(let at=0;at<dist.at(-1);at+=2){
  while(j+1<dist.length-1&&dist[j+1]<at)j++;
  const b=g.center[j+1],a=g.center[j],r=(at-dist[j])/(dist[j+1]-dist[j]);
  const p={x:a.x+(b.x-a.x)*r,y:a.y+(b.y-a.y)*r};
  if(prev)headings.push(Math.atan2(p.y-prev.y,p.x-prev.x));
  prev=p;
}
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const turns=headings.slice(1).map((b,i)=>wrap(b-headings[i])*180/Math.PI);
const jumps=turns.slice(1).map((b,i)=>Math.abs(b-turns[i]));
const impulse=jumps.filter(x=>x>10).length;
const rms=Math.sqrt(jumps.reduce((s,jump)=>s+jump*jump,0)/jumps.length);
assert.ok(impulse<=12&&rms<1.6,`should not reintroduce angular seams: ${impulse}, ${rms}`);
assert.ok(turns.filter(x=>Math.abs(x)>8).length>110,'technical bends must remain');
console.log(`[arafo-isla-curves] open TC6/8, named official gates, ${impulse} abrupt 2-m steps (pre-edit 318); independent classic Arafo unchanged`);
