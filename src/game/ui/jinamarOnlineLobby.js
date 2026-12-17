import {canOpenJinamarOnline,isJinamarOnlineRoom,JINAMAR_ONLINE_FORMAT,makeJinamarOnlineHandoff} from '../online/jinamarOnlineRace.mjs';
import {getJinamarVenue} from '../jinamar/nativeVenueData.js';
import {IS_PROD_BUILD} from '../buildTarget.js';
import {getLanguage} from '../i18n/index.js';
import {stageLive4RaceSession,discardLive4RaceSession,peekLive4RaceSession} from '../online/craftraceLiveV2RaceSession.js';
import {liveIdentity} from '../online/craftraceLiveTransport.js';
import {liveV2Grid} from '../online/craftraceLiveV2Roster.js';
import {createLiveV2Lobby,joinLiveV2Lobby,changeFriendlyLiveV2Grid,leaveLiveV2Lobby,
 startFriendlyLiveV2Grid,requestLiveV2Rematch,acceptLiveV2Rematch,CrafRaceLiveV2LobbyMonitor} from '../online/craftraceLiveV2LobbyClient.js';
import {parseLiveCode} from '../online/craftraceLiveProtocol.js';
import {jinamarWhatsAppInvite,rememberJinamarInvite} from '../online/jinamarRoomInvite.js';
import {JinamarRoomChat,ROOM_CHAT_MAX,ROOM_CHAT_DELAY} from '../online/jinamarRoomChat.js';
import {FRIENDLY_COURSES,FRIENDLY_LAPS,friendlyCourse,friendlyCourseFromRoom,
 canReverseFriendlyCourse,sameFriendlyCourse,DEFAULT_FRIENDLY_CIRCUIT,friendlyGridCanStart,friendlyGridSeat} from '../online/friendlyRoomCourse.js';
import {getTrackPublicName} from '../tracks/trackPublicNames.js';
import {mountPitRadio,pitRadioConfig} from './pitRadioUi.js';
import {appendRoomDictation,makeRoomDictation} from '../online/roomDictation.mjs';
import {formatFriendlyRoomAge,makeFriendlyRoomClock} from '../online/friendlyRoomClock.mjs';
import {paintFriendlyTrackPreview} from './friendlyTrackPreview.js';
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
 const clock=element('div','','jinamar-room-clock');clock.hidden=true;
 clock.append(element('span',t('Sala abierta','Room open'),'jinamar-room-clock-label'));
 const clockValue=element('time','00:00','jinamar-room-clock-value');
 clockValue.setAttribute('datetime','PT0S');clockValue.setAttribute('role','timer');clockValue.setAttribute('aria-label',t('Tiempo que lleva abierta la sala','Time since room opened'));
 clock.append(clockValue);const roomClock=makeFriendlyRoomClock();
 let roomClockTimer=null;
 function paintRoomClock(){
  const elapsed=roomClock.elapsed();
  if(elapsed===null)return;
  clock.hidden=false;
  const formatted=formatFriendlyRoomAge(elapsed);
  if(clockValue.textContent!==formatted){
   clockValue.textContent=formatted;
   clockValue.setAttribute('datetime','PT'+Math.floor(elapsed/1000)+'S');
  }
  if(roomClockTimer===null)
   roomClockTimer=setTimeout(()=>{roomClockTimer=null;if(!closed)paintRoomClock();},1020-elapsed%1000);
 }
 title.append(close,heading);title.append(clock);panel.append(title);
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
 const trackPreview=element('div','','jinamar-track-preview');trackPreview.setAttribute('role','img');
 const fillAi=element('input');fillAi.type='checkbox';
 const fillLabel=element('label','','jinamar-fill-ai');
 fillLabel.append(fillAi,element('span',t('Rellenar plazas con IA','Fill empty seats with AI')));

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
  field(t('Sentido','Direction'),directionChoice),trackPreview,fillLabel,courseActions);
 const proposal=element('section','','jinamar-proposal');proposal.hidden=true;
 proposal.setAttribute('aria-label',t('Propuestas de carrera','Race suggestions'));
 const invite=element('div','','cr4-code'),inviteCode=element('strong','','jinamar-code-value');
 const share=element('a','WhatsApp','jinamar-whatsapp');
 share.target='_blank';share.rel='noopener noreferrer';
 share.setAttribute('aria-label',t('Compartir invitación por WhatsApp','Share invite on WhatsApp'));
 const seats=element('div','','cr4-seats'),actions=element('div','','cr4-actions');
 const copy=element('button',t('Copiar','Copy'));
 copy.setAttribute('aria-label',t('Copiar código','Copy code'));
 const ready=element('button',t('Estoy listo','Ready'),'cr4-primary');
 const start=element('button',t('Iniciar carrera','Start race'),'cr4-primary');start.hidden=true;
 const retry=element('button',t('Reintentar entrada','Retry entering track'),'cr4-secondary');retry.hidden=true;
 invite.append(inviteCode,share,copy);actions.append(ready,start,retry);
 setup.append(invite,courseLine,courseForm,seats,actions);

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
 const compose=element('div','','jinamar-compose');
 const emoji=element('button','😊','jinamar-emoji-toggle');emoji.type='button';
 emoji.setAttribute('aria-label',t('Emoticonos','Emoji'));emoji.setAttribute('aria-expanded','false');
 emoji.setAttribute('aria-controls','jinamar-room-emoji');
 const emojis=element('div','','jinamar-emoji-picker');emojis.id='jinamar-room-emoji';emojis.hidden=true;
 emojis.setAttribute('role','group');emojis.setAttribute('aria-label',t('Emoticonos rápidos','Quick emoji'));
 const dictButton=element('button','🎙','jinamar-dictate');dictButton.type='button';dictButton.hidden=true;
 dictButton.title=t('Dictar al chat con el reconocimiento de voz del navegador','Dictate into chat with browser speech recognition');
 dictButton.setAttribute('aria-label',t('Dictar al chat','Dictate to chat'));
 const dictHint=element('span','','jinamar-dictation-hint');dictHint.hidden=true;dictHint.setAttribute('role','status');
 compose.append(chatInput,emoji,emojis,dictButton,dictHint);
 chatForm.append(compose,send);chatView.append(chatHeader,chatLog,chatForm,proposal);
 const toggleEmoji=open=>{emojis.hidden=!open;emoji.setAttribute('aria-expanded',String(open));};
 for(const [symbol,es,eng] of [
  ['🏁','Bandera','Finish flag'],['🏎️','Coche de carreras','Race car'],
  ['🔥','En llamas','On fire'],['👏','Aplausos','Applause'],
  ['😂','Risa','Laugh'],['😎','Genial','Cool'],['😅','Por poco','Close call'],['👍','De acuerdo','Thumbs up']
 ]){
  const button=element('button',symbol);button.type='button';button.setAttribute('aria-label',t(es,eng));
  button.onclick=()=>{
   if(chatInput.disabled)return;
   const start=chatInput.selectionStart??chatInput.value.length,end=chatInput.selectionEnd??start;
   if(chatInput.value.length-end+start+symbol.length>ROOM_CHAT_MAX)return;
   chatInput.setRangeText(symbol,start,end,'end');
   toggleEmoji(false);paintChat();chatInput.focus({preventScroll:true});
  };
  emojis.append(button);
 }
 emoji.onclick=()=>toggleEmoji(emojis.hidden);
 roomView.append(setup,chatView);
 panel.append(status,entry,roomView);root.append(panel);
 for(const b of [create,copy,signIn,ready,start,retry])b.type='button';
 let room=null,identity=null,monitor=null,closed=false,busy=false,launching=false,latestGrid=null,launchTimer=null;
 let chat=null,chatSending=false,chatTimer=null;
 // Only a local handoff from the race result can opt into this flow. Room
 // admission and the successor race ID still come from authenticated RPCs.
 let continuing=!!initialRoom?.localRoomContinuation,continuationBusy=false,continuationError=false;
 const chatHistory=(initialRoom?.localRoomContinuation?.chat||[]).slice(-24);
 const proposals=new Map();
 let radioView=null,radioHandoff=null,dictHintTimer=null;
 const cancelDictation=()=>{dictation.abort();clearTimeout(dictHintTimer);};
 const backgroundDictation=()=>{if(document.visibilityState==='hidden')cancelDictation();};
 const dictation=makeRoomDictation({
  Recognition:globalThis.SpeechRecognition||globalThis.webkitSpeechRecognition,
  locale:en?'en-GB':'es-ES',
  onDraft:text=>{if(!closed&&!chatInput.disabled)chatInput.value=appendRoomDictation(chatInput.value,text,ROOM_CHAT_MAX);},
  emit:({state,busy})=>{
   if(closed)return;
   radioView?.setDictating?.(busy);
   dictButton.setAttribute('aria-pressed',String(busy));
   dictButton.textContent=busy?'■':'🎙';
   clearTimeout(dictHintTimer);
   dictHint.textContent=({
    starting:t('Preparando dictado…','Starting dictation…'),listening:t('Escuchando…','Listening…'),
    processing:t('Reconociendo…','Recognizing…'),draft:t('Texto listo. Pulsa Enviar.','Draft ready. Tap Send.'),
    empty:t('No se entendió. Inténtalo otra vez.','No speech recognized. Try again.'),
    permission:t('El dictado necesita permiso de micrófono.','Dictation needs microphone permission.'),
    timeout:t('El dictado no respondió. Prueba el micro del teclado.','Dictation timed out. Try the keyboard mic.'),
    unavailable:t('Dictado no disponible. Prueba el micro del teclado.','Dictation unavailable. Try the keyboard mic.')
   })[state]||'';
   dictHint.hidden=!dictHint.textContent;
   if(!busy&&!dictHint.hidden)dictHintTimer=setTimeout(()=>{dictHint.hidden=true;},4500);
   paintChat();
  }
 });
 const canDictate=()=>!closed&&dictation.available&&!!chat?.connected&&!!others().length&&
   !launching&&room?.state==='waiting'&&chatInput.value.length<ROOM_CHAT_MAX;
 const beginDictation=()=>{
  if(!canDictate()||dictation.busy)return false;
  toggleEmoji(false);chatInput.blur();return dictation.start();
 };
 dictButton.onclick=()=>dictation.busy?dictation.stop():beginDictation();
 let incomingRadio=initialRoom?.localRoomContinuation?.radio??null;
 function syncRadio(){
  const cfg=pitRadioConfig(room,identity),tooMany=room?.members?.length>2;
  try{
   if(!radioView&&(cfg||incomingRadio)){
    const shared=incomingRadio?.take?.();incomingRadio=null;
    try{radioView=mountPitRadio(title,{config:cfg,shared,dictation:{available:canDictate,start:beginDictation,stop:()=>dictation.stop()}});if(!radioView)shared?.close();}
    catch{shared?.close();}
   }
   radioView?.update(cfg,{tooMany});
  }catch{radioView?.unmount();radioView=null;}
 }
 const host=()=>!!identity&&room?.host_id===identity.id;
 const currentCourse=()=>friendlyCourseFromRoom(room);
 const currentFill=()=>room?.fill_ai===true;
 const others=()=>room?.members?.filter(m=>m.player_id!==identity?.id)??[];
 const memberName=id=>room?.members?.find(m=>m.player_id===id)?.nick||t('Piloto','Driver');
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
  fillLabel.hidden=!host()||special;
  fillAi.disabled=busy||fillLabel.hidden;
  courseSave.disabled=busy||(!host()&&!chat?.connected);
  courseSave.textContent=host()?t('Guardar','Save'):t('Enviar propuesta','Send suggestion');
  if(!courseForm.hidden){
   const cfg=friendlyCourse(trackChoice.value,Number(lapChoice.value),directionChoice.value);
   if(cfg)paintFriendlyTrackPreview(trackPreview,cfg.trackId,
    t('Vista cenital de ','Overhead map of ')+courseLabel(cfg));
  }
 }
 function showCourseForm(show){
  if(show){
   const cfg=currentCourse();
   if(!cfg)return;
   trackChoice.value=cfg.track;lapChoice.value=String(cfg.laps);directionChoice.value=cfg.direction;fillAi.checked=currentFill();
  }
  courseForm.hidden=!show;courseToggle.setAttribute('aria-expanded',String(show));repaintCourseForm();
  if(show)trackChoice.focus({preventScroll:true});
 }
 function paintProposals(){
  proposal.hidden=!host()||!proposals.size||room?.state!=='waiting';
  const signature=JSON.stringify([proposal.hidden,busy,launching,[...proposals].map(([id,cfg])=>[id,memberName(id),cfg])]);
  if(proposal.dataset.signature===signature)return;
  proposal.dataset.signature=signature;proposal.replaceChildren();
  if(proposal.hidden)return;
  for(const [pilot,cfg] of proposals){
   const row=element('div','','jinamar-proposal-row');
   row.append(element('strong',memberName(pilot)+': '+courseLabel(cfg)));
   const accept=element('button',t('Aceptar','Accept'),'cr4-primary');
   const reject=element('button',t('Descartar','Dismiss'));
   for(const action of [accept,reject]){action.type='button';action.disabled=busy||launching;}
   accept.onclick=()=>void run(()=>saveCourse(cfg,cfg.track===JINAMAR_ONLINE_FORMAT.trackId?false:currentFill(),pilot));
   reject.onclick=()=>{proposals.delete(pilot);paintProposals();};
   const rowActions=element('div','','cr4-actions');rowActions.append(reject,accept);
   row.append(rowActions);proposal.append(row);
  }
 }
 courseToggle.onclick=()=>showCourseForm(courseForm.hidden);
 courseCancel.onclick=()=>{showCourseForm(false);courseToggle.focus({preventScroll:true});};
 trackChoice.onchange=lapChoice.onchange=directionChoice.onchange=repaintCourseForm;

 const say=text=>{if(!closed){status.textContent=text;status.hidden=!text;}};
 const chatHint=text=>{if(!closed)chatStatus.textContent=text;};
 function paintChat(){
  chatInput.disabled=!chat?.connected||!others().length||launching||room?.state!=='waiting';
  if(chatInput.disabled&&dictation.busy)dictation.abort();
  dictButton.hidden=!dictation.available;
  dictButton.disabled=!dictation.busy&&!canDictate();
  compose.dataset.dictation=String(!dictButton.hidden);
  radioView?.refresh?.();
  send.disabled=chatInput.disabled||chatSending||chatTimer!==null||dictation.busy||!chatInput.value.trim();
  emoji.disabled=chatInput.disabled;
  if(emoji.disabled)toggleEmoji(false);
  repaintCourseForm();
 }
 function closeChat(){
  chat?.close();chat=null;chatSending=false;
  clearTimeout(chatTimer);chatTimer=null;paintChat();
 }
 function renderMessage({text,who,mine}){
  const line=element('p','','jinamar-message'+(mine?' jinamar-message--mine':''));
  line.append(element('b',who),element('span',text));chatLog.append(line);
  while(chatLog.children.length>24)chatLog.firstElementChild.remove();
  chatLog.scrollTop=chatLog.scrollHeight;
 }
 function addMessage(text,from=null){
  const entry={text,who:from?memberName(from):t('Tú','You'),mine:!from};
  chatHistory.push(entry);
  if(chatHistory.length>24)chatHistory.shift();
  renderMessage(entry);
 }
 for(const message of chatHistory)renderMessage(message);
 function syncChat(){
  if(room?.state!=='waiting'){closeChat();return;}
  for(const id of proposals.keys())if(!others().some(m=>m.player_id===id))proposals.delete(id);
  chatHint(!others().length?t('Esperando a otros pilotos','Waiting for other drivers'):
   chat?.connected?t('Solo en esta sala','Only in this room'):t('Reconectando…','Reconnecting…'));
  if(chat)return;
  const link=new JinamarRoomChat({roomId:room.id,token:identity.token,sender:identity.id,
   resolveSender:from=>{
    const members=others();
    // Two-seat compatibility with the previous beta's unlabelled packets.
    if(!from&&room.capacity===2&&members.length===1)return members[0].player_id;
    return members.some(m=>m.player_id===from)?from:null;
   },
   onMessage:(text,from)=>{
    if(chat===link&&!closed&&room?.state==='waiting')addMessage(text,from);
   },
   onProposal:(nextCourse,from)=>{
    if(chat!==link||closed||!host()||room?.state!=='waiting')return;
    proposals.set(from,nextCourse);paintProposals();
   },onStatus:()=>{
    if(chat!==link||closed)return;
    syncChat();paintChat();
   }});
  chat=link;void link.connect();
 }
 chatInput.addEventListener('input',paintChat);
 chatForm.addEventListener('submit',async e=>{
  e.preventDefault();
  if(send.disabled||!chat)return;
  const link=chat,draft=chatInput.value;toggleEmoji(false);
  chatSending=true;paintChat();
  const result=await link.send(draft);
  if(closed||chat!==link)return;
  if(result==='ok'){
   addMessage(draft.trim());
   if(chatInput.value===draft)chatInput.value='';
   chatTimer=setTimeout(()=>{chatTimer=null;paintChat();},ROOM_CHAT_DELAY);
   chatHint(t('Solo en esta sala','Only in this room'));
  }else if(result==='offline')chatHint(t('No se envió. Reintenta.','Not sent. Try again.'));
  chatSending=false;paintChat();
 });
 function dispose(){
  if(closed)return;
  closed=true;clearTimeout(launchTimer);clearTimeout(roomClockTimer);cancelDictation();
  document.removeEventListener('visibilitychange',backgroundDictation);
  document.defaultView?.removeEventListener('pagehide',cancelDictation);
  root.remove();document.removeEventListener('keydown',escape);scene.events?.off('shutdown',dispose);
  monitor?.stop();closeChat();radioView?.unmount({keep:!!radioHandoff});
 }
 async function exit(){
  if(busy||launching||continuationBusy||closed)return;
  const id=room?.id,state=room?.state;
  dispose();
  onBack?.();
  if(id&&state==='waiting')await leaveLiveV2Lobby(id).catch(()=>{});
 }
 const escape=e=>{
  if(e.key!=='Escape')return;
  if(!emojis.hidden){toggleEmoji(false);emoji.focus({preventScroll:true});return;}
  void exit();
 };
 close.onclick=()=>void exit();
 const paintActions=()=>{
  const me=room?.members?.find(m=>m.player_id===identity?.id);
  close.textContent=room?t('Salir de la sala','Leave room'):t('Volver','Back');
  create.disabled=busy||launching;
  close.disabled=busy||launching||continuationBusy;
  join.disabled=busy||launching||!parseLiveCode(code.value);
  retry.disabled=busy||launching;
  if(!room)return;
  ready.hidden=continuing;
  ready.disabled=busy||continuing||!me||room.state!=='waiting';
  ready.textContent=me?.ready?t('✓ Listo','✓ Ready'):t('Estoy listo','Ready');
  ready.setAttribute('aria-pressed',String(!!me?.ready));
  const canStart=!continuing&&friendlyGridCanStart(room,latestGrid);
  start.hidden=!host()||!canStart;
  start.disabled=busy||launching||!canStart;
  start.textContent=isJinamarOnlineRoom(room)?t('Iniciar duelo','Start duel'):t('Iniciar carrera','Start race');
  invite.hidden=continuing;
  courseToggle.hidden=continuing||room?.state!=='waiting';
  courseToggle.textContent=host()?t('Cambiar carrera','Change race'):t('Proponer cambio','Suggest change');
  courseToggle.disabled=busy||launching;
  paintProposals();paintChat();
 };
 const update=(snapshot,grid=liveV2Grid(snapshot))=>{
  const nextCourse=friendlyCourseFromRoom(snapshot);
  if(closed||launching||!nextCourse||snapshot.id!==room?.id)return;
  // A poll that started before the host's write cannot repaint old settings.
  if(room.server_now_ms>snapshot.server_now_ms)return;
  const courseChanged=!sameFriendlyCourse(currentCourse(),nextCourse)||currentFill()!==snapshot.fill_ai;
  room=snapshot;latestGrid=grid;syncRadio();
  roomClock.update(snapshot);paintRoomClock();
  const count=grid.humanCount;
  courseText.textContent=courseLabel(nextCourse)+' · '+count+'/'+room.capacity+' '+t('humanos','humans')+
    (currentFill()?' · '+t('IA activada','AI enabled'):'');
  if(courseChanged){
   if(!courseForm.hidden)showCourseForm(false);
   for(const [id,cfg] of proposals)if(sameFriendlyCourse(cfg,nextCourse))proposals.delete(id);
  }

  inviteCode.textContent=room.code||'';
  share.href=jinamarWhatsAppInvite(room.code,t('¡Corre conmigo en CraftRace! Únete a mi sala:',
   'Race with me in CraftRace! Join my room:'))||'';
  const signature=JSON.stringify(grid.seats.map(s=>[s.kind,s.ready,s.online,room.members.find(m=>m.player_id===s.playerId)?.nick]));
  if(seats.dataset.signature!==signature){
   seats.dataset.signature=signature;seats.replaceChildren();
   for(const s of grid.seats){
    const row=element('article','','cr4-seat cr4-seat--'+s.kind),m=room.members.find(member=>member.player_id===s.playerId);
    row.append(element('strong',m?.nick||(s.kind==='ai'?'IA':m?t('Piloto','Driver'):t('Plaza libre','Empty seat'))),
     element('span',s.kind==='ai'?t('Rellena plaza','Fills empty seat'):s.online?(s.ready?t('✓ Listo','✓ Ready'):t('Conectado','Connected')):m?t('Sin conexión','Offline'):t('Disponible','Available')));
    seats.append(row);
   }
  }
  if(continuing){
   // The previous room is immutable, even when its latest snapshot still
   // says racing. Never hand that ID back to the race scene.
   chatHint(t('Chat de la misma sesión','Chat from this session'));
   paintActions();
   if(!continuationError)void continueRoom();
   return;
  }
  syncChat();paintActions();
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
   throw Error(t('No se pudo cargar la pista. Vuelve a intentarlo sin salir de la sala.',
    'Could not load the track. Try again without leaving the room.'));
 }
 async function launch(snapshot){
  if(closed||launching)return;
  launching=true;cancelDictation();retry.hidden=true;chatInput.blur();paintActions();
  say(t('Cargando la pista… Mantén el juego abierto.','Loading the track… Keep the game open.'));
  const failed=error=>{
   if(closed)return;
   radioHandoff?.cancel();radioHandoff=null;
   if(peekLive4RaceSession(snapshot.id))discardLive4RaceSession();
   launching=false;retry.hidden=false;paintActions();
   say(error?.message||t('No se abrió la pista. Reintenta desde esta sala.',
    'The track did not open. Retry from this room.'));
  };
  try{
   const pilot=friendlyGridSeat(snapshot,identity.id);
   if(!pilot)throw Error(t('No se pudo confirmar la parrilla.','Could not confirm the starting grid.'));
   const jinamar=isJinamarOnlineRoom(snapshot);
   const handoff=jinamar?makeJinamarOnlineHandoff(getJinamarVenue(),snapshot,identity.id):null;
   await prepareTrack();
   if(closed||scene.sys?.isActive?.()===false)return;
   radioHandoff=radioView?.handoff()??null;
   stageLive4RaceSession(snapshot,identity,null,chatHistory,radioHandoff);
   // Scene shutdown, not the Start tap, removes the lobby. Keep the
   // same room available for a retry if the track cannot load.
   scene.scene.start('race',{gameMode:'online',trackKey:snapshot.track_id,carId:JINAMAR_ONLINE_FORMAT.carId,
    liveV2RoomId:snapshot.id,liveGridSlot:handoff?.localIndex??pilot.seat,
    liveStartAt:Number.isFinite(snapshot.start_at_ms)?snapshot.start_at_ms:null});
   if(!closed)launchTimer=setTimeout(()=>failed(),5000);
  }catch(error){failed(error);}
 }
 async function continueRoom(){
  if(!continuing||continuationBusy||closed)return;
  retry.hidden=true;
  const previous=room;
  if(!host()&&!previous?.rematch_room_id){
   say(t('Esperando a que vuelva el anfitrión…','Waiting for the host to return…'));
   return;
  }
  continuationBusy=true;paintActions();
  say(t('Volviendo con los mismos pilotos…','Returning with the same drivers…'));
  try{
   const next=await (host()?requestLiveV2Rematch(previous.id):acceptLiveV2Rematch(previous.id));
   if(closed)return;
   if(next?.id===previous.id||next?.host_id!==previous.host_id||next?.state!=='waiting'||
     !friendlyCourseFromRoom(next)||!next.members?.some(m=>m.player_id===identity.id))
    throw Error(t('No se pudo confirmar la sala.','Could not confirm the room.'));
   continuing=false;
   retry.textContent=t('Reintentar entrada','Retry entering track');
   await enter(next);
   if(!closed)say(t('Ya estáis en la sala. Elegid la siguiente carrera.','Back in the room. Choose your next race.'));
  }catch(error){
   if(closed)return;
   continuationError=true;
   retry.hidden=false;retry.textContent=t('Reintentar volver','Retry returning');
   say(/room limit/i.test(error?.message||'')
    ?t('Se alcanzó el límite temporal de carreras de la sala.','The temporary race limit for this room was reached.')
    :t('No se pudo volver a la sala. Puedes reintentarlo aquí.','Could not return to the room. You can retry here.'));
   paintActions();
  }finally{continuationBusy=false;if(!closed)paintActions();}
 }
 retry.onclick=()=>{
  if(continuing){continuationError=false;void continueRoom();}
  else void launch(room);
 };
 const enter=async snapshot=>{
  if(!friendlyCourseFromRoom(snapshot)||!snapshot.members?.some(m=>m.player_id===identity.id))
   throw Error(t('El código no pertenece a una sala compatible.','This code is not for a compatible room.'));
  room=snapshot;entry.hidden=true;roomView.hidden=false;
  chatHint(t('Esperando a otros pilotos','Waiting for other drivers'));say('');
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
 create.onclick=()=>void run(async()=>enter(await createLiveV2Lobby(DEFAULT_FRIENDLY_CIRCUIT,DEFAULT_FRIENDLY_CIRCUIT)));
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
 const saveCourse=async(cfg,fill,proposalId=null)=>{
  if(cfg.track===JINAMAR_ONLINE_FORMAT.trackId&&room.members.length>2)
   throw Error(t('Jinámar admite dos pilotos. Para correr los tres o cuatro, elige un circuito.',
    'Jinámar takes two drivers. Choose a circuit to race with three or four.'));
  const snapshot=await changeFriendlyLiveV2Grid(room.id,cfg,fill);
  if(proposalId)proposals.delete(proposalId);
  update(snapshot);showCourseForm(false);
  say(t('Carrera actualizada. Confirmad de nuevo que estáis listos.','Race updated. Confirm when you are ready again.'));
 };
 courseForm.onsubmit=e=>{
  e.preventDefault();
  const cfg=friendlyCourse(trackChoice.value,Number(lapChoice.value),directionChoice.value);
  if(!cfg||courseSave.disabled)return;
  const fill=cfg.track!==JINAMAR_ONLINE_FORMAT.trackId&&fillAi.checked;
  if(sameFriendlyCourse(cfg,currentCourse())&&(!host()||fill===currentFill())){
   showCourseForm(false);return;
  }
  if(host())void run(()=>saveCourse(cfg,fill));
  else void run(async()=>{
   if(await chat?.propose(cfg)!=='ok')throw Error(t('No se envió la propuesta. Reintenta en unos segundos.','Suggestion not sent. Retry in a few seconds.'));
   showCourseForm(false);say(t('Propuesta enviada al anfitrión.','Suggestion sent to the host.'));
  });
 };
 ready.onclick=()=>{
  const cfg=currentCourse(),fill=currentFill(),value=!room.members.find(m=>m.player_id===identity.id)?.ready;
  void run(async()=>{
   try{update(await changeFriendlyLiveV2Grid(room.id,cfg,fill,value));say('');}
   catch(e){
    if(e.message!=='The host changed the course')throw e;
    await monitor?.refresh();
    say(t('El anfitrión cambió la carrera. Revísala antes de confirmar.','The host changed the race. Check it before confirming.'));
   }
  });
 };
 start.onclick=()=>void run(async()=>{
  const cfg=currentCourse(),fill=currentFill();
  say(t('Preparando la pista…','Preparing the track…'));
  await prepareTrack();
  if(!closed)update(await startFriendlyLiveV2Grid(room.id,cfg,fill));
 });
 paintActions();
 try{
  document.body.append(root);document.addEventListener('keydown',escape);scene.events?.once('shutdown',dispose);
  document.addEventListener('visibilitychange',backgroundDictation);
  document.defaultView?.addEventListener('pagehide',cancelDictation);
  // Focus is a convenience; it must not prevent entry on a resumed browser.
  const focus=node=>{try{node.focus({preventScroll:true});}catch{try{node.focus();}catch{}}};
  if(initialRoom)void run(async()=>enter(initialRoom));
  else if(code.value){say(t('Tienes una invitación a una sala.','You have a room invitation.'));focus(join);}
  else focus(create);
  return dispose;
 }catch(error){dispose();throw error;}
}

