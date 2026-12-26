import {mandatoryStageFinishAllowed} from '../tracks/mandatoryStageTurns.js';
import {androidQaPlayerBuild} from '../androidQaPlayerBuild.mjs';
import {competitionWorkshopReceipt} from '../garage/competitionWorkshopReceipts.js';

export const DUEL_CAR='helix_spark';
export const DUEL_STORAGE='tdr2:localDuel:v1';
export const cleanName=value=>String(value??'').replace(/[\p{Cc}\p{Cf}]/gu,'').trim().replace(/\s+/gu,' ').slice(0,20);
const validTime=n=>Number.isSafeInteger(n)&&n>=1000&&n<=7200000;
// The catalogue validates new entries at launch. Keep archived IDs readable
// if a course is later published under a different revision or retired.
const validTrack=id=>typeof id==='string'&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)&&id.length<=96;
const validEntry=e=>!!e&&e.mode==='duel'&&typeof e.id==='string'&&
  Array.isArray(e.tracks)&&e.tracks.length===2&&validTrack(e.tracks[0])&&e.tracks[0]===e.tracks[1]&&
  Array.isArray(e.drivers)&&e.drivers.length===2&&e.drivers.every(n=>typeof n==='string'&&cleanName(n)===n&&n.length>=3)&&
  e.drivers[0].toLowerCase()!==e.drivers[1].toLowerCase()&&Array.isArray(e.times)&&e.times.length<=2&&e.times.every(validTime);
export const duelEnabled=(prod=false,location=globalThis.location,native=globalThis.Capacitor)=>
  !prod&&(androidQaPlayerBuild(native)||(!native?.isNativePlatform?.()&&location?.pathname?.includes('/dev/')===true));

export function readDuels(storage=globalThis.localStorage){
  const raw=storage.getItem(DUEL_STORAGE);
  const x=raw===null?{v:1,pending:null,history:[]}:JSON.parse(raw);
  if(x?.v!==1||!Array.isArray(x.history)||
     (x.pending!==null&&(!validEntry(x.pending)||x.pending.times.length>=2)))throw Error('Local duel storage invalid');
  return {...x,history:x.history.filter(e=>validEntry(e)&&e.times.length===2)};
}
export function duelTurn(entry){
  if(!validEntry(entry)||entry.times.length>=2)return null;
  const leg=entry.times.length;
  return {id:entry.id,leg,track:entry.tracks[0],driver:entry.drivers[leg]};
}
const workshopOwner=scope=>typeof scope==='string'&&/^tdr2:aiGarageCareer:v1:(account|guest):[a-zA-Z0-9_-]{1,100}$/.test(scope);
const canaryDay=new Intl.DateTimeFormat('sv-SE',{timeZone:'Atlantic/Canary',year:'numeric',month:'2-digit',day:'2-digit'});
const rewardDay=at=>Number.isSafeInteger(at)&&Math.abs(at)<=8640000000000000?canaryDay.format(at):'';

export function localDuelWorkshopReceipt(entry,scope){
  if(!workshopOwner(scope)||entry?.workshopScope!==scope||entry.workshopVersion!==1||
     !validEntry(entry)||entry.times.length!==2)return null;
  return competitionWorkshopReceipt('local-duel',rewardDay(entry.at));
}

export function localDuelWorkshopReceipts(history,scope){
  return history.map(entry=>localDuelWorkshopReceipt(entry,scope)).filter(Boolean);
}

export function createDuel(drivers,track,storage=globalThis.localStorage,{scope}={}){
  const state=readDuels(storage);
  if(state.pending)return state.pending;
  const entry={id:globalThis.crypto.randomUUID(),mode:'duel',drivers:drivers.map(cleanName),tracks:[track,track],times:[]};
  if(!validEntry(entry))return null;
  if(workshopOwner(scope))entry.workshopScope=scope;
  storage.setItem(DUEL_STORAGE,JSON.stringify({...state,pending:entry}));
  return entry;
}
export function cancelDuel(id,storage=globalThis.localStorage){
  const state=readDuels(storage);
  if(!state.pending||state.pending.id!==id)return false;
  storage.setItem(DUEL_STORAGE,JSON.stringify({...state,pending:null}));
  return true;
}
export function matchTurn(request,track,car,storage=globalThis.localStorage){
  if(car!==DUEL_CAR||!request)return null;
  const turn=duelTurn(readDuels(storage).pending);
  return turn&&turn.track===track&&request.id===turn.id&&request.track===turn.track&&request.leg===turn.leg?turn:null;
}
// Keep the grid mounted while the lazy race code becomes available.
export async function launchSavedDuel(turn,{warmRace,isCurrent,start,storage,timeoutMs=12000}){
  let timer;
  try{
    const warmed=await Promise.race([
      Promise.resolve().then(()=>warmRace?.()),
      new Promise(resolve=>{timer=setTimeout(()=>resolve(false),timeoutMs);})
    ]);
    if(!isCurrent())return 'left';
    if(warmed!==true)return 'unavailable';
    const current=matchTurn(turn,turn.track,DUEL_CAR,storage);
    if(!current)return 'changed';
    start({gameMode:'timeattack',trackKey:current.track,carId:DUEL_CAR,localDuelTurn:current});
    return 'started';
  }catch{return isCurrent()?'unavailable':'left';}
  finally{clearTimeout(timer);}
}
export function saveDuelFinish(request,{track,car,ms},storage=globalThis.localStorage,{scope,now=Date.now}={}){
  const value=Math.round(ms);
  if(!validTime(value)||!matchTurn(request,track,car,storage))return null;
  const state=readDuels(storage);
  const entry={...state.pending,times:[...state.pending.times,value]};
  // Changing profile in either turn leaves the old duel playable but unrated
  // and without ownership of a workshop reward.
  if(entry.workshopScope!==scope)delete entry.workshopScope;
  const next=duelTurn(entry);
  if(next)state.pending=entry;
  else{
    state.pending=null;
    entry.at=now();
    if(workshopOwner(scope)&&entry.workshopScope===scope){
      const date=rewardDay(entry.at);
      if(date&&!state.history.some(row=>localDuelWorkshopReceipt(row,scope)?.id==='local-duel:'+date))
        entry.workshopVersion=1;
    }
    state.history.unshift(entry);
  }
  storage.setItem(DUEL_STORAGE,JSON.stringify(state));
  return {entry,next};
}
export function rankDuel(entry){
  if(!validEntry(entry)||entry.times.length!==2)return [];
  const min=Math.min(...entry.times);
  return entry.times.map((time,i)=>({name:entry.drivers[i],time,turn:i+1,gap:time-min}))
    .sort((a,b)=>a.time-b.time||a.turn-b.turn).map(p=>({...p,rank:p.gap===0?1:2}));
}
export function clock(ms){
  return validTime(Math.round(ms))?`${Math.floor(Math.round(ms)/60000)}:${(Math.floor(Math.round(ms)/1000)%60).toString().padStart(2,'0')}.${(Math.round(ms)%1000).toString().padStart(3,'0')}`:'—';
}
export const formatGap=(ms,lang='es')=>(ms/1000).toFixed(3).replace('.',lang==='en'?'.':',')+' s';

// Called exclusively at the native finish line check. Do not increment the
// normal race lap counter or produce any personal record, classic loot or replay.
export function duelCrossing(scene,{directed,now}){
  if(!scene._raceStarted||!scene.timing?.started||scene._stageWaitingForStart||
     scene._openStageFinished||scene._lapCooldownMs!==0||!directed||!mandatoryStageFinishAllowed(scene))return false;
  const open=scene.track?.closed===false;
  if(scene._cpState!==2||!Number.isFinite(scene.timing.lapStart)||(open&&!scene._rallyStageStartCrossed)){
    scene._cpState=0;scene._lapCooldownMs=300;return false;
  }
  const measuredMs=now-scene.timing.lapStart;
  if(!validTime(Math.round(measuredMs)))return false;
  const ms=measuredMs+Math.max(0,Number(scene._virtualStageChicane?.penaltyMs)||0);
  if(!validTime(Math.round(ms)))return false;
  scene._openStageFinished=true;
  scene._raceStarted=false;
  scene.timing.started=false;
  scene.timing.lastLap=ms;
  scene._completeLocalDuelLap(ms);
  return true;
}
