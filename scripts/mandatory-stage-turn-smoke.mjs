import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createMandatoryStageTurns,mandatoryTurnsComplete,mandatoryTurnPathValid,
  mandatoryTurnNotice,tickMandatoryStageTurns,rejectMissingMandatoryTurns,mandatoryStageFinishAllowed} from '../src/game/tracks/mandatoryStageTurns.js';
import {prepareRallyCurveTrack} from '../src/game/tracks/rallyCurveContinuity.js';
import {buildTrackRibbon} from '../src/game/tracks/TrackBuilder.js';
import {simulateLocalRallyGrid,timedRallyAiLine} from '../src/game/rally/localRallyAi.js';
import {rallyTrafficPose} from '../src/game/rally/rallyTrafficTimeline.js';
import {stageResultFromRace,rallyStageEdition} from '../src/game/stats/rallyStageRecords.js';
import {duelCrossing} from '../src/game/localDuel/duelState.js';
const id='rally-laguna-boqueron-valle-guerra';
const track=JSON.parse(readFileSync(`src/game/tracks/library/${id}/track.json`));
const rule=track.meta.mandatoryTurns[0],source=track.centerline;
assert.equal(rule.degrees,360);assert.equal(rule.gates.length,4);assert.equal(rule.roadbookKm,5.83);
const drive=(state,points)=>{for(let i=1;i<points.length;i++)tickMandatoryStageTurns(state,points[i-1],points[i],i);return state;};
const full=drive(createMandatoryStageTurns(track),source);
assert.ok(mandatoryTurnsComplete(full));
const smooth=prepareRallyCurveTrack(track),ribbon=buildTrackRibbon(smooth);
assert.ok(mandatoryTurnPathValid(smooth,smooth.centerline));assert.ok(mandatoryTurnPathValid(smooth,ribbon.center));
assert.ok(!mandatoryTurnPathValid(track,[...source.slice(0,602),...source.slice(610)]),'shortcut bypasses arc');
assert.ok(!mandatoryTurnPathValid(track,source.slice().reverse()),'wrong direction');
assert.ok(!mandatoryTurnPathValid(track,[...source.slice(0,603),rule.forbiddenInterior,...source.slice(607)]),'cut through island');
const shortcut=drive(createMandatoryStageTurns(track),[...source.slice(595,602),...source.slice(610,615)]);
assert.equal(shortcut.turns[0].missed,true);assert.equal(mandatoryTurnNotice(shortcut,source[615]).type,'return');
assert.ok(!mandatoryTurnsComplete(shortcut));
// Return from exit to approach, then complete the actual 360. Clock/sector
// state is deliberately independent of the manoeuvre state.
drive(shortcut,[...source.slice(595,602),...source.slice(610,615)].reverse());
drive(shortcut,source.slice(595,615));assert.ok(mandatoryTurnsComplete(shortcut));
const state=createMandatoryStageTurns(track);assert.equal(mandatoryTurnNotice(state,source[598]).type,'approach');
assert.equal(mandatoryTurnNotice(state,source[598],0,3700),null,'no early nearby-road cue');
assert.equal(mandatoryTurnNotice(state,source[598],0,5800).type,'approach');
drive(state,source.slice(595,609));assert.equal(mandatoryTurnNotice(state,source[608]).type,'exit');
assert.ok(!mandatoryTurnsComplete(state),'four gates alone do not count until exit');
drive(state,source.slice(608,615));assert.ok(mandatoryTurnsComplete(state));
const early=createMandatoryStageTurns(track);rejectMissingMandatoryTurns(early);assert.equal(mandatoryTurnNotice(early,source[650]).type,'return');
const scene={trackKey:id,carId:'helix_spark',track:{closed:false,meta:track},_arafoBrakePilot:true,
  _raceStarted:true,_stageWaitingForStart:false,_rallyStageStartCrossed:true,_cpState:2,_lapCooldownMs:0,
  timing:{started:true,lapStart:0,s1:100000,s2:150000},_raceEntryData:{gameMode:'timeattack'}};
const finish={timedMs:220000,penaltyMs:0,recordedAt:1700000000000,directedFinish:true};
assert.equal(stageResultFromRace(scene,finish),null,'missing validation cannot save record');
scene._mandatoryStageTurns=early;assert.equal(stageResultFromRace(scene,finish),null);
let duelSaved=false;scene._completeLocalDuelLap=()=>{duelSaved=true};
assert.equal(duelCrossing(scene,{directed:true,now:220000}),false);assert.equal(duelSaved,false);
scene._mandatoryStageTurns=full;assert.ok(mandatoryStageFinishAllowed(scene));
assert.equal(stageResultFromRace(scene,finish).stageRevision,rallyStageEdition(id));
assert.equal(duelCrossing(scene,{directed:true,now:220000}),true);assert.ok(duelSaved);
assert.ok(mandatoryStageFinishAllowed({track:{meta:{meta:{}}}}),'other stages unaffected');
// Both normal and campaign traffic actually follow the mandatory arc. Verify
// all 16 visible pilot positions, not merely the nominal centreline.
const points=timedRallyAiLine({track:{meta:smooth},centerlinePoints:smooth.centerline});
const params={accel:434,maxFwd:910,linearDrag:.01122,brakeForce:1055,longitudinalResponse:.72,massKg:920};
for(const campaignPace of [false,true]){
  let pilots=0;
  simulateLocalRallyGrid({points,trackMeta:smooth,distanceM:7670,stockParams:params,trackId:id,seed:'turn-smoke',campaignPace,
    onPilotMotion:(id,motion)=>{
      const state=createMandatoryStageTurns(track),now={};let previous=null;
      for(let ms=0;ms<motion.finish;ms+=25){
        if(!rallyTrafficPose(motion,ms,pilots,22,113,now))continue;
        if(previous)tickMandatoryStageTurns(state,previous,now,ms);
        previous={x:now.x,y:now.y};
      }
      assert.ok(mandatoryTurnsComplete(state),`${id} (${campaignPace?'campaign':'rally'}) does not shortcut`);pilots++;
    }});
  assert.equal(pilots,16);
}
assert.throws(()=>simulateLocalRallyGrid({points:[...source.slice(0,602),...source.slice(610)],trackMeta:track,distanceM:7670,stockParams:params,trackId:id,seed:'shortcut'}),/maniobra obligatoria/);
const race=readFileSync('src/game/scenes/RaceScene.js','utf8');
assert.match(race,/mandatoryTurnOK&&this\._localDuelIsolation/);
assert.match(race,/if \(!this\._offlineFourRace[^\n]*&& mandatoryTurnOK\)/);
const hud=readFileSync('src/game/scenes/RaceTelemetryHudScene.js','utf8');assert.match(hud,/updateMandatoryStageTurnNotice\(this\)/);
console.log('PASS mandatory stage turn: legal full arc, shortcut, wrong direction, island, recovery, both finish paths and 32 AI trajectories.');
