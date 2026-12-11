import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeRallyStageProgress} from '../src/game/ui/rallyStageProgress.js';
import {ARAFO_RALLY_TRACK_ID,PHOTO_RALLY_STAGE_IDS,isoraGateDistance} from '../src/game/tracks/rallyDrivingProfile.js';

const gate=(x,y)=>({a:{x,y:y-3},b:{x,y:y+3}});
const cases=[...PHOTO_RALLY_STAGE_IDS,ARAFO_RALLY_TRACK_ID];
for(const id of cases){
  const route=JSON.parse(readFileSync(new URL('../src/game/tracks/library/'+id+'/track.json',import.meta.url)));
  const centerline=route.centerline.map(p=>({x:p.x??p[0],y:p.y??p[1]})),cum=[0];
  for(let i=1;i<centerline.length;i++)cum.push(cum.at(-1)+Math.hypot(centerline[i].x-centerline[i-1].x,centerline[i].y-centerline[i-1].y));
  const stageFrom=isoraGateDistance(centerline,cum,route.startLine);
  const stageTo=isoraGateDistance(centerline,cum,route.finishLine);
  const match=route.checkpoints??{};
  const checkpoints={cp1:match[0]??match.cp1,cp2:match[1]??match.cp2};
  const cp1=isoraGateDistance(centerline,cum,checkpoints.cp1),cp2=isoraGateDistance(centerline,cum,checkpoints.cp2);
  const progress=makeRallyStageProgress({centerline,metrics:{cum,stageFrom,stageTo},checkpoints,width:route.trackWidth});
  assert(progress,id+' authored timed route');
  assert.equal(progress({started:false,...centerline.at(0)}),0);
  let sample=0;
  for(let s=stageFrom;s<=stageTo;s+=26){
    while(cum[sample+1]<s)sample++;
    const a=centerline[sample],b=centerline[sample+1],t=(s-cum[sample])/(cum[sample+1]-cum[sample]);
    const p={x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};
    const phase=cp2&&s>=cp2?2:cp1&&s>=cp1?1:0;
    const value=progress({...p,started:true,phase});
    const expected=Math.min(99,Math.floor(100*(s-stageFrom)/(stageTo-stageFrom)));
    assert.ok(Math.abs(value-expected)<=1,`${id} progress got ${value} wanted ${expected}`);
  }
  assert.equal(progress({complete:true}),100);
}

const progress=makeRallyStageProgress({
  centerline:[[-50,0],[0,0],[1000,0],[1000,5],[0,5],[-50,5]],
  metrics:{cum:[0,50,1050,1055,2055,2105],stageFrom:50,stageTo:2055},
  checkpoints:{cp1:gate(500,0),cp2:gate(500,5)},width:16
});
assert.equal(progress({x:-10,y:0,started:false}),0);
assert.equal(progress({x:100,y:0,started:true}),4);
assert.ok(progress({x:101,y:5,started:true})<=5,'adjacent return leg cannot jump to 95%');
assert.ok(progress({x:995,y:5,started:true})<=5,'teleport cannot skip the route');
assert.equal(progress({x:500,y:0,started:true,phase:1}),24,'verified checkpoint can recover after a reset');
assert.equal(progress({complete:true}),100);
console.log('PASS rally stage HUD progress: 28 authored routes, gates, checkpoint recovery and no parallel-road shortcuts.');
