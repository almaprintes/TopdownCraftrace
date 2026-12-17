import {LEGACY_CIRCUIT_IDS} from '../tracks/classicCircuitIds.js';
import {normalizeStoryRaceFacts} from './storyRaceFacts.js';
import {normalizeStoryIdentity} from './storyIdentity.js';
import {AI_ELO_PILOTS,calculateAiRaceElo} from '../ai/craftraceAiEloLeague.js';
import {RALLY_EDITIONS} from '../rally/rallyEditions.mjs';
import {GP_RACE_LAPS} from '../weeklyGp/weeklyGpState.js';
export const STORY_CAR='helix_spark';
export const STORY_SEASON_LENGTH=10;
const ids=['karting-canarias-4096','rally-adeje-karting-club-tenerife-recalvi-short','circuito-atlantico',
 'karting-americas','rally-isora-aripe-chio','karting-tenerife-horario','rally-granadilla-atogo',
 'circuito-atlantico-inverso','rally-isla-arafo-los-loros','siete-picos'];
const stages=new Map(RALLY_EDITIONS.flatMap(r=>r.stages.map(s=>[s.trackId,{...s,rally:r.name}])));
export const STORY_EVENTS=Object.freeze(ids.map(key=>Object.freeze({key,...(stages.has(key)?
 {kind:'rally',...stages.get(key)}:{kind:'circuit',laps:GP_RACE_LAPS})})));
const classicCalendarCircuitOrders=[2,5,7];
const classicCalendarEnabled=typeof __TDR_PROD_BUILD__==='undefined'||!__TDR_PROD_BUILD__;
export const STORY_SKILLS=Object.freeze(['trazada','frenada','regularidad']);
const firstAges=[28,27,26,25,24,24,23,23,22,22,21,21,20,20,19,18];
const pool=['Cora','Max','Leire','Gael','Noa','Ariel','Tania','Óscar','Naira','Bruno','Lía','Darío','Aina','Izan','Elia','Ayoze'];
const surnames=['Vértice','Vega','Cumbre','Bruma','Teide','Niebla','Delta','Ámbar','Ónix','Viento','Lava','Risco','Sur','Norte','Faro','Atlante'];
const key=scope=>scope&&'tdr2:story:v1:'+scope;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const hash=(t)=>{let h=2166136261;for(const c of String(t))h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;return h;};
const cleanName=(v)=>String(v||'').replace(/[\p{Cc}\p{Cf}]/gu,'').trim().replace(/\s+/g,' ').slice(0,32);
export const storyAge=p=>p.debutAge+Math.floor(p.careerRaces/STORY_SEASON_LENGTH);
export const storySkillLevel=xp=>Math.floor(Math.sqrt(Math.max(0,xp)/4));
export const STORY_GOALS=Object.freeze({
 podium:{target:1,skill:'frenada'},
 top10:{target:6,skill:'regularidad'},
 rival:{target:4,skill:'trazada'}
});
function newSeason(s){
 const above=s.grid.filter(p=>p.elo>s.human.elo+25).sort((a,b)=>a.elo-b.elo);
 const rival=above[0]??[...s.grid].sort((a,b)=>Math.abs(a.elo-s.human.elo)-Math.abs(b.elo-s.human.elo))[0];
 return {rivalId:rival.id,rivalName:rival.name,rivalWins:0,rivalLosses:0,goal:null,score:0,met:false};
}
export function storyObjective(s){return s.objective??newSeason(s);}
export function pickStoryObjective(s,goal){
 const state=storyObjective(s);
 return Object.hasOwn(STORY_GOALS,goal)&&!state.goal&&storyRound(s).playable?
   {...s,objective:{...state,goal}}:null;
}
function bot(id,name,elo,debutAge,careerRaces,seed,style){
 const h=hash(seed+id);
 const peak=h%10<2?35+h%4:28+h%7;
 return {id,name,elo,startElo:elo,peakElo:elo,debutAge,careerRaces,starts:0,podiums:0,wins:0,
  primeAge:peak,stopAge:Math.min(40,Math.max(35,peak+1,35+(h>>>7)%6)),style,form:[],reps:{},eloTrail:[]};
}
function human(name,generation,heritage,identity){
 const bonus=(generation-1)*2,start=Object.fromEntries(STORY_SKILLS.map(k=>[k,4*bonus**2]));
 for(const skill of heritage)if(STORY_SKILLS.includes(skill))start[skill]+=4*(bonus+2)**2-4*bonus**2;
 return {id:'human',name,generation,debutAge:18,careerRaces:0,elo:1350,peakElo:1350,starts:0,wins:0,podiums:0,
  start,skills:{...start},heritage,identity:normalizeStoryIdentity(identity),eloTrail:[]};
}
const nowId=()=>globalThis.crypto?.randomUUID?.()??'career-'+Date.now()+'-'+Math.random().toString(36).slice(2);
export function createStory(name,ratings={},id=nowId(),identity){
 const playerName=cleanName(name);
 if(!playerName)throw Error('Escribe el nombre del piloto.');
 return {version:1,id,eventNumber:0,nextRival:0,human:human(playerName,1,[],identity),
  grid:AI_ELO_PILOTS.map((p,i)=>{
   const debutAge=18+(hash(id+p.id)%3),age=Math.max(debutAge,firstAges[i]);
   return bot(p.id,p.name,Number.isFinite(ratings[p.id])?ratings[p.id]:p.elo,debutAge,
    (age-debutAge)*10+(i*3)%10,id,p.style);
  }),legends:[],lineage:[],results:[],news:[],pastSeasons:[],mentee:null};
}
export function validStorySave(s){
 return s?.version===1&&typeof s.id==='string'&&Number.isSafeInteger(s.eventNumber)&&s.eventNumber>=0&&
  Array.isArray(s.grid)&&s.grid.length===16&&s.human?.id==='human'&&Array.isArray(s.results)&&
  Array.isArray(s.legends)&&Array.isArray(s.lineage);
}
export function readStory(scope,storage){
 try{
   const s=JSON.parse((storage??globalThis.localStorage)?.getItem(key(scope))||'null');
   return validStorySave(s)?s:null;
 }catch{return null;}
}
export function writeStory(scope,state,storage=globalThis.localStorage){
 if(!key(scope)||!storage)throw Error('El guardado local no está disponible.');
 storage.setItem(key(scope),JSON.stringify(state));return state;
}
export function storyRound(s){
 const slot=s.eventNumber%STORY_SEASON_LENGTH;
 const season=Math.floor(s.eventNumber/STORY_SEASON_LENGTH)+1;
 const order=season===1?slot:(slot+3*(season-1))%STORY_SEASON_LENGTH;
 const firstClassic=s.classicCalendarFrom,classicSlot=classicCalendarCircuitOrders.indexOf(order);
 const event=classicCalendarEnabled&&Number.isSafeInteger(firstClassic)&&season>=firstClassic&&classicSlot>=0?
  {key:LEGACY_CIRCUIT_IDS[((season-firstClassic)*classicCalendarCircuitOrders.length+classicSlot)%LEGACY_CIRCUIT_IDS.length],
   kind:'circuit',laps:GP_RACE_LAPS}:STORY_EVENTS[order];
 return {...event,slot,season,token:s.id+':'+s.eventNumber,
  playable:storyAge(s.human)<40};
}
export function storyEntry(s,token,track,kind,carId){
 const r=s&&storyRound(s);
 return r?.playable&&r.token===token&&r.key===track&&r.kind===kind&&carId===STORY_CAR?r:null;
}
export function storyRivalJudgment(p){
 const age=storyAge(p)+p.careerRaces%10/10;
 const growth=Math.min(1,Math.max(0,(age-p.debutAge)/Math.max(1,p.primeAge-p.debutAge)));
 const fade=Math.max(0,age-p.primeAge);
 // Experience and competitive Elo are separate. Age never changes the
 // motor, tyres or brakes; it changes consistency and use of the ideal line.
 return {margin:clamp(.065*(1-growth)+fade*.008,0,.14),
  experience:Math.min(4,Math.floor(p.starts/10)),
  raceElo:p.elo};
}
function rookie(s){
 const ix=++s.nextRival,h=hash(s.id+ix);
 const name=pool[(ix-1)%16]+' '+surnames[(Math.floor((ix-1)/16)+h%8)%16]+(ix>256?' '+ix:'');
 return bot('story-rookie-'+ix,name,1080+(h%231),18+h%4,0,s.id,['preciso','constante','táctico','agresivo'][h%4]);
}
const chronological=(a,b)=>a.elapsedMs-b.elapsedMs||a.id.localeCompare(b.id);
export function finishStoryRound(s,{token,track,finishers,quality={}}){
 const r=storyRound(s);
 const expected=new Map([s.human,...s.grid].map(p=>[p.id,p]));
 if(!r.playable||r.token!==token||r.key!==track||!Array.isArray(finishers)||finishers.length!==17||
  new Set(finishers.map(x=>x?.id)).size!==17||finishers.some(f=>!expected.has(f?.id)||
    !Number.isSafeInteger(f.elapsedMs)||f.elapsedMs<1000||f.elapsedMs>7200000))return null;
 // Campaign is already JSON on disk; don't depend on a browser clone API.
 const n=JSON.parse(JSON.stringify(s));
 const rows=finishers.slice().sort(chronological);
 const rate=calculateAiRaceElo([n.human,...n.grid],rows,{k:24,ratingDifferenceCap:400});
 if(!rate.updated)return null;
 const scores=new Map(rate.league.map(p=>[p.id,p.elo]));
 const result={event:n.eventNumber,generation:n.human.generation,season:r.season,slot:r.slot,track,
  rows:rows.map((f,i)=>({id:f.id,name:expected.get(f.id).name,ms:f.elapsedMs,place:1+rows.findIndex(x=>x.elapsedMs===f.elapsedMs),
    before:Math.round(expected.get(f.id).elo),after:Math.round(scores.get(f.id))}))};
 const facts=normalizeStoryRaceFacts(quality.facts,rows,r.kind);
 if(facts)result.facts=facts;
 const ranks=new Map(result.rows.map(row=>[row.id,row.place]));
 for(const p of [n.human,...n.grid]){
   const rank=ranks.get(p.id);
   p.elo=scores.get(p.id);p.peakElo=Math.max(p.peakElo,p.elo);p.careerRaces++;p.starts++;
   p.wins+=Number(rank===1);p.podiums+=Number(rank<=3);
   p.eloTrail.push([n.eventNumber+1,Math.round(p.elo)]);
   if(p.id==='human')continue;
   p.reps[track]=Math.min(14,(p.reps[track]||0)+1);
   p.form=[...p.form,rank].slice(-30);
 }
 const xp=n.human.skills,age=storyAge(s.human),mult=age<24?1.7:age<30?1.3:1;
 const rank=ranks.get('human');
 const objective=n.objective??newSeason(s);
 const rival=ranks.get(objective.rivalId);
 objective.rivalWins+=Number(rank<rival);objective.rivalLosses+=Number(rank>rival);
 const goal=STORY_GOALS[objective.goal];
 if(goal){
  const progress=objective.goal==='podium'?rank<=3:objective.goal==='top10'?rank<=10:rank<rival;
  if(progress&&!objective.met)objective.score++;
 }
 const consistent=quality.consistent===true,clean=quality.clean===true;
 result.skillGain={trazada:Math.round(mult*(3+(r.kind==='rally'?3:1)+(rank<=5?2:0))),
  frenada:Math.round(mult*(2+(clean?3:0))),regularidad:Math.round(mult*(3+(consistent?3:0)))};
 if(goal&&!objective.met&&objective.score>=goal.target){
  objective.met=true;result.skillGain[goal.skill]+=16;result.objectiveCompleted=objective.goal;
 }
 for(const k of STORY_SKILLS)xp[k]+=result.skillGain[k];
 n.results.push(result);
 delete n.circuitQualifying;
 n.eventNumber++;
 n.news=[];
 // Process birthdays and any retirements only after the classification.
 n.grid=n.grid.map(p=>{
   if(p.careerRaces%10!==0)return p;
   const age=storyAge(p),last=p.form.slice(-10),prior=p.form.slice(-30,-10);
   const avg=a=>a.reduce((x,y)=>x+y,0)/a.length;
   const slump=prior.length>=10&&avg(last)>avg(prior)+2.5;
   const voluntary=age>=35&&age>p.primeAge&&slump&&(hash(p.id+n.eventNumber)%3===0);
   if(age<p.stopAge&&!voluntary)return p;
   const successor=rookie(n);
   n.legends.push({...p,retiredAge:age,replacedBy:successor.id,reason:voluntary?'form':'career'});
   n.news.push({retired:p.name,age,joined:successor.name});
   return successor;
 });
 n.pastSeasons??=[];
 if(n.eventNumber%STORY_SEASON_LENGTH===0){
   n.pastSeasons.push({...objective,season:r.season,generation:n.human.generation});
   if(classicCalendarEnabled)n.classicCalendarFrom??=r.season+1;
   n.objective=newSeason(n);
 }else{
   n.objective=objective;
   // A retired rival remains visible in results, but cannot leave the
   // player's current season objective impossible to finish.
   if(!n.grid.some(p=>p.id===objective.rivalId)){
      const replacement=newSeason(n);
      n.objective={...objective,rivalId:replacement.rivalId,rivalName:replacement.rivalName,
        rivalWins:0,rivalLosses:0};
   }
 }
 return n;
}
export function nominateStorySuccessor(s,{name,skill,identity}){
 if(storyAge(s.human)<35||!cleanName(name)||!STORY_SKILLS.includes(skill))return null;
 return {...s,mentee:{name:cleanName(name),skill,identity:normalizeStoryIdentity(identity)}};
}
export function retireStoryHuman(s){
 if(storyAge(s.human)<35||!s.mentee)return null;
 const {circuitQualifying,...career}=s;
 const p=s.human,heritage=[...new Set([s.mentee.skill,...p.heritage])].slice(0,3);
 return {...career,lineage:[...s.lineage,{...p,retiredAge:storyAge(p),successor:s.mentee.name}],
   human:human(s.mentee.name,p.generation+1,heritage,s.mentee.identity),mentee:null,objective:null};
}
