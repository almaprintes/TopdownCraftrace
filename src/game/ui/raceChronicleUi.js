import {getLanguage} from '../i18n/index.js';
import {formatRaceResultTime} from './raceResultTime.js';
import './raceChronicleUi.css';

const T=(es,en)=>getLanguage()==='en'?en:es;
const node=(tag,text='',cls='')=>{
 const n=document.createElement(tag);n.className=cls;n.textContent=text;return n;
};
const gap=ms=>{
 const seconds=ms/1000;
 return seconds.toLocaleString(getLanguage()==='en'?'en':'es',{minimumFractionDigits:3,maximumFractionDigits:3})+' s';
};
export function raceChronicleArticle(report,{venue,label,name,portrait,results,points=null,editorial=null}){
 const wrap=node('article','','tdr-chronicle');
 const title=editorial?.headline??(report.leaders.length>1?T('Empate en cabeza en ','Tie for the win at ')+venue:
   name(report.winner.id)+T(' gana en ',' wins at ')+venue);
 wrap.append(node('p',label,'tdr-chronicle-kicker'),node('h2',title));
 if(editorial){
  const copy=node('section','','tdr-chronicle-copy');
  copy.append(node('p',editorial.lead,'tdr-chronicle-lead'));
  for(const paragraph of editorial.paragraphs)copy.append(node('p',paragraph));
  wrap.append(copy);
 }
 const podium=node('ol','','tdr-chronicle-podium');
 for(const line of report.podium){
  const item=node('li','','tdr-chronicle-placing');item.dataset.place=String(line.rank);
  if(line.id==='human')item.dataset.human='true';
  const face=portrait?.(line.id);
  const title=node('strong',name(line.id)),time=node('time',line.rank===1?formatRaceResultTime(line.ms):'+'+gap(line.gap));
  item.append(node('b','P'+line.rank));
  if(face)item.append(face);
  item.append(title,time);podium.append(item);
 }
 wrap.append(podium);
 if(!editorial){
  if(report.leaders.length>1)
   wrap.append(node('p',report.leaders.map(r=>name(r.id)).join(' / ')+
    T(' marcaron el mismo tiempo: ',' set the same time: ')+formatRaceResultTime(report.winner.ms)+'.'));
  else if(report.runnerUp.gap===0)
   wrap.append(node('p',T('Los dos primeros igualaron el crono. El orden oficial sitúa a ',
    'The top two set the same time. The official classification puts ')+name(report.winner.id)+T(' primero.',' first.')));
  else{
   const w=name(report.winner.id),r=name(report.runnerUp.id),m=gap(report.runnerUp.gap);
   wrap.append(node('p',report.runnerUp.gap<=100?
    T(w+' superó a '+r+' por solo '+m+'.',w+' edged '+r+' by just '+m+'.'):
    T(w+' terminó '+m+' por delante de '+r+'.',w+' finished '+m+' ahead of '+r+'.')));
  }
  if(report.pole&&Number.isSafeInteger(report.pole.lapMs)){
   const q=report.pole;
   wrap.append(node('p',T('La pole fue de ','Pole went to ')+name(q.id)+' ('+formatRaceResultTime(q.lapMs)+').'+
    (q.finish?T(' Acabó ',' They finished ')+'P'+q.finish+'.':'')));
  }
 }
 if(report.player){
  const p=report.player;
  const mine=node('section','','tdr-chronicle-mine');
  mine.append(node('small',T('TU CARRERA','YOUR RACE')),node('strong',
   (p.grid!=null?'P'+p.grid+' → ':'')+'P'+p.rank+(points!=null?' · '+points+' pts':'')));
  const parts=[];
  if(report.playerChange>0)parts.push(T('Ganaste ','You gained ')+report.playerChange+' '+T('pos.','places'));
  if(report.playerChange<0)parts.push(T('Perdiste ','You lost ')+Math.abs(report.playerChange)+' '+T('pos.','places'));
  if(report.playerChange===0)parts.push(T('Conservaste tu puesto de salida','You held your starting position'));
  if(p.gap>0)parts.push(T('A '+gap(p.gap)+' del ganador','Gap +'+gap(p.gap)));
  if(parts.length)mine.append(node('p',parts.join(' · ')));
  wrap.append(mine);
 }
 if(results){
  const accordion=node('details');
  accordion.append(node('summary',T('Ver clasificación completa','View full classification')),results());
  wrap.append(accordion);
 }
 return wrap;
}
