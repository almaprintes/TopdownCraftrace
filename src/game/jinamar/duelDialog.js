import {makeDuelView} from './duelView.js';
import css from './duel.css?inline';
let current=null;
export function openJinamarDuel(scene,source,lang){
 if(current){current.focus();return;}
 const en=lang==='en', dialog=document.createElement('dialog'), abort=new AbortController();
 dialog.className='tdr-jinamar-dev-dialog';
 dialog.setAttribute('aria-label','Circuito Islas Canarias · Jinámar');
 dialog.style.cssText='position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:0;border:0;background:#191c1b;overflow:hidden;';
 const host=document.createElement('div');host.style.cssText='width:100%;height:100%';dialog.append(host);
 const shadow=host.attachShadow({mode:'open'});
 const title='Circuito Islas Canarias · Jinámar',subtitle=en?'DEV · OFFLINE VS CPU':'DEV · DUELO SIN CONEXIÓN';
 shadow.innerHTML=`<style>${css}</style><main><header>
 <div class="identity"><small>${subtitle}</small><strong>${title}</strong></div>
 <div class="toolbar"><button id="restart">${en?'Restart':'Reiniciar'}</button><button id="retire">${en?'Retire':'Retirarse'}</button>
 <button id="exit">${en?'Back to tracks':'Volver a circuitos'}</button></div></header>
 <div id="view"><canvas aria-label="${title}"></canvas>
 <div id="chrono" aria-label="${en?'Timing':'Cronometraje'}"></div>
 <div id="phase" role="status">${en?'Loading Jinámar…':'Cargando Jinámar…'}</div><div id="result-detail" hidden></div>
 <div class="controls steering" id="steering" role="group" aria-label="${en?'Direction joystick':'Joystick de dirección'}"><div id="stick-base"><span id="stick-knob"></span></div></div>
 <div class="controls pedals"><button data-key="ArrowDown" class="brake">${en?'Brake':'Freno'}</button><button data-key="ArrowUp" class="gas">Gas</button></div>
 </div></main>`;
 const close=()=>{if(dialog.open)dialog.close();cleanup();};
 const cleanup=()=>{
   if(abort.signal.aborted)return;
   abort.abort();
   scene.events.off('shutdown',close);
   dialog.remove();
   if(current===dialog)current=null;
   if(source.isConnected&&!source.disabled)source.focus({preventScroll:true});
 };
 dialog.addEventListener('close',cleanup,{once:true});
 dialog.addEventListener('cancel',e=>{e.preventDefault();close();},{signal:abort.signal});
 shadow.querySelector('#exit').addEventListener('click',close,{signal:abort.signal});
 scene.events.once('shutdown',close);
 document.body.append(dialog);
 current=dialog;
 try{dialog.showModal();shadow.querySelector('#exit').focus({preventScroll:true});}
 catch(e){cleanup();throw e;}
 makeDuelView(shadow,{signal:abort.signal,lang}).catch(e=>{
   if(abort.signal.aborted)return;
   shadow.querySelector('#phase').textContent=en?'Jinámar failed to load.':'No se pudo cargar Jinámar.';
   console.error('[jinamar-dev]',e);
 });
}
