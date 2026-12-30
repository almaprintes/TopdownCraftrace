// [AMBAS · UI] Read the official stage receipt without touching progression,
// records or the finish/STOP state. Timed stage and session duration differ.
const validMs=value=>Number.isFinite(value)&&value>0;
const splitDurations=(s1,s2,raw)=>validMs(s1)&&validMs(s2)&&validMs(raw)&&s1<s2&&s2<raw
  ?[s1,s2-s1,raw-s2]:[];
export function stageFinishReadout(scene,laps=[]){
  const procedure=scene?._recalviProcedure;
  const completed=procedure?procedure.phase==='done':scene?._openStageFinished===true;
  if(!completed)return {completed:false,elapsedMs:null,timedMs:null,penaltyMs:null,sectors:[]};
  const receipt=procedure?.stageRecord||scene?._completedRallyStageRecord;
  if(receipt&&validMs(receipt.elapsedMs)&&validMs(receipt.timedMs)){
    return {completed:true,elapsedMs:receipt.elapsedMs,timedMs:receipt.timedMs,
      penaltyMs:receipt.penaltyMs,sectors:splitDurations(receipt.s1,receipt.s2,receipt.timedMs)};
  }
  // Non-recordable stage: report only the observed time, never read an old PB.
  const row=laps.at(-1),elapsedMs=procedure?.elapsed??row?.lapMs;
  if(!validMs(elapsedMs))return {completed:false,elapsedMs:null,timedMs:null,penaltyMs:null,sectors:[]};
  const timedMs=procedure?.rawMs??row?.rawLapMs;
  const raw=validMs(timedMs)&&timedMs<=elapsedMs?timedMs:null;
  return {completed:true,elapsedMs,timedMs:raw,penaltyMs:raw===null?null:elapsedMs-raw,
    sectors:raw===null?[]:splitDurations(scene?.timing?.s1,scene?.timing?.s2,raw)};
}
