import {appendWorkshopReceipts,competitionWorkshopReceipt,cleanWorkshopReceipt} from '../garage/competitionWorkshopReceipts.js';
import {RALLY_AI_IDS,RALLY_AI_PACE_VERSION,rallyAiTimesValid} from './localRallyAi.js';
import {AI_ROUTE_REPETITION_CAP} from '../ai/aiPilotCareer.js';
import {getRallyEdition} from './rallyEditions.mjs';
export {RALLY_EDITIONS,getRallyEdition,getEditionForStage} from './rallyEditions.mjs';

export const RALLY_COMPETITION_STORAGE_KEY='tdr2:rallyCompetition:v1';
const MAX_STAGE_MS=7200000;
const validId=(x,max=120)=>typeof x==='string'&&x.length>0&&x.length<=max&&/^[A-Za-z0-9_-]+$/.test(x);
const validMs=x=>Number.isSafeInteger(x)&&x>=1000&&x<=MAX_STAGE_MS;
const cleanElo=value=>{
  if(!value||Object.keys(value).length!==RALLY_AI_IDS.length||
     !RALLY_AI_IDS.every(id=>Number.isFinite(value[id])&&Math.abs(value[id])<10000))return null;
  return Object.fromEntries(RALLY_AI_IDS.map(id=>[id,value[id]]));
};
const cleanRepetitions=(value,edition)=>Object.fromEntries(edition.stages.map(({trackId})=>[trackId,
  Object.fromEntries(RALLY_AI_IDS.flatMap(id=>{
    const n=value?.[trackId]?.[id];
    return Number.isInteger(n)&&n>0?[[id,Math.min(n,AI_ROUTE_REPETITION_CAP)]]:[];
  }))]));
export function getRallyCompetitionEdition(rallyId,soloTrackId=null){
  const edition=getRallyEdition(rallyId);
  if(!edition||!soloTrackId)return edition;
  const stage=edition.stages.find(s=>s.trackId===soloTrackId);
  return stage?{...edition,name:stage.name,revision:stage.routeRevision,stages:[stage],distanceM:stage.distanceM}:null;
}
const defaultRandomId=()=>globalThis.crypto.randomUUID();

function fail(code,message){
  const error=new Error(message);error.code=code;throw error;
}

function timing(elapsedMs,splitsMs){
  if(typeof elapsedMs!=='number'||!Number.isFinite(elapsedMs)||!validMs(Math.round(elapsedMs)))return null;
  const total=Math.round(elapsedMs);
  if(splitsMs==null)return {elapsedMs:total,splitsMs:[]};
  if(!Array.isArray(splitsMs)||splitsMs.length>32)return null;
  let previous=0;
  const splits=[];
  for(const ms of splitsMs){
    if(typeof ms!=='number'||!Number.isFinite(ms))return null;
    const value=Math.round(ms);
    if(value<=previous||value>=total)return null;
    splits.push(value);previous=value;
  }
  return {elapsedMs:total,splitsMs:splits};
}

function cleanResult(raw,index,stage=null,rated=false){
  if(!raw||raw.stageIndex!==index||!validId(raw.trackId,80)||!validId(raw.routeRevision,64)||
    stage&&(raw.trackId!==stage.trackId||raw.routeRevision!==stage.routeRevision))return null;
  const t=timing(raw.elapsedMs,raw.splitsMs);
  return t&&(!rated||rallyAiTimesValid(raw.rivals))?{stageIndex:index,trackId:raw.trackId,routeRevision:raw.routeRevision,...t,...(rated?{rivals:{...raw.rivals}}:{})}:null;
}

function publicAttempt(raw,edition,complete=false,rated=false){
  if(!raw||raw.rallyId!==edition.id||!validId(raw.id)||!validId(raw.revision)||!validId(raw.carId,64)||
    !Number.isSafeInteger(raw.startedAt)||raw.startedAt<0||!Array.isArray(raw.stages)||
    raw.stages.length>64||(raw.rated===true)!==rated||(rated&&!cleanElo(raw.eloSnapshot)))return null;
  const isCurrent=raw.revision===edition.revision;
  if(!complete&&(!isCurrent||raw.stages.length>=edition.stages.length))return null;
  if(complete&&(!Number.isSafeInteger(raw.completedAt)||raw.completedAt<raw.startedAt||
    raw.stages.length===0||(isCurrent&&raw.stages.length!==edition.stages.length)))return null;

  const stages=[];
  for(const [index,result] of raw.stages.entries()){
    const stage=cleanResult(result,index,isCurrent?edition.stages[index]:null,rated);
    if(!stage)return null;
    stages.push(stage);
  }
  if(new Set(stages.map(s=>s.trackId)).size!==stages.length)return null;
  const stageIndex=stages.length;
  return {id:raw.id,rallyId:edition.id,revision:raw.revision,carId:raw.carId,startedAt:raw.startedAt,
    stageIndex,stages,totalMs:stages.reduce((sum,s)=>sum+s.elapsedMs,0),
    completed:complete,completedAt:complete?raw.completedAt:null,
    nextStage:complete?null:edition.stages[stageIndex],...(rated?{rated:true,paceVersion:[2,3,4,RALLY_AI_PACE_VERSION].includes(raw.paceVersion)?raw.paceVersion:1,eloSnapshot:cleanElo(raw.eloSnapshot),repetitions:cleanRepetitions(raw.repetitions,edition)}:{})};
}

export const rallyCompetitionKey=(ownerId,rallyId,{rated=false,soloTrackId=null}={})=>
  [RALLY_COMPETITION_STORAGE_KEY,ownerId,rallyId,...(rated?['rated',soloTrackId||'rally']:soloTrackId?['solo',soloTrackId]:[])].join(':');

// One key per account/pilot and rally. Completion writes the immutable result
// and removes the active run in the same setItem; quota failures cannot
// silently discard the run. This is continuity for the local PWA, not a way
// to authenticate leaderboard submissions or attest client telemetry.
export function createRallyCompetition({storage=globalThis.localStorage,ownerId,rated=false,soloTrackId=null,now=()=>Date.now(),randomId=defaultRandomId}={}){
  if(!storage||typeof storage.getItem!=='function'||typeof storage.setItem!=='function')
    fail('storage_unavailable','No se puede guardar el rally en este dispositivo.');
  if(!validId(ownerId))fail('pilot_required','Identifica a tu piloto antes de correr un rally.');
  if(typeof now!=='function'||typeof randomId!=='function')throw new TypeError('Invalid rally environment');

  const editionFor=rallyId=>{
    const edition=getRallyCompetitionEdition(rallyId,soloTrackId);
    if(!edition)fail('unknown_rally','Rally no disponible.');
    return edition;
  };
  const key=edition=>rallyCompetitionKey(ownerId,edition.id,{rated,soloTrackId});
  function read(edition){
    try{
      const data=storage.getItem(key(edition));
      if(data==null)return {version:1,active:null,results:[]};
      const state=JSON.parse(data);
      if(state?.version!==1||!Array.isArray(state.results)||!Object.hasOwn(state,'active'))
        fail('invalid_save','El archivo del rally no es compatible.');
      return state;
    }catch(error){
      if(error?.code==='invalid_save')throw error;
      fail('read_failed','No se pudo leer el rally guardado.');
    }
  }
  function save(edition,state){
    try{storage.setItem(key(edition),JSON.stringify(state));}
    catch{fail('save_failed','No se pudo guardar el rally; no se ha sobrescrito la partida anterior.');}
  }
  const timestamp=()=>{
    const n=now();
    if(!Number.isSafeInteger(n)||n<0)fail('invalid_clock','No se pudo fechar el intento.');
    return n;
  };
  const token=()=>{
    const id=randomId();
    if(!validId(id))fail('invalid_token','No se pudo preparar la salida.');
    return id;
  };
  const getActive=rallyId=>{
    const edition=editionFor(rallyId);
    return publicAttempt(read(edition).active,edition,false,rated);
  };
  const listResults=(rallyId,{currentOnly=false,carId=null}={})=>{
    const edition=editionFor(rallyId);
    return read(edition).results.map(r=>publicAttempt(r,edition,true,rated))
      .filter(r=>r&&(!currentOnly||r.revision===edition.revision)&&(!carId||r.carId===carId))
      .sort((a,b)=>a.totalMs-b.totalMs||a.completedAt-b.completedAt||a.id.localeCompare(b.id));
  };
  function begin(rallyId,carId,{eloSnapshot=null,repetitions=null}={}){
    const edition=editionFor(rallyId);
    if(!validId(carId,64))fail('invalid_car','Coche no disponible para este rally.');
    const state=read(edition);
    if(rated&&!cleanElo(eloSnapshot))fail('invalid_grid','No se pudo preparar la parrilla IA.');
    if(publicAttempt(state.active,edition,false,rated))fail('attempt_in_progress','Ya tienes un intento en curso. Continúalo o abandónalo antes de cambiar de coche.');
    const id=token();
    if(state.results.some(r=>r?.id===id))fail('invalid_token','No se pudo preparar un nuevo intento.');
    state.active={id,rallyId:edition.id,revision:edition.revision,carId,startedAt:timestamp(),stages:[],entryId:null,...(rated?{rated:true,paceVersion:RALLY_AI_PACE_VERSION,eloSnapshot:cleanElo(eloSnapshot),repetitions:cleanRepetitions(repetitions,edition)}:{})};
    save(edition,state);
    return publicAttempt(state.active,edition,false,rated);
  }
  function launch(rallyId){
    const edition=editionFor(rallyId);
    const state=read(edition);
    const active=state.active,attempt=publicAttempt(active,edition,false,rated);
    if(!attempt)fail('no_active_attempt','No hay un intento vigente en este rally.');
    const entryId=token();
    if(active.entryId===entryId)fail('invalid_token','No se pudo preparar una nueva salida.');
    active.entryId=entryId;
    save(edition,state);
    return Object.freeze({attemptId:attempt.id,rallyId:attempt.rallyId,revision:attempt.revision,
      stageIndex:attempt.stageIndex,trackId:attempt.nextStage.trackId,carId:attempt.carId,entryId,...(rated?{rated:true}:{}),...(rated||soloTrackId?{soloTrackId}:{})});
  }
  function accept(context,result,{workshopScope=null}={}){
    const edition=editionFor(context?.rallyId);
    const state=read(edition),active=state.active;
    const attempt=publicAttempt(active,edition,false,rated);
    if(!attempt||(context.rated===true)!==rated||(context.soloTrackId??null)!==soloTrackId||context.attemptId!==attempt.id||context.revision!==edition.revision||
      context.stageIndex!==attempt.stageIndex||context.carId!==attempt.carId||
      context.trackId!==attempt.nextStage.trackId||!validId(context.entryId)||context.entryId!==active.entryId)
      fail('stale_entry','La salida no corresponde al tramo pendiente de este intento.');
    if(result?.valid!==true||result.trackId!==context.trackId||result.carId!==context.carId)
      fail('invalid_finish','Solo cuenta el tramo previsto, completado y con todos los controles válidos.');
    const t=timing(result.elapsedMs,result.splitsMs);
    if(!t)fail('invalid_time','El tiempo o los parciales del tramo no son válidos.');
    if(rated&&!rallyAiTimesValid(result.rivals))fail('invalid_grid','No se pudo clasificar a la parrilla IA.');

    active.stages.push({stageIndex:attempt.stageIndex,trackId:context.trackId,
      routeRevision:attempt.nextStage.routeRevision,...t,...(rated?{rivals:{...result.rivals}}:{})});
    active.entryId=null;
    const complete=active.stages.length===edition.stages.length;
    if(complete){
      active.completedAt=Math.max(active.startedAt,timestamp());
      state.results.push(active);
      state.active=null;
    }
    const value=publicAttempt(active,edition,complete,rated);
    if(typeof workshopScope==='string'&&/^tdr2:aiGarageCareer:v1:(account|guest):[a-zA-Z0-9_-]{1,100}$/.test(workshopScope)){
      const stage=attempt.nextStage;
      const limit=Math.min(450000,Math.max(1000,Math.round((stage.distanceM||3000)*32)));
      const stageReceipt=competitionWorkshopReceipt('rally-stage',attempt.id+':'+stage.trackId,
        t.elapsedMs,rated?Object.values(result.rivals):[],limit);
      const full=complete&&edition.stages.length>1?competitionWorkshopReceipt('rally-full',attempt.id):null;
      const byOwner=state.workshopByOwner??={};
      const next=appendWorkshopReceipts({workshopReceipts:byOwner[workshopScope]},[stageReceipt,full]);
      if(next.workshopReceipts)byOwner[workshopScope]=next.workshopReceipts;
    }
    save(edition,state);
    return value;
  }
  function abandon(rallyId){
    const edition=editionFor(rallyId),state=read(edition);
    if(!state.active)return false;
    state.active=null;save(edition,state);return true;
  }
  function listWorkshopReceipts(rallyId,scope){
    const rows=read(editionFor(rallyId)).workshopByOwner?.[scope];
    return Array.isArray(rows)?rows.map(cleanWorkshopReceipt).filter(Boolean):[];
  }
  return Object.freeze({getActive,listResults,listWorkshopReceipts,begin,launch,accept,abandon});
}
