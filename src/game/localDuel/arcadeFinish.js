import {getLanguage} from '../i18n/index.js';
import {clock} from './duelState.js';
import {clockFinishOverviewData,mountClockFinishOverview} from './clockFinishOverview.js';
import {mountClockFinishTechnical} from './clockFinishTechnical.js';
import './arcadeFinish.css';
import './clockFinishTechnical.css';

export function mountArcadeFinish(root,report,stage,{onRetry,backToGarage=false}={}){
  const modal=root?.querySelector('.modal'),details=modal?.querySelector('.scroll'),actions=modal?.querySelector('.actions');
  if(!details||!actions)return;
  const en=getLanguage()==='en';
  const clockFinish=typeof onRetry==='function';
  const stageFinish=clockFinish&&!!report.stage;
  const resultTitle=stageFinish?(en?'Stage result':'Resultado del tramo'):(en?'Time trial result':'Resultado de Contrarreloj');
  if(stageFinish)root.dataset.stageFinish='1';
  const hero=document.createElement('header');hero.className='tdr-arcade-finish';
  const label=document.createElement('small');label.textContent=en?'CHEQUERED FLAG':'BANDERA A CUADROS';
  const title=document.createElement('h2');title.textContent=report.trackName;
  const line=document.createElement('p');line.textContent=report.carName;
  const time=document.createElement('strong');time.textContent=clock(report.bestMs);
  const caption=document.createElement('span');
  caption.textContent=!report.bestMs?(en?'No valid time':'Sin tiempo válido'):
    stage?(en?'Stage time':'Tiempo del tramo'):(en?'Best lap':'Mejor vuelta');
  const stamp=document.createElement('div');stamp.append(time,caption);
  const id=document.createElement('div');id.append(label,title,line);
  hero.append(id,stamp);
  modal.prepend(hero);
  root.dataset.arcadeFinish='1';
  const open=document.createElement('button');open.type='button';open.className='tdr-arcade-details';
  details.id='tdr-arcade-technical-details';
  open.setAttribute('aria-controls',details.id);
  const display=expanded=>{
    root.classList.toggle('is-arcade-expanded',expanded);
    const heading=modal.querySelector('.tdr-clock-finish-head h2');
    if(heading&&clockFinish)heading.textContent=expanded?(en?'Technical details':'Detalles técnicos'):resultTitle;
    open.setAttribute('aria-expanded',String(expanded));
    open.textContent=clockFinish
      ? (expanded?(en?'Back to result':'Volver al resultado'):(en?'Technical details':'Detalles técnicos'))
      : (expanded?(en?'Hide details':'Ocultar detalles'):(en?'View details':'Ver detalles'));
    if(!expanded)details.scrollTop=0;
  };
  display(false);
  open.addEventListener('click',()=>display(open.getAttribute('aria-expanded')!=='true'));
  actions.prepend(open);
  const exit=actions.querySelector('[data-a="exit"]');
  if(!clockFinish){
    if(exit)exit.textContent=en?'Back to garage':'Volver al garaje';
    return;
  }
  root.dataset.clockFinish='1';
  const header=document.createElement('header');header.className='tdr-clock-finish-head';
  const heading=document.createElement('h2');heading.textContent=resultTitle;
  const techMeta=document.createElement('span');techMeta.className='tdr-clock-tech-head-meta';
  techMeta.textContent=report.trackName+' · '+clock(report.bestMs);
  header.append(heading,techMeta);
  if(exit){
    exit.textContent=backToGarage?(en?'Back to garage':'Volver al garaje'):(en?'Back to time trial':'Volver a Contrarreloj');exit.classList.remove('primary');header.append(exit);
  }
  modal.prepend(header);
  label.textContent=stageFinish?(en?'RALLY · STAGE':'RALLY · TRAMO'):(en?'CIRCUIT · TIME TRIAL':'CIRCUITO · CONTRARRELOJ');
  const completed=(report.laps||[]).length;
  line.textContent=stageFinish?report.carName+' · '+(report.stage.completed?(en?'Stage complete':'Tramo completado'):(en?'Stage unfinished':'Tramo sin completar')):report.carName+' · '+completed+' '+(completed===1?(en?'lap':'vuelta'):(en?'laps':'vueltas'))+' · '+clockFinishOverviewData(report).duration+(en?' on track':' en pista');
  mountClockFinishOverview(root,modal,report,en);
  mountClockFinishTechnical(root,en);
  const retry=document.createElement('button');retry.type='button';retry.className='tdr-clock-repeat';
  retry.textContent=en?'Race again':'Repetir';
  retry.addEventListener('click',()=>{if(retry.disabled)return;retry.disabled=true;if(exit)exit.disabled=true;onRetry();});
  actions.append(retry);
  retry.focus({preventScroll:true});
}
