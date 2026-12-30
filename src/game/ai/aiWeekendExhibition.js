// A local spectator exhibition, completely separate from official events and Elo.
import {AI_ELO_PILOTS} from './craftraceAiEloLeague.js';
import {seedAiWeekendChampionship,submitAiWeekendRaceResult} from './craftraceAiWeekendChampionship.js';

export const AI_EXHIBITION_KEY='tdr2:aiWeekendExhibition:v1';
export const AI_EXHIBITION_RULES=Object.freeze({trackKey:'santa-cruz',carId:'avenir_gripline',laps:3,difficulty:3});
let memory=null,sessionOnly=false;
const storage=()=>{try{return globalThis.localStorage;}catch{return null;}};
const validId=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(id);
const fresh=eventId=>({version:1,bracket:seedAiWeekendChampionship(AI_ELO_PILOTS,eventId),reports:{}});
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
  let state=fresh(saved.bracket.eventId);
  for(const id of Object.keys(saved.reports))state=acceptReport(state,id,saved.reports[id]);
  return state;
 }catch{return null;}
}
export function readAiExhibition(){
 if(!sessionOnly){try{memory=decodeAiExhibition(storage()?.getItem(AI_EXHIBITION_KEY));}catch{sessionOnly=true;}}
 return memory;
}
export function aiExhibitionSessionOnly(){return sessionOnly;}
function save(state){
 memory=state;
 try{const store=storage();if(!store)throw Error('No local storage');store.setItem(AI_EXHIBITION_KEY,JSON.stringify(state));sessionOnly=false;}
 catch{sessionOnly=true;}
 return state;
}
export function startAiExhibition(){
 const current=readAiExhibition();
 if(current&&nextAiExhibitionRace(current))return current;
 return save(fresh('local-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8)));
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
 return{...launch.directorExhibition,pilots:race.pilots.slice(),names:race.pilots.map(id=>state.bracket.seedSnapshot.find(p=>p.id===id).name)};
}
export function recordAiExhibitionRace(context,results){
 const state=readAiExhibition(),race=nextAiExhibitionRace(state);
 if(!race||!context||context.eventId!==state.bracket.eventId||context.raceId!==race.id)throw Error('La manga ya no está disponible.');
 if(!Array.isArray(results)||results.length!==4||new Set(results.map(r=>r.seat)).size!==4||results.some(r=>!Number.isInteger(r.seat)||r.seat<0||r.seat>3||r.aiPilotId!==race.pilots[r.seat]))throw Error('Parrilla incompleta o distinta.');
 return save(acceptReport(state,race.id,results.map(r=>({id:race.pilots[r.seat],elapsedMs:r.elapsedMs,lapTimes:r.lapTimes}))));
}
