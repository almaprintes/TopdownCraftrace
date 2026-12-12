import {currentAiCareerScope} from '../ai/aiPilotCareerScope.js';
import {currentStory,mutateStory} from './storyPersistence.js';
import {nextStoryJinamarHumanHeat,recordStoryJinamarHeat} from './storyJinamar.js';
import {JINAMAR_NATIVE_TRACK} from '../jinamar/nativeVenue.mjs';
import {STORY_CAR} from './storyState.js';
import {getLanguage} from '../i18n/index.js';
import {formatRaceResultTime} from '../ui/raceResultTime.js';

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
export function showStoryJinamarOutcome(scene){
 const ctx=scene._storyJinamarContext;
 if(!ctx)return false;
 const a=scene._jinamarClocks.player,b=scene._jinamarClocks.cpu,outcome=scene._jinamarOutcome;
 const dialog=el('dialog','','tdr-story-stage-end');
 dialog.addEventListener('cancel',e=>e.preventDefault());
 const title=el('h2','Jinámar · '+T('Resultado de la eliminatoria','Knockout result'));
 const status=el('p');status.setAttribute('role','status');
 const button=(copy,action)=>{const n=el('button',copy,'is-primary');n.type='button';n.onclick=action;return n;};
 scene.events.once('shutdown',()=>dialog.remove());
 scene._duelResultDom=dialog;
 const exit=button(T('Ver cuadro de Jinámar','View Jinámar bracket'),()=>returnToStoryJinamar(scene));
 if(outcome?.status!=='finished'){
  dialog.append(title,el('p',T('No se validaron las dos pasadas. Tu eliminatoria sigue pendiente.','Both passes must be validated. Your heat is still pending.')),
   button(T('Reintentar eliminatoria','Retry heat'),()=>scene.scene.restart({...scene._raceEntryData})),exit);
 }else{
  const time=ms=>Number.isFinite(ms)?formatRaceResultTime(Math.round(ms)):'—';
  const saveButton=button(T('Reintentar guardado','Retry save'),()=>void submit());
  async function submit(){
   saveButton.hidden=true;exit.disabled=true;
   status.textContent=T('Guardando…','Saving…');
   let saved=null;
   try{
    if(currentAiCareerScope()!==ctx.scope)throw Error('campaign-owner-changed');
    saved=await mutateStory(ctx.scope,s=>s&&recordStoryJinamarHeat(s,ctx.heat.token,{
      humanMs:Math.round(a.elapsedMs),rivalMs:b.elapsedMs==null?null:Math.round(b.elapsedMs),rivalDnf:outcome.rivalDnf===true,playerWon:outcome.winner==='player'}));
   }catch{}
   if(!dialog.isConnected)return;
   status.textContent=saved?T('Cuadro actualizado.','Bracket updated.'):T('No se pudo guardar la eliminatoria.','Could not save this heat.');
   saveButton.hidden=!!saved;exit.disabled=false;
  }
  dialog.append(title,el('p',(outcome.winner==='player'?ctx.state.human.name:ctx.heat.rival.name)+T(' gana la eliminatoria.',' wins the heat.')),
    el('p',ctx.state.human.name+' · '+time(a.elapsedMs)+'   /   '+ctx.heat.rival.name+' · '+(outcome.rivalDnf?T('No finalizó','Did not finish'):time(b.elapsedMs))),
    status,saveButton,exit);
  queueMicrotask(()=>void submit());
 }
 document.body.append(dialog);dialog.showModal();
 return true;
}
