import {getLanguage} from '../i18n/index.js';
import {selectJinamarPilot} from '../ai/jinamarPilot.js';
import {resultPortrait} from './raceResultsPresentation.js';
import './jinamar-duel-intro.css';
import './app-header.css';

const node=(tag,cls,label)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(label)a.textContent=label;return a;};
export function presentJinamarDuelIntro({previousId,onContinue}={}){
  // One draw for intro, race HUD and result. The launch uses exactly this ID.
  const pilot=selectJinamarPilot({previousId});
  const en=getLanguage()==='en',t=(es,english)=>en?english:es;
  const dialog=node('dialog','tdr-jinamar-intro');
  dialog.setAttribute('aria-labelledby','tdr-jinamar-intro-title');
  const header=node('header');
  header.append(node('p','tdr-jinamar-intro-kicker',t('CIRCUITO ISLAS CANARIAS','CANARY ISLANDS CIRCUIT')));
  const title=node('h1',null,t('Duelo en Jinámar','Jinámar Duel'));title.id='tdr-jinamar-intro-title';header.append(title);
  const duel=node('div','tdr-jinamar-intro-match');
  const human={human:true,name:t('Tú','You'),tag:t('CARRIL A','LANE A')};
  const ai={name:pilot.name,aiId:pilot.id,tag:t('CARRIL B · IA','LANE B · AI'),rating:'Elo '+pilot.elo};
  function driver(d){
    const card=node('div','tdr-jinamar-intro-driver');
    const copy=node('div','tdr-jinamar-intro-copy');
    copy.append(node('small',null,d.tag),node('strong',null,d.name));
    if(d.rating)copy.append(node('span',null,d.rating));
    card.append(resultPortrait(d),copy);return card;
  }
  const vs=node('span','tdr-jinamar-intro-vs','VS');vs.setAttribute('aria-hidden','true');
  duel.append(driver(human),vs,driver(ai));
  const rules=node('p','tdr-jinamar-intro-rules',t('Salís en paralelo. Cambiáis de carril tras la primera pasada. Gana quien complete las dos en menos tiempo.','Start side by side. Swap lanes after the first pass. Fastest total time over both passes wins.'));
  const actions=node('footer','tdr-jinamar-intro-actions');
  const cancel=node('button','tdr-jinamar-intro-cancel tdr-app-back',t('Volver','Back'));cancel.type='button';
  const go=node('button','tdr-jinamar-intro-go',t('A la parrilla','To the grid'));go.type='button';go.autofocus=true;
  header.prepend(cancel);actions.append(go);dialog.append(header,duel,rules,actions);document.body.append(dialog);
  let settled=false;
  const close=()=>{if(settled)return;settled=true;if(dialog.open)dialog.close();dialog.remove();};
  dialog.addEventListener('cancel',e=>{e.preventDefault();close();});cancel.addEventListener('click',close);
  go.addEventListener('click',()=>{if(settled)return;close();onContinue?.(pilot);});
  dialog.showModal();return close;
}
