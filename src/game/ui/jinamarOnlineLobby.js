import {canOpenJinamarOnline,isJinamarOnlineRoom,JINAMAR_ONLINE_FORMAT,makeJinamarOnlineHandoff} from '../online/jinamarOnlineRace.mjs';
import {getJinamarVenue} from '../jinamar/nativeVenueData.js';
import {IS_PROD_BUILD} from '../buildTarget.js';
import {getLanguage} from '../i18n/index.js';
import {stageLive4RaceSession,discardLive4RaceSession,peekLive4RaceSession} from '../online/craftraceLiveV2RaceSession.js';
import {liveIdentity} from '../online/craftraceLiveTransport.js';
import {liveV2Grid} from '../online/craftraceLiveV2Roster.js';
import {createLiveV2Lobby,joinLiveV2Lobby,setReadyLiveV2Lobby,leaveLiveV2Lobby,
 startLiveV2Lobby,CrafRaceLiveV2LobbyMonitor} from '../online/craftraceLiveV2LobbyClient.js';
import './craftraceLiveV2Lobby.css';
import './app-header.css';

export function openJinamarOnlineLobby(scene,{initialRoom=null,onBack}={}){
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
 panel.append(element('p',t('Dos pilotos · Carriles opuestos · Dos pasadas · Hélix Spark de serie',
  'Two drivers · Opposite lanes · Two passes · Stock Hélix Spark'),'cr4-note'));
 const status=element('p',t('Sala privada por código. No modifica el Elo ni da premios.',
  'Private room by code. No rating changes or rewards.'),'cr4-status');
 status.setAttribute('role','status');
 const entry=element('div','','cr4-entry');
 const createCard=element('section','','cr4-card'),joinCard=element('section','','cr4-card');
 const create=element('button',t('Crear sala','Create room'),'cr4-primary');
 const join=element('button',t('Unirse con código','Join with a code'),'cr4-secondary');
 const code=element('input');code.maxLength=7;code.autocomplete='off';code.autocapitalize='characters';code.spellcheck=false;
 code.placeholder=t('7 caracteres','7 characters');code.setAttribute('aria-label',t('Código de invitación','Invite code'));
 createCard.append(element('h3',t('Organizar duelo','Host duel')),create);
 joinCard.append(element('h3',t('Tengo un código','I have a code')),code,join);
 entry.append(createCard,joinCard);
 const roomView=element('div');roomView.hidden=true;
 const invite=element('div','','cr4-code'),inviteCode=element('strong'),seats=element('div','','cr4-seats'),actions=element('div','','cr4-actions');
 const copy=element('button',t('Copiar código','Copy code'));
 const ready=element('button',t('Estoy listo','Ready'),'cr4-primary');
 const start=element('button',t('Iniciar duelo','Start duel'),'cr4-secondary');start.hidden=true;
 const retry=element('button',t('Reintentar entrada','Retry entering track'),'cr4-secondary');retry.hidden=true;
 invite.append(inviteCode,copy);actions.append(ready,start,retry);roomView.append(invite,seats,actions);
 panel.append(status,entry,roomView);root.append(panel);document.body.append(root);
 for(const b of [create,join,copy,ready,start,retry])b.type='button';
 let room=null,identity=null,monitor=null,closed=false,busy=false,launching=false,latestGrid=null,launchTimer=null;
 const say=text=>{if(!closed)status.textContent=text;};
 function dispose(){
  if(closed)return;
  closed=true;clearTimeout(launchTimer);monitor?.stop();root.remove();scene.events?.off('shutdown',dispose);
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
  create.disabled=join.disabled=close.disabled=busy||launching;
  ready.disabled=busy||!me||room.state!=='waiting';
  ready.textContent=me?.ready?t('Cancelar listo','Not ready'):t('Estoy listo','Ready');
  start.hidden=room?.host_id!==identity?.id||room?.state!=='waiting';
  start.disabled=busy||launching||!latestGrid?.canStart||latestGrid.humanCount!==2;
  retry.disabled=busy||launching;
 };
 const update=(snapshot,grid=liveV2Grid(snapshot))=>{
  if(closed||launching||!isJinamarOnlineRoom(snapshot)||snapshot.id!==room?.id)return;
  room=snapshot;latestGrid=grid;
  inviteCode.textContent=room.code||'';
  const signature=JSON.stringify(grid.seats.map(s=>[s.kind,s.ready,s.online,room.members.find(m=>m.player_id===s.playerId)?.nick]));
  if(seats.dataset.signature!==signature){
   seats.dataset.signature=signature;seats.replaceChildren();
   for(const s of grid.seats){
    const row=element('article','','cr4-seat cr4-seat--'+s.kind),m=room.members.find(member=>member.player_id===s.playerId);
    row.append(element('small',t('PILOTO ','DRIVER ')+(s.index+1)),
     element('strong',m?.nick||(m?t('Piloto','Driver'):t('Plaza libre','Empty seat'))),
     element('span',s.online?(s.ready?t('Listo','Ready'):t('Conectado','Connected')):m?t('Sin conexión','Offline'):t('Comparte el código','Share the code')));
    seats.append(row);
   }
  }
  paintActions();
  if(['countdown','racing'].includes(room.state)){
   if(retry.hidden)void launch(room);
   return;
  }
  retry.hidden=true;
  if(room.state==='finished')say(t('Ese duelo ya terminó. Usa una sala nueva para volver a correr.',
   'That duel has ended. Use a new room to race again.'));
  else say(latestGrid.canStart?t('Los dos pilotos están listos.','Both drivers are ready.'):
   t('Comparte el código y confirma que los dos están listos.','Share the code and make sure both drivers are ready.'));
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
  launching=true;retry.hidden=true;paintActions();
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
  update(room);
  if(closed||launching)return;
  monitor?.stop();
  monitor=new CrafRaceLiveV2LobbyMonitor(room.id,{onSnapshot:update,
   onError:()=>say(t('Sala no disponible o conexión interrumpida. Puedes volver y reintentar.',
    'Room unavailable or connection interrupted. Go back and try again.'))});
  monitor.start();
 };
 const run=async task=>{
  if(closed||busy)return;
  busy=true;paintActions();
  try{identity=await liveIdentity();if(!closed)await task();}
  catch(e){say(e?.message||t('No se pudo conectar.','Could not connect.'));}
  finally{busy=false;if(!closed)paintActions();}
 };
 create.onclick=()=>void run(async()=>enter(await createLiveV2Lobby(JINAMAR_ONLINE_FORMAT,JINAMAR_ONLINE_FORMAT)));
 join.onclick=()=>void run(async()=>{
  const snapshot=await joinLiveV2Lobby(code.value);
  if(!isJinamarOnlineRoom(snapshot)&&snapshot?.state==='waiting'&&snapshot.host_id!==identity.id)
   await leaveLiveV2Lobby(snapshot.id).catch(()=>{});
  return enter(snapshot);
 });
 code.onkeydown=e=>{if(e.key==='Enter')join.click();};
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
 if(initialRoom)void run(async()=>enter(initialRoom));
 else create.focus({preventScroll:true});
 return dispose;
}
