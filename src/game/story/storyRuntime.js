import {currentAiCareerScope} from '../ai/aiPilotCareerScope.js';
import {finishStoryRound,readStory,storyEntry,storyRivalJudgment,writeStory} from './storyState.js';
import {simulateLocalRallyGrid,timedRallyAiLine,timedRallyAiRunIn} from '../rally/localRallyAi.js';

export function storyRaceContext(data){
 if(typeof data?.storyRoundToken!=='string')return null;
 const scope=currentAiCareerScope(),state=readStory(scope);
 const kind=data.gameMode==='offline-ai'?'circuit':data.gameMode==='timeattack'?'rally':null;
 const round=storyEntry(state,data.storyRoundToken,data.trackKey,kind,data.carId);
 return round?{scope,state,round}:null;
}
export function completeStoryRace(ctx,finishers,quality){
 // A second tab or reload may already have completed this event.
 if(!ctx||ctx.scope!==currentAiCareerScope())return null;
 const latest=readStory(ctx.scope);
 if(latest?.id!==ctx.state.id)return null;
 const result=finishStoryRound(latest,{token:ctx.round.token,track:ctx.round.key,finishers,quality});
 return result?writeStory(ctx.scope,result):null;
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
