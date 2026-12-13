import {getLanguage} from '../i18n/index.js';
import {currentAiCareerScope} from '../ai/aiPilotCareerScope.js';
import {hydrateStory,mutateStory} from './storyPersistence.js';
import {currentStoryJinamar,jinamarBracket,jinamarAiHeatInput,jinamarActiveRound,pendingStoryJinamarAiHeats,nextStoryJinamarHumanHeat,simulateStoryJinamar,STORY_JINAMAR_AFTER,storyJinamarSeason} from './storyJinamar.js';
import {STORY_CAR} from './storyState.js';
import {JINAMAR_NATIVE_TRACK} from '../jinamar/nativeVenue.mjs';
import {formatRaceResultTime} from '../ui/raceResultTime.js';
import {JINAMAR_AI_SIM_VERSION,replayJinamarAiHeat} from '../jinamar/storyAiHeat.js';
import {openJinamarAiReplay} from '../jinamar/storyAiReplay.js';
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
 panel.append(el('small',T('ESPECIAL · TEMPORADA ','SPECIAL EVENT · SEASON ')+season));
 if(!t){panel.append(el('p',T('El cuadro se fija tras la quinta prueba.','The bracket opens after round five.')));return panel;}
 const names=roundNames(),seedById=new Map(t.seeds.map(row=>[row.id,row]));
 const human=seedById.get('human:'+s.human.generation);
 const live=nextStoryJinamarHumanHeat(s,t);
 const activeRound=jinamarActiveRound(t),pending=pendingStoryJinamarAiHeats(s,t);
 const champion=seedById.get(t.champion);
 panel.append(el('p',T('Los cruces se fijan con la clasificación tras cinco pruebas. No reparten puntos ni Elo.','Seeded from the standings after five rounds. No championship points or Elo.')));
 if(!human)panel.append(el('p',T('Tu piloto no entró en los 16 clasificados. Puedes consultar el cuadro completo.','Your driver did not make the top 16. You can still view the full bracket.')));
 else panel.append(el('p',T('Entras como cabeza de serie n.º ','Your seed: ')+human.seed+'/16'));
 if(champion)panel.append(el('h3',T('Campeón: ','Champion: ')+champion.name,'tdr-story-jinamar-champion'));
 const status=el('p','','tdr-story-status');status.setAttribute('role','status');
 const actions=el('div','','tdr-story-jinamar-actions');
 if(activeRound>=0)panel.append(el('p',(T('RONDA ACTUAL · ','CURRENT ROUND · ')+names[activeRound]),'tdr-story-jinamar-round'));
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
  actions.prepend(race);
 }
 panel.append(actions,status);
 const bracket=jinamarBracket(t),grid=el('div','','tdr-story-jinamar-grid');
 const heat=(match)=>{
  const box=el('li','','tdr-story-jinamar-match');
  if(match.ids.includes(human?.id)&&human)box.dataset.human='true';
  match.ids.forEach((id,lane)=>{
   const pilot=seedById.get(id),row=el('span');
   if(id&&match.result?.winner===id)row.dataset.winner='true';
   row.append(el('b',pilot?('#'+pilot.seed):'—'),el('strong',pilot?.name??T('Por decidir','TBD')));
   if(match.result){const time=match.result.times[lane];row.append(el('time',time==null?'DNF':formatRaceResultTime(time)));}
   box.append(row);
  });
  if(match.result?.simulated)box.append(el('small',match.result.timing==='legacy-two-pass'?
   T('Estimación anterior · dos pasadas','Earlier estimate · two passes'):T('Simulación · total de dos pasadas','Simulation · two-pass total')));
  if(match.result?.simulationVersion===JINAMAR_AI_SIM_VERSION){
   const watch=makeButton(T('Ver manga','Watch heat'),()=>{
    const input=jinamarAiHeatInput(s,t,match),replay=replayJinamarAiHeat(input,match.result);
    if(!replay){watch.textContent=T('Repetición no disponible','Replay unavailable');watch.disabled=true;return;}
    let close=null;
    close=openJinamarAiReplay({pilotA:input.pilots[0],pilotB:input.pilots[1],trace:replay,lang:getLanguage(),
     onClose:()=>{if(close)scene.events.off('shutdown',close);watch.focus({preventScroll:true});}});
    if(close)scene.events.once('shutdown',close);
   });
   watch.className='tdr-jin-watch';
   watch.setAttribute('aria-label',T('Ver manga: ','Watch heat: ')+match.ids.map(id=>seedById.get(id).name).join(' / '));
   box.append(watch);
  }
  return box;
 };
 for(const half of ['A','B']){
  const side=el('section','','tdr-story-jinamar-half');side.append(el('h3',T('Mitad ','Half ')+half));
  bracket.slice(0,3).forEach((round,i)=>{
   const list=el('ul');round.filter(match=>match.half===half).forEach(match=>list.append(heat(match)));
   side.append(el('h4',names[i]),list);
  });
  grid.append(side);
 }
 const final=el('section','','tdr-story-jinamar-final'),last=el('ul');
 last.append(heat(bracket[3][0]));
 final.append(el('h3',names[3]),last);grid.append(final);
 panel.append(grid);
 return panel;
}
