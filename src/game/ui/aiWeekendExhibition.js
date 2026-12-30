import {readAiExhibition,startAiExhibition,nextAiExhibitionRace,aiExhibitionLaunch,aiExhibitionSessionOnly,hydrateAiExhibition,flushAiExhibition,retryAiExhibitionSave,getAiExhibitionMode,selectAiExhibitionMode,aiExhibitionPlayerStatus,AI_EXHIBITION_HUMAN} from '../ai/aiWeekendExhibition.js';
import {formatRaceResultTime} from './raceResultTime.js';
import './aiWeekendExhibition.css';
const el=(tag,className,text)=>{const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node;};
const copy={
 es:{local:'EVENTO LOCAL · SIN CAMBIOS DE ELO',title:'Eliminatoria IA',playerTitle:'Eliminatoria · Tú contra 15 IA',description:'16 pilotos, 7 mangas. Mira cómo compiten y pasan de ronda los dos primeros.',playerDescription:'Inscríbete contra los 15 mejores pilotos según el Elo de tu partida. Correrás tus mangas; podrás ver las demás. Los dos primeros pasan de ronda.',rules:'Santa Cruz · Avenir Gripline de serie · 3 vueltas por manga',playerRules:'Santa Cruz · Gripline de serie · 3 vueltas · sin contacto',start:'Crear eliminatoria',enter:'Inscribirme',drive:'Correr mi manga',watch:'Ver siguiente manga',again:'Nueva eliminatoria',complete:'Campeón de la exhibición',official:'No hay campeonatos oficiales publicados. Este evento no modifica el Elo ni otorga premios.',saved:'Cuadro guardado en este dispositivo · sin Elo ni premios.',qual:'CLASIFICATORIAS',semi:'SEMIFINALES',final:'FINAL',waiting:'Pendiente de clasificados',next:'Próxima manga',done:'Finalizadas',retry:'La manga no pudo abrirse. Vuelve a intentarlo.',session:'No se ha podido guardar el cuadro. Reintenta antes de cerrar el juego.',saving:'Guardando eliminatoria…',loading:'Recuperando eliminatoria…',saveRetry:'Reintentar guardado',rosterError:'No se pudo leer la parrilla local. Vuelve a intentarlo.',unavailable:'La eliminatoria está disponible en DEV web.',spectator:'Espectador · 16 IA',player:'Competir · Tú + 15 IA',you:'TÚ',yourHeat:'Te toca correr',eliminated:'Eliminado · sigue viendo las mangas',finalist:'Finalista',champion:'¡Campeón!'},
 en:{local:'LOCAL EVENT · ELO UNCHANGED',title:'AI knockout',playerTitle:'Knockout · You vs 15 AI',description:'16 drivers, 7 races. Watch them compete; the top two advance.',playerDescription:'Enter against the 15 best local Elo drivers. Race your heats and watch the others. The top two advance.',rules:'Santa Cruz · stock Avenir Gripline · 3 laps per race',playerRules:'Santa Cruz · stock Gripline · 3 laps · no contact',start:'Create knockout',enter:'Enter event',drive:'Race my heat',watch:'Watch next race',again:'New knockout',complete:'Exhibition champion',official:'No official championships are published. This event does not change Elo or award rewards.',saved:'Bracket saved on this device · no Elo changes or rewards.',qual:'QUALIFYING',semi:'SEMIFINALS',final:'FINAL',waiting:'Awaiting qualifiers',next:'Next race',done:'Completed',retry:'Could not open the race. Try again.',session:'The bracket could not be saved. Retry before closing the game.',saving:'Saving knockout…',loading:'Restoring knockout…',saveRetry:'Retry save',rosterError:'Could not read the local grid. Try again.',unavailable:'The knockout is available in web DEV.',spectator:'Spectator · 16 AI',player:'Race · You + 15 AI',you:'YOU',yourHeat:'Your heat',eliminated:'Eliminated · keep watching',finalist:'Finalist',champion:'Champion!'}
};
export function mountAiWeekendExhibition(host,{language='es',onLaunch,loadRoster}={}){
 const t=copy[language==='en'?'en':'es'];
 const root=el('section','rc2-exhibition');host.append(root);
 let busy=false,mode=getAiExhibitionMode(),generation=0;
 const mountMode=async nextMode=>{
  if(busy)return;
  mode=selectAiExhibitionMode(nextMode);busy=true;const token=++generation;
  root.replaceChildren(el('p','rc2-exhibition-alert',t.loading));
  await hydrateAiExhibition(mode);
  if(!root.isConnected||token!==generation)return;
  busy=false;render();
 };
 const render=()=>{
  const playing=mode==='player',state=readAiExhibition(mode),next=nextAiExhibitionRace(state),bracket=state?.bracket;
  const yourHeat=playing&&next?.pilots?.includes(AI_EXHIBITION_HUMAN);
  const tabs=el('div','rc2-exhibition-modes');
  for(const [key,text] of [['spectator',t.spectator],['player',t.player]]){
   const b=el('button','',text);b.type='button';b.dataset.eventMode=key;b.setAttribute('aria-pressed',String(mode===key));
   b.onclick=()=>{if(mode!==key)void mountMode(key);};tabs.append(b);
  }
  const alert=el('p','rc2-exhibition-alert',aiExhibitionSessionOnly(mode)?t.session:bracket?t.saved:t.official);alert.setAttribute('role','status');
  const hero=el('section','rc2-exhibition-hero');
  const title=el('div');title.append(el('small','rc2-exhibition-kicker',t.local),el('h2','',playing?t.playerTitle:t.title),el('p','',playing?t.playerRules:t.rules));
  const action=el('button','rc2-exhibition-action',!bracket?(playing?t.enter:t.start):next?(yourHeat?t.drive:t.watch):t.again);action.type='button';
  const launch=async()=>{
   if(busy)return;busy=true;action.disabled=true;
   if(!bracket||!next){
    alert.textContent=t.saving;
    try{
     const roster=loadRoster?await loadRoster():undefined;if(!root.isConnected)return;
     const pilots=Array.isArray(roster)?roster:roster?.pilots;
     startAiExhibition(pilots,{mode,human:roster?.human});await flushAiExhibition(mode);
     busy=false;if(root.isConnected)render();
    }catch{busy=false;action.disabled=false;alert.textContent=t.rosterError;}return;
   }
   const data=aiExhibitionLaunch(readAiExhibition(mode));if(!data){busy=false;render();return;}
   if(typeof onLaunch!=='function'){busy=false;action.disabled=false;alert.textContent=t.unavailable;return;}
   try{await onLaunch(data);}catch{busy=false;action.disabled=false;alert.textContent=t.retry;}
  };
  action.addEventListener('click',launch);
  hero.append(title,action);root.replaceChildren(tabs,hero,alert);
  if(aiExhibitionSessionOnly(mode)&&state){
   const retry=el('button','rc2-exhibition-action rc2-exhibition-retry',t.saveRetry);retry.type='button';
   retry.onclick=async()=>{if(busy)return;busy=true;retry.disabled=true;action.disabled=true;alert.textContent=t.saving;await retryAiExhibitionSave(mode);busy=false;if(root.isConnected)render();};alert.append(' ',retry);
  }
  if(!bracket){root.append(el('p','rc2-exhibition-intro',playing?t.playerDescription:t.description));return;}
  const seedName=id=>bracket.seedSnapshot.find(p=>p.id===id)?.name||id;
  const name=id=>id===AI_EXHIBITION_HUMAN?seedName(id)+' · '+t.you:seedName(id);
  const playerStatus=aiExhibitionPlayerStatus(state),progress=el('div','rc2-exhibition-progress');
  const headline=next?(playerStatus==='eliminated'?t.eliminated:yourHeat?t.yourHeat+' · '+next.id:t.next+' · '+next.id):
    playerStatus==='champion'?t.champion:playerStatus==='finalist'?t.finalist+' · '+t.complete+' · '+seedName(bracket.championId):t.complete+' · '+seedName(bracket.championId);
  progress.append(el('span','',t.done+': '+bracket.races.filter(r=>r.results).length+'/7'),el('strong','',headline));root.append(progress);
  const grid=el('div','rc2-exhibition-board');
  for(const [stage,label] of [['qualifying',t.qual],['semifinal',t.semi],['final',t.final]]){
   const col=el('section','rc2-exhibition-col');col.append(el('h3','',label));
   for(const race of bracket.races.filter(r=>r.stage===stage)){
    const card=el('article','rc2-exhibition-race'+(race.id===next?.id?' is-next':'')+(race.pilots?.includes(AI_EXHIBITION_HUMAN)?' is-player-heat':''));
    card.append(el('b','',race.id+(race.results?' ✓':'')));
    if(race.results){race.results.forEach((f,i)=>{
     const row=el('div','rc2-exhibition-row'+(i<2&&race.stage!=='final'||i===0&&race.stage==='final'?' is-advancing':'')+(f.id===AI_EXHIBITION_HUMAN?' is-human':''));
     row.append(el('span','',(i+1)+'. '+name(f.id)),el('time','',formatRaceResultTime(f.elapsedMs)));card.append(row);
    });}
    else if(race.pilots)race.pilots.forEach(id=>card.append(el('span',id===AI_EXHIBITION_HUMAN?'is-human':'',name(id))));
    else card.append(el('span','',t.waiting));
    col.append(card);
   }
   grid.append(col);
  }
  root.append(grid);
 };
 void mountMode(mode);
}
