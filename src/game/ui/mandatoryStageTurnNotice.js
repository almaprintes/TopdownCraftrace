import { mandatoryTurnNotice } from '../tracks/mandatoryStageTurns.js';

// One compact broadcast card, mounted inside the normal HUD so pause/replay
// and UI hiding work identically to other race instruments. No touch handlers.
export function mountMandatoryStageTurnNotice(scene){
  const hud=scene._raceHudDom,doc=hud?.ownerDocument;
  if(!scene._mandatoryStageTurns?.valid||!doc)return null;
  const root=doc.createElement('div');root.dataset.mandatoryStageTurn='';
  root.setAttribute('role','status');root.setAttribute('aria-live','polite');
  root.style.cssText='position:absolute;top:clamp(72px,23%,107px);left:50%;transform:translateX(-50%);display:none;pointer-events:none;align-items:center;gap:12px;padding:8px 14px;border:1px solid #ffc96a;border-left:4px solid #ffc96a;border-radius:9px;background:linear-gradient(145deg,#17232ff5,#080e17ee);box-shadow:0 6px 22px #0009,inset 0 1px 0 #ffffff17;color:#ffcf77;font:800 clamp(10px,2.4vmin,14px) system-ui,sans-serif;letter-spacing:.08em;white-space:nowrap;z-index:6';
  root.innerHTML=`<svg aria-hidden="true" width="43" height="43" viewBox="0 0 48 48" style="flex-shrink:0"><path data-turn-arrow d="M24 41 A17 17 0 1 0 7 24 M1 17 L7 25 L15 18" stroke="currentColor" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg><div><div style="font-size:.76em;opacity:.85" data-turn-kicker></div><div data-turn-label style="font-size:clamp(14px,3.8vmin,23px);line-height:1.15"></div><div data-turn-bars style="display:flex;gap:4px;margin-top:5px"></div></div>`;
  hud.appendChild(root);
  const view={root,arrow:root.querySelector('[data-turn-arrow]'),kicker:root.querySelector('[data-turn-kicker]'),label:root.querySelector('[data-turn-label]'),bars:root.querySelector('[data-turn-bars]'),token:null};
  scene.events.once('shutdown',()=>root.remove());
  return view;
}

export function updateMandatoryStageTurnNotice(scene){
  const v=scene._mandatoryStageTurnNotice;
  if(!v)return false;
  const canShow=scene.car&&scene._raceStarted&&scene.timing?.started&&!scene._stageWaitingForStart&&
    !scene._openStageFinished&&!scene._sessionReportOpen&&!scene._replayActive&&!scene._tdrEmbeddedReplay&&
    !scene._pauseMenuOpen&&!scene._tdrPauseMenuOpen&&
    (!scene._recalviProcedureSetup||scene._recalviProcedure?.phase==='run');
  const progress=scene._raceHudRefs?.stage?.value;
  const length=scene.track?.meta?.meta?.referenceDistanceKm*1000;
  const stageMeters=Number.isFinite(progress)&&Number.isFinite(length)?progress*length/100:null;
  const n=canShow?mandatoryTurnNotice(scene._mandatoryStageTurns,scene.car,performance.now(),stageMeters):null;
  if(!n){v.root.style.display='none';return false;}
  const en=v.root.ownerDocument.documentElement.lang==='en';
  const {type,rule,count,meters}=n,token=[rule.id,type,count,meters,en].join(':');
  if(v.token!==token){
    v.token=token;
    const good=type==='exit'||type==='complete',bad=type==='return';
    const color=good?'#80efad':bad?'#ff8b79':'#ffce79';
    v.root.style.color=color;v.root.style.borderColor=color;
    v.arrow.setAttribute('transform',rule.direction==='right'?'translate(48 0) scale(-1 1)':'');
    v.kicker.textContent=type==='approach'?`${en?'ROUNDABOUT':'ROTONDA'} · ${meters} m`:
      en?'MANDATORY TURN':'MANIOBRA OBLIGATORIA';
    v.label.textContent=type==='return'?(en?'RETURN TO ENTRY':'REGRESA A LA ENTRADA'):
      type==='exit'?(en?'EXIT':'SALIDA'):
      type==='complete'?(en?'TURN VALIDATED':'GIRO VALIDADO'):
      `${rule.degrees??360}° · ${en?'FULL TURN':'VUELTA COMPLETA'}`;
    v.bars.replaceChildren(...rule.gates.map((_,i)=>{
      const bar=v.root.ownerDocument.createElement('i');
      bar.style.cssText=`width:19px;height:4px;border-radius:2px;background:${i<count?color:'#ffffff30'}`;
      return bar;
    }));
  }
  v.root.style.display='flex';
  return true;
}
