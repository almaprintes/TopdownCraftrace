import {storyHandling} from './storyHandling.js';
import {storyCircuitConfig,storyCircuitQualifying} from './storyCircuitWeekend.js';
import {currentStory} from './storyPersistence.js';
import {currentAiCareerScope} from '../ai/aiPilotCareerScope.js';
import {storyEntry} from './storyState.js';
import {commitDurableStoryReceipt,makeStoryResultReceipt,stashStoryResult} from './storyResultRecovery.js';

export function storyRaceContext(data){
 if(typeof data?.storyRoundToken!=='string')return null;
 const scope=currentAiCareerScope(),state=currentStory(scope);
 const kind=data.gameMode==='offline-ai'?'circuit':data.gameMode==='timeattack'?'rally':null;
 const round=storyEntry(state,data.storyRoundToken,data.trackKey,kind,data.carId);
 if(!round)return null;
 const ctx={scope,state,round,handling:storyHandling(state.human.skills)};
 if(kind!=='circuit')return ctx;
 const phase=data.storyCircuitPhase,expected=storyCircuitConfig(state,phase);
 if(!expected||Object.entries(expected).some(([k,v])=>data.offlineFourRace?.[k]!==v))return null;
 const qualifying=phase==='race'?storyCircuitQualifying(state):null;
 return {...ctx,phase,qualifying};
}
export function completeStoryRace(ctx,finishers,quality){
 if(!ctx||(ctx.round?.kind==='circuit'&&ctx.phase!=='race'))return null;
 // Pin the destination to the save that started the race. A renewal of
 // the login session cannot write into another account or drop a result.
 const receipt=makeStoryResultReceipt(ctx,finishers,{...quality,workshopEligible:true});
 stashStoryResult(ctx.scope,receipt);
 return commitDurableStoryReceipt(ctx.scope,receipt);
}
export function finishStoryStage(scene,finish){
 const ctx=scene._storyRaceContext,r=ctx?.round,procedure=scene._recalviProcedure;
 if(r?.kind!=='rally'||finish?.trackId!==r.key||finish.stageRevision?.slice(0,16)!==r.routeRevision||
   !scene._openStageFinished||procedure?.phase!=='done'||procedure.stageRecord!==finish||!procedure.rivals)return null;
 const {rivals,rows}=procedure;
 return completeStoryRace(ctx,[{id:'human',elapsedMs:finish.elapsedMs},...Object.entries(rivals)
   .map(([id,elapsedMs])=>({id,elapsedMs}))],{clean:finish.penaltyMs===0,facts:{
    humanSplits:[finish.s1,finish.s2-finish.s1,finish.timedMs-finish.s2],
    penaltyMs:finish.penaltyMs,rallyOrder:rows.map(r=>r.id),
    rallySplits:rows.map(({id,times})=>({id,times:id==='human'?
      [finish.s1,finish.s2,finish.timedMs]:times}))
   }});
}
