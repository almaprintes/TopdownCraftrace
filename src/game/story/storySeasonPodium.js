import {storyDriver} from './storyLeague.js';
import {storyAge} from './storyState.js';
import {T,node,control,storyPortrait} from './storyLeagueUi.js';
import './storySeasonPodium.css';

function trophy(){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox','0 0 52 52');svg.setAttribute('aria-hidden','true');
 svg.innerHTML='<path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M16 8h20v11c0 8-4 12-10 12s-10-4-10-12V8Zm0 4H8v5c0 6 4 9 10 9m18-14h8v5c0 6-4 9-10 9m-8 5v9m-8 4h16m-12-4h8"/><path fill="currentColor" d="m26 12 1.8 3.8 4.2.6-3 3 .7 4.2-3.7-2-3.7 2 .7-4.2-3-3 4.2-.6Z"/>';
 return svg;
}
function confetti(){
 const wrap=node('div','','tdr-season-confetti');wrap.setAttribute('aria-hidden','true');
 for(let i=0;i<28;i++){
  const bit=node('i');
  bit.style.setProperty('--x',(i*43%99)+'%');
  bit.style.setProperty('--delay',(i*53%600)+'ms');
  bit.style.setProperty('--spin',(150+(i*91%540))+'deg');
  bit.style.setProperty('--drift',((i*37%100)-49)+'px');
  bit.style.setProperty('--hue',['#ffc26b','#fff5dc','#dd9053','#8fe0ea'][i%4]);
  wrap.append(bit);
 }
 return wrap;
}
export function storySeasonPodium(state,finale,{onContinue=null,onStandings=null}={}){
 const champion=finale.player.rank===1;
 const shared=finale.podium.filter(row=>row.rank===1).length>1;
 const root=node('section','','tdr-season-finale');
 root.dataset.champion=String(champion);root.dataset.season=String(finale.season);
 // Finite CSS-only celebration; no drawing loop, audio or impact during a race.
 if(champion)root.append(confetti());
 const header=node('header','','tdr-season-finale-lead');
 const mark=node('span','','tdr-season-trophy');mark.append(trophy());
 const title=node('div');
 const headline=champion?(shared?T('Título compartido','Joint champion'):T('¡Campeón de temporada!','Season champion!')):
  T('Podio del campeonato','Championship podium');
 title.append(node('small',T('CAMPEONATO DE PILOTOS / TEMPORADA ','DRIVERS’ CHAMPIONSHIP / SEASON ')+String(finale.season).padStart(2,'0')),
  node('h2',headline));header.append(mark,title);
 const podium=node('ol','','tdr-season-podium');
 const tied=new Set(finale.podium.filter((row,i,all)=>all.findIndex(r=>r.rank===row.rank)!==i).map(row=>row.rank));
 if(tied.size)podium.classList.add('is-tied');
 for(const rank of [1,2,3]){
  const finishers=finale.podium.filter(row=>row.rank===rank);
  if(!finishers.length)continue;
  const step=node('li','','tdr-season-step');step.dataset.rank=String(rank);
  for(const row of finishers){
   const line=node('div','','tdr-season-driver');
   const p=storyDriver(state,row.id)??{id:row.id,name:row.name};
   line.append(storyPortrait(p),node('strong',row.name),node('span',row.points+' pts'));
   step.append(line);
  }
  step.append(node('span','P'+rank,'tdr-season-position'));podium.append(step);
 }
 const foot=node('footer','','tdr-season-finale-foot'),result=node('div');
 result.append(node('small',T('TU RESULTADO FINAL','YOUR FINAL RESULT')),
  node('strong','P'+finale.player.rank+' · '+finale.player.points+' pts'));
 const actions=node('div','','tdr-season-finale-actions');
 if(onStandings)actions.append(control(T('Clasificación final','Final standings'),onStandings));
 const status=node('p','','tdr-story-status');status.setAttribute('role','status');
 if(onContinue){
  const next=control(
   storyAge(state.human)>=40?
    T('Volver a Campaña','Back to Campaign'):
    T('Empezar temporada ','Start season ')+(finale.season+1),
   async()=>{
    next.disabled=true;status.textContent=T('Guardando…','Saving…');
    try{await onContinue();}
    catch{status.textContent=T('No se pudo guardar. Inténtalo otra vez.','Could not save. Try again.');}
    finally{next.disabled=false;}
   },'is-primary');
  actions.append(next);
 }
 foot.append(result,actions);root.append(header,podium,foot,status);return root;
}
