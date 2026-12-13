import {readAiCareer,saveRatedAiCareerRace} from './aiPilotCareer.js';
import {creditCircuitWorkshopRows} from '../garage/garageStore.js';

const LOCK='tdr2:garage-workshop-transaction';
function exclusively(fn,locks=globalThis.navigator?.locks){
  // Never claim on two tabs without synchronization. The career receipt remains
  // recoverable when this browser can acquire the cross-tab lock.
  return locks?.request?locks.request(LOCK,fn):Promise.resolve().then(()=>fn(false));
}

export function saveCircuitWorkshopRace(scope,record,{activeScope=()=>scope,storage=globalThis.localStorage,locks}={}){
  return exclusively((lock)=>{
    if(!scope||activeScope()!==scope)return {saved:false,reward:null};
    const known=readAiCareer(scope,storage).find(row=>row.id===record.id);
    const saved=Boolean(known||saveRatedAiCareerRace(scope,record,storage));
    if(!saved||lock===false)return {saved,reward:null};
    try{
      const ledger=readAiCareer(scope,storage);
      return {saved,reward:creditCircuitWorkshopRows(scope,ledger,{storage})[record.id]??null};
    }catch{return {saved,reward:null};}
  },locks);
}

export function recoverCircuitWorkshop(scope,{activeScope=()=>scope,storage=globalThis.localStorage,locks}={}){
  if(!scope||!readAiCareer(scope,storage).some(row=>row.workshop))return Promise.resolve({});
  return exclusively(lock=>{
    if(lock===false||activeScope()!==scope)return {};
    return creditCircuitWorkshopRows(scope,readAiCareer(scope,storage),{storage});
  },locks).catch(()=>({}));
}
