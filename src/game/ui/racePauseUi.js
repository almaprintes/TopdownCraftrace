import './racePauseUi.css';
import './racingMenu.css';
import {t} from '../i18n/index.js';

export function mountRacePauseUi({onContinue=()=>{},onCaptureWorld=()=>{},onCaptureTechnical=()=>{},onFinish=()=>{},onAbandon=()=>{},onTimingAudit=null,onCopilotAudit=null,carBadge=null,legacyActions=false,finishLabel=null,abandonLabel=null}={}){
  if(typeof document==='undefined')return null;
  const root=document.createElement('div');
  root.className='tdr-race-pause';
  root.classList.add('tdr-racing-menu');
  root.dataset.tdrRaceUi='pause';
  const finishKey=legacyActions?'report':'finish',abandonKey=legacyActions?'menu':'abandon';
  root.innerHTML=`
    <section class="tdr-race-pause-card" role="dialog" aria-modal="true" aria-labelledby="tdr-race-pause-title">
      <header class="tdr-race-pause-head">
        <div><p class="tdr-race-pause-kicker">SESIÓN EN PAUSA</p><h2 class="tdr-race-pause-title" id="tdr-race-pause-title">Menú de carrera</h2></div>
        <span class="tdr-race-pause-icon" aria-hidden="true"><i></i><i></i></span>
      </header>
      <div class="tdr-race-pause-grid">
        <button type="button" class="primary" data-a="continue">CONTINUAR</button>
        <button type="button" data-a="${finishKey}">FINALIZAR SESIÓN</button>
        <button type="button" class="danger" data-a="${abandonKey}">ABANDONAR SESIÓN</button>
      </div>
      <div class="tdr-race-pause-body">
        <details class="tdr-race-pause-tools">
          <summary>CAPTURAS Y DATOS TÉCNICOS</summary>
          <div class="tdr-race-pause-toolgrid">
            <button type="button" data-a="world">CAPTURA MUNDO</button>
            <button type="button" data-a="technical">CAPTURA TÉCNICA</button>
            ${typeof onTimingAudit==='function'?'<button type="button" class="wide" data-a="timing">INFORME DEL CRONÓMETRO · DEV</button>':''}
            ${typeof onCopilotAudit==='function'?`<button type="button" class="wide" data-a="copilot">${t('settings.copilotAudit')}</button>`:''}
          </div>
          <textarea class="tdr-race-timing-output" data-a="timingOutput" readonly hidden aria-label="Informe técnico de cruce por meta"></textarea>
          ${typeof onCopilotAudit==='function'?`<textarea class="tdr-race-timing-output" data-a="copilotOutput" readonly hidden aria-label="${t('settings.copilotAuditOutput')}"></textarea>`:''}
          <p class="tdr-race-pause-note">Las capturas se realizan con la pausa cerrada y el HUD oculto.</p>
        </details>
        <div class="tdr-race-pause-car"></div>
      </div>
    </section>`;
  if(finishLabel)root.querySelector(`[data-a="${finishKey}"]`).textContent=finishLabel;
  if(abandonLabel)root.querySelector(`[data-a="${abandonKey}"]`).textContent=abandonLabel;
  let closed=false;
  const bind=(key,fn)=>{
    const button=root.querySelector(`[data-a="${key}"]`);
    if(!button)return;
    let lastPointerAt=-Infinity;
    const fire=(event,source)=>{
      if(closed)return;
      const now=performance.now();
      // A pointerup on touch normally synthesizes a click afterwards. Handle the
      // direct pointer event immediately, then suppress only that duplicate click.
      if(source==='click'&&now-lastPointerAt<700){
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if(source==='pointer')lastPointerAt=now;
      event.preventDefault();
      event.stopPropagation();
      fn();
    };
    button.addEventListener('pointerup',event=>fire(event,'pointer'));
    // Keyboard activation and older WebViews still reach the normal click path.
    button.addEventListener('click',event=>fire(event,'click'));
  };
  bind('continue',onContinue);bind('world',onCaptureWorld);bind('technical',onCaptureTechnical);bind(finishKey,onFinish);bind(abandonKey,onAbandon);
  if(typeof onTimingAudit==='function')bind('timing',()=>{
    const output=root.querySelector('[data-a="timingOutput"]');
    if(!output)return;
    // The readonly text stays selectable when clipboard is unavailable on iOS.
    try{output.value=String(onTimingAudit()||'');}
    catch{output.value='No se pudo generar el informe local.';}
    output.hidden=false;
    output.focus?.();output.select?.();
    try{const copied=navigator?.clipboard?.writeText?.(output.value);
      copied?.catch?.(()=>{});
    }catch{}
  });
  if(typeof onCopilotAudit==='function')bind('copilot',()=>{
    const output=root.querySelector('[data-a="copilotOutput"]');if(!output)return;
    try{output.value=String(onCopilotAudit()||'');}catch{output.value='C00';}
    output.hidden=false;output.focus?.();output.select?.();
    try{navigator?.clipboard?.writeText?.(output.value)?.catch?.(()=>{});}catch{}
  });
  root.addEventListener('touchmove',event=>{
    if(!event.target?.closest?.('.tdr-race-pause-body'))event.preventDefault();
  },{passive:false});
  // Keep the live badge (and its existing mileage/diagnostics handlers).
  // Restore it before disposing of any pause menu, including PNG capture.
  const badgeHome=carBadge?.parentNode,badgeNext=carBadge?.nextSibling;
  if(badgeHome)root.querySelector('.tdr-race-pause-car')?.appendChild(carBadge);
  document.body.appendChild(root);
  return {root,destroy(){
    if(closed)return;
    closed=true;
    if(badgeHome)badgeHome.insertBefore(carBadge,badgeNext?.parentNode===badgeHome?badgeNext:null);
    try{root.remove();}catch{}
  }};
}

export function mountRaceResumeUi(){
  if(typeof document==='undefined')return null;
  const root=document.createElement('div');
  root.className='tdr-race-pause tdr-race-resume';
  root.dataset.tdrRaceUi='pause';
  const label=document.createElement('div'),count=document.createElement('strong');
  label.className='tdr-race-resume-label';label.textContent='REANUDANDO';
  label.setAttribute('role','status');
  label.append(count);root.append(label);
  root.addEventListener('touchmove',event=>event.preventDefault(),{passive:false});
  document.body.appendChild(root);
  return {root,setCount(n){count.textContent=String(n);},destroy(){root.remove();}};
}
