import {LEGACY_CIRCUIT_IDS} from '../tracks/classicCircuitIds.js';
import {cleanWorkshopReceipt,competitionWorkshopReceipt} from '../garage/competitionWorkshopReceipts.js';
import {AI_ELO_PILOTS} from '../ai/craftraceAiEloLeague.js';
export const GP_CAR='helix_spark';
export const GP_QUAL_LAPS=3;
export const GP_RACE_LAPS=5;
export const GP_TRACKS=Object.freeze(['karting-canarias-4096','circuito-atlantico','karting-americas',
  'karting-tenerife-horario','santa-cruz','siete-picos']);
const classicCalendarEnabled=typeof __TDR_PROD_BUILD__==='undefined'||!__TDR_PROD_BUILD__;
const extendedCalendar=classicCalendarEnabled?[...LEGACY_CIRCUIT_IDS,...GP_TRACKS]:GP_TRACKS;
const DAY=86400000;
const anchor=Date.UTC(2026,11,7);
const format=new Intl.DateTimeFormat('en-CA',{timeZone:'Atlantic/Canary',year:'numeric',month:'2-digit',day:'2-digit'});
const ids=new Set(['human',...AI_ELO_PILOTS.map(p=>p.id)]);
const mod=(n,d)=>(n%d+d)%d;
const dateOnly=time=>new Date(time).toISOString().slice(0,10);
export function weeklyGpWeek(now=Date.now()){
  const parts=Object.fromEntries(format.formatToParts(now).filter(p=>p.type!=='literal').map(p=>[p.type,+p.value]));
  const localDay=Date.UTC(parts.year,parts.month-1,parts.day);
  const number=Math.floor((localDay-anchor)/(7*DAY));
  const monday=anchor+number*7*DAY;
  return {id:dateOnly(monday),until:dateOnly(monday+6*DAY),trackKey:!classicCalendarEnabled||number<GP_TRACKS.length?GP_TRACKS[mod(number,GP_TRACKS.length)]:extendedCalendar[mod(number-GP_TRACKS.length,extendedCalendar.length)]};
}
export function gpIdentity(week){return 'gp-'+week.id+'-'+week.trackKey;}
const key=scope=>scope&&'tdr2:weeklyGp:v1:'+scope;
const isMs=n=>Number.isSafeInteger(n)&&n>=1000&&n<=7200000;
function rowsAreValid(rows,field){
 return Array.isArray(rows)&&rows.length===17&&new Set(rows.map(r=>r?.id)).size===17&&
  rows.every(r=>ids.has(r.id)&&isMs(r[field]));
}
export function validWeeklyGpLedger(ledger){
 if(!ledger||Array.isArray(ledger)||typeof ledger!=='object')return {};
 return Object.fromEntries(Object.entries(ledger).filter(([id,e])=>
  /^\d{4}-\d{2}-\d{2}$/.test(id)&&e?.week?.id===id&&extendedCalendar.includes(e.week.trackKey)&&
  rowsAreValid(e.qualifying,'lapMs')&&(!e.race||rowsAreValid(e.race,'elapsedMs'))));
}
export function readWeeklyGp(scope,storage){
 try{return validWeeklyGpLedger(JSON.parse((storage??globalThis.localStorage)?.getItem(key(scope))||'{}'));}
 catch{return {};}
}
export function writeWeeklyGp(scope,ledger,storage=globalThis.localStorage){
 storage.setItem(key(scope),JSON.stringify(ledger));
}
export function gpGridFromQualifying(entry){
 if(!rowsAreValid(entry?.qualifying,'lapMs'))return null;
 const order=entry.qualifying;
 return {humanSeat:order.findIndex(r=>r.id==='human'),
   aiIds:Object.fromEntries(order.flatMap((r,i)=>r.id==='human'?[]:[[i,r.id]]))};
}
export function gpBestLap(times){
 const laps=times?.slice(1).filter(isMs);
 return laps?.length?Math.min(...laps):null;
}
export function gpRoundConfig(week,phase,entry){
 if(phase==='race'&&(!entry||entry.race||!gpGridFromQualifying(entry)))return null;
 if(phase==='qualifying'&&entry)return null; // one scored qualifying session per week
 if(!['race','qualifying'].includes(phase))return null;
 return {trackKey:week.trackKey,carId:GP_CAR,capacity:17,rated:true,difficulty:3,
  seed:gpIdentity(week),contact:phase==='qualifying'?'ghost':'soft',
  humanSeat:phase==='qualifying'?0:gpGridFromQualifying(entry).humanSeat,
  laps:phase==='qualifying'?GP_QUAL_LAPS:GP_RACE_LAPS};
}
export function weeklyGpWorkshopReceipt(entry){
 const receipt=cleanWorkshopReceipt(entry?.workshop);
 if(!entry?.race||receipt?.kind!=='weekly-gp'||receipt.id!=='weekly-gp:'+gpIdentity(entry.week))return null;
 return receipt;
}
export function buildWeeklyGpEntry({week,phase,rows,workshopVersion},ledger){
 if(!week||typeof week.id!=='string')return null;
 const noon=Date.parse(week.id+'T12:00:00Z');
 if(!Number.isFinite(noon))return null;
 const expected=weeklyGpWeek(noon);
 if(week.id!==expected.id||week.until!==expected.until||week.trackKey!==expected.trackKey)return null;
 const prior=ledger[week.id];
 const config=gpRoundConfig(week,phase,prior);
 if(!config||(prior&&prior.week.trackKey!==week.trackKey)||!Array.isArray(rows)||
   rows.some(row=>!Array.isArray(row?.lapTimes)||row.lapTimes.length!==config.laps||!row.lapTimes.every(isMs)))return null;
 const time=phase==='qualifying'?'lapMs':'elapsedMs';
 const standings=rows.map(({id,lapTimes,seat})=>({id,[time]:phase==='qualifying'?
   gpBestLap(lapTimes):lapTimes.reduce((a,b)=>a+b,0),seat}));
 if(!rowsAreValid(standings,time)||standings.some(r=>!Number.isInteger(r.seat)||r.seat<0||r.seat>16)||
   new Set(standings.map(r=>r.seat)).size!==17||
   (phase==='race'&&standings.some(r=>prior.qualifying[r.seat]?.id!==r.id)))return null;
 standings.sort((a,b)=>a[time]-b[time]||a.seat-b.seat);
 if(phase==='qualifying')return {week,qualifying:standings};
 const next={...prior,race:standings};
 // Seal only new, validated race finishes in the same write as the classification.
 if(workshopVersion===1){
  const human=standings.find(row=>row.id==='human');
  next.workshop=competitionWorkshopReceipt('weekly-gp',gpIdentity(week),human.elapsedMs,
   standings.filter(row=>row!==human).map(row=>row.elapsedMs),GP_RACE_LAPS*90000);
 }
 return next;
}
export function acceptWeeklyGp({scope,week,phase,rows,storage=globalThis.localStorage}){
 if(!scope||!storage)return null;
 const ledger=readWeeklyGp(scope,storage),next=buildWeeklyGpEntry({week,phase,rows},ledger);
 if(!next)return null;
 writeWeeklyGp(scope,{...ledger,[week.id]:next},storage);
 return next;
}
