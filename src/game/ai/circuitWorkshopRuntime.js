import {appendWorkshopReceipts,cleanWorkshopReceipt} from '../garage/competitionWorkshopReceipts.js';
import {readAiCareer,persistAiCareerRace,hydrateAiCareer} from './aiPilotCareer.js';
import {creditCircuitWorkshopRows,creditCompetitionWorkshopReceipts} from '../garage/garageStore.js';

const LOCK='tdr2:garage-workshop-transaction';
function exclusively(fn,locks=globalThis.navigator?.locks){
  // Never claim on two tabs without synchronization. The career receipt remains
  // recoverable when this browser can acquire the cross-tab lock.
  return locks?.request?locks.request(LOCK,fn):Promise.resolve().then(()=>fn(false));
}

export async function saveCircuitWorkshopRace(scope,record,{activeScope=()=>scope,storage=globalThis.localStorage,indexedDB=globalThis.indexedDB,locks}={}){
  const save=async lock=>{
    if(!scope||activeScope()!==scope)return {saved:false,reward:null};
    const saved=await persistAiCareerRace(scope,record,{rated:true,storage,indexedDB,activeScope});
    if(!saved||lock===false||activeScope()!==scope)return {saved,reward:null};
    try{
      return {saved,reward:creditCircuitWorkshopRows(scope,readAiCareer(scope,storage),{storage})[record.id]??null};
    }catch{return {saved,reward:null};}
  };
  // The rating transaction is atomic even when Web Locks are unavailable.
  // Never extrapolate this fallback to garage credits (cross-tab safety).
  try{return await exclusively(save,locks);}
  catch(error){console.warn('[ai-career] workshop lock unavailable',error);return save(false);}
}

export async function recoverCircuitWorkshop(scope,{activeScope=()=>scope,storage=globalThis.localStorage,indexedDB=globalThis.indexedDB,locks}={}){
  if(!scope||!((await hydrateAiCareer(scope,{storage,indexedDB})).some(row=>row.workshop)))return {};
  return exclusively(lock=>{
    if(lock===false||activeScope()!==scope)return {};
    return creditCircuitWorkshopRows(scope,readAiCareer(scope,storage),{storage});
  },locks).catch(()=>({}));
}

export function settleCompetitionWorkshop(scope,receipts,{activeScope=()=>scope,storage=globalThis.localStorage,locks}={}){
  if(!scope||!Array.isArray(receipts)||!receipts.length)return Promise.resolve({});
  return exclusively(lock=>{
    if(lock===false||activeScope()!==scope)return {};
    return creditCompetitionWorkshopReceipts(scope,receipts,{storage});
  },locks).catch(()=>({}));
}

const jinamarWorkshopKey=scope=>'tdr2:jinamarWorkshopFinish:v1:'+scope;
function readJinamarReceipts(scope,storage){
  const rows=JSON.parse(storage.getItem(jinamarWorkshopKey(scope))??'[]');
  if(!Array.isArray(rows))throw Error('invalid Jinamar workshop journal');
  return rows.map(cleanWorkshopReceipt).filter(r=>r?.kind==='jinamar');
}

export function settleStandaloneJinamarWorkshop(scope,receipt,{activeScope=()=>scope,storage=globalThis.localStorage,locks}={}){
  if(!scope)return Promise.resolve({});
  return exclusively(lock=>{
    if(activeScope()!==scope||lock===false)return {};
    const previous=readJinamarReceipts(scope,storage);
    const {workshopReceipts}=appendWorkshopReceipts({workshopReceipts:previous},receipt?[receipt]:[]);
    if(workshopReceipts!==previous && receipt?.kind==='jinamar'){
      // Seal the player-driven finish independently of Elo (a rival DNF has
      // no rated result). Reopening Rally can pay this exact receipt later.
      storage.setItem(jinamarWorkshopKey(scope),JSON.stringify(workshopReceipts));
    }
    return creditCompetitionWorkshopReceipts(scope,receipt?.kind==='jinamar'?workshopReceipts:previous,{storage});
  },locks).catch(()=>({}));
}
