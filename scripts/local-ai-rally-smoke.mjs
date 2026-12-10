import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {AI_ELO_PILOTS} from '../src/game/ai/craftraceAiEloLeague.js';
import {buildAiPilotCareers,saveAiCareerRace,readAiCareer,aiCareerKey} from '../src/game/ai/aiPilotCareer.js';
import {RALLY_EDITIONS,createRallyCompetition,getRallyCompetitionEdition} from '../src/game/rally/rallyCompetition.mjs';
import {timedRallyAiLine,simulateLocalRallyGrid,localRallyFinishers,rallyAiTimesValid} from '../src/game/rally/localRallyAi.js';
const eloSnapshot=Object.fromEntries(AI_ELO_PILOTS.map(p=>[p.id,p.elo]));
const stockParams={maxFwd:550,accel:520,brakeForce:740,linearDrag:.004};
const options={eloSnapshot},first=RALLY_EDITIONS[0],soloTrackId=first.stages[1].trackId;
const simulate=(s,seed='fixture')=>{
  const track=JSON.parse(readFileSync(new URL('../src/game/tracks/library/'+s.trackId+'/track.json',import.meta.url)));
  return simulateLocalRallyGrid({points:timedRallyAiLine({track:{meta:track},centerlinePoints:track.centerline}),
    distanceM:s.distanceM,stockParams,seed,trackId:s.trackId,eloSnapshot});
};
for(const e of RALLY_EDITIONS)for(const s of e.stages){
  const grid=simulate(s);
  assert.ok(rallyAiTimesValid(grid),s.trackId);
  assert.deepEqual(simulate(s),grid);
  assert.notDeepEqual(simulate(s,'other'),grid);
  const meanSpeed= s.distanceM/ (Object.values(grid).reduce((a,b)=>a+b)/16000)*3.6;
  assert.ok(meanSpeed>=40&&meanSpeed<=105,s.trackId+': '+meanSpeed);
}
let n=0;
const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
const env={storage,ownerId:'account_A',randomId:()=>`run-${++n}`,now:()=>1700000000100};
const rated=createRallyCompetition({...env,rated:true}),practice=createRallyCompetition(env);
const solo=createRallyCompetition({...env,rated:true,soloTrackId}),other=createRallyCompetition({...env,rated:true,ownerId:'account_B'});
assert.equal(getRallyCompetitionEdition(first.id,soloTrackId).stages.length,1);
assert.equal(getRallyCompetitionEdition('laguna',soloTrackId),null);
const r=rated.begin(first.id,'helix_spark',options);
const s=solo.begin(first.id,'helix_spark',options);
assert.notEqual(s.id,r.id);
assert.equal(practice.getActive(first.id),null);
assert.equal(other.getActive(first.id),null);
const toResult=(context,st)=>({valid:true,trackId:context.trackId,carId:context.carId,elapsedMs:300000,splitsMs:[100000,220000],rivals:simulate(st)});
const stageCtx=solo.launch(first.id),stageFinish=toResult(stageCtx,first.stages[1]);
assert.throws(()=>solo.accept(stageCtx,{...stageFinish,rivals:{}}),/clasificar/);
const stage=solo.accept(stageCtx,stageFinish);
assert.equal(stage.completed,true);
assert.equal(localRallyFinishers(stage).length,17);
const scope=aiCareerKey('A');
assert.equal(saveAiCareerRace(scope,{id:stage.id,at:stage.completedAt,track:'Stage',finishers:localRallyFinishers(stage)},storage),true);
assert.equal(saveAiCareerRace(scope,{id:stage.id,at:stage.completedAt,track:'Stage',finishers:localRallyFinishers(stage)},storage),false);
let rally;
for(const st of first.stages){
  const resumed=createRallyCompetition({...env,rated:true});
  const ctx=resumed.launch(first.id);
  assert.equal(ctx.trackId,st.trackId);
  assert.equal(ctx.soloTrackId,null);
  rally=resumed.accept(ctx,toResult(ctx,st));
  if(!rally.completed)assert.equal(readAiCareer(scope,storage).length,1);
}
assert.equal(rally.totalMs,900000);
assert.equal(localRallyFinishers(rally).find(r=>r.id==='falcon').elapsedMs,rally.stages.reduce((a,b)=>a+b.rivals.falcon,0));
assert.equal(saveAiCareerRace(scope,{id:rally.id,at:rally.completedAt,track:'Full',finishers:localRallyFinishers(rally)},storage),true);
assert.equal(buildAiPilotCareers(readAiCareer(scope,storage))[0].results.length,2);
assert.equal(readAiCareer(aiCareerKey('B'),storage).length,0);
console.log('PASS rated AI rallies: all 27 courses, deterministic stock simulation, isolated solo/full and profiles, resumable cumulative times and one Elo update.');
