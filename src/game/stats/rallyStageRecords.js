// Personal times across cloud-backed saves. Nothing here writes a public
// ranking: values in the browser or a client backup are not online evidence.
import {mandatoryStageFinishAllowed} from '../tracks/mandatoryStageTurns.js';
import {RALLY_STAGE_REVISIONS} from './rallyStageEditions.js';

export const RALLY_STAGE_BEST_PREFIX='tdr2:rallyStageBest:v1:';
// Bump when common driving, ordered timing or arcade road rules cease to
// be comparable, even if an individual stage's authored track is unchanged.
export const RALLY_STAGE_RULES_REVISION='stage-arcade-2';
const MAX_OLD_REVISIONS=3,MAX_ELAPSED_MS=7200000;
const rulesPattern=/^stage-arcade-[1-9][0-9]{0,5}$/;
const shaPattern=/^[0-9a-f]{64}$/;
const carPattern=/^[a-z0-9][a-z0-9_-]{0,79}$/i;
const isMs=n=>Number.isSafeInteger(n)&&n>=0&&n<=MAX_ELAPSED_MS;
const read=(storage,key)=>{try{return JSON.parse(storage.getItem(key)||'null');}catch{return null;}};

export function rallyStageEdition(trackId){
  return Object.hasOwn(RALLY_STAGE_REVISIONS,trackId)?RALLY_STAGE_REVISIONS[trackId]:null;
}
export function isRallyStageProgressKey(key){
  return typeof key==='string'&&key.startsWith(RALLY_STAGE_BEST_PREFIX)&&
    !!rallyStageEdition(key.slice(RALLY_STAGE_BEST_PREFIX.length));
}
const isCurrent=(record,trackId)=>record?.stageRevision===rallyStageEdition(trackId)&&
  record?.rulesRevision===RALLY_STAGE_RULES_REVISION;

function normalize(record,trackId){
  if(!record||record.trackId!==trackId||!rallyStageEdition(trackId)||
    !shaPattern.test(record.stageRevision)||!rulesPattern.test(record.rulesRevision)||
    !carPattern.test(record.carId)||
    !isMs(record.elapsedMs)||!isMs(record.timedMs)||!isMs(record.penaltyMs)||
    record.elapsedMs!==record.timedMs+record.penaltyMs||
    !isMs(record.s1)||!isMs(record.s2)||record.s1<1||
    record.s2<=record.s1||record.timedMs<=record.s2||
    !Number.isSafeInteger(record.recordedAt)||record.recordedAt<946684800000||record.recordedAt>8640000000000000)
    return null;
  const {stageRevision,rulesRevision,carId,elapsedMs,timedMs,penaltyMs,s1,s2,recordedAt}=record;
  return {trackId,stageRevision,rulesRevision,carId,elapsedMs,timedMs,penaltyMs,s1,s2,recordedAt};
}

function rowsOf(storage,trackId){
  const packed=read(storage,RALLY_STAGE_BEST_PREFIX+trackId);
  if(packed?.version!==1||!Array.isArray(packed.best))return [];
  const byRevision=new Map();
  for(const raw of packed.best.slice(0,MAX_OLD_REVISIONS+1)){
    const row=normalize(raw,trackId);
    if(!row)continue;
    const k=row.stageRevision+':'+row.rulesRevision;
    const existing=byRevision.get(k);
    if(!existing||row.elapsedMs<existing.elapsedMs)byRevision.set(k,row);
  }
  return [...byRevision.values()];
}
export function rallyStageBest(trackId,storage=globalThis.localStorage){
  return rowsOf(storage,trackId).find(row=>isCurrent(row,trackId))||null;
}
export function readRallyStageBests(storage=globalThis.localStorage){
  return Object.keys(RALLY_STAGE_REVISIONS).flatMap(trackId=>rowsOf(storage,trackId)
    .map(row=>({...row,recordState:isCurrent(row,trackId)?'current':'historical'})));
}

export function stageResultFromRace(scene,{timedMs,penaltyMs=0,recordedAt=Date.now(),directedFinish=false,story=false}={}){
  const trackId=scene?.trackKey,stageRevision=rallyStageEdition(trackId);
  const entry=scene?._raceEntryData||{};
  if(!stageRevision||scene.track?.closed!==false||scene.track?.meta?.raceType!=='stage'||
    scene._arafoBrakePilot!==true||(scene._testMode&&!(story&&scene._storyRaceContext?.round?.kind==='rally'))||scene._useFactorySpec||
    scene._physicsABPractice||scene._isoraStudioTrack||scene._crafRaceLiveOnlineIntent||
    scene._lapChallenge||entry.lapChallenge||scene._duelStandalone||
    scene._stageWaitingForStart!==false||scene._rallyStageStartCrossed!==true||scene._openStageFinished||
    scene._cpState!==2||!mandatoryStageFinishAllowed(scene)||scene.timing?.started!==true||
    (entry.gameMode&&entry.gameMode!=='timeattack')||directedFinish!==true||
    ![timedMs,penaltyMs,scene.timing.s1,scene.timing.s2].every(Number.isFinite)||
    timedMs<=1000||penaltyMs<0) return null;
  const timed=Math.round(timedMs),penalty=Math.round(penaltyMs);
  return normalize({trackId,stageRevision,rulesRevision:RALLY_STAGE_RULES_REVISION,
    carId:scene.carId,elapsedMs:timed+penalty,timedMs:timed,penaltyMs:penalty,
    s1:Math.round(scene.timing.s1),s2:Math.round(scene.timing.s2),recordedAt},trackId);
}

export function saveRallyStageBest(candidate,storage=globalThis.localStorage){
  const trackId=candidate?.trackId;
  const next=normalize(candidate,trackId);
  if(!next||!isCurrent(next,trackId))return {best:null,improved:false,saved:false};
  const rows=rowsOf(storage,trackId);
  const previous=rows.find(row=>isCurrent(row,trackId));
  if(previous&&previous.elapsedMs<=next.elapsedMs)return {best:previous,improved:false,saved:true};
  const archived=rows.filter(row=>!isCurrent(row,trackId)).sort((a,b)=>b.recordedAt-a.recordedAt)
    .slice(0,MAX_OLD_REVISIONS);
  try{
    storage.setItem(RALLY_STAGE_BEST_PREFIX+trackId,JSON.stringify({version:1,best:[next,...archived]}));
    return {best:next,improved:true,saved:true};
  }catch{return {best:previous||null,improved:false,saved:false};}
}
