import {storyHandling} from './storyHandling.js';
import {currentStory} from './storyPersistence.js';
import {currentAiCareerScope} from '../ai/aiPilotCareerScope.js';
import {storyEntry,storyRivalJudgment} from './storyState.js';
import {commitDurableStoryReceipt,makeStoryResultReceipt,stashStoryResult} from './storyResultRecovery.js';
import {simulateLocalRallyGrid,timedRallyAiLine,timedRallyAiRunIn} from '../rally/localRallyAi.js';

export function storyRaceContext(data){
 if(typeof data?.storyRoundToken!=='string')return null;
 const scope=currentAiCareerScope(),state=currentStory(scope);
 const kind=data.gameMode==='offline-ai'?'circuit':data.gameMode==='timeattack'?'rally':null;
 const round=storyEntry(state,data.storyRoundToken,data.trackKey,kind,data.carId);
 return round?{scope,state,round,handling:storyHandling(state.human.skills)}:null;
}
export function completeStoryRace(ctx,finishers,quality){
 if(!ctx)return null;
 // Pin the destination to the save that started the race. A renewal of
 // the login session cannot write into another account or drop a result.
 const receipt=makeStoryResultReceipt(ctx,finishers,quality);
 stashStoryResult(ctx.scope,receipt);
 return commitDurableStoryReceipt(ctx.scope,receipt);
}
export function finishStoryStage(scene,finish){
 const ctx=scene._storyRaceContext,r=ctx?.round;
 if(r?.kind!=='rally'||finish?.trackId!==r.key||finish.stageRevision?.slice(0,16)!==r.routeRevision||
   !scene._openStageFinished)return null;
 const roster=ctx.state.grid;
 const rivals=simulateLocalRallyGrid({points:timedRallyAiLine(scene),distanceM:r.distanceM,
   paceVersion:undefined,trackMeta:scene.track?.meta,stockParams:scene.carParams,
   runInM:timedRallyAiRunIn(scene),chicane:scene._virtualStageChicane,
   seed:r.token,trackId:r.key,pilots:roster,
   repetitions:Object.fromEntries(roster.map(p=>[p.id,p.reps?.[r.key]||0])),
   storyJudgment:Object.fromEntries(roster.map(p=>[p.id,storyRivalJudgment(p)]))});
 return completeStoryRace(ctx,[{id:'human',elapsedMs:finish.elapsedMs},...Object.entries(rivals)
   .map(([id,elapsedMs])=>({id,elapsedMs}))],{clean:finish.penaltyMs===0});
}
