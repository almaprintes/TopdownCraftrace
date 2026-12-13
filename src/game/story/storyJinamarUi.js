import {getLanguage} from '../i18n/index.js';
import {currentAiCareerScope} from '../ai/aiPilotCareerScope.js';
import {hydrateStory,mutateStory} from './storyPersistence.js';
import {currentStoryJinamar,jinamarBracket,jinamarAiHeatInput,jinamarActiveRound,pendingStoryJinamarAiHeats,nextStoryJinamarHumanHeat,simulateStoryJinamar,STORY_JINAMAR_AFTER,storyJinamarSeason} from './storyJinamar.js';
import {STORY_CAR} from './storyState.js';
import {JINAMAR_NATIVE_TRACK} from '../jinamar/nativeVenue.mjs';
import {formatRaceResultTime} from '../ui/raceResultTime.js';
import {JINAMAR_AI_SIM_VERSION,replayJinamarAiHeat} from '../jinamar/storyAiHeat.js';
import {openJinamarAiReplay} from '../jinamar/storyAiReplay.js';
import {openTournamentMatch,tournamentMap} from './storyJinamarBoard.js';
import './storyJinamarUi.css';

const T=(es,en)=>getLanguage()==='en'?en:es;
const el=(tag,copy,cls)=>{const a=document.createElement(tag);if(copy)a.textContent=copy;if(cls)a.className=cls;return a;};
const makeButton=(copy,action)=>{const b=el('button',copy,'is-primary');b.type='button';b.onclick=action;return b;};
const roundNames=()=>[T('Octavos','Round of 16'),T('Cuartos','Quarter-finals'),T('Semifinales','Semi-finals'),T('Final','Final')];

export function storyJinamarTile(s,onOpen){
 const season=storyJinamarSeason(s),t=currentStoryJinamar(s);
 const tile=el('section','','tdr-story-round tdr-story-jinamar-tile');
 tile.append(el('small',T('EVENTO ESPECIAL · TEMPORADA ','SPECIAL EVENT · SEASON ')+season),el('h2','Jinámar · '+T('Carrera de Campeones','Race of Champions')));
 if(!t)tile.append(el('p',T('Se abre al completar la 5.ª prueba. Pasan los 16 primeros.','Opens after round five. The top 16 qualify.')));
 else{
  const champion=t.seeds.find(r=>r.id===t.champion);
  tile.append(el('p',champion?T('Campeón: ','Champion: ')+champion.name:T('Cuadro de 16 pilotos. Un duelo, dos pasadas y solo uno avanza.','16-driver knockout. One duel, two passes, one advances.')));
  tile.append(makeButton(T('Ver cuadro de Jinámar','View Jinámar bracket'),onOpen));
 }
 return tile;
}

export function storyJinamarPanel(s,scene,scope,refresh){
 const panel=el('section','','tdr-story-round tdr-story-jinamar-panel'),season=storyJinamarSeason(s),t=currentStoryJinamar(s);
 if(!t){panel.append(el('p',T('El cuadro se fija tras la quinta prueba.','The bracket opens after round five.')));return panel;}
 const names=roundNames(),seedById=new Map(t.seeds.map(row=>[row.id,row]));
 const human=seedById.get('human:'+s.human.generation);
 const live=nextStoryJinamarHumanHeat(s,t);
 const activeRound=jinamarActiveRound(t),pending=pendingStoryJinamarAiHeats(s,t);
 const champion=seedById.get(t.champion);
 const header=el('header','','tdr-jin-board-head');
 const lead=el('div'); lead.append(el('small',T('TEMPORADA ','SEASON ')+season),el('h3',champion?champion.name:activeRound>=0?names[activeRound]:'Jinámar'));
 const sub=champion?T('Campeón de Jinámar','Jinámar champion'):human?T('Cabeza de serie ','Seed ')+human.seed+' / 16':T('Fuera de los 16 clasificados','Outside the top 16');
 header.append(lead,el('span',sub,'tdr-jin-board-tag'));
 const rail=el('div','','tdr-jin-map-rail');rail.append(header);panel.append(rail);
 const status=el('p','','tdr-story-status');status.setAttribute('role','status');
 const actions=el('div','','tdr-story-jinamar-actions');
 let playActive=null;
 if(pending.length&&!live&&!champion){
  const sim=makeButton(T('Simular IA · ','Simulate AI · ')+names[activeRound],async()=>{
   sim.disabled=true;status.textContent=T('Guardando cuadro…','Saving bracket…');
   try{
    if(currentAiCareerScope()!==scope||!await mutateStory(scope,before=>before?.id===s.id&&before.human.generation===s.human.generation?simulateStoryJinamar(before,season,activeRound):null))throw Error();
    refresh();
   }catch{status.textContent=T('No se pudo actualizar el cuadro.','Could not update the bracket.');sim.disabled=false;}
  });
  actions.append(sim);
 }
 if(live&&!champion){
  const race=makeButton(T('Correr ','Race ')+names[live.h.round]+T(' contra ',' against ')+live.rival.name,async()=>{
   race.disabled=true;status.textContent=T('Preparando Jinámar…','Loading Jinámar…');
   try{
    const latest=await hydrateStory(scope);
    if(!latest||currentAiCareerScope()!==scope||nextStoryJinamarHumanHeat(latest)?.token!==live.token||
       await globalThis.__tdrWarmRaceScene?.()!==true)throw Error();
    if(!race.isConnected||scene.sys?.isActive?.()===false)return;
    scene.scene.start('race',{gameMode:'duel',trackKey:JINAMAR_NATIVE_TRACK,carId:STORY_CAR,storyJinamarToken:live.token});
   }catch{status.textContent=T('No se pudo cargar la eliminatoria.','Could not load this heat.');race.disabled=false;}
  });
  actions.prepend(race);playActive=()=>race.click();
 }
 rail.append(actions);panel.append(status);
 const bracket=jinamarBracket(t),grid=el('div','','tdr-story-jinamar-grid');
 const watchMatch=(match,focus)=>{
  const input=jinamarAiHeatInput(s,t,match),replay=replayJinamarAiHeat(input,match.result);
  if(!replay)return false;
  let close=null;
  close=openJinamarAiReplay({pilotA:input.pilots[0],pilotB:input.pilots[1],trace:replay,lang:getLanguage(),
   onClose:()=>{if(close)scene.events.off('shutdown',close);focus.focus({preventScroll:true});}});
  if(close)scene.events.once('shutdown',close);
  return !!close;
 };
 const heat=(match)=>{
  const box=el('li','','tdr-story-jinamar-match');
  if(match.ids.includes(human?.id)&&human)box.dataset.human='true';
  if(match.result)box.dataset.complete='true';
  match.ids.forEach((id,lane)=>{
   const pilot=seedById.get(id),row=el('div','','tdr-jin-match-driver');
   if(id&&match.result?.winner===id)row.dataset.winner='true';
   row.append(el('b',pilot?String(pilot.seed).padStart(2,'0'):'—'),el('strong',pilot?.name??T('Por decidir','TBD')));
   if(match.result){const time=match.result.times[lane];row.append(el('time',time==null?'DNF':formatRaceResultTime(time)));}
   box.append(row);
  });
  const footer=el('div','','tdr-jin-match-footer');
  footer.append(el('small',match.result?.timing==='legacy-two-pass'?T('Estimación','Estimate'):
   match.result?.simulated?T('Simulada','Simulated'):match.result?T('Oficial','Official'):
   match.ids.every(Boolean)?T('Pendiente','Pending'):T('Por decidir','TBD')));
  if(match.result?.simulationVersion===JINAMAR_AI_SIM_VERSION){
   const watch=makeButton(T('Ver manga','Watch heat'),()=>{
    if(!watchMatch(match,watch)){watch.textContent=T('Repetición no disponible','Replay unavailable');watch.disabled=true;}
   });
   watch.className='tdr-jin-watch';
   watch.setAttribute('aria-label',T('Ver manga: ','Watch heat: ')+match.ids.map(id=>seedById.get(id).name).join(' / '));
   footer.append(watch);
  }
  box.append(footer);return box;
 };
 const picker=el('nav','','tdr-jin-board-picker');picker.setAttribute('aria-label',T('Fase del torneo','Tournament round'));
 const phases=[];
 const map=tournamentMap({rounds:bracket,roundNames:names,seedById,human,identity:s.human,champion,liveKey:live?.h.key,
  open:(match,trigger)=>openTournamentMatch({match,round:names[match.round],drivers:match.ids.map(id=>seedById.get(id)),identity:s.human,
   events:scene.events,trigger,onRace:live?.h.key===match.key?playActive:null,
   onWatch:match.result?.simulationVersion===JINAMAR_AI_SIM_VERSION?()=>{
    if(!watchMatch(match,trigger))status.textContent=T('Repetición no disponible.','Replay unavailable.');
   }:null})});
 const overview=el('button',T('Cuadro','Bracket'));overview.type='button';overview.setAttribute('aria-controls',map.id);
 overview.onclick=()=>select(-1);picker.append(overview);panel.append(map);
 function select(index){
  overview.setAttribute('aria-pressed',String(index===-1));map.hidden=index!==-1;
  phases.forEach(({button,view},i)=>{button.setAttribute('aria-pressed',String(i===index));view.hidden=i!==index;});
 }
 bracket.forEach((matches,i)=>{
  const button=el('button',names[i]);button.type='button';button.setAttribute('aria-controls','tdr-jin-phase-'+i);
  button.onclick=()=>select(i);picker.append(button);
  const view=el('section','','tdr-jin-board-phase');view.id='tdr-jin-phase-'+i;view.setAttribute('aria-label',names[i]);
  if(i===3){const list=el('ul');list.append(heat(matches[0]));view.append(list);}
  else{
   const sides=el('div','','tdr-jin-board-sides');
   for(const half of ['A','B']){
    const side=el('section');const list=el('ul');matches.filter(match=>match.half===half).forEach(match=>list.append(heat(match)));
    side.append(el('h4',T('Mitad ','Half ')+half),list);sides.append(side);
   }
   view.append(sides);
  }
  phases.push({button,view});grid.append(view);
 });
 select(-1);panel.insertBefore(picker,map);
 panel.append(grid);
 return panel;
}
