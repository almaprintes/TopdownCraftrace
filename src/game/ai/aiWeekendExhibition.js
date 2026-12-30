// A local spectator exhibition, completely separate from official events and Elo.
import {AI_ELO_PILOTS} from './craftraceAiEloLeague.js';
import {seedAiWeekendChampionship,submitAiWeekendRaceResult} from './craftraceAiWeekendChampionship.js';
import {readExhibitionDisk,writeExhibitionDisk} from './aiWeekendExhibitionDisk.js';
import {exhibitionGridPilots} from './aiWeekendExhibitionGrid.js';

export const AI_EXHIBITION_KEY='tdr2:aiWeekendExhibition:v1';
export const AI_EXHIBITION_RULES=Object.freeze({trackKey:'santa-cruz',carId:'avenir_gripline',laps:3,difficulty:3});
let memory=null,initialized=false,sessionOnly=false,hydration=null,pending=Promise.resolve(true);
const disk=()=>{try{return globalThis.indexedDB;}catch{return null;}};
const storage=()=>{try{return globalThis.localStorage;}catch{return null;}};
const eventCreated=id=>Number.parseInt(String(id||'').split('-')[1],36)||0;
const validId=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(id);
const fresh=(eventId,pilots=AI_ELO_PILOTS)=>({version:1,bracket:seedAiWeekendChampionship(pilots,eventId),reports:{}});
export function nextAiExhibitionRace(state){
 return state?.bracket?.races?.find(r=>r.pilots?.length===4&&r.results===null)||null;
}
function acceptReport(state,raceId,rows){
 const race=nextAiExhibitionRace(state);
 if(!race||race.id!==raceId)throw Error('Esta manga no está pendiente.');
 if(!Array.isArray(rows)||rows.length!==4||rows.some(row=>!Array.isArray(row?.lapTimes)||row.lapTimes.length!==AI_EXHIBITION_RULES.laps||row.lapTimes.some(t=>!Number.isInteger(t)||t<=0)||row.elapsedMs!==row.lapTimes.reduce((sum,t)=>sum+t,0)))throw Error('Cronometraje incompleto.');
 const report=rows.map(({id,elapsedMs,lapTimes})=>({id,elapsedMs,lapTimes:lapTimes.slice()})).sort((a,b)=>a.elapsedMs-b.elapsedMs);
 return{...state,bracket:submitAiWeekendRaceResult(state.bracket,raceId,report),reports:{...state.reports,[raceId]:report}};
}
// Replay saved timings into the bracket: stale or corrupted data cannot advance a heat.
export function decodeAiExhibition(raw){
 try{
  const saved=typeof raw==='string'?JSON.parse(raw):raw;
  if(saved?.version!==1||!validId(saved.bracket?.eventId)||!saved.reports||typeof saved.reports!=='object')return null;
  let state=fresh(saved.bracket.eventId,saved.bracket.seedSnapshot||AI_ELO_PILOTS);
  for(const id of Object.keys(saved.reports))state=acceptReport(state,id,saved.reports[id]);
  return state;
 }catch{return null;}
}
// Within one event, only a valid extension of existing measured heats may win.
// Different events are ordered by the timestamp already embedded in their ID.
function preferredState(first,second){
 if(!first)return second;if(!second)return first;
 const a=first.bracket.eventId,b=second.bracket.eventId;
 if(a!==b){
  return eventCreated(a)>eventCreated(b)||(eventCreated(a)===eventCreated(b)&&a>b)?first:second;
 }
 const aa=Object.keys(first.reports),bb=Object.keys(second.reports);
 const shared=aa.slice(0,Math.min(aa.length,bb.length));
 if(shared.some(id=>JSON.stringify(first.reports[id])!==JSON.stringify(second.reports[id])))return first;
 return aa.length>=bb.length?first:second;
}
function includesState(stored,wanted){return stored?.bracket?.eventId===wanted.bracket.eventId&&Object.keys(wanted.reports).every(id=>JSON.stringify(stored.reports[id])===JSON.stringify(wanted.reports[id]));}
function readLocal(){
 try{return decodeAiExhibition(storage()?.getItem(AI_EXHIBITION_KEY));}catch{return null;}
}
export function readAiExhibition(){
 if(!initialized){memory=readLocal();initialized=true;}
 return memory;
}
export function aiExhibitionSessionOnly(){return sessionOnly;}
function saveLocal(state){
 try{
  const store=storage();if(!store)throw Error('No local storage');
  const selected=preferredState(readLocal(),state);
  store.setItem(AI_EXHIBITION_KEY,JSON.stringify(selected));
  if(memory===state){memory=selected;sessionOnly=false;}return includesState(selected,state);
 }catch{if(memory===state)sessionOnly=true;return false;}
}
function enqueueSave(state){
 const idb=disk();
 if(!idb){const ok=saveLocal(state);pending=Promise.resolve(ok);return pending;}
 pending=pending.catch(()=>false).then(async()=>{
  try{
   const stored=await writeExhibitionDisk(idb,state,(old,next)=>preferredState(decodeAiExhibition(old),next));
   if(memory===state){memory=stored;sessionOnly=false;}
   return includesState(stored,state);
  }catch{return saveLocal(state);}
 });
 return pending;
}
export async function hydrateAiExhibition(){
 readAiExhibition();
 if(hydration)return hydration;
 hydration=(async()=>{
  await pending;
  const idb=disk();
  if(!idb)return memory;
  try{
   const fromDisk=decodeAiExhibition(await readExhibitionDisk(idb));
   const best=preferredState(fromDisk,memory);
   memory=best;
   if(best&&best!==fromDisk)await enqueueSave(best);
   else if(fromDisk)sessionOnly=false;
  }catch{if(memory&&!readLocal())sessionOnly=true;}
  return memory;
 })();
 try{return await hydration;}finally{hydration=null;}
}
export function flushAiExhibition(){return pending;}
export function retryAiExhibitionSave(){return memory?enqueueSave(memory):Promise.resolve(true);}
function save(state){memory=state;initialized=true;enqueueSave(state);return state;}
export function startAiExhibition(pilots=AI_ELO_PILOTS){
 const current=readAiExhibition();
 if(current&&nextAiExhibitionRace(current))return current;
 return save(fresh('local-'+Math.max(Date.now(),eventCreated(current?.bracket?.eventId)+1).toString(36)+'-'+Math.random().toString(36).slice(2,8),pilots));
}
export function aiExhibitionLaunch(state){
 const race=nextAiExhibitionRace(state);if(!race)return null;
 const {trackKey,carId,laps,difficulty}=AI_EXHIBITION_RULES;
 return{trackKey,carId,gameMode:'director',testMode:true,directorPreview:true,directorLaps:laps,directorAiDifficulty:difficulty,
  directorExhibition:{eventId:state.bracket.eventId,raceId:race.id}};
}
export function resolveAiExhibitionLaunch(data){
 if(!data?.directorExhibition)return null;
 const state=readAiExhibition(),launch=aiExhibitionLaunch(state);
 if(!launch||Object.keys(launch.directorExhibition).some(key=>data.directorExhibition[key]!==launch.directorExhibition[key])||['trackKey','carId','gameMode','testMode','directorPreview','directorLaps','directorAiDifficulty'].some(key=>data[key]!==launch[key]))return null;
 const race=nextAiExhibitionRace(state);
 const pilots=exhibitionGridPilots(state.bracket.eventId,race.id,race.pilots);
 const snapshot=new Map(state.bracket.seedSnapshot.map(p=>[p.id,p]));
 return{...launch.directorExhibition,pilots,names:pilots.map(id=>snapshot.get(id).name),ratings:Object.fromEntries(state.bracket.seedSnapshot.map(p=>[p.id,p.elo]))};
}
export function recordAiExhibitionRace(context,results){
 const state=readAiExhibition(),race=nextAiExhibitionRace(state);
 if(!race||!context||context.eventId!==state.bracket.eventId||context.raceId!==race.id)throw Error('La manga ya no está disponible.');
 const grid=exhibitionGridPilots(state.bracket.eventId,race.id,race.pilots);
 if(!Array.isArray(results)||results.length!==4||new Set(results.map(r=>r.seat)).size!==4||results.some(r=>!Number.isInteger(r.seat)||r.seat<0||r.seat>3||r.aiPilotId!==grid[r.seat]))throw Error('Parrilla incompleta o distinta.');
 return save(acceptReport(state,race.id,results.map(r=>({id:grid[r.seat],elapsedMs:r.elapsedMs,lapTimes:r.lapTimes}))));
}
