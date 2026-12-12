import {currentAiCareerScope} from '../ai/aiPilotCareerScope.js';
import {acceptWeeklyGp,gpGridFromQualifying,gpIdentity,gpRoundConfig,readWeeklyGp,weeklyGpWeek} from './weeklyGpState.js';
export function weeklyGpContext(data){
 const phase=data?.weeklyGpPhase,scope=currentAiCareerScope(),week=weeklyGpWeek(),cfg=data?.offlineFourRace;
 const entry=readWeeklyGp(scope)[week.id],expected=gpRoundConfig(week,phase,entry);
 if(!scope||data?.gameMode!=='offline-ai'||data.weeklyGpToken!==gpIdentity(week)||!expected||
   data.trackKey!==expected.trackKey||data.carId!==expected.carId||
   Object.entries(expected).some(([k,v])=>cfg?.[k]!==v))return null;
 return {scope,week,phase,grid:phase==='race'?gpGridFromQualifying(entry):null};
}
export function finishWeeklyGp(context,rows){
 if(context.scope!==currentAiCareerScope())return null;
 // A session started on Sunday can finish after midnight into its original
 // event; the next launch always resolves Canary time again.
 return acceptWeeklyGp({...context,rows:rows.map(r=>({id:r.human?'human':r.aiId,lapTimes:r.lapTimes,seat:r.seat}))});
}
