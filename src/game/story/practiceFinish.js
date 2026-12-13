import {returnFromRace} from '../navigation/gameNavigation.js';
import {getLanguage} from '../i18n/index.js';
import {formatRaceResultTime} from '../ui/raceResultTime.js';
import './storyUi.css';
export function finishFreePractice(scene,ms){
 if(!scene._practiceSession||scene._freePracticeEnd?.isConnected)return false;
 const en=getLanguage()==='en';
 const dialog=document.createElement('dialog');dialog.className='tdr-story-stage-end';scene._freePracticeEnd=dialog;
 const title=document.createElement('h2');title.textContent=en?'Practice finished':'Práctica terminada';
 const time=document.createElement('p');time.textContent=Number.isFinite(ms)?formatRaceResultTime(ms):
   en?'No valid time. Checkpoints are required.':'Sin tiempo válido. Hay que pasar los controles.';
 const desc=document.createElement('p');desc.textContent=en?'No records, Elo or progress were saved.':'No se guardan récords, Elo ni progreso.';
 const mk=(text,action)=>{
   const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=action;return b;
 };
 scene._raceStarted=false;scene.carBody?.setVelocity?.(0,0);
 scene._stopRaceAudioNow?.();scene.physics?.world?.pause?.();
 scene._setSharedRaceControlsVisible?.(false);
 const back=()=>returnFromRace(scene);
 dialog.addEventListener('cancel',e=>{e.preventDefault();back();});
 const head=document.createElement('header'),body=document.createElement('div');
 head.className='tdr-stage-fixed-head';body.className='tdr-stage-fixed-body';
 head.append(title,mk(en?'Back to practice':'Volver a Práctica',back));
 body.append(time,desc,mk(en?'Retry':'Repetir',()=>scene.scene.restart(scene._raceEntryData)));
 dialog.append(head,body);
 scene.events.once('shutdown',()=>dialog.remove());
 document.body.append(dialog);dialog.showModal();return true;
}
