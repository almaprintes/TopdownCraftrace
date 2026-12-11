import './ai-route-learning-smoke.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CAR_SPECS,applyCarOverrides} from '../src/game/cars/carSpecs.js';
import {METERS_PER_PX} from '../src/game/cars/speedUnits.js';
import {isoraGateDistance} from '../src/game/tracks/rallyDrivingProfile.js';
import {createVirtualStageChicane} from '../src/game/tracks/virtualStageChicane.js';
import {prepareRallyCurveTrack} from '../src/game/tracks/rallyCurveContinuity.js';
import {AI_ELO_PILOTS} from '../src/game/ai/craftraceAiEloLeague.js';
import {buildAiPilotCareers,saveAiCareerRace,readAiCareer,aiCareerKey} from '../src/game/ai/aiPilotCareer.js';
import {RALLY_EDITIONS,createRallyCompetition,getRallyCompetitionEdition} from '../src/game/rally/rallyCompetition.mjs';
import {RALLY_AI_PACE_VERSION,timedRallyAiLine,timedRallyAiRunIn,simulateLocalRallyGrid,localRallyFinishers,rallyAiTimesValid} from '../src/game/rally/localRallyAi.js';
const eloSnapshot=Object.fromEntries(AI_ELO_PILOTS.map(p=>[p.id,p.elo]));
applyCarOverrides(JSON.parse(readFileSync(new URL('../public/assets/data/car_overrides.json',import.meta.url))));
const stockCar=id=>({...CAR_SPECS[id],maxFwd:CAR_SPECS[id].maxFwd*1.40});
const stockParams=stockCar('avenir_gripline');
const options={eloSnapshot},first=RALLY_EDITIONS[0],soloTrackId=first.stages[1].trackId;
function route(s){
  const track=prepareRallyCurveTrack(JSON.parse(readFileSync(new URL('../src/game/tracks/library/'+s.trackId+'/track.json',import.meta.url))));
  const scene={track:{meta:track},centerlinePoints:track.centerline};
  const cum=[0];
  const center=track.centerline;
  for(let i=1;i<center.length;i++)cum.push(cum[i-1]+Math.hypot(center[i].x-center[i-1].x,center[i].y-center[i-1].y));
  const chicane=createVirtualStageChicane(track.meta?.virtualChicane,center,
    {cum,stageFrom:isoraGateDistance(center,cum,track.startLine)});
  return {points:timedRallyAiLine(scene),runInM:timedRallyAiRunIn(scene),chicane,trackMeta:track,
    distanceM:s.distanceM,trackId:s.trackId};
}
const stages=RALLY_EDITIONS.flatMap(e=>e.stages);
const stageRoutes=new Map(stages.map(s=>[s.trackId,route(s)]));
const simulate=(s,seed='fixture',changes={})=>simulateLocalRallyGrid({
  ...stageRoutes.get(s.trackId),stockParams,seed,eloSnapshot,...changes
});
for(const s of stages){
  const grid=simulate(s);
  assert.ok(rallyAiTimesValid(grid),s.trackId);
  assert.deepEqual(simulate(s),grid);
  assert.notDeepEqual(simulate(s,'other'),grid);
  if(!s.trackId.includes('recalvi')) assert.deepEqual(grid,simulate(s,'fixture',{paceVersion:2}),s.trackId+' retains v2 times');
  assert.ok(grid.falcon<grid.nova,s.trackId+' elite/rookie order');
  const meanSpeed=s.distanceM/(Object.values(grid).reduce((a,b)=>a+b)/16000)*3.6;
  assert.ok(meanSpeed>=40&&meanSpeed<=110,s.trackId+': '+meanSpeed);
}
const adeje=stages.find(s=>s.trackId.includes('recalvi'));
const current=simulate(adeje),old=simulate(adeje,'fixture',{paceVersion:1});
assert.ok(current.falcon<old.falcon*.68,'Recalvi: profile and usable corners materially close the measured gap');
assert.ok(current.falcon<current.nova*.85,'Elite and rookie use different pace, without a speed boost');
// The DEV Hélix race configuration, not the unadjusted garage catalogue.
const helix={accel:434,maxFwd:910,linearDrag:.01122,brakeForce:1055,longitudinalResponse:.72,massKg:920};
const gap=[];
for(let i=0;i<24;i++){
  const seed='recalvi-audit-'+i;
  const before=simulate(adeje,seed,{stockParams:helix,paceVersion:2});
  const after=simulate(adeje,seed,{stockParams:helix});
  for(const pilot of AI_ELO_PILOTS){
    assert.ok(after[pilot.id]<=before[pilot.id],pilot.id);
    if(pilot.elo<=1400)assert.equal(after[pilot.id],before[pilot.id],pilot.id);
  }
  assert.ok(after.falcon<=before.falcon-3000,'Cleaner entry for elite drivers');
  gap.push([before.falcon,after.falcon]);
}
const median=x=>[...x].sort((a,b)=>a-b)[Math.floor(x.length/2)];
console.log('Recalvi: Hélix Spark, 24 seeds, Falcón median:',median(gap.map(x=>x[0])),'→',median(gap.map(x=>x[1])),'ms');
// Calibrate a close group, not just the fastest driver. Compare the same
// draw, Hélix setup, stationary start and experience across both pace models.
const fieldElo={...eloSnapshot,falcon:1809,comet:1721,viper:1668,storm:1603,blaze:1520,apex:1472};
for(const runs of [0,6,14]){
  const repetitions=Object.fromEntries(AI_ELO_PILOTS.map(p=>[p.id,runs]));
  const field=Array.from({length:48},(_,i)=>[4,5].map(paceVersion=>simulate(adeje,'field-'+i,{
    stockParams:helix,eloSnapshot:fieldElo,runInM:0,repetitions,paceVersion
  })));
  const ids=['comet','viper','storm','blaze','apex'];
  for(const [prior,now] of field){
    assert.equal(now.falcon,prior.falcon);
    assert.equal(now.nova,prior.nova);
    ids.forEach(id=>assert.ok(now[id]<prior[id],id));
  }
  const medianGaps=version=>ids.map(id=>median(field.map(pair=>pair[version][id]-pair[version].falcon)));
  const before=medianGaps(0),after=medianGaps(1);
  assert.ok(after.every((gap,i)=>gap>0&&gap<before[i]*.68&&(!i||gap>after[i-1])));
  assert.ok(after[0]<1200&&after[1]<2100&&after[2]<3100);
  console.log('Recalvi field gaps, completed runs '+runs+':',before,'→',after);
}
const learnedStages=[adeje,stages.find(s=>s.trackId.includes('aripe-chio'))];
for(const s of learnedStages){
  const sim=(repetitions,paceVersion)=>simulate(s,'fixture',{stockParams:helix,repetitions,paceVersion,eloSnapshot:{...eloSnapshot,falcon:1800}});
  const cold=sim({}),first=sim({falcon:1}),warm=sim({falcon:14});
  assert.deepEqual(sim({},4),sim({},3));
  assert.deepEqual(sim({},4),sim({falcon:14},3));
  assert.ok(cold.falcon>first.falcon&&first.falcon>warm.falcon,s.trackId+' progressive even at 1800 Elo');
  assert.equal(cold.comet,warm.comet,s.trackId+' only the pilot who ran learns');
  assert.equal(warm.falcon,sim({falcon:99}).falcon);
  assert.ok(warm.falcon>cold.falcon*.95,'Familiarity has bounded impact');
  console.log('Route learning',s.trackId,cold.falcon,first.falcon,warm.falcon);
}
const fast=simulate(adeje,'fixture',{stockParams:stockCar('veloce_photon')});
assert.ok(fast.falcon<current.falcon,'Car choice still matters');
const straight=Array.from({length:101},(_,i)=>({x:i*10/METERS_PER_PX,y:0,width:5/METERS_PER_PX}));
const flat={points:straight,distanceM:1000,stockParams,trackId:adeje.trackId,trackMeta:stageRoutes.get(adeje.trackId).trackMeta,eloSnapshot};
assert.deepEqual(simulateLocalRallyGrid({...flat,seed:'a',repetitions:{falcon:14}}),simulateLocalRallyGrid({...flat,seed:'b'}),
  'Dice have no effect on a straight');
assert.deepEqual(simulateLocalRallyGrid({...flat,seed:'a',paceVersion:4}),simulateLocalRallyGrid({...flat,seed:'a'}),
  'Recalvi field calibration does not raise straight-line speed');
const withChicane=simulateLocalRallyGrid({...flat,seed:'a',chicane:{from:400,to:600,limit:60}});
const noChicane=simulateLocalRallyGrid({...flat,seed:'a'});
assert.ok(withChicane.falcon>noChicane.falcon,'Rival runs honor the timed virtual chicane');
console.log('Recalvi synthetic fixture (stock Gripline):', old.falcon, '→', current.falcon, 'ms; Photon:',fast.falcon,'ms.');
let n=0;
const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
const env={storage,ownerId:'account_A',randomId:()=>`run-${++n}`,now:()=>1700000000100};
const rated=createRallyCompetition({...env,rated:true}),practice=createRallyCompetition(env);
const solo=createRallyCompetition({...env,rated:true,soloTrackId}),other=createRallyCompetition({...env,rated:true,ownerId:'account_B'});
assert.equal(getRallyCompetitionEdition(first.id,soloTrackId).stages.length,1);
assert.equal(getRallyCompetitionEdition('laguna',soloTrackId),null);
const r=rated.begin(first.id,'helix_spark',options);
const s=solo.begin(first.id,'helix_spark',{...options,repetitions:{[soloTrackId]:{falcon:8},unknown:{nova:99}}});
assert.deepEqual(solo.getActive(first.id).repetitions,{[soloTrackId]:{falcon:8}});
assert.notEqual(s.id,r.id);
assert.equal(r.paceVersion,RALLY_AI_PACE_VERSION);
assert.equal(solo.getActive(first.id).paceVersion,RALLY_AI_PACE_VERSION);
// A rally begun before this release retains one model across all its stages.
const fullKey=[...data.keys()].find(k=>k.endsWith(':rated:rally'));
const legacy=JSON.parse(data.get(fullKey));
legacy.active.paceVersion=4;
data.set(fullKey,JSON.stringify(legacy));
assert.equal(rated.getActive(first.id).paceVersion,4);
legacy.active.paceVersion=3;
data.set(fullKey,JSON.stringify(legacy));
assert.equal(rated.getActive(first.id).paceVersion,3);
legacy.active.paceVersion=2;
data.set(fullKey,JSON.stringify(legacy));
assert.equal(rated.getActive(first.id).paceVersion,2);
delete legacy.active.paceVersion;
data.set(fullKey,JSON.stringify(legacy));
assert.equal(rated.getActive(first.id).paceVersion,1);
assert.equal(practice.getActive(first.id),null);
assert.equal(other.getActive(first.id),null);
const toResult=(context,st,paceVersion=RALLY_AI_PACE_VERSION)=>({valid:true,trackId:context.trackId,carId:context.carId,elapsedMs:300000,splitsMs:[100000,220000],rivals:simulate(st,'fixture',{paceVersion})});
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
  rally=resumed.accept(ctx,toResult(ctx,st,resumed.getActive(first.id).paceVersion));
  assert.equal(rally.paceVersion,1);
  if(!rally.completed)assert.equal(readAiCareer(scope,storage).length,1);
}
assert.equal(rally.totalMs,900000);
assert.equal(localRallyFinishers(rally).find(r=>r.id==='falcon').elapsedMs,rally.stages.reduce((a,b)=>a+b.rivals.falcon,0));
assert.equal(saveAiCareerRace(scope,{id:rally.id,at:rally.completedAt,track:'Full',finishers:localRallyFinishers(rally)},storage),true);
assert.equal(buildAiPilotCareers(readAiCareer(scope,storage))[0].results.length,2);
assert.equal(readAiCareer(aiCareerKey('B'),storage).length,0);
console.log('PASS rated AI rallies: all 27 courses, deterministic stock simulation, isolated solo/full and profiles, resumable cumulative times and one Elo update.');
