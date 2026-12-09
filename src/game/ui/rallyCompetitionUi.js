import {createRallyCompetition,getRallyEdition} from '../rally/rallyCompetition.mjs';
import {getPilotProfile} from '../social/pilotProfile.js';
import {savedRaceControlIdentity} from '../online/raceControlOnline.js';
import {getTrackPublicName} from '../tracks/trackPublicNames.js';
import {getLanguage} from '../i18n/index.js';
import './rallyCompetition.css';

const T=(es,en)=>getLanguage()==='en'?en:es;
const node=(tag,text='',cls='')=>{
  const e=document.createElement(tag);e.className=cls;e.textContent=text;return e;
};
const clock=ms=>Number.isSafeInteger(ms)?Math.floor(ms/60000)+':'+(ms%60000/1000).toFixed(3).padStart(6,'0'):'—';
const localCompetition=()=>createRallyCompetition({ownerId:savedRaceControlIdentity()||getPilotProfile().id});
const route=(scene,context)=>scene.scene.start('race',{gameMode:'timeattack',
  trackKey:context.trackId,carId:context.carId,rallyCompetitionEntry:context});
const restart=(scene,context)=>scene.scene.restart({gameMode:'timeattack',trackKey:context.trackId,
  carId:context.carId,rallyCompetitionEntry:context});
const stateKey='data-tdr-rally-competition';
function frame(scene,edition,{dismissible=true}={}){
  if(document.querySelector('['+stateKey+']'))return null;
  const dialog=node('dialog','','tdr-rally-competition');
  dialog.setAttribute(stateKey,edition.id);
  const title=node('h2',edition.name);title.id='tdr-rally-competition-title';dialog.setAttribute('aria-labelledby',title.id);
  const kicker=node('p',T('RALLY COMPLETO','FULL RALLY'),'tdr-rally-competition-kicker');
  const body=node('div','','tdr-rally-competition-body');
  const actions=node('div','','tdr-rally-competition-actions');
  const status=node('p','','tdr-rally-competition-status');status.setAttribute('role','status');
  dialog.append(kicker,title,body,status,actions);
  const close=()=>{scene.events?.off?.('shutdown',close);dialog.remove();};
  dialog.addEventListener('cancel',e=>{e.preventDefault();if(dismissible)close();});
  scene.events?.once?.('shutdown',close);
  const button=(label,fn,primary=false)=>{
    const el=node('button',label,primary?'primary':'');el.type='button';
    el.onclick=()=>{status.textContent='';try{fn();}catch(e){status.textContent=e.message;}};
    actions.append(el);return el;
  };
  document.body.append(dialog);
  dialog.showModal();
  return {dialog,body,kicker,status,actions,button,close};
}
function stageList(edition,attempt){
  const list=node('ol','','tdr-rally-competition-list');
  for(const [index,stage] of edition.stages.entries()){
    const item=node('li');
    const name=node('strong',getTrackPublicName(stage.trackId,getLanguage())||stage.name);
    const detail=node('small',((stage.distanceM||0)/1000).toLocaleString(getLanguage(),{maximumFractionDigits:2})+' km');
    const time=node('time',attempt?.stages?.[index]?clock(attempt.stages[index].elapsedMs):'—');
    if(attempt?.stageIndex===index)item.dataset.next='';
    item.append(name,detail,time);list.append(item);
  }
  return list;
}
function summary(ui,edition,attempt){
  const total=node('div','','tdr-rally-competition-total');
  total.append(node('span',attempt?.completed?T('TIEMPO TOTAL','TOTAL TIME'):T('ACUMULADO','RUNNING TOTAL')),
    node('strong',attempt?.stages?.length?clock(attempt.totalMs):'—'));
  ui.body.append(total,stageList(edition,attempt));
}
export function openRallyCompetition(scene,rallyId){
  const edition=getRallyEdition(rallyId);if(!edition)return false;
  const ui=frame(scene,edition);if(!ui)return false;
  try{
    const competition=localCompetition(),active=competition.getActive(rallyId),results=competition.listResults(rallyId,{currentOnly:true});
    const car=active?.carId||localStorage.getItem('tdr2:carId')||'stock';
    summary(ui,edition,active);
    ui.body.append(node('p',active?T('Tu intento se guarda al completar cada tramo.','Your attempt is saved after every stage.'):
      T('Mismo coche de serie en todos los tramos. El total suma los tiempos de un solo intento.','Use the same stock car for every stage. Your total combines times from a single attempt.')));
    if(results.length){
      const history=node('details','','tdr-rally-competition-history');
      history.append(node('summary',T('Mis resultados en este dispositivo','My results on this device')));
      const list=node('ol');
      for(const row of results){
        const when=new Date(row.completedAt).toLocaleDateString(getLanguage());
        list.append(node('li',clock(row.totalMs)+' · '+when));
      }
      history.append(list);ui.body.append(history);
    }
    ui.button(active?T('Continuar rally','Resume rally'):T('Correr rally completo','Race full rally'),()=>{
      if(!active)competition.begin(rallyId,car);
      const context=competition.launch(rallyId);
      ui.close();route(scene,context);
    },true);
    if(active)ui.button(T('Abandonar intento','Abandon attempt'),()=>{
      const warning=T('Se perderá solo el intento en curso. Tus resultados guardados no cambian.','Only the current attempt will be lost. Completed results stay saved.');
      if(ui.status.dataset.confirm!=='1'){ui.status.dataset.confirm='1';ui.status.textContent=warning+' '+T('Toca otra vez para confirmar.','Tap again to confirm.');return;}
      competition.abandon(rallyId);ui.close();openRallyCompetition(scene,rallyId);
    });
  }catch(e){ui.status.textContent=e.message;}
  ui.button(T('Volver','Back'),ui.close);
  return true;
}
export function showRallyCompetitionFinish(scene,finish){
  const entry=scene._raceEntryData?.rallyCompetitionEntry,edition=getRallyEdition(entry?.rallyId);
  if(!edition||!scene._usesRallyCompetitionSpec||scene._testMode||scene._useFactorySpec||scene._isoraStudioTrack||scene._physicsABPractice||
      scene._raceEntryData?.lapChallenge||scene._crafRaceLiveOnlineIntent||scene._raceEntryData?.gameMode!=='timeattack'||
      scene.track?.closed!==false||!scene._openStageFinished)return false;
  const ui=frame(scene,edition,{dismissible:false});if(!ui)return false;
  const goBack=()=>{ui.close();scene.scene.start('TrackGarageScene',{mode:'player',rallyCompetitionReturn:edition.id});};
  let attempt;
  try{
    const comp=localCompetition();
    const expected=edition.stages[entry.stageIndex];
    if(!finish||!expected||finish.stageRevision?.slice(0,16)!==expected.routeRevision)
      throw Error(T('No se pudo validar el tramo. El acumulado anterior sigue guardado.','This stage could not be validated. Earlier stages are still saved.'));
    const {trackId,carId,elapsedMs,s1,s2}=finish;
    const splitsMs=[s1,s2].filter(ms=>Number.isFinite(ms)&&ms>0&&ms<elapsedMs);
    attempt=comp.accept(entry,{trackId,carId,elapsedMs,splitsMs,valid:true});
    summary(ui,edition,attempt);
    if(attempt.completed){
      ui.kicker.textContent=T('RALLY COMPLETADO','RALLY COMPLETE');
      const best=comp.listResults(edition.id,{currentOnly:true})[0];
      ui.body.append(node('p',best?.id===attempt.id?T('Tu mejor rally en este dispositivo.','Your best rally on this device.'):
        T('Resultado guardado en este dispositivo.','Result saved on this device.')));
    }else{
      ui.kicker.textContent=T('TRAMO GUARDADO','STAGE SAVED');
      ui.button(T('Siguiente tramo','Next stage'),()=>{
        const context=comp.launch(edition.id);ui.close();restart(scene,context);
      },true);
    }
  }catch(e){ui.status.textContent=e.message;}
  ui.button(attempt?.completed?T('Volver al rally','Back to rally'):attempt?T('Volver a los tramos','Back to stages'):T('Salir sin registrar','Exit without saving'),goBack,!attempt||attempt.completed);
  return true;
}
