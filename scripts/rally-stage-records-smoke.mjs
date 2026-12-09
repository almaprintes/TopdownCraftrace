import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {PHOTO_RALLY_STAGE_IDS} from '../src/game/tracks/rallyDrivingProfile.js';
import {readRallyStageBests,rallyStageBest,rallyStageEdition,isRallyStageProgressKey,
  RALLY_STAGE_BEST_PREFIX,RALLY_STAGE_RULES_REVISION,saveRallyStageBest,stageResultFromRace} from '../src/game/stats/rallyStageRecords.js';

const tracks=PHOTO_RALLY_STAGE_IDS;
assert.ok(tracks.length>=27);
execFileSync(process.execPath,['scripts/generate-rally-stage-record-editions.mjs','--check']);
assert.equal(new Set(tracks.map(rallyStageEdition)).size,tracks.length);
const edited='rally-arafo-los-loros';
assert.equal(rallyStageEdition(edited),null);
assert.equal(rallyStageEdition('toString'),null);
assert.equal(isRallyStageProgressKey(RALLY_STAGE_BEST_PREFIX+edited),false);
const stage=tracks[1],second=tracks[0];
function local(){
  const data=new Map();
  return {data,getItem:key=>data.get(key)||null,setItem:(key,value)=>data.set(key,value)};
}
const memory=local();
const recordOptions={timedMs:223456.75,penaltyMs:10000,recordedAt:1700000000000,directedFinish:true};
function scene(id=stage){
  return {
    trackKey:id,carId:'helix_spark',track:{closed:false,meta:{raceType:'stage'}},
    _arafoBrakePilot:true,_stageWaitingForStart:false,_rallyStageStartCrossed:true,_cpState:2,
    timing:{started:true,s1:67800.3,s2:150000.2},_raceEntryData:{gameMode:'timeattack'}
  };
}
for(const [field,value] of [
  ['_testMode',true],['_useFactorySpec',true],['_isoraStudioTrack',{}],['_physicsABPractice',true],
  ['_openStageFinished',true],['_crafRaceLiveOnlineIntent',true],['_lapChallenge',{}],
  ['_stageWaitingForStart',true],['_rallyStageStartCrossed',false],['_cpState',1],
  ['trackKey',edited],['_raceEntryData',{gameMode:'ghost'}],['_raceEntryData',{gameMode:'timeattack',lapChallenge:{}}],
])assert.equal(stageResultFromRace({...scene(),[field]:value},recordOptions),null,field);
assert.equal(stageResultFromRace(scene(),{...recordOptions,directedFinish:false}),null);
for(const splits of [{s1:1,s2:null},{s1:150000,s2:100000},{s1:100000,s2:253999},{s1:100000,s2:100000}]){
  const s=scene();Object.assign(s.timing,splits);
  assert.equal(stageResultFromRace(s,recordOptions),null);
}
const official=stageResultFromRace(scene(),recordOptions);
assert.deepEqual(official,{
  trackId:stage,stageRevision:rallyStageEdition(stage),rulesRevision:RALLY_STAGE_RULES_REVISION,
  carId:'helix_spark',elapsedMs:233457,timedMs:223457,penaltyMs:10000,s1:67800,s2:150000,recordedAt:1700000000000,
});
const oldAlt={...official,stageRevision:'f'.repeat(64),timedMs:199000,elapsedMs:209000};
const legacy=`tdr2:ttBest:${stage}`,target=RALLY_STAGE_BEST_PREFIX+stage;
memory.setItem(legacy,JSON.stringify({lapMs:999}));
memory.setItem(target,JSON.stringify({version:1,best:[oldAlt]}));
assert.equal(rallyStageBest(stage,memory),null);
assert.equal(isRallyStageProgressKey(target),true);
assert.equal(saveRallyStageBest(oldAlt,memory).saved,false);
assert.equal(rallyStageBest(stage,memory),null);
assert.ok(saveRallyStageBest(official,memory).improved);
assert.deepEqual(rallyStageBest(stage,memory),official);
assert.equal(saveRallyStageBest(official,memory).improved,false);
assert.equal(saveRallyStageBest({...official,elapsedMs:235000,timedMs:225000},memory).improved,false);
const better={...official,elapsedMs:220000,timedMs:210000,carId:'avenir_gripline'};
assert.ok(saveRallyStageBest(better,memory).improved);
assert.deepEqual(rallyStageBest(stage,memory),better);
assert.equal(rallyStageBest(second,memory),null);
assert.equal(rallyStageBest(stage,{getItem(){throw Error('disabled');}}),null);
assert.equal(saveRallyStageBest(official,{...local(),setItem(){throw Error('quota');}}).saved,false);
assert.equal(memory.getItem(legacy),JSON.stringify({lapMs:999}));
const restarted=local();
for(const [key,value] of memory.data)restarted.setItem(key,value);
const [active,historical]=readRallyStageBests(restarted);
assert.equal(active.recordState,'current');
assert.equal(active.elapsedMs,220000);
assert.equal(historical.recordState,'historical');
assert.equal(historical.elapsedMs,209000);
const source=readFileSync('src/game/scenes/RaceScene.js','utf8');
assert.ok(source.indexOf('const stageRecord=stageResultFromRace')>source.indexOf('if ((this._cpState || 0) === 2) {'));
assert.match(source,/this\._rallyStageStartCrossed = true/);
const cloud=readFileSync('src/game/social/cloudProgress.js','utf8');
assert.match(cloud,/JSON_KEYS\.has\(key\)\|\|RAW_KEYS\.has\(key\)\|\|isRallyStageProgressKey\(key\)/);
const dossier=readFileSync('src/game/ui/pilotDossier.js','utf8');
assert.match(dossier,/readRallyStageBests\(\)/);
assert.match(dossier,/stage\.timedMs-stage\.s2/);
console.log('PASS rally stage records: all '+tracks.length+' exact editions; directed run only, 3 sectors, preserved historic times and bounded backup.');
