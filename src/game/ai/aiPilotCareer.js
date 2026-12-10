import {AI_ELO_PILOTS,calculateAiRaceElo} from './craftraceAiEloLeague.js';

const known=new Set(AI_ELO_PILOTS.map(p=>p.id));
const key=value=>typeof value==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(value);
export const aiCareerKey=(accountId,guestId)=>
  key(accountId)?'tdr2:aiGarageCareer:v1:account:'+accountId:
  key(guestId)?'tdr2:aiGarageCareer:v1:guest:'+guestId:null;
export const newAiRaceId=()=>globalThis.crypto?.randomUUID?.()??'race-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
const ms=value=>Number.isSafeInteger(value)&&value>=1000&&value<=12*60*60*1000;
const cleanLabel=value=>typeof value==='string'&&value.trim().length>0&&value.length<=110;

function cleanRace(value){
  if(!key(value?.id)||!Number.isSafeInteger(value.at)||value.at<=0||value.at>8640000000000000||!cleanLabel(value.track)||
    !Array.isArray(value.finishers)||value.finishers.length<2||value.finishers.length>17)return null;
  const seen=new Set(),finishers=[];
  for(const f of value.finishers){
    const id=f?.id==='human'?'human':known.has(f?.id)?f.id:null;
    if(!id||seen.has(id)||!ms(f.elapsedMs))return null;
    seen.add(id);finishers.push({id,elapsedMs:f.elapsedMs});
  }
  if(!seen.has('human'))return null;
  return {id:value.id,at:value.at,track:value.track,finishers};
}
export function readAiCareer(scope,storage=globalThis.localStorage){
  if(!scope)return [];
  try{
    const rows=JSON.parse(storage.getItem(scope)||'[]');
    return Array.isArray(rows)?rows.map(cleanRace).filter(Boolean):[];
  }catch{return [];}
}

// Call only after a real offline game's complete result, never from rankings,
// replay, Track Studio or the human multiplayer bridge. No cloud backup key.
export function saveAiCareerRace(scope,value,storage=globalThis.localStorage){
  const row=cleanRace(value);
  if(!scope||!row)return false;
  try{
    const rows=readAiCareer(scope,storage);
    if(rows.some(r=>r.id===row.id))return false;
    storage.setItem(scope,JSON.stringify([...rows,row]));return true;
  }catch{return false;}
}
// A read-only view over the same archive that drives each AI pilot's Elo.
export function readAiRaceHistory(scope,storage=globalThis.localStorage){
  const knownIds=new Set(),races=[];
  for(const race of readAiCareer(scope,storage).sort((a,b)=>b.at-a.at)){
    if(knownIds.has(race.id))continue;
    knownIds.add(race.id);
    const sorted=race.finishers.slice().sort((a,b)=>a.elapsedMs-b.elapsedMs);
    const best=sorted[0].elapsedMs;
    let position=0,last=null;
    const standings=sorted.map((f,i)=>{
      if(f.elapsedMs!==last)position=i+1;
      last=f.elapsedMs;
      return {...f,position,gapMs:f.elapsedMs-best};
    });
    races.push({...race,standings,player:standings.find(f=>f.id==='human')});
  }
  return races;
}
export function buildAiPilotCareers(races=[],roster=AI_ELO_PILOTS){
  let league=roster.map(p=>({...p}));
  const archive=new Map(roster.map(p=>[p.id,{...p,initialElo:p.elo,results:[]}]));
  const seen=new Set();
  for(const race of races.slice().sort((a,b)=>(a?.at||0)-(b?.at||0))){
    const r=cleanRace(race);
    if(!r||seen.has(r.id))continue;
    seen.add(r.id);
    const sorted=r.finishers.slice().sort((a,b)=>a.elapsedMs-b.elapsedMs);
    const opponents=sorted.filter(f=>f.id!=='human');
    // Keep the player's Elo and online account out of this local AI league.
    const scores=calculateAiRaceElo(league,opponents);
    const before=new Map(league.map(p=>[p.id,p.elo]));
    if(scores.updated)league=scores.league;
    const after=new Map(league.map(p=>[p.id,p.elo]));
    for(const f of opponents)archive.get(f.id)?.results.push({id:r.id,track:r.track,at:r.at,
      position:1+sorted.findIndex(x=>x.elapsedMs===f.elapsedMs),total:sorted.length,
      elapsedMs:f.elapsedMs,before:before.get(f.id),after:after.get(f.id),rated:scores.updated});
  }
  return league.map(p=>{
    const a=archive.get(p.id);
    return {...a,elo:p.elo,wins:a.results.filter(r=>r.position===1).length,
      podiums:a.results.filter(r=>r.position<=3&&r.total>=4).length};
  }).sort((a,b)=>b.elo-a.elo||a.id.localeCompare(b.id));
}
