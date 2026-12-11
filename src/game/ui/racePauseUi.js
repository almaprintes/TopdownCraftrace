import './racePauseUi.css';

export function mountRacePauseUi({onContinue=()=>{},onCaptureWorld=()=>{},onCaptureTechnical=()=>{},onFinish=()=>{},onAbandon=()=>{},onTimingAudit=null,carBadge=null}={}){
  if(typeof document==='undefined')return null;
  const root=document.createElement('div');
  root.className='tdr-race-pause';
  root.dataset.tdrRaceUi='pause';
  root.innerHTML=`<section class="tdr-race-pause-card"><header class="tdr-race-pause-head"><div><div class="tdr-race-pause-kicker">SESIÓN EN PAUSA</div><div class="tdr-race-pause-title">Menú de carrera</div></div><div class="tdr-race-pause-icon">⏸️</div></header><div class="tdr-race-pause-grid"><button class="primary" data-a="continue">CONTINUAR</button><button data-a="world">CAPTURA MUNDO</button><button data-a="technical">CAPTURA TÉCNICA</button><button class="wide" data-a="finish">FINALIZAR SESIÓN</button><button class="danger" data-a="abandon">ABANDONAR SESIÓN</button>${typeof onTimingAudit==='function'?'<button class="wide" data-a="timing">⏱ INFORME DEL CRONÓMETRO · DEV</button>':''}</div><textarea class="tdr-race-timing-output" data-a="timingOutput" readonly hidden aria-label="Informe técnico de cruce por meta"></textarea><div class="tdr-race-pause-car"></div><div class="tdr-race-pause-note">Las capturas se realizan con la pausa cerrada y el HUD oculto.</div></section>`;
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
  bind('continue',onContinue);bind('world',onCaptureWorld);bind('technical',onCaptureTechnical);bind('finish',onFinish);bind('abandon',onAbandon);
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
  root.addEventListener('touchmove',event=>event.preventDefault(),{passive:false});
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
