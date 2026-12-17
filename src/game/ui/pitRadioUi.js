import {PitRadio} from '../online/pitRadio.mjs';
import {createPitRadioAudio} from '../online/pitRadioAudio.mjs';
import {makePitRadioSignal} from '../online/pitRadioSignal.js';
import {getLanguage} from '../i18n/index.js';
import './pitRadioUi.css';

export function pitRadioConfig(room,identity,{locked=false}={}){
 const ids=(locked?room?.locked_roster?.filter(p=>p.kind==='human'):room?.members)?.map(p=>p.player_id);
 if(!ids||ids.length!==2||new Set(ids).size!==2||!ids.includes(identity?.id)||!ids.includes(room.host_id)||!identity?.token)return null;
 const peer=ids.find(id=>id!==identity.id);
 return {roomId:room.id,self:identity.id,host:room.host_id,peer,token:identity.token,
  peerName:room.members?.find(m=>m.player_id===peer)?.nick||null};
}

function handleFor(doc,env){
 const audio=doc.createElement('audio');
 audio.hidden=true;
 let reportBlocked=null;
 const output=createPitRadioAudio({audio,windowRef:env,onPlaybackBlocked:()=>reportBlocked?.()});
 const radio=new PitRadio({makeSignal:makePitRadioSignal,output,env});
 const visibility=()=>radio.setVisible(doc.visibilityState!=='hidden');
 const background=()=>radio.setVisible(false);
 const blur=()=>radio.release();
 doc.addEventListener('visibilitychange',visibility);
 env.addEventListener('blur',blur);
 env.addEventListener('pagehide',background);
 env.addEventListener('pageshow',visibility);
 visibility();
 return {radio,audio,output,setBlockedReporter(fn){reportBlocked=fn;},close(){
  doc.removeEventListener('visibilitychange',visibility);
  env.removeEventListener('blur',blur);
  env.removeEventListener('pagehide',background);
  env.removeEventListener('pageshow',visibility);
  radio.close();audio.remove();
 }};
}

export function mountPitRadio(parent,{scope='lobby',config,shared,onSpeech=()=>{}}={}){
 const doc=parent?.ownerDocument;
 const env=doc?.defaultView;
 if(!doc||!env)return null;
 const t=(es,en)=>getLanguage()==='en'?en:es;
 const element=(tag,copy='',cls='')=>{
  const n=doc.createElement(tag);n.textContent=copy;n.className=cls;return n;
 };
 const handle=shared??handleFor(doc,env),{radio,audio,output}=handle;
 const root=element('section','','tdr-pit-radio tdr-pit-radio--'+scope);
 root.dataset.tdrRaceUi='1';
 root.setAttribute('aria-label',t('Radio de boxes beta','Pit radio beta'));
 const controls=element('div','','tdr-pit-radio-controls');
 const status=element('span','','tdr-pit-radio-status');status.setAttribute('role','status');
 const button=(copy,cls)=>{const b=element('button',copy,cls);b.type='button';if(scope==='race')b.dataset.tdrNoPedals='1';return b;};
 const switchRadio=button(t('Radio: NO','Radio: OFF'),'tdr-pit-radio-switch');
 const talk=button('','tdr-pit-radio-talk');
 const talkLight=element('span','','tdr-pit-radio-led');talkLight.setAttribute('aria-hidden','true');
 const talkLabel=element('span',t('HABLAR','TALK'),'tdr-pit-radio-talk-label');
 talk.append(talkLight,talkLabel);
 const playback=button(t('Activar audio','Enable audio'),'tdr-pit-radio-playback');playback.hidden=true;
 switchRadio.title=t('Radio directa entre dos pilotos, sin grabaciones','Direct radio between two drivers, no recordings');
 talk.title=t('Mantén pulsado para hablar y suelta para escuchar','Hold to talk, release to listen');
 talk.setAttribute('aria-label',talk.title);
 controls.append(switchRadio,talk,playback);root.append(controls,status,audio);parent.append(root);
 let currentConfig=config,pointer=null,keys=false,detached=false,blocked=false,wasHolding=false,tooMany=false;
 const release=()=>{pointer=null;keys=false;radio.release();};
 const begin=()=>{void radio.hold({allowPermissionPrompt:scope!=='race'});};
 const peerName=()=>currentConfig?.peerName||t('El otro piloto','The other driver');
 const render=({on,ready,tx,rx,holding,state})=>{
  if(wasHolding&&!holding){pointer=null;keys=false;}
  wasHolding=holding;
  root.dataset.on=String(on);
  root.dataset.state=tx?'tx':rx?'rx':holding?'mic':ready?'ready':'idle';
  switchRadio.disabled=!currentConfig&&!on;
  switchRadio.setAttribute('aria-pressed',String(on));
  switchRadio.textContent=on?t('Radio: SÍ','Radio: ON'):t('Radio: NO','Radio: OFF');
  // Keep the control visible even when the link is down. Its shape and
  // position never change; the lamp and status explain the current state.
  const needsMicCheck=scope==='race'&&!radio.micPrimed;
  talk.disabled=!holding&&(!ready||rx||needsMicCheck);
  talk.dataset.tx=String(tx);
  talkLabel.textContent=tx?t('AL AIRE','ON AIR'):rx?t('ESCUCHA','LISTEN'):t('HABLAR','TALK');
  playback.hidden=!on||!blocked||!ready;
  let copy='';
  if(tx)copy=t('Transmitiendo · suelta para escuchar','On air · release to listen');
  else if(rx)copy=peerName()+t(' está hablando',' is talking');
  else if(state==='requesting')copy=t('Abriendo micrófono…','Opening microphone…');
  else if(tooMany)copy=t('Radio solo para dos pilotos','Radio is for two drivers only');
  else if(state==='unsupported')copy=t('Radio no disponible en este navegador','Radio unavailable in this browser');
  else if(!currentConfig)copy=t('Falta el segundo piloto','Waiting for a second driver');
  else if(!on)copy=t('Activad Radio los dos','Both drivers turn on Radio');
  else if(state==='waiting')copy=t('Esperando que el otro piloto active Radio','Waiting for the other driver to turn on Radio');
  else if(state==='reconnecting')copy=t('Radio activada · recuperando conexión…','Radio on · reconnecting…');
  else if(state==='connecting')copy=t('Conectando radio…','Connecting radio…');
  else if(state==='no-link')copy=t('Sin enlace · apaga y vuelve a activar Radio','No link · turn Radio off and back on');
  else if(state==='mic-denied')copy=t('Permite el micrófono y vuelve a mantener pulsado','Allow microphone access, then hold again');
  else if(state==='mic-unavailable')copy=t('Micrófono no disponible','Microphone unavailable');
  else if(ready&&needsMicCheck)copy=t('Prueba el micrófono en la sala antes de correr','Test the mic in the room before racing');
  else if(blocked)copy=t('Toca Activar audio para escuchar','Tap Enable audio to listen');
  else copy=t('Conectada · mantén pulsado HABLAR','Connected · hold TALK');
  status.textContent=copy;status.hidden=!copy;
  onSpeech(Boolean(tx||rx));
 };
 const listen=radio.subscribe(render);
 handle.setBlockedReporter(()=>{blocked=true;render(radio.view());});
 radio.bind(config);
 render(radio.view());
 switchRadio.onclick=()=>{
  if(radio.enabled){release();blocked=false;radio.disable();}
  else radio.enable();
 };
 playback.onclick=()=>{void output.unlock().then(ok=>{blocked=!ok;if(!detached)render(radio.view());});};
 talk.onpointerdown=e=>{
  if(talk.disabled||pointer!==null||keys||e.button!==0)return;
  e.preventDefault();e.stopPropagation();pointer=e.pointerId;
  try{talk.setPointerCapture(pointer);}catch{}
  begin();
 };
 const endPointer=e=>{if(pointer===e.pointerId)release();};
 talk.onpointerup=talk.onpointercancel=talk.onlostpointercapture=endPointer;
 env.addEventListener('pointerup',endPointer,true);
 env.addEventListener('pointercancel',endPointer,true);
 talk.oncontextmenu=e=>e.preventDefault();
 talk.onkeydown=e=>{
  if(![' ','Enter'].includes(e.key))return;
  e.preventDefault();e.stopPropagation();
  if(!e.repeat&&!talk.disabled&&pointer===null&&!keys){keys=true;begin();}
 };
 talk.onkeyup=e=>{if([' ','Enter'].includes(e.key)){e.preventDefault();e.stopPropagation();if(keys)release();}};
 talk.onblur=()=>{if(keys)release();};
 return {
  update(next,{tooMany: crowded=false}={}){
   currentConfig=next;
   tooMany=crowded;
   // Disconnect audio outside a two-human room without silently changing the
   // switch. Binding a valid peer again reconnects only if still enabled.
   radio.bind(next);render(radio.view());
  },
  handoff(){
   release();
   if(!radio.enabled)return null;
   // Race/menu exit is asynchronous. Close abandoned audio if a new scene
   // never claims it or a paused app closes before loading.
   let live=true;
   const timer=env.setTimeout(()=>{if(live){live=false;handle.close();}},12000);
   return {
    take(){if(!live)return null;live=false;env.clearTimeout(timer);return handle;},
    cancel(){live=false;env.clearTimeout(timer);}
   };
  },
  unmount({keep=false}={}){
   if(detached)return;
   detached=true;release();listen();onSpeech(false);handle.setBlockedReporter(null);
   env.removeEventListener('pointerup',endPointer,true);
   env.removeEventListener('pointercancel',endPointer,true);
   root.remove();
   if(!keep)handle.close();
  }
 };
}
