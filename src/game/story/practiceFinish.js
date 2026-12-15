import {returnFromRace} from '../navigation/gameNavigation.js';
import {getLanguage} from '../i18n/index.js';
import {formatRaceResultTime} from '../ui/raceResultTime.js';
import {getTrackPublicName} from '../tracks/trackPublicNames.js';
import {CAR_SPECS} from '../cars/carSpecs.js';
import './practiceReceipt.css';

const node=(tag,text='',cls='')=>{
 const n=document.createElement(tag);n.className=cls;n.textContent=text;return n;
};

export function finishFreePractice(scene,ms){
 if(!scene._practiceSession||scene._freePracticeEnd?.isConnected)return false;
 const lang=getLanguage(),T=(es,en)=>lang==='en'?en:es;
 const stage=scene.track?.closed===false,valid=Number.isFinite(ms)&&ms>0;
 const name=getTrackPublicName(scene.trackKey,lang);
 const car=CAR_SPECS[scene.carId]?.name||scene.carId;
 const dialog=node('dialog','','tdr-practice-receipt');scene._freePracticeEnd=dialog;
 const title=node('h2',T('Práctica terminada','Practice finished'));title.id='tdr-practice-receipt-title';
 dialog.setAttribute('aria-labelledby',title.id);
 let departing=false;
 const run=fn=>()=>{
  if(departing||!dialog.isConnected)return;
  departing=true;back.disabled=true;retry.disabled=true;fn();
 };
 const button=(text,action,cls)=>{
  const b=node('button',text,cls);b.type='button';b.onclick=action;return b;
 };
 const back=button(T('‹ Volver a Práctica','‹ Back to practice'),run(()=>returnFromRace(scene)));
 const retry=button(T('Repetir','Retry'),run(()=>scene.scene.restart({...scene._raceEntryData})),'tdr-practice-retry');
 retry.autofocus=true;
 const header=node('header','','tdr-practice-head'),brand=node('div');
 brand.append(node('small',T('ENTRENAMIENTO LIBRE','FREE PRACTICE')),title);header.append(brand,back);
 const body=node('div','','tdr-practice-receipt-body'),score=node('div','','tdr-practice-score');
 score.dataset.valid=String(valid);
 if(valid){
  score.append(node('small',stage?T('TIEMPO DEL TRAMO','STAGE TIME'):T('MEJOR VUELTA DE LA SESIÓN','BEST LAP OF THE SESSION')),
   node('time',formatRaceResultTime(Math.round(ms))));
 }else{
  score.append(node('small',T('RESULTADO DE LA SESIÓN','SESSION RESULT')),
   node('strong',stage?T('Sin tramo válido','No valid stage'):T('Sin vuelta válida','No valid lap')),
   node('p',T('Completa todos los controles para marcar un tiempo.','Clear all checkpoints to set a time.')));
 }
 const identity=node('div','','tdr-practice-identity');identity.append(node('strong',name),node('span',car?car+' · '+T('De serie','Stock'):T('Coche de serie','Stock car')));
 const details=node('div','','tdr-practice-receipt-summary');details.append(identity,score);
 body.append(details);
 const footer=node('footer','','tdr-practice-footer');
 footer.append(node('p',T('Solo práctica. Sin récords, Elo ni progreso.','Practice only. No records, Elo or progress.')),retry);
 scene._field002?.finishInto(body);
 dialog.append(header,body,footer);
 scene._raceStarted=false;scene.carBody?.setVelocity?.(0,0);
 scene._stopRaceAudioNow?.();scene.physics?.world?.pause?.();
 scene._setSharedRaceControlsVisible?.(false);
 dialog.addEventListener('cancel',e=>{e.preventDefault();back.click();});
 scene.events.once('shutdown',()=>dialog.remove());
 document.body.append(dialog);dialog.showModal();return true;
}
