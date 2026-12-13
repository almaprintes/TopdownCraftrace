import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {createStory,STORY_EVENTS,storyRound} from '../src/game/story/storyState.js';
import {RECALVI_PROCEDURE_TRACK,postedAt,procedureOrder} from '../src/game/rally/recalviProcedure.mjs';
import {storyRallyControls,storyRallyRemaining} from '../src/game/rally/storyRallyControls.js';
import {simulateLocalRallyGrid,timedRallyAiLine} from '../src/game/rally/localRallyAi.js';
import {storyRivalJudgment} from '../src/game/story/storyState.js';
import {simulateStoryRallyProcedure} from '../src/game/rally/storyRallyProcedure.js';
import {prepareRallyCurveTrack} from '../src/game/tracks/rallyCurveContinuity.js';
import {isoraGateDistance} from '../src/game/tracks/rallyDrivingProfile.js';
import {CAR_SPECS} from '../src/game/cars/carSpecs.js';

const state=createStory('Prueba',{},'campaign-rally-smoke');
let count=0;
for(const [i,entry] of STORY_EVENTS.entries()){
 if(entry.kind!=='rally')continue;
 const round=storyRound({...state,eventNumber:i});
 const track=prepareRallyCurveTrack(JSON.parse(read(new URL('../src/game/tracks/library/'+round.key+'/track.json',import.meta.url))));
 const points=track.centerline,cum=[0];
 for(let k=1;k<points.length;k++)cum.push(cum.at(-1)+Math.hypot(points[k].x-points[k-1].x,points[k].y-points[k-1].y));
 const from=isoraGateDistance(points,cum,track.startLine),to=isoraGateDistance(points,cum,track.finishLine);
 const splitFractions=track.checkpoints.map(g=>(isoraGateDistance(points,cum,g)-from)/(to-from));
 assert(0<splitFractions[0]&&splitFractions[0]<splitFractions[1]&&splitFractions[1]<1,round.key);
 if(round.key!==RECALVI_PROCEDURE_TRACK){
  const before=JSON.stringify(track);
  const c=storyRallyControls(track,round.distanceM);
  assert(c?.approachMeters>10&&c.stopMeters>15,round.key);
  assert(c.from>c.approachPath[0].d&&to<c.stopAt&&c.stopAt<cum.at(-1),round.key);
  assert.equal(storyRallyRemaining(c.approachPath,c.control.x,c.control.y,c.from,c.metresPerPx),c.approachMeters,round.key);
  assert.equal(storyRallyRemaining(c.stopPath,c.stop.x,c.stop.y,c.stopAt,c.metresPerPx),0,round.key);
  assert.equal(JSON.stringify(track),before,'All timed geometry and spawn metadata unchanged by neutral-control computation');
 }
 const times={};
 const scene={_storyRaceContext:{round,state},track:{meta:track},carParams:CAR_SPECS.helix_spark,centerlinePoints:points,_ttCl:{cum,stageFrom:from,stageTo:to}};
 const rivals=simulateStoryRallyProcedure(scene,{splitFractions,onPilotSplits:(id,splits)=>{times[id]=splits;}});
 assert.equal(Object.keys(rivals).length,16);
 const baselineDice={},campaignDice={};
 const before=simulateLocalRallyGrid({points:timedRallyAiLine(scene),distanceM:round.distanceM,
  trackMeta:track,stockParams:scene.carParams,seed:round.token,trackId:round.key,pilots:state.grid,
  storyJudgment:Object.fromEntries(state.grid.map(p=>[p.id,storyRivalJudgment(p)])),
  onPilotMotion:(id,motion)=>{baselineDice[id]=motion.face;}});
 const fromTraffic=simulateStoryRallyProcedure(scene,{onPilotMotion:(id,motion)=>{
  campaignDice[id]=motion.face;
  assert.equal(motion.clock.at(-1),rivals[id]);
 }});
 assert.deepEqual(campaignDice,baselineDice);
 assert.deepEqual(fromTraffic,rivals);
 assert(state.grid.filter(p=>rivals[p.id]<before[p.id]).length>=8,round.key);
 for(const p of state.grid){
  if(p.elo<=1050)assert.equal(rivals[p.id],before[p.id],p.id);
  else assert(rivals[p.id]<=before[p.id]&&rivals[p.id]>=before[p.id]*.90,p.id);
 }

 for(const [id,ms] of Object.entries(rivals)){
  assert(times[id][0]>0&&times[id][0]<times[id][1]&&times[id][1]<times[id][2],id);
  assert.equal(ms,times[id][2],'Official result must match projected split publication');
 }
 const rows=procedureOrder(state.grid,state.human.elo).map(r=>({...r,times:times[r.id]}));
 assert.equal(rows.length,17);
 assert.equal(postedAt(rows,2,Infinity).length,16);
 assert.equal(postedAt(rows,2,0).length,0);
 count++;
}
assert.equal(count,4);
console.log('PASS Campaign rally: neutral controls on 3 authored routes, Recalvi setup, 16 standings synchronized to time-gated splits on all 4 stages.');
