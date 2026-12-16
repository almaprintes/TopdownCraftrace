import {canOpenJinamarOnline,isJinamarOnlineRoom,JINAMAR_ONLINE_FORMAT,makeJinamarOnlineHandoff} from '../online/jinamarOnlineRace.mjs';
import {getJinamarVenue} from '../jinamar/nativeVenueData.js';
import {IS_PROD_BUILD} from '../buildTarget.js';
import {getLanguage} from '../i18n/index.js';
import {stageLive4RaceSession,discardLive4RaceSession,peekLive4RaceSession} from '../online/craftraceLiveV2RaceSession.js';
import {liveIdentity} from '../online/craftraceLiveTransport.js';
import {liveV2Grid} from '../online/craftraceLiveV2Roster.js';
import {createLiveV2Lobby,joinLiveV2Lobby,setFriendlyLiveV2Course,leaveLiveV2Lobby,
 startLiveV2Lobby,CrafRaceLiveV2LobbyMonitor} from '../online/craftraceLiveV2LobbyClient.js';
import {parseLiveCode} from '../online/craftraceLiveProtocol.js';
import {jinamarWhatsAppInvite,rememberJinamarInvite} from '../online/jinamarRoomInvite.js';
import {JinamarRoomChat,ROOM_CHAT_MAX,ROOM_CHAT_DELAY} from '../online/jinamarRoomChat.js';
import {FRIENDLY_COURSES,FRIENDLY_LAPS,friendlyCourse,friendlyCourseFromRoom,
 canReverseFriendlyCourse,sameFriendlyCourse} from '../online/friendlyRoomCourse.js';
import {getTrackPublicName} from '../tracks/trackPublicNames.js';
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
 root.setAttribute('aria-label',t('Sala online','Online room'));
 const title=element('header','','cr4-header'),heading=element('div','','cr4-title');
 const close=element('button',t('Volver','Back'),'tdr-app-back');close.type='button';
 heading.append(element('h2','ONLINE'),element('strong',t('BETA · EN PRUEBAS','BETA · TESTING'),'cr4-beta'));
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
 const courseLine=element('div','','jinamar-course-line'),courseText=element('strong');
 const courseToggle=element('button',t('Cambiar carrera','Change race'));courseToggle.type='button';
 courseToggle.setAttribute('aria-expanded','false');
 courseLine.append(courseText,courseToggle);
 const courseForm=element('form','','jinamar-course-form');courseForm.hidden=true;
 const trackChoice=element('select'),lapChoice=element('select'),directionChoice=element('select');
 const courseSave=element('button',t('Guardar','Save'),'cr4-primary');courseSave.type='submit';
 const courseCancel=element('button',t('Cancelar','Cancel'));courseCancel.type='button';
 const option=(select,value,label)=>{const node=element('option',label);node.value=value;select.append(node);};
 const trackName=id=>id===JINAMAR_ONLINE_FORMAT.trackId?'Jinámar':
  getTrackPublicName(friendlyCourse(id,1,'forward')?.trackId??id,en?'en':'es');
 for(const id of FRIENDLY_COURSES)option(trackChoice,id,trackName(id));
 for(const laps of FRIENDLY_LAPS)option(lapChoice,String(laps),String(laps));
 option(directionChoice,'forward',t('Normal','Normal'));
 option(directionChoice,'reverse',t('Inverso','Reverse'));
 function field(label,select){const node=element('label',label);select.setAttribute('aria-label',label);node.append(select);return node;}
 const courseActions=element('div','','cr4-actions');courseActions.append(courseCancel,courseSave);
 courseForm.append(field(t('Circuito','Track'),trackChoice),field(t('Vueltas','Laps'),lapChoice),
  field(t('Sentido','Direction'),directionChoice),courseActions);
 const proposal=element('div','','jinamar-proposal');proposal.hidden=true;
 const proposalText=element('strong');
 const accept=element('button',t('Aceptar','Accept'),'cr4-primary');accept.type='button';
 const reject=element('button',t('Descartar','Dismiss'));reject.type='button';
 const proposalActions=element('div','','cr4-actions');proposalActions.append(reject,accept);
 proposal.append(proposalText,proposalActions);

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
 setup.append(invite,courseLine,courseForm,proposal,seats,actions);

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
 let chat=null,chatPeer=null,chatSending=false,chatTimer=null,pendingProposal=null;
 const host=()=>room?.host_id===identity?.id;
 const currentCourse=()=>friendlyCourseFromRoom(room);
 const courseLabel=cfg=>cfg.track===JINAMAR_ONLINE_FORMAT.trackId
  ?t('Jinámar · dos pasadas','Jinámar · two passes')
  :trackName(cfg.track)+' · '+cfg.laps+' '+(cfg.laps===1?t('vuelta','lap'):t('vueltas','laps'))+' · '+
    (cfg.direction==='reverse'?t('Inverso','Reverse'):t('Normal','Normal'));
 function repaintCourseForm(){
  const special=trackChoice.value===JINAMAR_ONLINE_FORMAT.trackId;
  const reversible=canReverseFriendlyCourse(trackChoice.value);
  if(special)lapChoice.value='1';
  if(!reversible)directionChoice.value='forward';
  lapChoice.disabled=special||busy;directionChoice.disabled=!reversible||busy;trackChoice.disabled=busy;
  courseSave.disabled=busy||(!host()&&!chat?.connected);
  courseSave.textContent=host()?t('Guardar','Save'):t('Enviar propuesta','Send suggestion');
 }
 function showCourseForm(show){
  if(show){
   const cfg=currentCourse();
   if(!cfg)return;
   trackChoice.value=cfg.track;lapChoice.value=String(cfg.laps);directionChoice.value=cfg.direction;
  }
  courseForm.hidden=!show;courseToggle.setAttribute('aria-expanded',String(show));repaintCourseForm();
  if(show)trackChoice.focus({preventScroll:true});
 }
 function clearProposal(){pendingProposal=null;proposal.hidden=true;}
 courseToggle.onclick=()=>showCourseForm(courseForm.hidden);
 courseCancel.onclick=()=>{showCourseForm(false);courseToggle.focus({preventScroll:true});};
 trackChoice.onchange=repaintCourseForm;
 reject.onclick=clearProposal;

 const say=text=>{if(!closed){status.textContent=text;status.hidden=!text;}};
 const chatHint=text=>{if(!closed)chatStatus.textContent=text;};
 function paintChat(){
  chatInput.disabled=!chat?.connected||launching||room?.state!=='waiting';
  send.disabled=chatInput.disabled||chatSending||chatTimer!==null||!chatInput.value.trim();
  repaintCourseForm();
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
  closeChat();chatLog.replaceChildren();chatInput.value='';clearProposal();
  if(!next){chatHint(t('Esperando al rival','Waiting for rival'));return;}
  chatPeer=next;
  chatHint(t('Conectando…','Connecting…'));
  const link=new JinamarRoomChat({roomId:room.id,token:identity.token,onMessage:text=>{
   if(chat===link&&!closed&&room?.state==='waiting'){
    addMessage(text,false);
   }
  },onProposal:nextCourse=>{
   if(chat!==link||closed||!host()||room?.state!=='waiting')return;
   pendingProposal=nextCourse;
   proposalText.textContent=t('Propuesta: ','Suggestion: ')+courseLabel(nextCourse);
   proposal.hidden=false;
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
  retry.disabled=busy||launching;
  courseToggle.hidden=room?.state!=='waiting';
  courseToggle.textContent=host()?t('Cambiar carrera','Change race'):t('Proponer cambio','Suggest change');
  courseToggle.disabled=busy||launching;
  accept.disabled=reject.disabled=busy||launching;
  paintChat();
 };
 const update=(snapshot,grid=liveV2Grid(snapshot))=>{
  const nextCourse=friendlyCourseFromRoom(snapshot);
  if(closed||launching||!nextCourse||snapshot.id!==room?.id)return;
  // A poll that started before the host's write cannot repaint old settings.
  if(room.server_now_ms>snapshot.server_now_ms)return;
  const courseChanged=!sameFriendlyCourse(currentCourse(),nextCourse);
  room=snapshot;latestGrid=grid;courseText.textContent=courseLabel(nextCourse);
  if(courseChanged){
   if(!courseForm.hidden)showCourseForm(false);
   if(sameFriendlyCourse(pendingProposal,nextCourse))clearProposal();
  }

  inviteCode.textContent=room.code||'';
  share.href=jinamarWhatsAppInvite(room.code,t('¡Corre conmigo en CraftRace! Únete a mi sala:',
   'Race with me in CraftRace! Join my room:'))||'';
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
  say(t('Cargando la pista… Mantén el juego abierto.','Loading the track… Keep the game open.'));
  const failed=error=>{
   if(closed)return;
   if(peekLive4RaceSession(snapshot.id))discardLive4RaceSession();
   launching=false;retry.hidden=false;paintActions();
   say(error?.message||t('No se abrió la pista. Reintenta desde esta sala.',
    'The track did not open. Retry from this room.'));
  };
  try{
   const pilot=snapshot.locked_roster?.find(slot=>slot.kind==='human'&&slot.player_id===identity.id);
   if(!pilot||snapshot.locked_roster.length!==2)throw Error(t('No se pudo confirmar la parrilla.','Could not confirm the starting grid.'));
   const jinamar=isJinamarOnlineRoom(snapshot);
   const handoff=jinamar?makeJinamarOnlineHandoff(getJinamarVenue(),snapshot,identity.id):null;
   await prepareTrack();
   if(closed||scene.sys?.isActive?.()===false)return;
   stageLive4RaceSession(snapshot,identity);
   // Scene shutdown, not the Start tap, removes the lobby. Keep the
   // same room available for a retry if the track cannot load.
   scene.scene.start('race',{gameMode:'online',trackKey:snapshot.track_id,carId:JINAMAR_ONLINE_FORMAT.carId,
    liveV2RoomId:snapshot.id,liveGridSlot:handoff?.localIndex??pilot.seat,
    liveStartAt:Number.isFinite(snapshot.start_at_ms)?snapshot.start_at_ms:null});
   if(!closed)launchTimer=setTimeout(()=>failed(),5000);
  }catch(error){failed(error);}
 }
 retry.onclick=()=>void launch(room);
 const enter=async snapshot=>{
  if(!friendlyCourseFromRoom(snapshot)||!snapshot.members?.some(m=>m.player_id===identity.id))
   throw Error(t('El código no pertenece a una sala compatible.','This code is not for a compatible room.'));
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
  if(!friendlyCourseFromRoom(snapshot)&&snapshot?.state==='waiting'&&snapshot.host_id!==identity.id)
   await leaveLiveV2Lobby(snapshot.id).catch(()=>{});
  return enter(snapshot);
 });};
 code.addEventListener('input',()=>{code.value=code.value.toUpperCase();paintActions();});
 copy.onclick=async()=>{
  if(!room?.code)return;
  try{await navigator.clipboard.writeText(room.code);say(t('Código copiado.','Code copied.'));}
  catch{say(t('Comparte este código: ','Share this code: ')+room.code);}
 };
 const saveCourse=async cfg=>{
  const snapshot=await setFriendlyLiveV2Course(room.id,cfg);
  update(snapshot);showCourseForm(false);clearProposal();
  say(t('Carrera actualizada. Confirmad de nuevo que estáis listos.','Race updated. Confirm when you are ready again.'));
 };
 courseForm.onsubmit=e=>{
  e.preventDefault();
  const cfg=friendlyCourse(trackChoice.value,Number(lapChoice.value),directionChoice.value);
  if(!cfg||courseSave.disabled)return;
  if(sameFriendlyCourse(cfg,currentCourse())){showCourseForm(false);return;}
  if(host())void run(()=>saveCourse(cfg));
  else void run(async()=>{
   if(await chat?.propose(cfg)!=='ok')throw Error(t('No se envió la propuesta. Reintenta en unos segundos.','Suggestion not sent. Retry in a few seconds.'));
   showCourseForm(false);say(t('Propuesta enviada al anfitrión.','Suggestion sent to the host.'));
  });
 };
 accept.onclick=()=>{if(host()&&pendingProposal)void run(()=>saveCourse(pendingProposal));};
 ready.onclick=()=>{
  const cfg=currentCourse(),value=!room.members.find(m=>m.player_id===identity.id)?.ready;
  void run(async()=>{
   try{update(await setFriendlyLiveV2Course(room.id,cfg,value));say('');}
   catch(e){
    if(e.message!=='The host changed the course')throw e;
    await monitor?.refresh();
    say(t('El anfitrión cambió la carrera. Revísala antes de confirmar.','The host changed the race. Check it before confirming.'));
   }
  });
 };
 start.onclick=()=>void run(async()=>{
  say(t('Preparando la pista…','Preparing the track…'));
  await prepareTrack();
  if(!closed)update(await startLiveV2Lobby(room.id));
 });
 paintActions();
 if(initialRoom)void run(async()=>enter(initialRoom));
 else if(code.value){say(t('Tienes una invitación a una sala.','You have a room invitation.'));join.focus({preventScroll:true});}
 else create.focus({preventScroll:true});
 return dispose;
}
