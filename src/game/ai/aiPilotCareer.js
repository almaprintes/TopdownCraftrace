import {useAiCareerDisk} from './aiCareerDisk.js';
import {cleanCircuitWorkshopMarker} from './circuitWorkshopRules.js';
import {AI_ELO_PILOTS,calculateAiRaceElo} from './craftraceAiEloLeague.js';

export const LOCAL_AI_PLAYER_START_ELO=1350;
export const LOCAL_AI_ELO_RULE=1;
const HUMAN='human';
const warm=new WeakMap();
const cacheFor=storage=>{let cache=warm.get(storage);if(!cache){cache=new Map();warm.set(storage,cache);}return cache;};
const known=new Set(AI_ELO_PILOTS.map(p=>p.id));
const key=value=>typeof value==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(value);
export const aiCareerKey=(accountId,guestId)=>
  key(accountId)?'tdr2:aiGarageCareer:v1:account:'+accountId:
  key(guestId)?'tdr2:aiGarageCareer:v1:guest:'+guestId:null;
export const newAiRaceId=()=>globalThis.crypto?.randomUUID?.()??'race-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
const ms=value=>Number.isSafeInteger(value)&&value>=1000&&value<=12*60*60*1000;
export const AI_ROUTE_REPETITION_CAP=14;
export const aiRouteKey=value=>typeof value==='string'&&/^[a-z0-9][a-z0-9_-]{0,95}$/i.test(value);
export const aiRouteFamiliarity=repetitions=>Math.log1p(Math.max(0,
  Math.min(AI_ROUTE_REPETITION_CAP,Number(repetitions)||0)))/Math.log1p(AI_ROUTE_REPETITION_CAP);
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
  const routes=value.eloRule===LOCAL_AI_ELO_RULE&&value.unrated!==true&&Array.isArray(value.routes)
    ?[...new Set(value.routes.filter(aiRouteKey))].slice(0,32):[];
  const workshop=cleanCircuitWorkshopMarker(value,routes,finishers);
  // Only fully validated competition laps, never time trial/ghost data.
  const c=value.circuit,human=finishers.find(f=>f.id===HUMAN);
  const circuit=workshop&&c&&key(c.carId)&&['ghost','soft','full'].includes(c.contact)&&
    Array.isArray(c.lapTimes)&&c.lapTimes.length===workshop.laps&&c.lapTimes.every(ms)&&
    Math.abs(c.lapTimes.reduce((a,b)=>a+b,0)-human.elapsedMs)<=workshop.laps
    ?{carId:c.carId,contact:c.contact,lapTimes:[...c.lapTimes]}:null;
  return {id:value.id,at:value.at,track:value.track,finishers,...(circuit?{circuit}:{}),...(workshop?{workshop}:{}),...(routes.length?{routes}:{}),...(value.unrated===true?{unrated:true}:value.eloRule===LOCAL_AI_ELO_RULE?{eloRule:LOCAL_AI_ELO_RULE}:{})};
}
function readLegacyAiCareer(scope,storage=globalThis.localStorage){
  if(!scope)return [];
  try{
    const rows=JSON.parse(storage.getItem(scope)||'[]');
    return Array.isArray(rows)?rows.map(cleanRace).filter(Boolean):[];
  }catch{return [];}
}

export function readAiCareer(scope,storage=globalThis.localStorage){
  const cached=storage&&warm.get(storage)?.get(scope);
  return cached?cached.map(cleanRace).filter(Boolean):readLegacyAiCareer(scope,storage);
}

// Load the same scoped ledger before showing histories, ratings or a rated
// grid. No server traffic. A missing database is not a blank career.
export async function hydrateAiCareer(scope,{storage=globalThis.localStorage,indexedDB=globalThis.indexedDB}={}){
  if(!scope||!indexedDB||!storage)return readAiCareer(scope,storage);
  try{
    const rows=await useAiCareerDisk(scope,readLegacyAiCareer(scope,storage),null,indexedDB);
    cacheFor(storage).set(scope,rows);
  }catch(error){console.warn('[ai-career] read unavailable',error);}
  return readAiCareer(scope,storage);
}

export async function persistAiCareerRace(scope,value,{rated=false,storage=globalThis.localStorage,
  indexedDB=globalThis.indexedDB,activeScope=()=>scope}={}){
  const row=cleanRace(rated?{...value,unrated:false,eloRule:LOCAL_AI_ELO_RULE}:value);
  if(!scope||!row||activeScope()!==scope||!storage)return false;
  // With no IDB support, keep the same legacy contract. Never fork back to
  // a stale local copy after a database transaction fails.
  if(!indexedDB){
    if(readLegacyAiCareer(scope,storage).some(r=>r.id===row.id))return true;
    return saveAiCareerRace(scope,row,storage);
  }
  try{
    const rows=await useAiCareerDisk(scope,readLegacyAiCareer(scope,storage),before=>{
      if(activeScope()!==scope)throw Error('career-owner-changed');
      const known=before.find(r=>r.id===row.id);
      if(known){
        const valid=cleanRace(known);
        if(!valid||JSON.stringify(valid.finishers)!==JSON.stringify(row.finishers))throw Error('career-id-conflict');
        return before;
      }
      return [...before,row];
    },indexedDB);
    cacheFor(storage).set(scope,rows);
    return rows.some(r=>r.id===row.id);
  }catch(error){console.warn('[ai-career] write unavailable',error);return false;}
}

// Records for stock-car AI races are separate from the Contrarreloj/online
// ghost leaderboard. Compare identical course, car, grid and contact mode;
// a flying lap is never compared with the first standing-start lap.
export function readAiCircuitRecord(scope,id,storage=globalThis.localStorage){
  const rows=readAiCareer(scope,storage),race=rows.find(r=>r.id===id);
  if(!race?.circuit||race.eloRule!==LOCAL_AI_ELO_RULE)return null;
  const c=race.circuit,lap=c.lapTimes.length>1?Math.min(...c.lapTimes.slice(1)):null;
  const total=race.finishers.find(f=>f.id===HUMAN).elapsedMs;
  const match=other=>other.circuit&&other.eloRule===LOCAL_AI_ELO_RULE&&other.routes[0]===race.routes[0]&&
    other.circuit.carId===c.carId&&other.circuit.contact===c.contact&&other.finishers.length===race.finishers.length;
  const prior=rows.slice(0,rows.indexOf(race)).filter(match);
  const previousLap=Math.min(Infinity,...prior.filter(r=>r.circuit.lapTimes.length>1).map(r=>Math.min(...r.circuit.lapTimes.slice(1))));
  const previousRace=Math.min(Infinity,...prior.filter(r=>r.circuit.lapTimes.length===c.lapTimes.length).map(r=>r.finishers.find(f=>f.id===HUMAN).elapsedMs));
  return {lap,total,newLap:lap!==null&&lap<previousLap,newRace:total<previousRace,
    bestLap:Math.min(previousLap,lap??Infinity),bestRace:Math.min(previousRace,total)};
}

// The same immutable local ledger supplies per-rival experience. No new
// write path, no credit from practice, replays or reading a result twice.
export function readAiRouteRepetitions(scope,routeKeys,storage=globalThis.localStorage){
  const wanted=new Set(routeKeys.filter(aiRouteKey));
  const result=Object.fromEntries([...wanted].map(route=>[route,{}]));
  const seen=new Set();
  for(const row of readAiCareer(scope,storage)){
    if(row.eloRule!==LOCAL_AI_ELO_RULE||seen.has(row.id))continue;
    seen.add(row.id);
    for(const route of row.routes??[]){
      if(!wanted.has(route))continue;
      for(const {id} of row.finishers){
        if(!known.has(id))continue;
        result[route][id]=Math.min(AI_ROUTE_REPETITION_CAP,(result[route][id]??0)+1);
      }
    }
  }
  return result;
}

// Call only after a real offline game's complete result, never from rankings,
// replay, Track Studio or the human multiplayer bridge. No cloud backup key.
export function saveAiCareerRace(scope,value,storage=globalThis.localStorage){
  const row=cleanRace(value);
  if(!scope||!row)return false;
  try{
    const rows=readLegacyAiCareer(scope,storage);
    if(rows.some(r=>r.id===row.id))return false;
    storage.setItem(scope,JSON.stringify([...rows,row]));return true;
  }catch{return false;}
}
// Only verified local competition finishes opt into a new rules epoch.
export function saveRatedAiCareerRace(scope,value,storage=globalThis.localStorage){
  return saveAiCareerRace(scope,{...value,unrated:false,eloRule:LOCAL_AI_ELO_RULE},storage);
}
export function localAiEloChange(before,after){
  if(!Number.isFinite(before)||!Number.isFinite(after))return null;
  const from=Math.round(before),to=Math.round(after);
  return {before:from,after:to,delta:to-from};
}
export function currentAiPilotRatings(scope,storage=globalThis.localStorage){
  return Object.fromEntries(buildAiPilotCareers(readAiCareer(scope,storage)).map(p=>[p.id,p.elo]));
}
// Display the current human rating from the same ledger as race results.
export function readCurrentPlayerAiElo(scope,storage=globalThis.localStorage){
  const {league}=buildAiCareerLedger(readAiCareer(scope,storage));
  return Math.round(league.find(p=>p.id===HUMAN).elo);
}
export function readAiRaceElo(scope,id,storage=globalThis.localStorage){
  return buildAiCareerLedger(readAiCareer(scope,storage)).results.get(id)??null;
}
// Single ranking for both the race archive and each pilot's result card.
export function classifyAiRaceFinishers(finishers){
  const sorted=finishers.slice().sort((a,b)=>a.elapsedMs-b.elapsedMs);
  const best=sorted[0]?.elapsedMs;
  let position=0,last=null;
  return sorted.map((f,i)=>{
    if(f.elapsedMs!==last)position=i+1;
    last=f.elapsedMs;
    return {...f,position,gapMs:f.elapsedMs-best};
  });
}
// A read-only view over the same archive that drives each AI pilot's Elo.
export function readAiRaceHistory(scope,storage=globalThis.localStorage){
  const knownIds=new Set(),races=[];
  const rows=readAiCareer(scope,storage);
  const {results}=buildAiCareerLedger(rows);
  for(const race of rows.sort((a,b)=>b.at-a.at)){
    if(knownIds.has(race.id))continue;
    knownIds.add(race.id);
    const changes=results.get(race.id);
    const standings=classifyAiRaceFinishers(race.finishers).map(f=>({...f,elo:changes?.get(f.id)??null}));
    races.push({...race,standings,player:standings.find(f=>f.id==='human')});
  }
  return races;
}
function buildAiCareerLedger(races,roster=AI_ELO_PILOTS){
  let league=[...roster.map(p=>({...p})),{id:HUMAN,elo:LOCAL_AI_PLAYER_START_ELO}];
  const archive=new Map(roster.map(p=>[p.id,{...p,initialElo:p.elo,results:[]}]));
  const results=new Map();
  // Preserve the exact old bot-only timeline. Once pilot Elo starts, use
  // append order so clock adjustments cannot reshuffle rated races. Late
  // imports are archival only and never move already-shown Elo.
  const epoch=races.findIndex(r=>r?.eloRule===LOCAL_AI_ELO_RULE);
  const legacy=races.slice(0,epoch<0?races.length:epoch).sort((a,b)=>(a?.at||0)-(b?.at||0));
  const ordered=legacy.concat(epoch<0?[]:races.slice(epoch));
  for(const [index,race] of ordered.entries()){
    const r=cleanRace(race);
    if(!r||results.has(r.id))continue;
    if(r.unrated){results.set(r.id,new Map());continue;}
    const sorted=r.finishers.slice().sort((a,b)=>a.elapsedMs-b.elapsedMs);
    const participants=r.eloRule===LOCAL_AI_ELO_RULE?sorted:sorted.filter(f=>f.id!==HUMAN);
    const before=new Map(league.map(p=>[p.id,p.elo]));
    const scores=epoch>=0&&index>=legacy.length&&!r.eloRule?{updated:false}:calculateAiRaceElo(league,participants,r.eloRule===LOCAL_AI_ELO_RULE
      ?{k:24,ratingDifferenceCap:400}:{});
    if(scores.updated)league=scores.league;
    const after=new Map(league.map(p=>[p.id,p.elo])),changes=new Map();
    for(const f of participants){
      const initial=before.get(f.id),final=after.get(f.id);
      if(scores.updated)changes.set(f.id,localAiEloChange(initial,final));
      archive.get(f.id)?.results.push({id:r.id,track:r.track,at:r.at,
        position:1+sorted.findIndex(x=>x.elapsedMs===f.elapsedMs),total:sorted.length,
        elapsedMs:f.elapsedMs,before:initial,after:final,rated:scores.updated});
    }
    results.set(r.id,changes);
  }
  return {results,league,archive};
}
export function buildAiPilotCareers(races=[],roster=AI_ELO_PILOTS){
  const {league,archive}=buildAiCareerLedger(races,roster);
  return league.filter(p=>p.id!==HUMAN).map(p=>{
    const a=archive.get(p.id);
    return {...a,elo:p.elo,wins:a.results.filter(r=>r.position===1).length,
      podiums:a.results.filter(r=>r.position<=3&&r.total>=4).length};
  }).sort((a,b)=>b.elo-a.elo||a.id.localeCompare(b.id));
}
