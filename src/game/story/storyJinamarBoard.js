import {getLanguage} from '../i18n/index.js';
import {formatRaceResultTime} from '../ui/raceResultTime.js';
import {storyPortrait} from './storyLeagueUi.js';
import './storyJinamarBoard.css';

const T=(es,en)=>getLanguage()==='en'?en:es;
const el=(tag,copy='',cls='')=>{const n=document.createElement(tag);n.textContent=copy;n.className=cls;return n;};
const svg=(tag,attrs={})=>{const n=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n;};
function trophy(){
 const cup=svg('svg',{viewBox:'0 0 64 66','aria-hidden':'true',fill:'none'});
 cup.append(svg('path',{d:'M17 7h30v12c0 12-6 21-15 24-9-3-15-12-15-24V7Z',fill:'#b98347',stroke:'#ffdb9c','stroke-width':2}),
  svg('path',{d:'M17 12H6v5c0 8 6 14 14 15m27-20h11v5c0 8-6 14-14 15M32 43v11m-9 0h18l4 6H19l4-6Z',stroke:'#ffdb9c','stroke-width':2.8,'stroke-linecap':'round','stroke-linejoin':'round'}),
  svg('path',{d:'m32 14 2.5 5.2 5.7.8-4.1 4 .9 5.7-5-2.7-5 2.7 1-5.7-4.2-4 5.8-.8L32 14Z',fill:'#fff1c8'}));
 return cup;
}
function portrait(p,human){
 if(!p)return el('span','?','tdr-jin-map-unknown');
 return storyPortrait(p.id.startsWith('human:')?{...human,id:'human',name:p.name}:p);
}
const pending=()=>T('Por decidir','TBD');
const label=(p)=>p?.name||pending();
const resultStatus=(result)=>result?.timing==='legacy-two-pass'?T('Estimación anterior','Earlier estimate'):
 result?.simulated?T('Manga simulada','Simulated heat'):result?T('Manga oficial','Official heat'):T('Cruce pendiente','Heat pending');

export function tournamentMap({rounds,roundNames,seedById,human,identity,champion,liveKey,open}){
 const frame=el('section','','tdr-jin-map');frame.id='tdr-jin-map';frame.setAttribute('aria-label',T('Mapa del torneo','Tournament map'));
 const columns=[[0,'A'],[1,'A'],[2,'A'],[3,null],[2,'B'],[1,'B'],[0,'B']];
 const get=(r,side)=>rounds[r].filter(m=>m.half===side);
 const heads=el('div','','tdr-jin-map-headings'),stage=el('div','','tdr-jin-map-stage');
 const paths=svg('svg',{viewBox:'0 0 700 400',preserveAspectRatio:'none','aria-hidden':'true',class:'tdr-jin-connectors'});
 const point=(ci,index,n)=>({x:ci*100+50,y:(index+.5)*400/n});
 for(const [ci,[ri,half]] of columns.entries()){
  const names=ri===3?roundNames[3]:ri===2?T('Semis','Semis'):roundNames[ri];
  heads.append(el('span',names));
  if(ri===3)continue;
  const from=get(ri,half),to=ri===2?rounds[3]:get(ri+1,half);
  from.forEach((m,i)=>{
   const parent=to[Math.floor(i/2)],dir=half==='A'?1:-1,start=point(ci,i,from.length),end=point(ci+dir,Math.floor(i/2),to.length);
   const elbow=(start.x+end.x)/2;
   const path=svg('path',{d:`M${start.x+39*dir},${start.y}H${elbow}V${end.y}H${end.x-39*dir}`});
   if(human?.id&&m.result?.winner===human.id&&parent?.ids.includes(human.id))path.dataset.player='true';
   else if(m.result?.winner)path.dataset.decided='true';
   paths.append(path);
  });
 }
 stage.append(paths);
 // Round-first reading order for keyboard and assistive tech; CSS mirrors the second half.
 for(let ri=0;ri<rounds.length;ri++)for(const match of rounds[ri]){
  const ci=columns.findIndex(([r,side])=>r===ri&&side===match.half),matches=get(ri,match.half),index=matches.indexOf(match);
  const x=(ci+.5)*100/7,y=(index+.5)*100/matches.length;
  const drivers=match.ids.map(id=>seedById.get(id));
  const card=el('button','','tdr-jin-map-heat');card.type='button';
  card.dataset.match=match.key;card.dataset.layoutRound=String(ri);
  card.style.setProperty('--pos-x',x+'%');card.style.setProperty('--pos-y',y+'%');
  card.setAttribute('aria-label',roundNames[ri]+': '+drivers.map(label).join(' / ')+'. '+resultStatus(match.result));
  if(match.ids.includes(human?.id)&&human)card.dataset.player='true';
  if(match.key===liveKey)card.dataset.live='true';
  if(drivers.every(p=>!p))card.dataset.empty='true';
  for(let i=0;i<2;i++){
   const p=drivers[i],line=el('span','','tdr-jin-map-driver');
   if(p&&match.result?.winner===p.id)line.dataset.winner='true';
   line.append(portrait(p,identity),el('span',label(p),'tdr-jin-map-name'));card.append(line);
  }
  card.onclick=()=>open(match,card);
  stage.append(card);
 }
 const center=el('div','','tdr-jin-map-crown');
 center.append(trophy(),el('strong',champion?T('CAMPEÓN','CHAMPION'):T('LA FINAL','THE FINAL')));
 if(champion)center.append(el('span',champion.name));
 stage.append(center);frame.append(heads,stage);return frame;
}

export function openTournamentMatch({match,round,drivers,identity,trigger,events,onWatch,onRace}){
 const dialog=el('dialog','','tdr-jin-match-dialog');dialog.setAttribute('aria-labelledby','tdr-jin-match-title');
 const top=el('header'),copy=el('div');
 const title=el('h2',round);title.id='tdr-jin-match-title';
 copy.append(el('small',T('JINÁMAR · CARRERA DE CAMPEONES','JINÁMAR · RACE OF CHAMPIONS')),title);
 const back=el('button',T('‹ Volver al cuadro','‹ Back to bracket'));back.type='button';back.autofocus=true;
 top.append(copy,back);dialog.append(top);
 const details=el('div','','tdr-jin-match-showdown'),result=match.result;
 for(let i=0;i<2;i++){
  const p=drivers[i],lane=el('section','','tdr-jin-showdown-lane'),copy=el('div');
  lane.dataset.lane=i?'B':'A';if(p&&p.id===result?.winner)lane.dataset.winner='true';
  copy.append(el('small',p&&p.id===result?.winner?T('GANADOR','WINNER'):T('CARRIL ','LANE ')+(i?'B':'A')),el('strong',label(p)));
  const time=result?result.times[i]==null?'DNF':formatRaceResultTime(result.times[i]):'—';
  lane.append(portrait(p,identity),copy,el('time',time));details.append(lane);
 }
 details.append(el('span','VS','tdr-jin-showdown-vs'));dialog.append(details);
 const strip=el('div','','tdr-jin-showdown-strip');
 strip.append(el('span',resultStatus(result)));
 if(result?.times.every(Number.isFinite))strip.append(el('strong','+'+(Math.abs(result.times[0]-result.times[1])/1000).toFixed(3)+' s'));
 else strip.append(el('strong',T('Dos pasadas','Two passes')));
 dialog.append(strip);
 let closed=false;
 const close=()=>{if(closed)return;closed=true;events?.off('shutdown',close);dialog.remove();trigger.focus({preventScroll:true});};
 back.onclick=close;dialog.addEventListener('cancel',e=>{e.preventDefault();close();});dialog.addEventListener('close',close);
 if(onWatch||onRace){
  const footer=el('footer'),action=el('button',onWatch?T('Ver manga','Watch heat'):T('Correr manga','Race heat'),'is-primary');action.type='button';
  action.onclick=()=>{
   close();
   if(onWatch)onWatch();else onRace();
  };
  footer.append(action);dialog.append(footer);
 }
 document.body.append(dialog);dialog.showModal();events?.once('shutdown',close);
}
