// Device-local weekend events: spectator or player, never official Elo/rewards.
import {AI_ELO_PILOTS} from './craftraceAiEloLeague.js';
import {seedAiWeekendChampionship,submitAiWeekendRaceResult} from './craftraceAiWeekendChampionship.js';
import {readExhibitionDisk,writeExhibitionDisk} from './aiWeekendExhibitionDisk.js';
import {exhibitionGridPilots} from './aiWeekendExhibitionGrid.js';

export const AI_EXHIBITION_KEY='tdr2:aiWeekendExhibition:v1';
export const AI_EXHIBITION_PLAYER_KEY='tdr2:aiWeekendPlayer:v1';
export const AI_EXHIBITION_RULES=Object.freeze({trackKey:'santa-cruz',carId:'avenir_gripline',laps:3,difficulty:3});
export const AI_EXHIBITION_HUMAN='human';
const modeOf=mode=>mode==='player'?'player':'spectator';
const states=Object.fromEntries(['spectator','player'].map(mode=>[mode,{memory:null,initialized:false,sessionOnly:false,hydration:null,pending:Promise.resolve(true)}]));
let activeMode='spectator';
export const getAiExhibitionMode=()=>activeMode;
export function selectAiExhibitionMode(mode){activeMode=modeOf(mode);return activeMode;}
const dataMode=state=>modeOf(state?.mode);
const diskKey=mode=>mode==='player'?'player':'active';
const localKey=mode=>mode==='player'?AI_EXHIBITION_PLAYER_KEY:AI_EXHIBITION_KEY;
const disk=()=>{try{return globalThis.indexedDB;}catch{return null;}};
const storage=()=>{try{return globalThis.localStorage;}catch{return null;}};
const eventCreated=id=>Number.parseInt(String(id||'').split('-')[1],36)||0;
const validId=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(id);
const fresh=(eventId,pilots=AI_ELO_PILOTS,mode='spectator')=>({version:1,...(mode==='player'?{mode:'player'}:{}),bracket:seedAiWeekendChampionship(pilots,eventId),reports:{}});
function participantRoster(pilots,human){
 if(!Array.isArray(pilots)||pilots.length!==16||new Set(pilots.map(p=>p.id)).size!==16||
    pilots.some(p=>!AI_ELO_PILOTS.some(known=>known.id===p.id)||!Number.isFinite(p.elo)||p.elo<0)||
    !human||!Number.isFinite(human.elo)||human.elo<0)throw Error('Parrilla local incompleta.');
 return [...pilots].sort((a,b)=>b.elo-a.elo||a.id.localeCompare(b.id)).slice(0,15)
   .concat({id:AI_EXHIBITION_HUMAN,name:String(human.name||'Tú').slice(0,40),elo:human.elo});
}
const readyRaces=state=>state?.bracket?.races?.filter(r=>r.pilots?.length===4&&r.results===null)||[];
export function nextAiExhibitionRace(state){
 // Always follow the published bracket in both modes. The player runs
 // their own heat only when its scheduled turn arrives.
 return readyRaces(state)[0]||null;
}
export function aiExhibitionPlayerStatus(state){
 if(dataMode(state)!=='player'||!state)return null;
 const races=state.bracket.races.filter(r=>r.pilots?.includes(AI_EXHIBITION_HUMAN));
 const last=races.filter(r=>r.results).at(-1);
 if(last){
  const pos=last.results.findIndex(r=>r.id===AI_EXHIBITION_HUMAN)+1;
  if(last.stage==='final')return pos===1?'champion':'finalist';
  if(pos>2)return 'eliminated';
 }
 return 'active';
}
function acceptReport(state,raceId,rows,{restore=false}={}){
 const next=nextAiExhibitionRace(state);
 // DEV 1.4.449 prioritized the human heat. Permit that already recorded
 // ordering only while restoring, without ever scheduling a new heat early.
 const legacy=restore&&dataMode(state)==='player'
   ?readyRaces(state).find(r=>r.pilots.includes(AI_EXHIBITION_HUMAN)):null;
 const race=next?.id===raceId?next:legacy?.id===raceId?legacy:null;
 if(!race)throw Error('Esta manga no está pendiente.');
 if(!Array.isArray(rows)||rows.length!==4||rows.some(row=>!Array.isArray(row?.lapTimes)||row.lapTimes.length!==AI_EXHIBITION_RULES.laps||row.lapTimes.some(t=>!Number.isInteger(t)||t<=0)||row.elapsedMs!==row.lapTimes.reduce((sum,t)=>sum+t,0)))throw Error('Cronometraje incompleto.');
 const report=rows.map(({id,elapsedMs,lapTimes})=>({id,elapsedMs,lapTimes:lapTimes.slice()})).sort((a,b)=>a.elapsedMs-b.elapsedMs);
 return{...state,bracket:submitAiWeekendRaceResult(state.bracket,raceId,report),reports:{...state.reports,[raceId]:report}};
}
export function decodeAiExhibition(raw){
 try{
  const saved=typeof raw==='string'?JSON.parse(raw):raw;
  if(saved?.version!==1||!validId(saved.bracket?.eventId)||!saved.reports||typeof saved.reports!=='object')return null;
  const mode=dataMode(saved),pilots=saved.bracket.seedSnapshot||AI_ELO_PILOTS;
  if(!Array.isArray(pilots)||pilots.filter(p=>p.id===AI_EXHIBITION_HUMAN).length!==(mode==='player'?1:0)||
     pilots.some(p=>p.id!==AI_EXHIBITION_HUMAN&&!AI_ELO_PILOTS.some(known=>known.id===p.id)))return null;
  let state=fresh(saved.bracket.eventId,pilots,mode);
  for(const id of Object.keys(saved.reports))state=acceptReport(state,id,saved.reports[id],{restore:true});
  return state;
 }catch{return null;}
}
function preferredState(first,second){
 if(!first)return second;if(!second)return first;
 const a=first.bracket.eventId,b=second.bracket.eventId;
 if(a!==b)return eventCreated(a)>eventCreated(b)||(eventCreated(a)===eventCreated(b)&&a>b)?first:second;
 const aa=Object.keys(first.reports),bb=Object.keys(second.reports);
 const shared=aa.slice(0,Math.min(aa.length,bb.length));
 if(shared.some(id=>JSON.stringify(first.reports[id])!==JSON.stringify(second.reports[id])))return first;
 return aa.length>=bb.length?first:second;
}
function includesState(stored,wanted){return stored?.bracket?.eventId===wanted.bracket.eventId&&Object.keys(wanted.reports).every(id=>JSON.stringify(stored.reports[id])===JSON.stringify(wanted.reports[id]));}
function decodeMode(raw,mode){const state=decodeAiExhibition(raw);return state&&dataMode(state)===mode?state:null;}
function readLocal(mode){
 try{return decodeMode(storage()?.getItem(localKey(mode)),mode);}catch{return null;}
}
export function readAiExhibition(mode=activeMode){
 mode=modeOf(mode);const slot=states[mode];
 if(!slot.initialized){slot.memory=readLocal(mode);slot.initialized=true;}
 return slot.memory;
}
export function aiExhibitionSessionOnly(mode=activeMode){return states[modeOf(mode)].sessionOnly;}
function saveLocal(state,mode){
 const slot=states[mode];
 try{
  const store=storage();if(!store)throw Error('No local storage');
  const selected=preferredState(readLocal(mode),state);
  store.setItem(localKey(mode),JSON.stringify(selected));
  if(slot.memory===state){slot.memory=selected;slot.sessionOnly=false;}return includesState(selected,state);
 }catch{if(slot.memory===state)slot.sessionOnly=true;return false;}
}
function enqueueSave(state,mode){
 const slot=states[mode],idb=disk();
 if(!idb){const ok=saveLocal(state,mode);slot.pending=Promise.resolve(ok);return slot.pending;}
 slot.pending=slot.pending.catch(()=>false).then(async()=>{
  try{
   const stored=await writeExhibitionDisk(idb,state,(old,next)=>preferredState(decodeMode(old,mode),next),diskKey(mode));
   if(slot.memory===state){slot.memory=stored;slot.sessionOnly=false;}
   return includesState(stored,state);
  }catch{return saveLocal(state,mode);}
 });
 return slot.pending;
}
export async function hydrateAiExhibition(mode=activeMode){
 mode=modeOf(mode);readAiExhibition(mode);const slot=states[mode];
 if(slot.hydration)return slot.hydration;
 slot.hydration=(async()=>{
  await slot.pending;
  const idb=disk();
  if(!idb)return slot.memory;
  try{
   const fromDisk=decodeMode(await readExhibitionDisk(idb,diskKey(mode)),mode);
   const best=preferredState(fromDisk,slot.memory);
   slot.memory=best;
   if(best&&best!==fromDisk)await enqueueSave(best,mode);
   else if(fromDisk)slot.sessionOnly=false;
  }catch{if(slot.memory&&!readLocal(mode))slot.sessionOnly=true;}
  return slot.memory;
 })();
 try{return await slot.hydration;}finally{slot.hydration=null;}
}
export function flushAiExhibition(mode=activeMode){return states[modeOf(mode)].pending;}
export function retryAiExhibitionSave(mode=activeMode){mode=modeOf(mode);const state=states[mode].memory;return state?enqueueSave(state,mode):Promise.resolve(true);}
function save(state){const mode=dataMode(state),slot=states[mode];slot.memory=state;slot.initialized=true;enqueueSave(state,mode);return state;}
export function startAiExhibition(pilots=AI_ELO_PILOTS,{mode=activeMode,human=null}={}){
 mode=modeOf(mode);
 const current=readAiExhibition(mode);
 if(current&&nextAiExhibitionRace(current))return current;
 const roster=mode==='player'?participantRoster(pilots,human):pilots;
 return save(fresh('local-'+Math.max(Date.now(),eventCreated(current?.bracket?.eventId)+1).toString(36)+'-'+Math.random().toString(36).slice(2,8),roster,mode));
}
export function aiExhibitionLaunch(state){
 const race=nextAiExhibitionRace(state);if(!race)return null;
 const {trackKey,carId,laps,difficulty}=AI_EXHIBITION_RULES,mode=dataMode(state);
 const context={eventId:state.bracket.eventId,raceId:race.id,...(mode==='player'?{mode:'player'}:{})};
 if(mode==='player'&&race.pilots.includes(AI_EXHIBITION_HUMAN)){
  const grid=exhibitionGridPilots(context.eventId,race.id,race.pilots);
  const offlineFourRace={trackKey,carId,laps,difficulty,capacity:4,rated:false,contact:'ghost',
    humanSeat:grid.indexOf(AI_EXHIBITION_HUMAN),seed:context.eventId+'-'+race.id};
  return {trackKey,carId,gameMode:'offline-ai',testMode:true,offlineFourRace,directorExhibition:context};
 }
 return{trackKey,carId,gameMode:'director',testMode:true,directorPreview:true,directorLaps:laps,directorAiDifficulty:difficulty,directorExhibition:context};
}
export function resolveAiExhibitionLaunch(data){
 if(!data?.directorExhibition)return null;
 const mode=modeOf(data.directorExhibition.mode),state=readAiExhibition(mode),launch=aiExhibitionLaunch(state);
 if(!launch||Object.keys(launch.directorExhibition).some(key=>data.directorExhibition[key]!==launch.directorExhibition[key])||
    ['trackKey','carId','gameMode','testMode','directorPreview','directorLaps','directorAiDifficulty'].some(key=>data[key]!==launch[key]))return null;
 if(launch.offlineFourRace&&(!data.offlineFourRace||Object.keys(launch.offlineFourRace).some(k=>data.offlineFourRace[k]!==launch.offlineFourRace[k])||data.offlineFourRace.draftTest===true))return null;
 const race=nextAiExhibitionRace(state),pilots=exhibitionGridPilots(state.bracket.eventId,race.id,race.pilots);
 const snapshot=new Map(state.bracket.seedSnapshot.map(p=>[p.id,p]));
 return{...launch.directorExhibition,pilots,names:pilots.map(id=>snapshot.get(id).name),
   ratings:Object.fromEntries(state.bracket.seedSnapshot.map(p=>[p.id,p.elo])),
   ...(launch.offlineFourRace?{humanSeat:launch.offlineFourRace.humanSeat}:{})};
}
export function recordAiExhibitionRace(context,results){
 const mode=modeOf(context?.mode),state=readAiExhibition(mode),race=nextAiExhibitionRace(state);
 if(!race||!context||context.eventId!==state.bracket.eventId||context.raceId!==race.id)throw Error('La manga ya no está disponible.');
 const grid=exhibitionGridPilots(state.bracket.eventId,race.id,race.pilots);
 if(!Array.isArray(results)||results.length!==4||new Set(results.map(r=>r.seat)).size!==4||results.some(r=>!Number.isInteger(r.seat)||r.seat<0||r.seat>3||r.aiPilotId!==grid[r.seat]))throw Error('Parrilla incompleta o distinta.');
 return save(acceptReport(state,race.id,results.map(r=>({id:grid[r.seat],elapsedMs:r.elapsedMs,lapTimes:r.lapTimes}))));
}
