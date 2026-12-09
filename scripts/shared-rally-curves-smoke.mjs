import assert from 'node:assert/strict';
import fs from 'node:fs';
import {METERS_PER_PX as m} from '../src/game/cars/speedUnits.js';
import {buildTrackRibbon} from '../src/game/tracks/TrackBuilder.js';
import {isoraGateDistance,photoRallyAssetTrackId} from '../src/game/tracks/rallyDrivingProfile.js';
const lib=new URL('../src/game/tracks/library/',import.meta.url);
const read=(id,name)=>JSON.parse(fs.readFileSync(new URL(id+'/'+name,lib),'utf8'));
const tac='rally-laguna-tacoronte-rosario',esp='rally-isla-la-esperanza-casas-altas';
assert.equal(photoRallyAssetTrackId(esp),tac);
for(const [id,event,length,modeledMeters] of [[tac,'TC5/8',8.4,8348.4],[esp,'TC7/9',8.34,8290.8]]){
 const t=read(id,'track.json'),x=read(id,'arcade-width.json');
 assert.equal(t.closed,false);assert.equal(t.meta.eventStage,event);assert.equal(t.meta.referenceDistanceKm,length);
 assert.equal(t.meta.curveBlend.revision,'shared-tacoronte-esperanza-curves-v1');
 const g=buildTrackRibbon({...t,arcadeWidth:x});assert.ok(g.originalEdges);
 const d=[0];
 for(let i=1;i<g.center.length;i++){const a=g.center[i-1],b=g.center[i];d.push(d[i-1]+Math.hypot(a.x-b.x,a.y-b.y)*m);}
 const stations=[t.startLine,...t.checkpoints,t.finishLine].map(gt=>isoraGateDistance(g.center,d,gt));
 assert.ok(stations.every((x,i)=>i===0||x>stations[i-1]));
 const measured=stations.at(-1)-stations[0];
 assert.ok(Math.abs(measured-modeledMeters)<3&&Math.abs(measured-length*1000)<length*8,id+' curved drive distance '+measured);
 let j=0, ss=[];
 for(let k=stations[0];k<=stations.at(-1);k+=2){
  while(j+1<d.length-1&&d[j+1]<k)j++;
  const b=g.center[j+1],a=g.center[j],r=(k-d[j])/(d[j+1]-d[j]);
  ss.push({x:a.x+(b.x-a.x)*r,y:a.y+(b.y-a.y)*r});
 }
 const h=ss.slice(1).map((b,i)=>Math.atan2(b.y-ss[i].y,b.x-ss[i].x));
 const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));const a=h.slice(1).map((b,i)=>wrap(b-h[i])*180/Math.PI);const jumps=a.slice(1).map((b,i)=>Math.abs(b-a[i]));
 assert.ok(jumps.filter(x=>x>13).length*1000/measured<4);
 assert.ok(h.slice(5).filter((b,i)=>Math.abs(wrap(b-h[i]))*180/Math.PI>25).length>35,'tight bends remain on a 10 m window');
 console.log(id,event,measured.toFixed(1),jumps.filter(x=>x>13).length);
}
