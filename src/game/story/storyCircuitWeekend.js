import {GP_QUAL_LAPS,GP_RACE_LAPS,gpBestLap} from '../weeklyGp/weeklyGpState.js';
import {STORY_CAR,storyRound} from './storyState.js';
import {mutateStory} from './storyPersistence.js';

const isMs=n=>Number.isSafeInteger(n)&&n>=1000&&n<=7200000;
const isSeat=n=>Number.isInteger(n)&&n>=0&&n<=16;
const compare=(a,b)=>a.lapMs-b.lapMs||a.seat-b.seat;

function hasWholeField(state,rows){
 const ids=new Set(['human',...state.grid.map(p=>p.id)]);
 return Array.isArray(rows)&&rows.length===17&&
  rows.every(r=>ids.has(r?.id)&&isSeat(r.seat))&&new Set(rows.map(r=>r.id)).size===17&&
  new Set(rows.map(r=>r.seat)).size===17;
}

export function storyCircuitQualifying(state){
 if(!state)return null;
 const round=storyRound(state),q=state.circuitQualifying;
 return round.kind==='circuit'&&round.playable&&q?.token===round.token&&
   q.generation===state.human.generation&&q.key===round.key&&hasWholeField(state,q.rows)&&
   q.rows.every((row,i)=>isMs(row.lapMs)&&(!i||compare(q.rows[i-1],row)<=0))?q.rows:null;
}

export function storyCircuitConfig(state,phase){
 if(!state)return null;
 const r=storyRound(state),q=storyCircuitQualifying(state);
 if(r.kind!=='circuit'||!r.playable||phase!==(q?'race':'qualifying'))return null;
 return {trackKey:r.key,carId:STORY_CAR,capacity:17,rated:true,difficulty:3,
  seed:r.token.replace(':','-'),contact:q?'soft':'ghost',
  humanSeat:q?q.findIndex(row=>row.id==='human'):0,laps:q?GP_RACE_LAPS:GP_QUAL_LAPS};
}

export function buildStoryQualifying(state,receipt){
 const config=storyCircuitConfig(state,'qualifying');
 if(!config||typeof receipt?.token!=='string')return null;
 const r=storyRound(state);
 if(receipt.token!==r.token||receipt.generation!==state.human.generation||receipt.key!==r.key||
   !hasWholeField(state,receipt.rows)||receipt.rows.find(row=>row.id==='human').seat!==config.humanSeat||
   receipt.rows.some(row=>!Array.isArray(row.lapTimes)||row.lapTimes.length!==GP_QUAL_LAPS||!row.lapTimes.every(isMs)))return null;
 const rows=receipt.rows.map(({id,seat,lapTimes})=>({id,seat,lapMs:gpBestLap(lapTimes)})).sort(compare);
 return {...state,circuitQualifying:{token:r.token,generation:state.human.generation,key:r.key,rows}};
}

// One-shot, account-scoped link from the saved qualifying results to the newspaper.
let pressReturn=null;
export function openStoryQualifyingPress(ctx){
 pressReturn={scope:ctx.scope,token:ctx.round.token};
}
export function consumeStoryQualifyingPress(scope,state){
 const request=pressReturn;
 pressReturn=null;
 return scope===request?.scope&&storyCircuitQualifying(state)&&request.token===storyRound(state).token;
}

const pending=new Map(),storageKey=scope=>'tdr2:campaign-qualifying-pending:v1:'+scope;
function stash(scope,receipt){
 pending.set(scope,receipt);
 if(pending.size>4)pending.delete(pending.keys().next().value);
 try{globalThis.sessionStorage?.setItem(storageKey(scope),JSON.stringify(receipt));}catch{}
}
function clear(scope){
 pending.delete(scope);
 try{globalThis.sessionStorage?.removeItem(storageKey(scope));}catch{}
}
export function pendingStoryQualifying(scope,state){
 try{
   const receipt=pending.get(scope)??JSON.parse(globalThis.sessionStorage?.getItem(storageKey(scope))||'null');
   return buildStoryQualifying(state,receipt)?receipt:null;
 }catch{return null;}
}
export async function persistStoryQualifying(scope,receipt){
 const saved=await mutateStory(scope,state=>buildStoryQualifying(state,receipt));
 if(saved)clear(scope);
 return saved;
}
export function finishStoryQualifying(ctx,rows){
 if(ctx?.phase!=='qualifying')return null;
 const receipt={token:ctx.round.token,generation:ctx.state.human.generation,key:ctx.round.key,
   rows:rows.map(r=>({id:r.human?'human':r.aiId,lapTimes:[...r.lapTimes],seat:r.seat}))};
 if(!buildStoryQualifying(ctx.state,receipt))return null;
 stash(ctx.scope,receipt);
 return persistStoryQualifying(ctx.scope,receipt);
}
