import {appendWorkshopReceipts,competitionWorkshopReceipt} from '../garage/competitionWorkshopReceipts.js';
import {normalizeStoryRaceFacts} from './storyRaceFacts.js';
import {mutateStory} from './storyPersistence.js';
import {finishStoryRound,readStory,storyRound,writeStory} from './storyState.js';

const format='tdr-campaign-result-v1';
const key=scope=>'tdr2:campaign-pending:v1:'+scope;
const pending=new Map();
const sameName=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.trim().toLowerCase()===b.trim().toLowerCase();
export function makeStoryResultReceipt(ctx,finishers,quality){
 const facts=normalizeStoryRaceFacts(quality?.facts,Array.isArray(finishers)?finishers:[],ctx.round.kind);
 return {format,pilot:ctx.state.human.name,token:ctx.round.token,track:ctx.round.key,
  event:ctx.state.eventNumber,generation:ctx.state.human.generation,
  ...(quality?.workshopEligible===true?{workshopVersion:1}:{}),
  finishers,quality:{clean:quality?.clean===true,consistent:quality?.consistent===true,...(facts&&{facts})}};
}
export function stashStoryResult(scope,receipt,storage){
 pending.delete(scope);pending.set(scope,receipt);
 if(pending.size>4)pending.delete(pending.keys().next().value);
 try{(storage??globalThis.sessionStorage)?.setItem(key(scope),JSON.stringify(receipt));}catch{}
}
export function pendingStoryResult(scope,storage){
 if(pending.has(scope))return pending.get(scope);
 try{return JSON.parse((storage??globalThis.sessionStorage)?.getItem(key(scope))||'null');}catch{return null;}
}
export function clearPendingStoryResult(scope,storage){
 pending.delete(scope);
 try{(storage??globalThis.sessionStorage)?.removeItem(key(scope));}catch{}
}
export function prepareStoryRecovery(s,receipt){
 if(!s||receipt?.format!==format||!sameName(s.human.name,receipt.pilot)||
  receipt.event!==s.eventNumber||receipt.generation!==s.human.generation)return null;
 const r=storyRound(s);
 // A pending receipt is only valid for the exact campaign and round that
 // issued it. Never overwrite an existing result or carry it across pilots.
 if(r.key!==receipt.track||receipt.token!==r.token)return null;
 const next=finishStoryRound(s,{token:r.token,track:r.key,finishers:receipt.finishers,
  quality:{clean:receipt.quality?.clean===true,consistent:receipt.quality?.consistent===true,facts:receipt.quality?.facts}});
 if(!next||receipt.workshopVersion!==1)return next;
 const result=next.results.at(-1),id=campaignWorkshopId(next,result);
 const human=result.rows.find(row=>row.id==='human');
 const others=result.rows.filter(row=>row.id!=='human').map(row=>row.ms);
 const marker=competitionWorkshopReceipt('campaign',id.slice('campaign:'.length),human?.ms,others,r.kind==='rally'?390000:450000);
 return appendWorkshopReceipts(next,[marker]);
}
export const campaignWorkshopId=(state,result)=>'campaign:'+state.id+':'+result.event;
export function commitStoryReceipt(scope,receipt,storage=globalThis.localStorage){
 const latest=readStory(scope,storage);
 const next=prepareStoryRecovery(latest,receipt);
 if(!next)return null;
 writeStory(scope,next,storage);
 const verified=readStory(scope,storage);
 if(verified?.id!==next.id||verified.eventNumber!==next.eventNumber||
    verified.results.at(-1)?.event!==next.results.at(-1)?.event)throw Error('campaign-write-not-persisted');
 return verified;
}

export async function commitDurableStoryReceipt(scope,receipt){
 const saved=await mutateStory(scope,latest=>prepareStoryRecovery(latest,receipt));
 if(saved)clearPendingStoryResult(scope);
 return saved;
}
