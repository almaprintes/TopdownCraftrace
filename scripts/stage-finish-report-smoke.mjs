import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stageFinishReadout} from '../src/game/localDuel/stageFinishReadout.js';
import {sessionReportSection} from '../src/game/ui/sessionReportNavigation.js';

const receipt={elapsedMs:63200,timedMs:61200,penaltyMs:2000,s1:18000,s2:37000};
const scene={_openStageFinished:true,_recalviProcedure:{phase:'done',stageRecord:receipt,elapsed:63200,rawMs:61200}};
const snapshot=structuredClone(scene);
assert.deepEqual(stageFinishReadout(scene),{completed:true,elapsedMs:63200,timedMs:61200,penaltyMs:2000,sectors:[18000,19000,24200]});
assert.deepEqual(scene,snapshot,'Receipt state unchanged');
assert.equal(stageFinishReadout({...scene,_recalviProcedure:{...scene._recalviProcedure,phase:'stop'}}).elapsedMs,null,'No official result before STOP');
assert.equal(stageFinishReadout({_openStageFinished:false},[{lapMs:42_000}]).completed,false,'Do not accidentally report historical time');
assert.deepEqual(stageFinishReadout({_openStageFinished:true,_completedRallyStageRecord:{...receipt,timedMs:63200,penaltyMs:0}}).penaltyMs,0);
assert.deepEqual(stageFinishReadout({_openStageFinished:true,_recalviProcedure:{phase:'done',elapsed:120000,rawMs:120000},timing:{s1:30000,s2:70000}}),
  {completed:true,elapsedMs:120000,timedMs:120000,penaltyMs:0,sectors:[30000,40000,50000]});
assert.deepEqual(stageFinishReadout({_openStageFinished:true,_recalviProcedure:{phase:'done',elapsed:120000}}).sectors,[]);
assert.equal(stageFinishReadout({_openStageFinished:true,_recalviProcedure:{phase:'done',elapsed:120000}}).penaltyMs,null);
assert.equal(sessionReportSection({tagName:'H3',textContent:'Sectores del tramo'},1),2);

const source=readFileSync('src/game/scenes/RaceSessionReportScene.js','utf8');
assert.match(source,/const stage=this\.track\?\.closed===false\?stageFinishReadout\(this,laps\):null/);
assert.match(source,/bestMs:stage\?stage\.elapsedMs:best/);
assert.match(source,/const clockRace=this\._raceEntryData\?\.gameMode==='timeattack'&&!this\._practiceSession/);
assert.match(source,/mountArcadeFinish\(root,r,!!r\.stage\|\|!!this\._sharedRallyScale/);
const procedure=readFileSync('src/game/ui/recalviProcedureUi.js','utf8');
assert.match(procedure,/p\.phase='done'[\s\S]*?saveRallyStageBest\(p\.stageRecord\)[\s\S]*?scene\._finishSessionWithRewards\(\)/);
console.log('PASS stage finish: original STOP receipt even with no ttHistory, no invented pre-STOP result, penalties/splits read only, shared final report route.');
