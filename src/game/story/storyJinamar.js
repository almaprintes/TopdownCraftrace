import {getJinamarVenue} from '../jinamar/nativeVenueData.js';
import {simulateJinamarAiHeat} from '../jinamar/storyAiHeat.js';
import {storyDriver,storyDriverKey,storyStandings} from './storyLeague.js';
import {STORY_SEASON_LENGTH} from './storyState.js';

export const STORY_JINAMAR_AFTER=5;
// Standard seeded bracket: 1 and 2 can meet only in the final.
export const STORY_JINAMAR_SEEDS=Object.freeze([[1,16],[8,9],[4,13],[5,12],[2,15],[7,10],[3,14],[6,11]].map(Object.freeze));
export const STORY_JINAMAR_ROUND_NAMES=['Octavos','Cuartos','Semifinales','Final'];
export const storyJinamarSeason=s=>Math.floor(s.eventNumber/STORY_SEASON_LENGTH)+1;
export function buildStoryJinamar(s,season=storyJinamarSeason(s)){
 const cutoff=(season-1)*STORY_SEASON_LENGTH+STORY_JINAMAR_AFTER;
 const midpoint=s.results.find(r=>r.season===season&&r.event===cutoff-1);
 if(!midpoint||s.eventNumber<cutoff)return null;
 const ratings=new Map(midpoint.rows.map(row=>[row.id==='human'?'human:'+midpoint.generation:row.id,row.after]));
 const seeds=storyStandings(s,season,{before:cutoff})
   .filter(row=>row.starts>0).slice(0,16).map((row,i)=>{
    const p=storyDriver(s,row.id);
    return {seed:i+1,id:row.id,name:row.name,elo:ratings.get(row.id)??p?.elo??1350,style:p?.style??''};
   });
 if(seeds.length!==16)return null;
 return {season,seeds,heats:{},champion:null,format:2};
}
const saved=s=>s.jinamarSpecials??{};
export function currentStoryJinamar(s,season=storyJinamarSeason(s)){
 const legacy=saved(s)[season];
 if(!legacy)return buildStoryJinamar(s,season);
 if(legacy.format===2)return legacy;
 // Old non-played estimates used one-pass totals and skipped ahead. Keep all
 // driven heats and their dependencies; clear only unplayed future rounds in
 // a running bracket, plus estimates in the last played round so they can be
 // resimulated correctly. Completed championships keep their winners.
 const played=Object.entries(legacy.heats).filter(([,h])=>!h.simulated);
 const cap=legacy.champion?3:Math.max(0,...played.map(([key])=>Number(key.split(':')[0])))-1;
 const heats=Object.fromEntries(Object.entries(legacy.heats).filter(([key,h])=>!h.simulated||Number(key.split(':')[0])<=cap)
  .map(([key,h])=>[key,h.simulated?{...h,times:h.times.map(ms=>ms==null?null:ms*2),timing:'legacy-two-pass'}:h]));
 return {...legacy,heats,format:2};
}
export function jinamarBracket(t){
 if(!t)return [];
 let seats=STORY_JINAMAR_SEEDS.map(pair=>pair.map(seed=>t.seeds[seed-1]?.id));
 return [8,4,2,1].map((n,round)=>{
  const heats=Array.from({length:n},(_,i)=>{
   const key=round+':'+i;
   return {round,key,half:round===3?null:i<n/2?'A':'B',ids:seats[i],result:t.heats[key]??null};
  });
  seats=Array.from({length:n/2},(_,i)=>[heats[2*i]?.result?.winner,heats[2*i+1]?.result?.winner]);
  return heats;
 });
}
export function jinamarAiHeatInput(s,t,h){
 return {venue:getJinamarVenue(),pilots:h.ids.map(id=>t.seeds.find(r=>r.id===id)),seed:s.id+':'+t.season+':'+h.key};
}
const currentPlayer=s=>storyDriverKey(s.human);
const dueHuman=(s,h)=>h.ids.includes(currentPlayer(s));
const ready=h=>!h.result&&h.ids.every(Boolean);
const token=(s,t,h)=>s.id+':jinamar:'+t.season+':'+s.human.generation+':'+h.key;
export const jinamarActiveRound=t=>jinamarBracket(t).findIndex(round=>round.some(h=>!h.result));
export function nextStoryJinamarHumanHeat(s,t=currentStoryJinamar(s)){
 const round=jinamarActiveRound(t);
 const h=jinamarBracket(t)[round]?.find(h=>ready(h)&&dueHuman(s,h));
 const rival=h&&t.seeds.find(r=>r.id===h.ids.find(id=>id!==currentPlayer(s)));
 return rival?{h,rival,token:token(s,t,h)}:null;
}
export function pendingStoryJinamarAiHeats(s,t=currentStoryJinamar(s)){
 const round=jinamarActiveRound(t);
 return (jinamarBracket(t)[round]??[]).filter(h=>ready(h)&&!dueHuman(s,h));
}
export function simulateStoryJinamar(s,season=storyJinamarSeason(s),expectedRound=null){
 const t=currentStoryJinamar(s,season),round=jinamarActiveRound(t);
 if(!t||t.champion||season!==storyJinamarSeason(s)||round<0||(expectedRound!==null&&round!==expectedRound)||nextStoryJinamarHumanHeat(s,t))return null;
 const pending=pendingStoryJinamarAiHeats(s,t);
 if(!pending.length)return null;
 const next={...t,heats:{...t.heats}};
 for(const h of pending){
  const result=simulateJinamarAiHeat(jinamarAiHeatInput(s,next,h));
  if(!result)return null; // No fabricated time or partially saved round.
  next.heats[h.key]=result;
  if(round===3)next.champion=next.heats[h.key].winner;
 }
 return {...s,jinamarSpecials:{...saved(s),[season]:next}};
}
export function recordStoryJinamarHeat(s,expected,{humanMs,rivalMs,rivalDnf=false,playerWon}={}){
 const t=currentStoryJinamar(s),next=nextStoryJinamarHumanHeat(s,t);
 const validMs=ms=>Number.isSafeInteger(ms)&&ms>=1000&&ms<=900000;
 if(!next||next.token!==expected||!validMs(humanMs)||(!rivalDnf&&!validMs(rivalMs)))return null;
 const h=next.h,player=currentPlayer(s);
 const times=h.ids.map(id=>id===player?humanMs:rivalDnf?null:rivalMs);
 // Retain the physical winner when the times round to the same millisecond.
 // The native clock awards an exact (unrounded) tie to lane A.
 const playerFirst=rivalDnf||humanMs<rivalMs||(humanMs===rivalMs&&playerWon!==false);
 if(typeof playerWon==='boolean'&&playerWon!==playerFirst)return null;
 const winner=playerFirst?player:next.rival.id;
 const result={winner,times,simulated:false};
 const tournament={...t,heats:{...t.heats,[h.key]:result},champion:h.round===3?winner:null};
 return {...s,jinamarSpecials:{...saved(s),[t.season]:tournament}};
}
