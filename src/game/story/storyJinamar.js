import {storyDriver,storyDriverKey,storyStandings} from './storyLeague.js';
import {STORY_SEASON_LENGTH} from './storyState.js';

export const STORY_JINAMAR_AFTER=5;
// Standard seeded bracket: 1 and 2 can meet only in the final.
export const STORY_JINAMAR_SEEDS=Object.freeze([[1,16],[8,9],[4,13],[5,12],[2,15],[7,10],[3,14],[6,11]].map(Object.freeze));
export const STORY_JINAMAR_ROUND_NAMES=['Octavos','Cuartos','Semifinales','Final'];
export const storyJinamarSeason=s=>Math.floor(s.eventNumber/STORY_SEASON_LENGTH)+1;
const hash=value=>{
 let h=2166136261;
 for(const c of value)h=Math.imul(h^c.charCodeAt(0),16777619);
 return h>>>0;
};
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
 return {season,seeds,heats:{},champion:null};
}
const saved=s=>s.jinamarSpecials??{};
export function currentStoryJinamar(s,season=storyJinamarSeason(s)){
 return saved(s)[season]??buildStoryJinamar(s,season);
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
function simTime(s,t,p,heat){
 const form=(hash(s.id+':'+t.season+':'+heat+':'+p.id)%4001)-2000;
 return Math.round(61_000+(1450-p.elo)*11+form);
}
const currentPlayer=s=>storyDriverKey(s.human);
const dueHuman=(s,h)=>h.ids.includes(currentPlayer(s));
const ready=h=>!h.result&&h.ids.every(Boolean);
const token=(s,t,h)=>s.id+':jinamar:'+t.season+':'+s.human.generation+':'+h.key;
export function nextStoryJinamarHumanHeat(s,t=currentStoryJinamar(s)){
 const h=jinamarBracket(t).flat().find(h=>ready(h)&&dueHuman(s,h));
 const rival=h&&t.seeds.find(r=>r.id===h.ids.find(id=>id!==currentPlayer(s)));
 return rival?{h,rival,token:token(s,t,h)}:null;
}
export function simulateStoryJinamar(s,season=storyJinamarSeason(s)){
 const t=currentStoryJinamar(s,season);
 if(!t||t.champion||season!==storyJinamarSeason(s))return null;
 const next={...t,heats:{...t.heats}};
 let changed=!Object.hasOwn(saved(s),season);
 for(let round=0;round<4;round++){
  for(const h of jinamarBracket(next)[round]){
   if(!ready(h)||dueHuman(s,h))continue;
   const times=h.ids.map(id=>simTime(s,next,next.seeds.find(r=>r.id===id),h.key));
   next.heats[h.key]={winner:h.ids[times[0]<=times[1]?0:1],times,simulated:true};
   if(round===3)next.champion=next.heats[h.key].winner;
   changed=true;
  }
 }
 return changed?{...s,jinamarSpecials:{...saved(s),[season]:next}}:null;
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
