import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {simulateLocalRallyGrid,timedRallyAiLine} from '../src/game/rally/localRallyAi.js';
import {procedureOrder,RALLY_SLOT_MS} from '../src/game/rally/recalviProcedure.mjs';
import {rallyTrafficPhase,rallyTrafficPose} from '../src/game/rally/rallyTrafficTimeline.js';
import {CAR_SPECS} from '../src/game/cars/carSpecs.js';
import {AI_ELO_PILOTS} from '../src/game/ai/craftraceAiEloLeague.js';
import {RALLY_EDITIONS} from '../src/game/rally/rallyEditions.mjs';

for(const {trackId,distanceM} of RALLY_EDITIONS.flatMap(edition=>edition.stages)){
 const track=JSON.parse(readFileSync(new URL('../src/game/tracks/library/'+trackId+'/track.json',import.meta.url)));
 const options={trackId,trackMeta:track,distanceM,
   points:timedRallyAiLine({track:{meta:track}}),stockParams:CAR_SPECS.helix_spark,seed:'rally-traffic-test'};
 for(const paceVersion of trackId==='rally-isora-aripe-chio'?[1,5]:[5]){
  const motion=new Map();
  const result=simulateLocalRallyGrid({...options,paceVersion,onPilotMotion:(id,m)=>motion.set(id,m)});
  assert.deepEqual(result,simulateLocalRallyGrid({...options,paceVersion}),'motion must not change classified times');
  const order=procedureOrder(AI_ELO_PILOTS,1350),human=order.findIndex(r=>r.id==='human');
  assert.equal(order[human+1].startsAt-order[human].startsAt,RALLY_SLOT_MS);
  for(const [id,m] of motion){
   assert.equal(m.finish,result[id]);assert.equal(m.clock.at(-1),result[id]);
   assert.equal(m.path.x.length,m.clock.length);
   for(let i=1;i<m.clock.length;i++)assert.ok(m.clock[i]>m.clock[i-1]);
   const p={};assert.equal(rallyTrafficPose(m,-1,0,38,120,p),false);
   assert.equal(rallyTrafficPose(m,0,0,38,120,p),true);
   assert.ok(Math.hypot(p.x-options.points[0].x,p.y-options.points[0].y)<.05);
   assert.equal(rallyTrafficPose(m,m.finish,0,38,120,p),false);
  }
  if(trackId==='rally-isora-aripe-chio'){
   const ahead=motion.get(order[human-1].id),behind=motion.get(order[human+1].id);
   assert.equal(rallyTrafficPose(ahead,RALLY_SLOT_MS,1,38,120,{}),true);
   assert.equal(rallyTrafficPose(behind,-1,0,38,120,{}),false);
   assert.equal(rallyTrafficPose(behind,0,0,38,120,{}),true);
  }
 }
}
assert.equal(rallyTrafficPhase({phase:'countdown',countdown:{getRemaining:()=>5000}},null,50),-5000);
assert.equal(rallyTrafficPhase(null,{started:true,lapStart:4000},65000),61000);
assert.equal(rallyTrafficPhase(null,{started:true,lapStart:9000},70000),61000,'paused time excluded by adjusted start');
assert.equal(rallyTrafficPhase({phase:'stop',stageRecord:{timedMs:78000,elapsedMs:80000},neutralClock:{getElapsed:()=>5000}},null,52),83000);
console.log('PASS rally traffic on all 27 official stages: clocks aligned to official results, a car ahead and a following car from +60s, timers respect countdown and pause.');
