import {canOpenJinamarOnline,isJinamarOnlineRoom,JINAMAR_ONLINE_FORMAT,makeJinamarOnlineHandoff} from '../online/jinamarOnlineRace.mjs';
import {getJinamarVenue} from '../jinamar/nativeVenueData.js';
import {IS_PROD_BUILD} from '../buildTarget.js';
import {getLanguage} from '../i18n/index.js';
import {stageLive4RaceSession,discardLive4RaceSession,peekLive4RaceSession} from '../online/craftraceLiveV2RaceSession.js';
import {liveIdentity} from '../online/craftraceLiveTransport.js';
import {liveV2Grid} from '../online/craftraceLiveV2Roster.js';
import {createLiveV2Lobby,joinLiveV2Lobby,setReadyLiveV2Lobby,leaveLiveV2Lobby,
 startLiveV2Lobby,CrafRaceLiveV2LobbyMonitor} from '../online/craftraceLiveV2LobbyClient.js';
import {parseLiveCode} from '../online/craftraceLiveProtocol.js';
import {jinamarWhatsAppInvite,rememberJinamarInvite} from '../online/jinamarRoomInvite.js';
import {JinamarRoomChat,ROOM_CHAT_MAX,ROOM_CHAT_DELAY} from '../online/jinamarRoomChat.js';
import './craftraceLiveV2Lobby.css';
import './app-header.css';
import './jinamarOnlineLobby.css';

export function openJinamarOnlineLobby(scene,{initialRoom=null,inviteCode:incomingCode=null,onBack}={}){
 if(!canOpenJinamarOnline(IS_PROD_BUILD)||document.getElementById('cr-live4'))return;
 const en=getLanguage()==='en',t=(es,eng)=>en?eng:es;
 const element=(tag,copy='',cls='')=>{
  const n=document.createElement(tag);n.textContent=copy;n.className=cls;return n;
 };
 const root=element('section'),panel=element('div','','cr4-panel');
 root.id='cr-live4';root.dataset.jinamarOnline='1';
 root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');
 root.setAttribute('aria-label',t('Jinámar online','Jinámar online'));
 const title=element('header','','cr4-header'),heading=element('div','','cr4-title');
 const close=element('button',t('Volver','Back'),'tdr-app-back');close.type='button';
 heading.append(element('h2','JINÁMAR ONLINE'),element('strong',t('BETA · EN PRUEBAS','BETA · TESTING'),'cr4-beta'));
 title.append(close,heading);panel.append(title);
 const status=element('p','','cr4-status');status.hidden=true;
 status.setAttribute('role','status');
 const entry=element('div','','jinamar-entry');
 const create=element('button',t('Crear sala','Create room'),'cr4-primary');
 const joinForm=element('form','','jinamar-form');
 const join=element('button',t('Unirse','Join'),'cr4-secondary');join.type='submit';
 const code=element('input');code.maxLength=7;code.autocomplete='off';code.autocapitalize='characters';code.spellcheck=false;
 code.placeholder=t('Código de sala','Room code');code.setAttribute('aria-label',t('Código de sala','Room code'));
 code.value=parseLiveCode(incomingCode)||'';
 const signIn=element('button',t('Ir a mi cuenta','Go to my account'),'cr4-secondary');signIn.hidden=true;
 joinForm.append(code,join);entry.append(create,joinForm,signIn);

 const roomView=element('div','','jinamar-room');roomView.hidden=true;
 const setup=element('div','','jinamar-setup');
 const invite=element('div','','cr4-code'),inviteCode=element('strong','','jinamar-code-value');
 const share=element('a','WhatsApp','jinamar-whatsapp');
 share.target='_blank';share.rel='noopener noreferrer';
 share.setAttribute('aria-label',t('Compartir invitación por WhatsApp','Share invite on WhatsApp'));
 const seats=element('div','','cr4-seats'),actions=element('div','','cr4-actions');
 const copy=element('button',t('Copiar','Copy'));
 copy.setAttribute('aria-label',t('Copiar código','Copy code'));
 const ready=element('button',t('Estoy listo','Ready'),'cr4-primary');
 const start=element('button',t('Iniciar duelo','Start duel'),'cr4-primary');start.hidden=true;
 const retry=element('button',t('Reintentar entrada','Retry entering track'),'cr4-secondary');retry.hidden=true;
 invite.append(inviteCode,share,copy);actions.append(ready,start,retry);
 setup.append(invite,seats,actions);

 const chatView=element('section','','jinamar-chat');
 const chatHeader=element('div','','jinamar-chat-header');
 const chatStatus=element('span');chatStatus.setAttribute('role','status');
 chatHeader.append(element('h3',t('Chat de sala','Room chat')),chatStatus);
 const chatLog=element('div','','jinamar-chat-log');chatLog.setAttribute('role','log');
 chatLog.setAttribute('aria-label',t('Mensajes de la sala','Room messages'));
 chatLog.setAttribute('tabindex','0');
 const chatForm=element('form','','jinamar-form');
 const chatInput=element('input');chatInput.maxLength=ROOM_CHAT_MAX;chatInput.autocomplete='off';
 chatInput.placeholder=t('Mensaje…','Message…');chatInput.setAttribute('aria-label',t('Mensaje','Message'));
 const send=element('button',t('Enviar','Send'),'cr4-secondary');send.type='submit';
 chatForm.append(chatInput,send);chatView.append(chatHeader,chatLog,chatForm);
 roomView.append(setup,chatView);
 panel.append(status,entry,roomView);root.append(panel);document.body.append(root);
 for(const b of [create,copy,signIn,ready,start,retry])b.type='button';
 let room=null,identity=null,monitor=null,closed=false,busy=false,launching=false,latestGrid=null,launchTimer=null;
 let chat=null,chatPeer=null,chatSending=false,chatTimer=null;
 const say=text=>{if(!closed){status.textContent=text;status.hidden=!text;}};
 const chatHint=text=>{if(!closed)chatStatus.textContent=text;};
 function paintChat(){
  chatInput.disabled=!chat?.connected||launching||room?.state!=='waiting';
  send.disabled=chatInput.disabled||chatSending||chatTimer!==null||!chatInput.value.trim();
 }
 function closeChat(){
  chat?.close();chat=null;chatPeer=null;chatSending=false;
  clearTimeout(chatTimer);chatTimer=null;paintChat();
 }
 function addMessage(text,own){
  const who=own?t('Tú','You'):room?.members?.find(member=>member.player_id===chatPeer)?.nick||t('Rival','Rival');
  const line=element('p','','jinamar-message'+(own?' jinamar-message--mine':''));
  line.append(element('b',who),element('span',text));chatLog.append(line);
  while(chatLog.children.length>24)chatLog.firstElementChild.remove();
  chatLog.scrollTop=chatLog.scrollHeight;
 }
 function syncChat(grid){
  const next=room?.state==='waiting'?grid.seats.find(s=>s.kind==='human'&&s.playerId!==identity.id)?.playerId:null;
  if(next===chatPeer)return;
  closeChat();chatLog.replaceChildren();chatInput.value='';
  if(!next){chatHint(t('Esperando al rival','Waiting for rival'));return;}
  chatPeer=next;
  chatHint(t('Conectando…','Connecting…'));
  const link=new JinamarRoomChat({roomId:room.id,token:identity.token,onMessage:text=>{
   if(chat===link&&!closed&&room?.state==='waiting'){
    addMessage(text,false);
   }
  },onStatus:connected=>{
   if(chat!==link||closed)return;
   chatHint(connected?t('Solo en esta sala','Only in this room'):t('Reconectando…','Reconnecting…'));paintChat();
  }});
  chat=link;void link.connect();
 }
 chatInput.addEventListener('input',paintChat);
 chatForm.addEventListener('submit',async e=>{
  e.preventDefault();
  if(send.disabled||!chat)return;
  const link=chat,draft=chatInput.value;
  chatSending=true;paintChat();
  const result=await link.send(draft);
  if(closed||chat!==link)return;
  if(result==='ok'){
   addMessage(draft.trim(),true);
   if(chatInput.value===draft)chatInput.value='';
   chatTimer=setTimeout(()=>{chatTimer=null;paintChat();},ROOM_CHAT_DELAY);
   chatHint(t('Solo en esta sala','Only in this room'));
  }else if(result==='offline')chatHint(t('No se envió. Reintenta.','Not sent. Try again.'));
  chatSending=false;paintChat();
 });
 function dispose(){
  if(closed)return;
  closed=true;clearTimeout(launchTimer);monitor?.stop();closeChat();root.remove();scene.events?.off('shutdown',dispose);
  document.removeEventListener('keydown',escape);
 }
 async function exit(){
  if(busy||launching||closed)return;
  const id=room?.id,state=room?.state;
  dispose();
  onBack?.();
  if(id&&state==='waiting')await leaveLiveV2Lobby(id).catch(()=>{});
 }
 const escape=e=>{if(e.key==='Escape')void exit();};
 document.addEventListener('keydown',escape);
 scene.events?.once('shutdown',dispose);
 close.onclick=()=>void exit();
 const paintActions=()=>{
  const me=room?.members?.find(m=>m.player_id===identity?.id);
  create.disabled=close.disabled=busy||launching;
  join.disabled=busy||launching||!parseLiveCode(code.value);
  ready.disabled=busy||!me||room.state!=='waiting';
  ready.textContent=me?.ready?t('✓ Listo','✓ Ready'):t('Estoy listo','Ready');
  ready.setAttribute('aria-pressed',String(!!me?.ready));
  start.hidden=room?.host_id!==identity?.id||room?.state!=='waiting'||!latestGrid?.canStart;
  start.disabled=busy||launching||!latestGrid?.canStart||latestGrid.humanCount!==2;
  retry.disabled=busy||launching;paintChat();
 };
 const update=(snapshot,grid=liveV2Grid(snapshot))=>{
  if(closed||launching||!isJinamarOnlineRoom(snapshot)||snapshot.id!==room?.id)return;
  room=snapshot;latestGrid=grid;
  inviteCode.textContent=room.code||'';
  share.href=jinamarWhatsAppInvite(room.code,t('¡Corre conmigo en Jinámar! Únete a mi sala:',
   'Race with me at Jinámar! Join my room:'))||'';
  const signature=JSON.stringify(grid.seats.map(s=>[s.kind,s.ready,s.online,room.members.find(m=>m.player_id===s.playerId)?.nick]));
  if(seats.dataset.signature!==signature){
   seats.dataset.signature=signature;seats.replaceChildren();
   for(const s of grid.seats){
    const row=element('article','','cr4-seat cr4-seat--'+s.kind),m=room.members.find(member=>member.player_id===s.playerId);
    row.append(element('strong',m?.nick||(m?t('Piloto','Driver'):t('Plaza libre','Empty seat'))),
     element('span',s.online?(s.ready?t('✓ Listo','✓ Ready'):t('Conectado','Connected')):m?t('Sin conexión','Offline'):t('Esperando rival','Waiting for rival')));
    seats.append(row);
   }
  }
  syncChat(grid);paintActions();
  if(['countdown','racing'].includes(room.state)){
   if(retry.hidden)void launch(room);
   return;
  }
  retry.hidden=true;
  if(room.state==='finished')say(t('Ese duelo ya terminó. Usa una sala nueva para volver a correr.',
   'That duel has ended. Use a new room to race again.'));
  else if(status.dataset.connectionError){delete status.dataset.connectionError;say('');}
 };
 async function prepareTrack(){
  const [raceReady,bridge]=await Promise.all([
   globalThis.__tdrWarmRaceScene?.(),
   import('../online/craftraceLiveV2RaceBridge.js')
  ]);
  if(raceReady!==true||typeof bridge.attachCrafRaceLive4Pilot!=='function')
   throw Error(t('No se pudo cargar Jinámar. Vuelve a intentarlo sin salir de la sala.',
    'Could not load Jinámar. Try again without leaving the room.'));
 }
 async function launch(snapshot){
  if(closed||launching)return;
  launching=true;retry.hidden=true;chatInput.blur();paintActions();
  say(t('Cargando Jinámar… Mantén el juego abierto.','Loading Jinámar… Keep the game open.'));
  const failed=error=>{
   if(closed)return;
   if(peekLive4RaceSession(snapshot.id))discardLive4RaceSession();
   launching=false;retry.hidden=false;paintActions();
   say(error?.message||t('No se abrió la pista. Reintenta desde esta sala.',
    'The track did not open. Retry from this room.'));
  };
  try{
   const handoff=makeJinamarOnlineHandoff(getJinamarVenue(),snapshot,identity.id);
   await prepareTrack();
   if(closed||scene.sys?.isActive?.()===false)return;
   stageLive4RaceSession(snapshot,identity);
   // Scene shutdown, not the Start tap, removes the lobby. Keep the
   // same room available for a retry if the track cannot load.
   scene.scene.start('race',{gameMode:'online',trackKey:JINAMAR_ONLINE_FORMAT.trackId,carId:JINAMAR_ONLINE_FORMAT.carId,
    liveV2RoomId:snapshot.id,liveGridSlot:handoff.localIndex,
    liveStartAt:Number.isFinite(snapshot.start_at_ms)?snapshot.start_at_ms:null});
   if(!closed)launchTimer=setTimeout(()=>failed(),5000);
  }catch(error){failed(error);}
 }
 retry.onclick=()=>void launch(room);
 const enter=async snapshot=>{
  if(!isJinamarOnlineRoom(snapshot)||!snapshot.members?.some(m=>m.player_id===identity.id))
   throw Error(t('El código no pertenece a una sala de Jinámar.','This is not a Jinámar room code.'));
  room=snapshot;entry.hidden=true;roomView.hidden=false;
  chatHint(t('Esperando al rival','Waiting for rival'));say('');
  update(room);
  if(closed||launching)return;
  monitor?.stop();
  monitor=new CrafRaceLiveV2LobbyMonitor(room.id,{onSnapshot:update,
   onError:()=>{status.dataset.connectionError='1';say(t('Comprobando conexión…','Checking connection…'));}});
  monitor.start();
 };
 const run=async task=>{
  if(closed||busy)return;
  busy=true;paintActions();
  try{identity=await liveIdentity();if(!closed){signIn.hidden=true;await task();}}
  catch(e){
   if(!closed&&!identity){
    signIn.hidden=false;
    say(t('Entra con tu cuenta de piloto para jugar online.','Sign in to your driver account to play online.'));
   }else say(e?.message||t('No se pudo conectar.','Could not connect.'));
  }
  finally{busy=false;if(!closed)paintActions();}
 };
 create.onclick=()=>void run(async()=>enter(await createLiveV2Lobby(JINAMAR_ONLINE_FORMAT,JINAMAR_ONLINE_FORMAT)));
 signIn.onclick=()=>{
  rememberJinamarInvite(code.value);
  dispose();scene.scene.start('SettingsScene',{settingsTab:'account'});
 };
 joinForm.onsubmit=e=>{e.preventDefault();if(!join.disabled)void run(async()=>{
  const snapshot=await joinLiveV2Lobby(code.value);
  if(!isJinamarOnlineRoom(snapshot)&&snapshot?.state==='waiting'&&snapshot.host_id!==identity.id)
   await leaveLiveV2Lobby(snapshot.id).catch(()=>{});
  return enter(snapshot);
 });};
 code.addEventListener('input',()=>{code.value=code.value.toUpperCase();paintActions();});
 copy.onclick=async()=>{
  if(!room?.code)return;
  try{await navigator.clipboard.writeText(room.code);say(t('Código copiado.','Code copied.'));}
  catch{say(t('Comparte este código: ','Share this code: ')+room.code);}
 };
 ready.onclick=()=>void run(async()=>update(await setReadyLiveV2Lobby(room.id,
  !room.members.find(m=>m.player_id===identity.id)?.ready)));
 start.onclick=()=>void run(async()=>{
  say(t('Preparando la pista…','Preparing the track…'));
  await prepareTrack();
  if(!closed)update(await startLiveV2Lobby(room.id));
 });
 paintActions();
 if(initialRoom)void run(async()=>enter(initialRoom));
 else if(code.value){say(t('Tienes una invitación a Jinámar.','You were invited to Jinámar.'));join.focus({preventScroll:true});}
 else create.focus({preventScroll:true});
 return dispose;
}
