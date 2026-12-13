import {appendWorkshopReceipts,competitionWorkshopReceipt} from '../garage/competitionWorkshopReceipts.js';
import {attachWorkshopNotice} from '../ui/competitionWorkshopNotice.js';
import {currentAiCareerScope} from '../ai/aiPilotCareerScope.js';
import {currentStory,mutateStory} from './storyPersistence.js';
import {nextStoryJinamarHumanHeat,recordStoryJinamarHeat} from './storyJinamar.js';
import {JINAMAR_NATIVE_TRACK} from '../jinamar/nativeVenue.mjs';
import {STORY_CAR} from './storyState.js';
import {getLanguage} from '../i18n/index.js';
import {formatRaceResultTime} from '../ui/raceResultTime.js';
import {storyPortrait} from './storyLeagueUi.js';
import './storyJinamarUi.css';

const T=(es,en)=>getLanguage()==='en'?en:es;
const el=(tag,copy,cls)=>{const a=document.createElement(tag);if(copy)a.textContent=copy;if(cls)a.className=cls;return a;};
export function storyJinamarRaceContext(data){
 if(typeof data?.storyJinamarToken!=='string'||data.trackKey!==JINAMAR_NATIVE_TRACK||
    data.gameMode!=='duel'||data.carId!==STORY_CAR)return null;
 const scope=currentAiCareerScope(),state=currentStory(scope),heat=state&&nextStoryJinamarHumanHeat(state);
 return heat?.token===data.storyJinamarToken?{scope,state,heat}:null;
}
let returnScope=null;
export function returnToStoryJinamar(scene){
 returnScope=scene._storyJinamarContext?.scope??null;
 return scene.scene.start('menu',{openProgram:'story'});
}
export function consumeStoryJinamarReturn(scope){
 const matches=returnScope===scope;
 returnScope=null;return matches;
}
const raceTime=ms=>Number.isFinite(ms)?formatRaceResultTime(Math.round(ms)):'—';
function resultLane(pilot,clock,lane,won,dnf){
 const card=el('section','','tdr-jin-result-lane');card.dataset.lane=lane;
 if(won)card.dataset.winner='true';
 const info=el('div','','tdr-jin-result-name');
 info.append(el('small',T('CARRIL ','LANE ')+lane),el('strong',pilot.name));
 const head=el('div','','tdr-jin-result-driver');head.append(storyPortrait(pilot),info);
 card.append(head,el('time',dnf?'DNF':raceTime(clock.elapsedMs)),el('small',won?T('Ganador','Winner'):
  dnf?T('No finalizó','Did not finish'):T('Tiempo total','Total time'),'tdr-jin-result-flag'));
 return card;
}
export function showStoryJinamarOutcome(scene){
 const ctx=scene._storyJinamarContext;
 if(!ctx)return false;
 const a=scene._jinamarClocks.player,b=scene._jinamarClocks.cpu,outcome=scene._jinamarOutcome;
 const dialog=el('dialog','','tdr-jin-result');
 dialog.setAttribute('aria-labelledby','tdr-jin-result-title');
 dialog.addEventListener('cancel',e=>e.preventDefault());
 const phase=[T('OCTAVOS','ROUND OF 16'),T('CUARTOS','QUARTER-FINAL'),T('SEMIFINALES','SEMI-FINAL'),T('FINAL','FINAL')][ctx.heat.h.round];
 const mast=el('header','','tdr-jin-result-mast');
 mast.append(el('strong','JINÁMAR'),el('span',T('CARRERA DE CAMPEONES','RACE OF CHAMPIONS')),el('b',phase));
 const title=el('h2');title.id='tdr-jin-result-title';
 const content=el('div','','tdr-jin-result-body');
 const status=el('p','','tdr-jin-result-status');status.setAttribute('role','status');
 const actions=el('div','','tdr-jin-result-actions');
 const button=(copy,action)=>{const n=el('button',copy);n.type='button';n.onclick=action;return n;};
 scene.events.once('shutdown',()=>dialog.remove());
 scene._duelResultDom=dialog;
 const exit=button(T('Ver cuadro de Jinámar','View Jinámar bracket'),()=>returnToStoryJinamar(scene));
 exit.className='is-primary';
 dialog.append(mast,content);content.append(title);
 if(outcome?.status!=='finished'){
  title.textContent=T('Eliminatoria pendiente','Heat pending');
  content.append(el('p',T('No se validaron las dos pasadas. Tu eliminatoria sigue pendiente.','Both passes must be validated. Your heat is still pending.')));
  actions.append(button(T('Reintentar eliminatoria','Retry heat'),()=>scene.scene.restart({...scene._raceEntryData})),exit);
 }else{
  const humanWon=outcome.winner==='player',last=ctx.heat.h.round===3;
  title.textContent=last?(humanWon?T('Campeón de Jinámar','Jinámar champion'):T('Subcampeón','Runner-up')):
   humanWon?T('A la siguiente ronda','Through to the next round'):T('Fin de la eliminatoria','Knocked out');
  const compare=el('div','','tdr-jin-result-comparison');
  const dnf=outcome.rivalDnf===true;
  const diff=dnf?null:Math.abs(Math.round(a.elapsedMs)-Math.round(b.elapsedMs));
  const margin=el('div','','tdr-jin-result-margin');
  margin.append(el('small',T('DIFERENCIA','GAP')),
   el('strong',diff===null?'DNF':diff===0?'0.000 s':'+'+(diff/1000).toFixed(3)+' s'));
  const headline=el('div','','tdr-jin-result-headline');
  title.replaceWith(headline);headline.append(title,margin);
  compare.append(resultLane(ctx.state.human,a,'A',humanWon,false),resultLane(ctx.heat.rival,b,'B',!humanWon,dnf));
  content.append(compare);
  if(Number.isFinite(a.splitMs)||Number.isFinite(b.splitMs)){
   const details=el('details','','tdr-jin-result-splits'),table=el('div','','tdr-jin-result-split-grid');
   details.append(el('summary',T('Ver tiempos por pasada','View split times')));
   const second=clock=>Number.isFinite(clock.splitMs)&&Number.isFinite(clock.elapsedMs)?clock.elapsedMs-clock.splitMs:null;
   for(const [i,times] of [[1,[a.splitMs,b.splitMs]],[2,[second(a),second(b)]]]){
    table.append(el('time',raceTime(times[0])),el('span',T('Pasada ','Pass ')+i),el('time',raceTime(times[1])));
   }
   details.append(table);content.append(details);
  }
  const saveButton=button(T('Reintentar guardado','Retry save'),()=>void submit());
  async function submit(){
   saveButton.hidden=true;exit.disabled=true;
   status.textContent=T('Guardando…','Saving…');
   let saved=null;
   try{
    if(currentAiCareerScope()!==ctx.scope)throw Error('campaign-owner-changed');
    const humanMs=Math.round(a.elapsedMs),rivalMs=b.elapsedMs==null?null:Math.round(b.elapsedMs);
    saved=await mutateStory(ctx.scope,s=>{
      const next=s&&recordStoryJinamarHeat(s,ctx.heat.token,{
        humanMs,rivalMs,rivalDnf:outcome.rivalDnf===true,playerWon:outcome.winner==='player'});
      if(!next)return null;
      const receipt=competitionWorkshopReceipt('jinamar',ctx.heat.token,humanMs,[rivalMs],150000);
      return appendWorkshopReceipts(next,[receipt]);
    });
   }catch{}
   if(!dialog.isConnected)return;
   status.textContent=saved?T('Cuadro actualizado.','Bracket updated.'):T('No se pudo guardar la eliminatoria.','Could not save this heat.');
   saveButton.hidden=!!saved;exit.disabled=false;
   const id='jinamar:'+ctx.heat.token;
   if(saved?.workshopReceipts?.some(r=>r.id===id))
    attachWorkshopNotice(content,{scope:ctx.scope,receipts:saved.workshopReceipts,ids:[id]});
  }
  actions.append(saveButton,exit);
  queueMicrotask(()=>void submit());
 }
 const footer=el('footer','','tdr-jin-result-footer');footer.append(status,actions);dialog.append(footer);
 document.body.append(dialog);dialog.showModal();
 return true;
}
