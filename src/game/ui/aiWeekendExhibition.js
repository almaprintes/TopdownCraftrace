import {readAiExhibition,startAiExhibition,nextAiExhibitionRace,aiExhibitionLaunch,aiExhibitionSessionOnly,hydrateAiExhibition,flushAiExhibition,retryAiExhibitionSave} from '../ai/aiWeekendExhibition.js';
import {formatRaceResultTime} from './raceResultTime.js';
import './aiWeekendExhibition.css';
const el=(tag,className,text)=>{const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node;};
const copy={es:{local:'EXHIBICIÓN LOCAL · SIN CAMBIOS DE ELO',title:'Eliminatoria IA',description:'16 pilotos, 7 mangas. Mira cómo compiten y pasan de ronda los dos primeros.',rules:'Santa Cruz · Avenir Gripline de serie · 3 vueltas por manga',start:'Crear eliminatoria',watch:'Ver siguiente manga',again:'Nueva eliminatoria',complete:'Campeón de la exhibición',official:'No hay campeonatos oficiales publicados. La exhibición no modifica el Elo ni otorga premios.',saved:'Cuadro guardado en este dispositivo · sin Elo ni premios.',qual:'CLASIFICATORIAS',semi:'SEMIFINALES',final:'FINAL',waiting:'Pendiente de clasificados',next:'Próxima manga',done:'Finalizadas',retry:'La manga no pudo abrirse. Vuelve a intentarlo.',session:'No se ha podido guardar el cuadro. Reintenta antes de cerrar el juego.',saving:'Guardando eliminatoria…',loading:'Recuperando eliminatoria…',saveRetry:'Reintentar guardado',rosterError:'No se pudo leer la parrilla local. Vuelve a intentarlo.',unavailable:'La exhibición está disponible en DEV web.'},en:{local:'LOCAL EXHIBITION · ELO UNCHANGED',title:'AI knockout',description:'16 drivers, 7 races. Watch them compete; the top two advance.',rules:'Santa Cruz · stock Avenir Gripline · 3 laps per race',start:'Create knockout',watch:'Watch next race',again:'New knockout',complete:'Exhibition champion',official:'No official championships are published. The exhibition does not change Elo or award rewards.',saved:'Bracket saved on this device · no Elo changes or rewards.',qual:'QUALIFYING',semi:'SEMIFINALS',final:'FINAL',waiting:'Awaiting qualifiers',next:'Next race',done:'Completed',retry:'Could not open the race. Try again.',session:'The bracket could not be saved. Retry before closing the game.',saving:'Saving knockout…',loading:'Restoring knockout…',saveRetry:'Retry save',rosterError:'Could not read the local grid. Try again.',unavailable:'The exhibition is available in web DEV.'}};
export function mountAiWeekendExhibition(host,{language='es',onLaunch,loadRoster}={}){
 const t=copy[language==='en'?'en':'es'];
 const root=el('section','rc2-exhibition');host.append(root);
 let busy=false;
 const render=()=>{
  const state=readAiExhibition(),next=nextAiExhibitionRace(state),bracket=state?.bracket;
  const alert=el('p','rc2-exhibition-alert',aiExhibitionSessionOnly()?t.session:bracket?t.saved:t.official);alert.setAttribute('role','status');
  const hero=el('section','rc2-exhibition-hero');
  const title=el('div');title.append(el('small','rc2-exhibition-kicker',t.local),el('h2','',t.title),el('p','',t.rules));
  const action=el('button','rc2-exhibition-action',!bracket?t.start:next?t.watch:t.again);action.type='button';
  const launch=async()=>{
   if(busy)return;busy=true;action.disabled=true;
   if(!bracket||!next){
    alert.textContent=t.saving;
    try{const roster=loadRoster?await loadRoster():undefined;if(!root.isConnected)return;startAiExhibition(roster);await flushAiExhibition();busy=false;if(root.isConnected)render();}
    catch{busy=false;action.disabled=false;alert.textContent=t.rosterError;}return;
   }
   const data=aiExhibitionLaunch(readAiExhibition());if(!data){busy=false;render();return;}
   if(typeof onLaunch!=='function'){busy=false;action.disabled=false;alert.textContent=t.unavailable;return;}
   try{onLaunch(data);}catch{busy=false;action.disabled=false;alert.textContent=t.retry;}
  };
  action.addEventListener('click',launch);
  hero.append(title,action);root.replaceChildren(hero,alert);
  if(aiExhibitionSessionOnly()&&state){const retry=el('button','rc2-exhibition-action rc2-exhibition-retry',t.saveRetry);retry.type='button';retry.onclick=async()=>{if(busy)return;busy=true;retry.disabled=true;action.disabled=true;alert.textContent=t.saving;await retryAiExhibitionSave();busy=false;if(root.isConnected)render();};alert.append(' ',retry);}
  if(!bracket){root.append(el('p','rc2-exhibition-intro',t.description));return;}
  const seedName=id=>bracket.seedSnapshot.find(p=>p.id===id)?.name||id;
  const progress=el('div','rc2-exhibition-progress');
  progress.append(el('span','',t.done+': '+bracket.races.filter(r=>r.results).length+'/7'),el('strong','',next?t.next+' · '+next.id:t.complete+' · '+seedName(bracket.championId)));root.append(progress);
  const grid=el('div','rc2-exhibition-board');
  for(const [stage,label] of [['qualifying',t.qual],['semifinal',t.semi],['final',t.final]]){
   const col=el('section','rc2-exhibition-col');col.append(el('h3','',label));
   for(const race of bracket.races.filter(r=>r.stage===stage)){
    const card=el('article','rc2-exhibition-race'+(race.id===next?.id?' is-next':''));card.append(el('b','',race.id+(race.results?' ✓':'')));
    if(race.results){race.results.forEach((f,i)=>{const row=el('div','rc2-exhibition-row'+(i<2&&race.stage!=='final'||i===0&&race.stage==='final'?' is-advancing':''));row.append(el('span','',(i+1)+'. '+seedName(f.id)),el('time','',formatRaceResultTime(f.elapsedMs)));card.append(row);});}
    else if(race.pilots)race.pilots.forEach(id=>card.append(el('span','',seedName(id))));
    else card.append(el('span','',t.waiting));
    col.append(card);
   }
   grid.append(col);
  }
  root.append(grid);
 };
 root.append(el('p','rc2-exhibition-alert',t.loading));
 void hydrateAiExhibition().then(()=>{if(root.isConnected)render();});
}
