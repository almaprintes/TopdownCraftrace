import {simulateLocalRallyGrid,timedRallyAiLine} from './localRallyAi.js';
import {storyRivalJudgment} from '../story/storyState.js';

export function simulateStoryRallyProcedure(scene,{splitFractions,onPilotSplits,onPilotMotion}={}){
 const ctx=scene._storyRaceContext,r=ctx.round,roster=ctx.state.grid;
 return simulateLocalRallyGrid({points:timedRallyAiLine(scene),distanceM:r.distanceM,
   trackMeta:scene.track?.meta,stockParams:scene.carParams,
   runInM:0,campaignPace:true,chicane:scene._virtualStageChicane,
   seed:r.token,trackId:r.key,pilots:roster,splitFractions,onPilotSplits,onPilotMotion,
   repetitions:Object.fromEntries(roster.map(p=>[p.id,p.reps?.[r.key]||0])),
   storyJudgment:Object.fromEntries(roster.map(p=>[p.id,storyRivalJudgment(p)]))});
}
