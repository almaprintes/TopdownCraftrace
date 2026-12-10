import {getLanguage} from '../i18n/index.js';
import {clock} from './duelState.js';
import './arcadeFinish.css';

export function mountArcadeFinish(root,report,stage){
  const modal=root?.querySelector('.modal'),details=modal?.querySelector('.scroll'),actions=modal?.querySelector('.actions');
  if(!details||!actions)return;
  const en=getLanguage()==='en';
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
    open.setAttribute('aria-expanded',String(expanded));
    open.textContent=expanded?(en?'Hide details':'Ocultar detalles'):(en?'View details':'Ver detalles');
    if(!expanded)details.scrollTop=0;
  };
  display(false);
  open.addEventListener('click',()=>display(open.getAttribute('aria-expanded')!=='true'));
  actions.prepend(open);
  const exit=actions.querySelector('[data-a="exit"]');
  if(exit)exit.textContent=en?'Back to garage':'Volver al garaje';
}
