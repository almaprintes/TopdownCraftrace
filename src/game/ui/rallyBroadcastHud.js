import {getLanguage} from '../i18n/index.js';
import {formatRaceResultTime} from './raceResultTime.js';
import './rallyBroadcastHud.css';

const SPEEDS=Object.freeze([1,4,16]);
const el=(tag,cls='',copy)=>{
  const n=document.createElement(tag);
  if(cls)n.className=cls;
  if(copy!==undefined)n.textContent=copy;
  return n;
};
const setText=(node,text)=>{if(node.textContent!==text)node.textContent=text;};
const setHidden=(node,hidden)=>{if(node.hidden!==hidden)node.hidden=hidden;};
const msOrZero=value=>Number.isFinite(value)?Math.max(0,value):0;
function timestamp(ms,roundUp=false){
  const n=(roundUp?Math.ceil:Math.floor)(msOrZero(ms)/1000);
  const fields=[Math.floor(n/60)%60,n%60].map(v=>String(v).padStart(2,'0'));
  if(n>=3600)fields.unshift(String(Math.floor(n/3600)));
  return fields.join(':');
}

export function mountRallyBroadcastHud({onPilot,onSpeed,onSkip,onExit}={}){
  const tr=(es,en)=>getLanguage()==='en'?en:es;
  const root=el('section','tdr-rally-tv');root.dataset.tdrRaceUi='1';
  root.setAttribute('aria-label',tr('Retransmisión de la manga','Heat broadcast'));
  const ticker=el('div','tdr-rally-tv-ticker');
  const flag=el('span','tdr-rally-tv-flag');flag.setAttribute('aria-hidden','true');
  const headline=el('strong','tdr-rally-tv-title');
  const timerWrap=el('div','tdr-rally-tv-timer-wrap');
  const clockLabel=el('small','',tr('CRONO DE LA MANGA','HEAT CLOCK'));
  const heatTime=el('span','tdr-rally-tv-time','00:00');heatTime.dataset.rallyTvTime='1';
  timerWrap.append(clockLabel,heatTime);
  const secondary=el('div','tdr-rally-tv-next');
  const secondaryLabel=el('small');
  const secondaryValue=el('b');secondaryValue.dataset.rallyTvNext='1';
  secondary.append(secondaryLabel,secondaryValue);
  const personal=el('div','tdr-rally-tv-personal');
  const personalTime=el('time');personalTime.dataset.rallyTvFinishTime='1';
  personal.append(el('small','',tr('TU CRONO EN META','YOUR FINISH TIME')),personalTime);
  personal.hidden=true;
  ticker.append(flag,headline,personal,timerWrap,secondary);

  const dock=el('footer','tdr-rally-tv-dock');
  const pick=el('label','tdr-rally-tv-pick');
  const callSign=el('span','tdr-rally-tv-camera','ON');
  callSign.setAttribute('aria-hidden','true');
  const select=el('select');select.dataset.rallyTvPilot='1';
  select.setAttribute('aria-label',tr('Cámara de piloto','Driver camera'));
  select.addEventListener('change',()=>{if(select.value)onPilot?.(select.value);});
  const status=el('span','tdr-rally-tv-status');status.dataset.rallyTvStatus='1';
  pick.append(callSign,select,status);

  const speeds=el('div','tdr-rally-tv-speeds');
  speeds.setAttribute('role','group');speeds.setAttribute('aria-label',tr('Velocidad de retransmisión','Broadcast playback speed'));
  const speedButtons=SPEEDS.map(value=>{
    const button=el('button','',''+value+'×');button.type='button';button.dataset.rallyTvSpeed=String(value);
    button.setAttribute('aria-pressed',String(value===1));
    button.onclick=()=>onSpeed?.(value);speeds.append(button);
    return button;
  });
  const actions=el('div','tdr-rally-tv-actions');
  const skip=el('button','tdr-rally-tv-jump',tr('Ir a mi turno','Go to my turn'));
  skip.type='button';skip.dataset.rallyTvSkip='1';skip.onclick=()=>onSkip?.();
  const exit=el('button','tdr-rally-tv-exit',tr('Ver resultados','View results'));
  exit.type='button';exit.dataset.rallyTvExit='1';exit.onclick=()=>onExit?.();
  actions.append(skip,exit);
  dock.append(pick,speeds,actions);root.append(ticker,dock);
  root.hidden=true;document.body.append(root);

  let rosterIds=[],destroyed=false;
  const statusText=value=>value==='running'?tr('En tramo','On stage'):
    value==='finished'?tr('En meta','Finished'):tr('En espera','Waiting');

  function render(model){
    if(destroyed||!model||!['pre','post'].includes(model.phase))return;
    setHidden(root,false);if(root.dataset.phase!==model.phase)root.dataset.phase=model.phase;
    const post=model.phase==='post',drivers=Array.isArray(model.drivers)?model.drivers:[];
    const ended=post&&(model.canShowResults??(Number.isFinite(model.total)&&model.total>0&&model.finished>=model.total));
    if(root.dataset.ended!==String(Boolean(ended)))root.dataset.ended=String(Boolean(ended));
    setText(headline,ended?tr('MANGA COMPLETA','HEAT COMPLETE'):tr('RALLY EN DIRECTO','RALLY LIVE'));
    setText(heatTime,timestamp(model.clockMs));
    const showPersonal=post&&Number.isSafeInteger(model.officialTimeMs)&&model.officialTimeMs>0;
    setHidden(personal,!showPersonal);
    if(showPersonal)setText(personalTime,formatRaceResultTime(model.officialTimeMs));
    setText(secondaryLabel,post?tr('RIVALES EN META','RIVALS FINISHED'):tr('CONTROL HORARIO EN','TIME CONTROL IN'));
    setText(secondaryValue,post?msOrZero(model.finished)+' / '+msOrZero(model.total):
      timestamp((Number.isFinite(model.handoverAt)?model.handoverAt:msOrZero(model.humanStartsAt))-msOrZero(model.clockMs),true));
    if(drivers.length!==rosterIds.length||drivers.some(({id},i)=>rosterIds[i]!==id)){
      rosterIds=drivers.map(d=>d.id);
      select.replaceChildren(...drivers.map(driver=>{
        const option=el('option');option.value=driver.id;return option;
      }));
    }
    drivers.forEach((driver,i)=>{
      const copy=driver.name||driver.id,description=statusText(driver.status);
      const option=select.options[i];
      setText(option,copy+' · '+description);
    });
    const selected=drivers.find(d=>d.id===model.selectedId)??drivers[0];
    if(selected&&select.value!==selected.id)select.value=selected.id;
    if(select.disabled!==(drivers.length===0))select.disabled=drivers.length===0;
    setText(status,selected?statusText(selected.status):tr('Sin señal','No feed'));
    if(status.dataset.status!==(selected?.status??''))status.dataset.status=selected?.status??'';
    for(const button of speedButtons){
      const pressed=String(Number(button.dataset.rallyTvSpeed)===(model.speed||1));
      if(button.getAttribute('aria-pressed')!==pressed)button.setAttribute('aria-pressed',pressed);
      if(button.disabled!==Boolean(ended))button.disabled=Boolean(ended);
    }
    setText(skip,post?tr('Ir al final','Skip to the end'):tr('Ir a mi turno','Go to my turn'));
    setHidden(skip,Boolean(ended)||typeof onSkip!=='function');
    setHidden(exit,model.allowExit===false||typeof onExit!=='function');
    setText(exit,post?tr('Ver resultados','View results'):tr('Salir','Exit'));
  }
  function destroy(){if(!destroyed){destroyed=true;root.remove();}}
  return {render,destroy};
}
