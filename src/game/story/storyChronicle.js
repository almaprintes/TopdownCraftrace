import {raceChronicle} from '../ui/raceChronicle.js';
import {formatRaceResultTime} from '../ui/raceResultTime.js';
import {storyStandings,storyTitleOutlook} from './storyLeague.js';
import {STORY_SEASON_LENGTH} from './storyState.js';

import {normalizeStoryRaceFacts} from './storyRaceFacts.js';

const freezeLeader=(rows)=>rows.filter(r=>r.rank===1);
const sameDrivers=(a,b)=>a.length===b.length&&a.every(x=>b.some(y=>y.id===x.id));

const languageTools=language=>{
 const lang=language==='en'?'en':'es';
 const T=(es,en)=>lang==='en'?en:es;
 const gap=ms=>ms>=60000?formatRaceResultTime(ms):
  (ms/1000).toLocaleString(lang,{minimumFractionDigits:3,maximumFractionDigits:3})+' s';
 return {lang,T,gap};
};
const list=(rows,name,lang)=>new Intl.ListFormat(lang).format(rows.map(row=>row.name??name(row.id)));

export function storyChronicleTeaser(event,{venue,language='es',grid,state}){
 if(!Array.isArray(event?.rows)||event.rows.some(r=>!r))return null;
 const {lang,T,gap}=languageTools(language);
 const report=raceChronicle(event.rows,{grid,timeKey:'ms',honorRanks:true});
 if(!report)return null;
 const names=new Map(event.rows.map(row=>[row.id,row.name]));
 const name=id=>names.get(id)||id;
 const {winner:w,runnerUp:r,leaders}=report;
 const wName=name(w.id),rName=name(r.id),wTime=formatRaceResultTime(w.ms);
 let headline,lead;
 if(leaders.length>1){
  headline=T('Empate por la victoria en '+venue,'Dead heat for the win at '+venue);
  lead=T(list(leaders,name,lang)+' compartieron la victoria con '+wTime+'.',list(leaders,name,lang)+' shared the win with a time of '+wTime+'.');
 }else if(r.gap>0&&r.gap<500){
  headline=T(wName+' se lleva '+venue+' en un final de '+gap(r.gap),wName+' takes '+venue+' by '+gap(r.gap));
 }else{
  headline=T(wName+' firma la victoria en '+venue,wName+' takes victory at '+venue);
 }
 if(!lead)lead=r.gap===0?
  T(wName+' y '+rName+' igualaron el crono ('+wTime+'), con '+wName+' primero en la clasificación oficial.',
   wName+' and '+rName+' set identical times ('+wTime+'), with '+wName+' first in the official results.'):
  T(wName+' marcó '+wTime+' y se impuso a '+rName+' por '+gap(r.gap)+'.',
   wName+' clocked '+wTime+' to beat '+rName+' by '+gap(r.gap)+'.');

 const title=state?storyTitleOutlook(state,event):null;
 if(title?.remaining&&title.clinched){
  const previous=state.results.find(r=>r.season===event.season&&r.slot===event.slot-1&&r.event<event.event);
  const prior=previous&&storyTitleOutlook(state,previous);
  if(!prior?.clinched){
   const {leader,remaining}=title;
   headline=remaining===1?T(leader.name+' se proclama campeón a falta de una prueba',
    leader.name+' clinches the title with one round to spare'):
    T(leader.name+' se proclama campeón a falta de '+remaining+' pruebas',
     leader.name+' clinches the title with '+remaining+' rounds to spare');
  }
 }

 return {report,headline,lead,name};
}

/** Write only from known race and timing data; sparse historical results remain useful. */
export function storyChronicle(state,event,{venue,language='es',kind='circuit'}){
 if(!Array.isArray(event?.rows)||event.rows.some(r=>!r))return null;
 const {lang,T,gap}=languageTools(language);
 const facts=normalizeStoryRaceFacts(event.facts,event.rows.map(row=>({id:row.id,elapsedMs:row.ms})),kind)||{};
 const teaser=storyChronicleTeaser(event,{venue,language,grid:facts.grid,state});
 if(!teaser)return null;
 const {report,headline,lead,name}=teaser;
 const {winner:w,runnerUp:r,leaders,standings,player}=report;
 const plural=(n,one,many)=>n===1?one:many;
 const namesOf=rows=>list(rows,name,lang);
 const wName=name(w.id),rName=name(r.id);
 const paragraphs=[];
 const add=(es,en)=>paragraphs.push(T(es,en));
 const pole=report.pole;
 if(pole){
  const who=name(pole.id),time=formatRaceResultTime(pole.lapMs);
  if(pole.id===w.id)add(wName+' ya había marcado la pole con '+time+' y convirtió la primera plaza de la parrilla en victoria.',
    wName+' had qualified on pole with '+time+' and converted the front grid slot into a race win.');
  else add(who+' consiguió la pole con '+time+', pero terminó en el puesto '+pole.finish+'. '+wName+
    ' había salido desde la posición '+w.grid+'.',
    who+' took pole with '+time+', but finished '+pole.finish+'. '+wName+' had started from grid slot '+w.grid+'.');
 }
 const times=new Map((facts.laps||[]).map(row=>[row.id,row.times]));
 if(kind==='circuit'&&times.size===standings.length){
  const count=times.get(w.id).length;
  const sum=xs=>xs.reduce((a,b)=>a+b,0);
  // Only compare like-for-like counts from the official clock, not on-track positions.
  if(count>1&&standings.every(row=>times.get(row.id).length===count&&Math.abs(sum(times.get(row.id))-row.ms)<=count)){
   const checkpoints=Array.from({length:count-1},(_,i)=>{
    const rows=[...times].map(([id,t])=>({id,ms:sum(t.slice(0,i+1))})).sort((a,b)=>a.ms-b.ms);
    return rows[0].ms<rows[1].ms?rows[0].id:null;
   });
   const last=checkpoints.at(-1),first=checkpoints[0];
   if(last&&last!==w.id&&leaders.length===1){
    const who=name(last);
    add(who+' tenía el mejor acumulado tras '+(count-1)+' '+plural(count-1,'vuelta','vueltas')+
      '. El orden cambió en la última vuelta: '+wName+' acabó primero en la clasificación.',
      who+' led on cumulative time after '+(count-1)+' '+plural(count-1,'lap','laps')+
      '. The order changed on the final lap, with '+wName+' taking the win.');
   }else if(first&&first!==w.id&&last===w.id){
    add(name(first)+' marcó el mejor acumulado tras la primera vuelta, pero '+wName+
      ' ya encabezaba la tabla de tiempos antes de la última.',
      name(first)+' led on time after lap one, but '+wName+' topped the timing sheet before the final lap.');
   }else if(last===w.id&&r.gap>0){
    const priorGap=sum(times.get(r.id).slice(0,-1))-sum(times.get(w.id).slice(0,-1));
    if(priorGap>r.gap&&priorGap-r.gap>=100)add(rName+' recortó '+gap(priorGap-r.gap)+' en la última vuelta, sin alcanzar al líder.',
      rName+' closed the gap by '+gap(priorGap-r.gap)+' on the final lap, but fell short of the lead.');
   }
  }
 }
 // Rally partial times describe the timing sheet, never a physical overtake.
 if(facts.rallySplits){
  const splits=new Map(facts.rallySplits.map(row=>[row.id,row.times]));
  const at=i=>[...splits].map(([id,t])=>({id,ms:t[i]})).sort((a,b)=>a.ms-b.ms);
  const p1=at(0),p2=at(1);
  const early=p1[0].ms<p1[1].ms?p1[0]:null,last=p2[0].ms<p2[1].ms?p2[0]:null;
  if(last&&last.id!==w.id&&leaders.length===1){
   const trail=splits.get(w.id)[1]-last.ms;
   add(name(last.id)+' mandaba en el segundo parcial. '+wName+' estaba a '+gap(trail)+
    ' en ese punto, pero acabó primero en la clasificación oficial.',
    name(last.id)+' led on the second split. '+wName+' was '+gap(trail)+
    ' behind at that point, but finished first in the official results.');
  }else if(early&&last&&early.id!==last.id){
   add(name(early.id)+' fue el más rápido en el primer parcial. En el segundo, '+name(last.id)+' ya encabezaba el cronometraje.',
    name(early.id)+' was quickest at the first split. '+name(last.id)+' led the timing sheet at the second.');
  }else if(early?.id===w.id&&last?.id===w.id){
   add(wName+' encabezó el cronometraje en ambos parciales antes de cerrar el tramo.',
    wName+' topped both splits before completing the stage.');
  }
 }
 const field=standings.slice(1).map((driver,i)=>({ahead:standings[i],behind:driver,gap:driver.ms-standings[i].ms}))
  .slice(1).sort((a,b)=>a.gap-b.gap||a.ahead.rank-b.ahead.rank);
 const fight=field[0];
 if(fight&&fight.gap>0&&fight.gap<=1000){
  const a=name(fight.ahead.id),b=name(fight.behind.id),delta=gap(fight.gap);
  add('La diferencia más ajustada fuera de la pelea por la victoria fue por la plaza '+fight.ahead.rank+
    ': '+a+' terminó solo '+delta+' por delante de '+b+'.',
    'The closest margin away from the top two was for P'+fight.ahead.rank+
    ': '+a+' finished just '+delta+' ahead of '+b+'.');
 }else if(fight&&fight.gap===0){
  add(name(fight.ahead.id)+' y '+name(fight.behind.id)+' calcaron el tiempo de '+formatRaceResultTime(fight.ahead.ms)+'.',
   name(fight.ahead.id)+' and '+name(fight.behind.id)+' matched on '+formatRaceResultTime(fight.ahead.ms)+'.');
 }else{
  const third=standings.find(row=>row.rank===3);
  if(third)add(name(third.id)+' completó el podio a '+gap(third.gap)+' de la victoria.',
    name(third.id)+' completed the podium, '+gap(third.gap)+' off the winning time.');
 }
 if(player){
  const actual=name(player.id);
  if(report.playerChange>0)add(actual+' ganó '+report.playerChange+' '+plural(report.playerChange,'puesto','puestos')+
    ' respecto a la parrilla y cruzó la meta en la posición '+player.rank+'.',
    actual+' gained '+report.playerChange+' '+plural(report.playerChange,'place','places')+' from the grid to finish P'+player.rank+'.');
  else if(report.playerChange<0)add(actual+' salió en la posición '+player.grid+' y cedió '+Math.abs(report.playerChange)+' '+
    plural(Math.abs(report.playerChange),'puesto','puestos')+' hasta el '+player.rank+'º.',
    actual+' started P'+player.grid+' and dropped '+Math.abs(report.playerChange)+' '+
    plural(Math.abs(report.playerChange),'place','places')+' to finish P'+player.rank+'.');
  else if(player.rank>1){
   const ahead=standings.filter(row=>row.rank<player.rank).at(-1);
   if(ahead)add(actual+' terminó en la plaza '+player.rank+', a '+gap(player.ms-ahead.ms)+' de '+name(ahead.id)+'.',
    actual+' took P'+player.rank+', '+gap(player.ms-ahead.ms)+' behind '+name(ahead.id)+'.');
  }
  if(kind==='circuit'&&facts.humanContacts>0){
   const n=facts.humanContacts;
   add('El registro de '+actual+' anotó '+n+' '+plural(n,'contacto','contactos')+' durante la carrera.',
    actual+' recorded '+n+' '+plural(n,'contact','contacts')+' during the race.');
  }
  if(kind==='rally'&&facts.rallyOrder){
   const slot=facts.rallyOrder.indexOf(player.id)+1;
   if(slot>0)add(actual+' tomó la salida en el turno '+slot+' de '+facts.rallyOrder.length+'.',
    actual+' started '+slot+' of '+facts.rallyOrder.length+' in the running order.');
  }
  if(kind==='rally'&&facts.penaltyMs>0)add('El tiempo oficial de '+actual+' incluye '+gap(facts.penaltyMs)+' de penalización.',
   actual+'’s official time includes a '+gap(facts.penaltyMs)+' penalty.');
 }
 const before=freezeLeader(storyStandings(state,event.season,{before:event.event}));
 const table=storyStandings(state,event.season,{before:event.event+1});
 const after=freezeLeader(table);
 if(after.length){
  const leadersNow=namesOf(after),points=after[0].points,finished=event.slot===STORY_SEASON_LENGTH-1;
  if(finished&&after.length>1)add(leadersNow+' cierran la temporada empatados en cabeza con '+points+' puntos.',
   leadersNow+' end the season tied for the lead on '+points+' points.');
  else if(finished)add(leadersNow+' se proclama campeón de la temporada con '+points+' puntos.',
   leadersNow+' clinches the season title with '+points+' points.');
  else if(after.length>1)add(leadersNow+' comparten el liderato de la general con '+points+' puntos.',
   leadersNow+' share the championship lead on '+points+' points.');
  else if(!before.length)add(leadersNow+' sale de la primera cita al frente del campeonato con '+points+' puntos.',
   leadersNow+' leaves the opening round leading the championship on '+points+' points.');
  else if(!sameDrivers(before,after))add(leadersNow+' releva a '+namesOf(before)+' al frente de la general y suma '+points+' puntos.',
   leadersNow+' takes over the championship lead from '+namesOf(before)+' with '+points+' points.');
  else {
   const runner=table.find(x=>x.rank===2);
   const detail=runner&&runner.points<points?
    T(', con '+(points-runner.points)+' de margen sobre '+runner.name,', '+(points-runner.points)+' clear of '+runner.name):'';
   add(leadersNow+' sigue al frente de la general con '+points+' puntos'+detail+'.',
     leadersNow+' maintains the championship lead with '+points+' points'+detail+'.');
  }
 }
 const title=storyTitleOutlook(state,event);
 if(title?.remaining){
  const {leader,rivals,remaining,available,clinched,guarantee}=title;
  const opponent=rivals[0];
  const raceCount=remaining===1?T('Queda una prueba','One round remains'):
   T('Quedan '+remaining+' pruebas',remaining+' rounds remain');
  if(clinched){
   const proof=opponent.max<leader.points?
    T(opponent.row.name+' tiene '+opponent.row.points+' puntos y, aun ganando todo lo que queda, solo llegaría a '+opponent.max+'.',
     opponent.row.name+' has '+opponent.row.points+' points and can reach only '+opponent.max+' by winning every remaining round.'):
    T('El mejor rival solo puede igualar sus '+leader.points+' puntos, y tampoco puede remontar en el desempate por mejores puestos.',
     'The closest challenger can only match their '+leader.points+' points and cannot overturn the countback on best finishes.');
   paragraphs.unshift(T(leader.name+' ya es campeón matemático con '+leader.points+' puntos. ',
    leader.name+' has mathematically secured the title on '+leader.points+' points. ')+raceCount+
    T(' y hay '+available+' puntos en juego. ',' and '+available+' points are still available. ')+proof);
  }else{
   const reachable=rivals.filter(rival=>rival.reachable);
   const closest=reachable[0];
   let outlook=raceCount+T(' y hay '+available+' puntos en juego. El título sigue abierto.',
    ' and '+available+' points are still available. The title is still open.');
   if(closest)outlook+=T(' '+closest.row.name+' puede llegar a '+closest.max+' puntos; '+leader.name+' tiene '+leader.points+'.',
    ' '+closest.row.name+' can reach '+closest.max+' points; '+leader.name+' has '+leader.points+'.');
   if(remaining===1&&guarantee)outlook+=guarantee===1?
    T(' Ganar le garantiza el título a '+leader.name+'.',' A win guarantees the title for '+leader.name+'.'):
    T(' Si acaba P'+guarantee+' o mejor, '+leader.name+' será campeón con independencia del resultado de sus rivales.',
     ' P'+guarantee+' or better guarantees the title for '+leader.name+', regardless of the other results.');
   if(remaining===1&&closest?.needs>=2)outlook+=T(
    ' Si gana, '+closest.row.name+' necesita que '+leader.name+' acabe P'+closest.needs+' o peor para adelantarle en la general.',
    ' With a win, '+closest.row.name+' needs '+leader.name+' to finish P'+closest.needs+' or worse to move ahead.');
   if(remaining===1&&closest&&!closest.canPass)outlook+=T(
    ' Ni ganando puede superar a '+leader.name+' en el desempate; como mucho, puede compartir el primer puesto.',
    ' Even a win cannot beat '+leader.name+' on countback; at most they can share the title.');
   else if(remaining===1&&closest?.max===leader.points)outlook+=T(' Si igualan a puntos, deciden los mejores puestos.',
    ' If they tie on points, countback on best finishes decides the title.');
   paragraphs.push(outlook);
  }
 }
 return {report,headline,lead,paragraphs,name};
}
