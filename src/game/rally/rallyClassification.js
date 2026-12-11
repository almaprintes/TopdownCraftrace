import {localRallyFinishers,rallyAiTimesValid} from './localRallyAi.js';

// Both views use the same stored runs that decide the official result.
// No estimated times for upcoming or unrecorded stages.
export function rallyClassification(attempt,stageIndex=null){
  if(!attempt?.rated)return [];
  const stage=stageIndex===null?null:attempt.stages?.[stageIndex];
  if(stageIndex!==null&&(!rallyAiTimesValid(stage?.rivals)||!Number.isSafeInteger(stage.elapsedMs)))return [];
  const rows=localRallyFinishers(stage?{rated:true,stages:[stage],totalMs:stage.elapsedMs}:attempt);
  let position=0;
  return rows.map((row,index)=>{
    if(row.elapsedMs!==rows[index-1]?.elapsedMs)position=index+1;
    return {...row,position,gapMs:row.elapsedMs-rows[0].elapsedMs};
  });
}
