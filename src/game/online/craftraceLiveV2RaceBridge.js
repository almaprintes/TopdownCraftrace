import {createSpeedRingDraft,isCircuitDraftVenue} from '../ai/speedRingDraft.js';
import {mountPitRadio,pitRadioConfig} from '../ui/pitRadioUi.js';
import {friendlyCourseFromRoom} from './friendlyRoomCourse.js';
import {makePrediSyncOnline,prediSyncDevEnabled} from './prediSyncOnline.mjs';
import {FIELD_VISUAL,fieldMode,attachFieldRecorder} from './live4FieldCapture.mjs';
import {dressResultPanel,resultHero,resultPortrait} from '../ui/raceResultsPresentation.js';
import {AI_ELO_PILOTS} from '../ai/craftraceAiEloLeague.js';
// CraftRace LIVE 4 EXPERIMENTAL: 1 local car, 0–3 remotely rendered
// human cars, and up to 3 locally simulated AI cars on HOST ONLY.
// Nothing in here touches online LIVE 2, official records or rewards.
// Server v2 handles room admission and provisional finish results.
import {makeJinamarOnlineLocalClock,isJinamarOnlineRoom} from './jinamarOnlineRace.mjs';
import {routeGrade} from '../jinamar/nativeVenue.mjs';
import {openOnlineProgram} from '../navigation/gameNavigation.js';
import {consumeLive4RaceSession} from './craftraceLiveV2RaceSession.js';
import {CrafRaceLive4RemoteModel} from './craftraceLiveV2RaceModel.js';
import {CrafRaceLive4PositionLink} from './craftraceLiveV2PositionLink.js';
import {CrafRaceLive4BotDirector} from './craftraceLiveV2BotDirector.js';
import {hasLive4GuidedGForRoom,setLive4GuidedGForRoom,isLive4GuidedGSupported} from './craftraceLive4GuidedGExperiment.js';
import {advanceHostedLive4Bots} from './craftraceLive4HostContinuity.js';
import {syncLive4CarVisual} from './craftraceLiveV2CarVisual.js';
import {live4SeatName} from './craftraceLiveV2PilotNames.js';
import {buildLive4CalibrationReport,readLive4CalibrationHistory,
 saveLive4CalibrationReport,startNewLive4CalibrationBatch,
 formatLive4CalibrationHistory,copyLive4CalibrationText}
 from './craftraceLive4CalibrationReport.js';
import {CrafRaceLiveV2LobbyMonitor,finishLiveV2Lobby,acknowledgeLiveV2GridLoaded,
 requestLiveV2Rematch,acceptLiveV2Rematch} from './craftraceLiveV2LobbyClient.js';

const TINTS=[0xffc35b,0x73d7ff,0xee81ce,0x9affbb];
const fmt=ms=>{
 if(!Number.isFinite(ms))return '—';
 const v=Math.max(0,Math.round(ms));
 return Math.floor(v/60000)+':'+String(Math.floor(v%60000/1000)).padStart(2,'0')+
  '.'+String(v%1000).padStart(3,'0');
};
export function attachCrafRaceLive4Pilot(scene,roomId){
 const session=consumeLive4RaceSession(roomId);
 if(!session||!scene?.carBody||!scene?.carRig?.list?.length){
   console.error('[LIVE 4] Missing authenticated room handoff or player body');
   return null;
 }
 const {room,identity}=session,roster=room.locked_roster;
 const localId=identity.id,hostId=room.host_id,isHost=localId===hostId;
 const guidedGTrial=isHost&&room.track_id===scene.trackKey&&
   isLive4GuidedGSupported({trackId:room.track_id,dev:true,aiDifficulty:room.ai_difficulty})&&
   room.fill_ai===true&&roster.some(x=>x.kind==='ai'&&x.difficulty===3)&&
   hasLive4GuidedGForRoom(roomId);
 const model=new CrafRaceLive4RemoteModel({roomId,hostId,localId,roster});
 const localSeat=model.localSeat;
 const jinamar=scene._jinamarOnline;
 const friendlyRoom=!!friendlyCourseFromRoom(room);
 const venue=scene._jinamarDuel;
 if(jinamar&&(!isJinamarOnlineRoom(room)||jinamar.localIndex!==localSeat||!venue))return null;
 const jinamarClock=jinamar?makeJinamarOnlineLocalClock(venue,jinamar):null;
 const remoteGrade=jinamar?{seat:jinamar.remoteSeat}:null;
 if(jinamar)scene._jinamarOnlinePass=0;
 const sprite=scene.carRig.list.find(item=>item?.texture?.key);
 if(!sprite)throw Error('LIVE 4 car sprite unavailable');
 const prediSync=friendlyRoom&&!jinamar&&prediSyncDevEnabled()?makePrediSyncOnline(scene,roster,localSeat):null;
 let radioView=null,radioReturn=null;
 if(friendlyRoom){
   const cfg=pitRadioConfig(room,identity,{locked:true});
   const shared=session.roomRadio?.take?.();
   try{
     if(cfg)radioView=mountPitRadio(document.body,{scope:'race',config:cfg,shared,
       onSpeech:speaking=>{scene._pitRadioDuck=speaking ? .58 : 1;}});
     if(!radioView)shared?.close();
   }catch{shared?.close();}
 }
 let field=null;
 const fieldTestMode=!friendlyRoom?fieldMode():null;
 if(fieldTestMode)try{field=attachFieldRecorder(scene,room,localSeat,fieldTestMode);}catch{}
 const fieldVisual=!!field&&fieldTestMode===FIELD_VISUAL;
 let stopped=false,linkReady=false,startAt=Number(room.start_at_ms)||0;
 let rematchRoomId=room.rematch_room_id||null;
 let currentRoomSnapshot=room;
 let gridAckPending=false,gridAckDone=false,lastGridAckAt=-5000;
 const ackGrid=now=>{
   if(stopped||!linkReady||aiError||gridAckPending||gridAckDone||now-lastGridAckAt<4000)return;
   gridAckPending=true;lastGridAckAt=now;
   void acknowledgeLiveV2GridLoaded(roomId).then(snapshot=>{
     if(stopped)return;
     gridAckDone=true;
     if(Number.isFinite(snapshot?.start_at_ms))startAt=snapshot.start_at_ms;
     if(Number.isFinite(snapshot?.clientClockOffsetMs)){clockOffset=snapshot.clientClockOffsetMs;hasPositionClock=true;}
   }).catch(err=>{if(!stopped)console.warn('[LIVE 4] Grid acknowledgement:',err.message);})
   .finally(()=>{gridAckPending=false;});
 };
 let clockOffset=Number(room.clientClockOffsetMs)||0;
 let hasPositionClock=Number.isFinite(room.clientClockOffsetMs);
 let localStartPerf=null,lastLocalSend=0,localPending=false;
 // Read-only GO-to-first-motion timer: proves whether a deliberately delayed
 // start is actually included in the player's first timed lap. Never alters
 // the car, the start lights, standings, or the finish gate.
 let playerFirstMotionMs=null;
 const FIRST_MOTION_PX_S=8;
 let completed=0,lapTimes=[],localFinish=null,localFinishPosted=false;
 let lastPostAttempt=0,localPosCount=0,slowFrames=0,frameCount=0;
 let elapsedWindow=0,lastUpdate=0,lastReport=0,frameTimes=[];
 const botPostAttempts=new Map(),postedBots=new Set();
 const states=new Map(),paint=new Map();
 // Compact, inspectable DEV performance HUD. The lap timer is top-center;
 // action controls are bottom-mounted. Keep FPS midway down the left edge,
 // never over the timer, and expand detailed diagnostics only on demand.
 const perfHud=document.createElement('button');
 perfHud.type='button';
 perfHud.dataset.cr4PerfHud='true';
 perfHud.setAttribute('aria-label','Rendimiento LIVE 4: mostrar detalles de FPS');
 perfHud.setAttribute('aria-expanded','false');
 perfHud.style.cssText=[
   'position:fixed','left:max(4px,env(safe-area-inset-left))',
   'top:48%','transform:translateY(-50%)','z-index:2147483500',
   'box-sizing:border-box','padding:4px 6px',
   'max-width:min(78vw,340px)','min-height:28px',
   'background:rgba(3,17,28,.80)','color:#aaf7df',
   'border:1px solid rgba(113,210,218,.45)',
   'border-radius:6px','text-align:left','cursor:pointer',
   'font:600 10px ui-monospace,monospace','white-space:normal',
   'pointer-events:auto','touch-action:manipulation'
 ].join(';');
 let perfExpanded=false;
 let perfCompact='FPS · —',perfDetails='LIVE 4 · conectando…';
 const renderPerfHud=()=>{
   const preview=prediSync?.active?' · PREDISYNC v0.23':
     fieldVisual?(field.visualStatus==='beta'?' · PREDISYNC '+field.workerVersion:' · CRAFTRACE'):'';
   perfHud.textContent=(perfExpanded?perfDetails:perfCompact)+preview;
   perfHud.setAttribute('aria-expanded',String(perfExpanded));
   perfHud.setAttribute('aria-label',perfExpanded
     ?'Rendimiento LIVE 4: ocultar detalles de FPS'
     :'Rendimiento LIVE 4: mostrar detalles de FPS');
   perfHud.title=perfDetails;
 };
 perfHud.addEventListener('click',()=>{
   perfExpanded=!perfExpanded;renderPerfHud();
 });
 renderPerfHud();
 if(!jinamar)document.body.append(perfHud);
 const results=document.createElement('section');
 results.className='cr4-result-shell';results.style.display='none';
 results.setAttribute('role','dialog');results.setAttribute('aria-label',jinamar?'Resultados online de Jinámar':'Resultados provisionales LIVE 4');
 document.body.append(results);
 const raceEntries=model.roster;
 // The room snapshot is authenticated and authorized by server membership.
 // Preserve known names during temporary Realtime/snapshot outages.
 const membersById=new Map();
 const updateNames=s=>{
   for(const member of s?.members||[]){
     if(typeof member?.player_id==='string'&&typeof member?.nick==='string'){
       membersById.set(member.player_id,member.nick);
     }
   }
 };
 updateNames(room);
 const displayName=entry=>live4SeatName(entry,
   [...membersById].map(([player_id,nick])=>({player_id,nick})),
   room.ai_identity_seed||room.id,guidedGTrial?session.aiPilotIds:null);
 const createVisual=item=>{
   if(item.seat===localSeat||isHost&&item.kind==='ai')return;
   const visual=scene.add.sprite(0,0,'__DEFAULT').setVisible(false);
   syncLive4CarVisual(scene,visual,TINTS[item.seat]);
   const rig=scene.add.container(scene.carBody.x,scene.carBody.y,[visual])
     .setDepth(29).setVisible(false);
   const label=scene.add.text(0,-40,displayName(item),{
       fontFamily:'system-ui',fontSize:'12px',fontStyle:'bold',
       color:'#ffffff',backgroundColor:'#112638',padding:{x:4,y:2}
     }).setOrigin(.5).setDepth(31).setVisible(false);
   paint.set(item.seat,{rig,label,visual,tint:TINTS[item.seat],lastDrawn:0});
 };
 raceEntries.forEach(createVisual);
 let director=null,aiError=null;
 if(isHost&&!jinamar&&(!friendlyRoom||raceEntries.some(x=>x.kind==='ai'))){
   try{
     director=new CrafRaceLive4BotDirector(scene,{
       roster:raceEntries,hostId,localId,
       startingGrid:scene._crafRaceLiveV2Grid,laps:room.laps,
       live4GuidedGTrial:guidedGTrial,
       aiIdentitySeed:room.ai_identity_seed||room.id,
       aiPilotIds:guidedGTrial?session.aiPilotIds:null
     });
   }catch(err){
     aiError=err;console.error('[LIVE 4] Could not initialize physical AI:',err);
   }
 }
 const drafting=friendlyRoom&&!jinamar&&isCircuitDraftVenue(scene.track?.meta)?createSpeedRingDraft(scene,director?.bots||[]):null;
 // Keep local simulation authoritative even if Supabase Realtime disconnects.
 let link=null,reconnecting=false,offlineSince=performance.now(),
   lastReconnectAttempt=-10000;
 const startLink=async()=>{
   if(stopped||link)return;
   const instance=new CrafRaceLive4PositionLink({
     roomId,hostId,localId,roster,
     prediSync:!!prediSync,codecReady:(now,clock)=>model.codecReady(now,clock),
     observeSend:field?(packet,at)=>field.sent(packet,at):null,
     onPosition:packet=>{
       const at=performance.now(),accepted=model.accept(packet,at);
       if(accepted&&prediSync)prediSync.received(packet,at,hasPositionClock?Date.now()+clockOffset:null);
       if(accepted&&field)try{field.received(packet,at);}catch{}
     },
     onStatus:(ready,status)=>{
       if(stopped||link!==instance)return;
       linkReady=ready;
       if(field)try{field.link(performance.now(),status);}catch{}
       if(ready)offlineSince=null;
       else{
         if(offlineSince===null)offlineSince=performance.now();
         console.warn('[LIVE 4] Realtime status',status);
       }
     }
   });
   link=instance;
   try{await instance.connect();}
   catch(err){
     if(link!==instance||stopped)return;
     linkReady=false;
     if(offlineSince===null)offlineSince=performance.now();
     console.error('[LIVE 4] Realtime connection error',err);
   }
 };
 const reconnectLink=now=>{
   if(stopped||linkReady||reconnecting||offlineSince===null||
     now-offlineSince<6500||now-lastReconnectAttempt<9000)return;
   lastReconnectAttempt=now;reconnecting=true;
   const old=link;link=null;
   // New transport epoch, same authenticated room/seat, same local bot state.
   void Promise.resolve(old?.close()).catch(()=>{}).finally(()=>{
     reconnecting=false;
     if(!stopped)void startLink();
   });
 };
 void startLink();
 let roomError=null,rivalOffline=false;
 const monitor=new CrafRaceLiveV2LobbyMonitor(roomId,{
   snapshotMs:1250,heartbeatMs:5000,
   onSnapshot:s=>{
     if(stopped||s.id!==roomId)return;
     currentRoomSnapshot=s;
     if(field)try{field.anchor(s.clientFieldClock);}catch{}
     if(Number.isFinite(s.clientClockOffsetMs)){
       clockOffset=hasPositionClock?clockOffset*.75+s.clientClockOffsetMs*.25:s.clientClockOffsetMs;
       hasPositionClock=true;
     }
     if(Number.isFinite(s.start_at_ms)&&s.start_at_ms>0)startAt=s.start_at_ms;
     updateNames(s);
     roomError=null;
     if(jinamar)rivalOffline=s.members?.find(m=>m.player_id===jinamar.remoteId)?.online===false;
     if(typeof s.rematch_room_id==='string')rematchRoomId=s.rematch_room_id;
     for(const item of raceEntries){
       const visual=paint.get(item.seat);
       const nick=displayName(item);
       if(visual?.label?.text!==nick)visual?.label?.setText(nick);
     }
     states.clear();
     for(const result of s.results||[])states.set(result.seat,result);
     // Server snapshots can lag local completed AI results after an outage.
     // Preserve valid local finishes until the remote snapshot catches up.
     for(const bot of director?.results()||[])if(!states.has(bot.seat))
       states.set(bot.seat,{seat:bot.seat,elapsedMs:bot.elapsedMs,
         lapTimes:bot.lapTimes,kind:'ai'});
     if(localFinish)showResults();
   },
   onError:err=>{
     if(stopped)return;
     if(jinamar){
       roomError=err.message;
       if(localFinish)showResults();
     }
     console.warn('[LIVE 4] Snapshot:',err.message);
   }
 });
 monitor.start();
 const sendPose=(seat,pose)=>{
   if(!linkReady||!link||stopped||botPostAttempts.get('pending'+seat))return;
   botPostAttempts.set('pending'+seat,true);
   void link.send(seat,pose).then(ok=>{
     if(ok&&seat===localSeat)localPosCount++;
   }).catch(()=>{}).finally(()=>botPostAttempts.delete('pending'+seat));
 };
 const saveResult=(seat,data,attemptAt)=>{
   if(stopped||botPostAttempts.get('write'+seat)||
     attemptAt-Number(botPostAttempts.get('last'+seat)||0)<3000)return;
   botPostAttempts.set('last'+seat,attemptAt);
   botPostAttempts.set('write'+seat,true);
   void finishLiveV2Lobby(roomId,seat,data.lapTimes,data.elapsedMs)
     .then(saved=>{
       if(jinamar&&(!saved?.saved||saved.seat!==seat||!Number.isSafeInteger(saved.elapsedMs)))
         throw Error('Resultado aún no confirmado.');
       if(seat===localSeat)localFinishPosted=true;
       else postedBots.add(seat);
       const final=jinamar?saved:data;
       states.set(seat,{seat,elapsedMs:final.elapsedMs,lapTimes:final.lapTimes,
         kind:seat===localSeat?'human':'ai'});
       if(localFinish)showResults();
     })
     .catch(err=>console.warn('[LIVE 4] Finish persistence:',err.message))
     .finally(()=>botPostAttempts.delete('write'+seat));
 };
 let lastResultsSnapshot=null;
 let calibrationSaved=false,calibrationPersisted=false,calibrationMemory=[];
 const openRematchLobby=next=>{
   if(!next?.id||!Array.isArray(next?.members))throw Error('Revancha sin sala autorizada');
   // Never reuse an existing room or its saved result rows.
   if(friendlyCourseFromRoom(next))return openOnlineProgram(scene,next);
   // StatsScene is a lazily registered Phaser key; lowercase 'stats' is
   // NOT an alias. Starting an unknown key closed the race into a black screen.
   scene.scene.start('StatsScene',{
     onlineFromLobby:true,
     raceControlTrackId:next.track_id,liveTrackId:next.track_id,
     liveCarId:scene.carId||next.car_id,live4RematchRoom:next,
     live4RematchExpectedHumans:room.members?.length||1
   });
 };
 const showResults=()=>{
   if(!localFinish||stopped)return;
   // Network acknowledgements may call this repeatedly while the player
   // reads the results. Replacing DOM resets <details> and scroll on iOS.
   const snapshot=JSON.stringify({
     localFinish,localFinishPosted,linkReady,rematchRoomId,roomError,rivalOffline,
     confirmedSeats:currentRoomSnapshot.results?.map(row=>row.seat),
     entries:raceEntries.map(entry=>({
       seat:entry.seat,name:displayName(entry),
       elapsedMs:states.get(entry.seat)?.elapsedMs??null,
       lapTimes:states.get(entry.seat)?.lapTimes||
         states.get(entry.seat)?.lap_times||null
     })),
     postedBots:[...postedBots].sort((a,b)=>a-b),
     dice:guidedGTrial?director?.results().map(bot=>({
       seat:bot.seat,lapTimes:bot.lapTimes,
       bezierDieHistory:bot.bezierDieHistory
     })):null
   });
   if(snapshot===lastResultsSnapshot&&results.querySelector('.cr4-result-panel'))return;
   lastResultsSnapshot=snapshot;
   const previousPanel=results.querySelector('.cr4-result-panel');
   const savedScrollTop=previousPanel?.scrollTop||0;
   const diceWasOpen=previousPanel?.querySelector('details')?.open===true;
   results.style.display='flex';
   results.replaceChildren();
   const panel=document.createElement('div');panel.className='cr4-result-panel';dressResultPanel(panel);
   const headline=document.createElement('h2');headline.textContent=jinamar?'JINÁMAR · RESULTADOS':'LIVE 4 · RESULTADOS AMISTOSOS';
   panel.append(headline);
   const intro=document.createElement('p');
   intro.textContent=(jinamar?'DOS PASADAS · DUELO AMISTOSO':String(room.laps)+' VUELTAS · SIN RÉCORDS NI CRÉDITOS')+
     (guidedGTrial?' · IA G BÉZIER + DADOS':'');
   panel.append(intro);
   const list=document.createElement('ol');list.className='cr4-result-list';
   const ordered=raceEntries.map(entry=>({
     seat:entry.seat,
     name:displayName(entry),human:entry.kind==='human'&&entry.seat===localSeat,
     aiId:entry.kind==='ai'?AI_ELO_PILOTS.find(p=>p.name===displayName(entry))?.id:null,
     time:states.get(entry.seat)?.elapsedMs??
       (entry.seat===localSeat?localFinish.elapsedMs:null)
   }));
   ordered.sort((a,b)=>(a.time??Infinity)-(b.time??Infinity)||a.seat-b.seat);
   if(ordered.every(x=>x.time!==null))panel.append(resultHero(ordered.map(x=>({...x,time:fmt(x.time)}))));
   for(const entry of ordered){
     const li=document.createElement('li');
     const name=document.createElement('strong');name.textContent=entry.name;
     const time=document.createElement('span');time.textContent=fmt(entry.time);
     const driver=document.createElement('div');driver.className='tdr-result-name-with-avatar';driver.append(resultPortrait(entry),name);
     li.append(driver,time);list.append(li);
   }
   panel.append(list);
   const lapTable=document.createElement('table');lapTable.className='cr4-laps';
   const header=document.createElement('tr');
   for(const title of ['PILOTO',...Array.from({length:room.laps},(_,i)=>'V'+(i+1))]){
     const th=document.createElement('th');th.textContent=title;header.append(th);
   }
   lapTable.append(header);
   for(const entry of raceEntries){
     const data=states.get(entry.seat);
     const times=(entry.seat===localSeat?localFinish?.lapTimes:null)||
       data?.lapTimes||data?.lap_times||[];
     const tr=document.createElement('tr'),name=document.createElement('th');
     name.textContent=displayName(entry);tr.append(name);
     for(let n=0;n<room.laps;n++){
       const td=document.createElement('td');td.textContent=fmt(times[n]);tr.append(td);
     }
     lapTable.append(tr);
   }
   if(!jinamar)panel.append(lapTable);
   if(guidedGTrial&&director?.results().length){
     const dice=document.createElement('details');
     // Keep the user's toggle open through real server-state updates.
     dice.open=diceWasOpen;
     const summary=document.createElement('summary');
     summary.textContent='TIRADAS AUTOMÁTICAS DE DADO (POR VUELTA)';
     dice.append(summary);
     for(const b of director.results()){
       const p=document.createElement('p');p.className='cr4-result-note';
       p.textContent=(b.aiPilotName||'IA '+(b.seat+1))+' · '+
         (b.bezierDieHistory||[]).map(x=>'V'+x.lap+': '+x.face+'/6 · '+
           Number(x.plannedVariationPx||0).toFixed(1)+' px previstos').join(' | ');
       dice.append(p);
       const observed=b.bezierLapTelemetry||[];
       if(observed.length){
         const detail=document.createElement('p');
         detail.className='cr4-result-note';
         detail.textContent='TELEMETRÍA FÍSICA · '+
           observed.map(t=>'V'+t.lap+': error medio a trazada objetivo '+
             Number(t.meanLineErrorPx).toFixed(1)+' px · '+
             'velocidad '+Number(t.meanSpeedPxS).toFixed(0)+' px/s · '+
             'freno '+Math.round(Number(t.meanBrake)*100)+'%').join(' | ');
         dice.append(detail);
       }
     }
     const explanation=document.createElement('small');
     explanation.textContent='La variación prevista afecta al plan Bézier. El error real es la distancia media del coche físico a su línea objetivo: no equivale al desplazamiento causado exclusivamente por el dado.';
     dice.append(explanation);panel.append(dice);
   }
   const status=document.createElement('p');status.className='cr4-result-note';
   const allFinished=ordered.every(x=>x.time!==null);
   // Keep the live race visible while AI finish after the player.
   results.classList.toggle('cr4-results-waiting',!allFinished);
   const unposted=Boolean(localFinish&&!localFinishPosted)||
     Boolean(director?.results().some(bot=>!postedBots.has(bot.seat)));
   status.textContent=allFinished
     ?(!linkReady||unposted
       ?'Todos han terminado localmente. Resultados pendientes de sincronizar.'
       :'Todos han terminado. Clasificación provisional.')
     :(!linkReady
       ?'Red interrumpida · Las IA locales siguen compitiendo. Esperando resultados.'
       :'Esperando los resultados del resto de pilotos…');
   if(jinamar){
     status.textContent=localFinish.invalid?'Faltó un control: tu manga no tiene tiempo válido.':
       allFinished&&localFinishPosted?'Resultado compartido · Sin Elo ni premios.':
       roomError?'No se pudo confirmar la sala. Vuelve a Rally si la conexión no se recupera.':
       !localFinishPosted?'Guardando tu tiempo…':
       rivalOffline?'Rival desconectado. Su tiempo aún no está confirmado.':
       'Tu tiempo está guardado. Esperando al otro piloto…';
   }
   panel.append(status);
   if(allFinished&&director){
     // Host-only, observational telemetry; guests still see identical
     // classification data. No finish times are recalculated.
     const diag=director.stats();
     const occupied=diag.cornerDiagnostics||[];
     const average=occupied.length
       ?Math.round(occupied.reduce((n,b)=>n+b.lateralMeanPct,0)/occupied.length):null;
     const detail=document.createElement('p');
     detail.className='cr4-result-note';
     const target=occupied.length
       ?Math.round(occupied.reduce((n,b)=>n+b.targetMeanPct,0)/occupied.length):null;
     const follow=occupied.length
       ?Math.round(occupied.reduce((n,b)=>n+b.followMeanErrorPct,0)/occupied.length):null;
     detail.textContent='IA · OBJETIVO LATERAL '+(target===null?'—':target+'%')+
       ' · REAL '+(average===null?'—':average+'%')+
       ' · ERROR SEGUIMIENTO '+(follow===null?'—':follow+'%')+
       ' · HITCH '+diag.timing.hitches+
       ' · TIEMPO NO INTEGRADO '+diag.timing.droppedSeconds.toFixed(2)+' s';
     panel.append(detail);
   }
   // The exporter reads the same finish rows, dice and physics as the
   // visible results. No manual transcription, private room IDs or uploads.
   // Only save an entire authenticated, locally computed G test race.
   if(allFinished&&guidedGTrial&&isHost&&director){
     const botRows=director.results();
     const expectedBots=raceEntries.filter(entry=>entry.kind==='ai').length;
     if(botRows.length===expectedBots){
       if(!calibrationSaved){
         const report=buildLive4CalibrationReport({
           trackId:room.track_id,carId:scene.carId||room.car_id,
           laps:room.laps,
           playerStartDelayMs:playerFirstMotionMs,
           firstMotionThresholdPxS:FIRST_MOTION_PX_S,
           direction:room.direction,
           physicsVersion:room.physics_version,aiDifficulty:room.ai_difficulty,
           generatedAt:new Date().toISOString(),
           entries:raceEntries.map(entry=>{
             const current=states.get(entry.seat),local=entry.seat===localSeat?localFinish:null;
             return{seat:entry.seat,kind:entry.kind,name:displayName(entry),
               elapsedMs:current?.elapsedMs??local?.elapsedMs??null,
               lapTimes:current?.lapTimes||current?.lap_times||local?.lapTimes||[]};
           }),
           bots:botRows,diagnostics:director.stats()
         });
         let store=null;
         try{store=globalThis.localStorage;}catch{}
         const saved=saveLive4CalibrationReport(store,roomId,report);
         calibrationMemory=saved.history;
         calibrationPersisted=saved.persisted;
         calibrationSaved=true;
       }
       // Prefer the persisted notebook; private-browsing browsers still get
       // the in-memory copy of this race as a safe fallback.
       let store=null;
       try{store=globalThis.localStorage;}catch{}
       const persisted=readLive4CalibrationHistory(store);
       let notebook=calibrationMemory.length>=persisted.length?calibrationMemory:persisted;
       let count=notebook.length;
       const copy=document.createElement('button');
       copy.type='button';
       copy.textContent='COPIAR INFORME IA · '+count+' CARRERA'+(count===1?'':'S');
       copy.setAttribute('aria-label','Copiar resultados y dados de las últimas '+count+' carreras');
       const feedback=document.createElement('p');
       feedback.className='cr4-result-note';
       feedback.setAttribute('role','status');
       feedback.textContent=calibrationPersisted
         ?'Hasta 10 carreras guardadas en este dispositivo. Copia el informe y pégalo en ChatGPT; sin capturas.'
         :'Almacenamiento bloqueado: copia este informe ANTES de salir de la carrera.';
       copy.onclick=async()=>{
         const data=formatLive4CalibrationHistory(notebook);
         const success=await copyLive4CalibrationText(data);
         if(success){
           copy.textContent='COPIADO · PEGA EN CHATGPT';
           feedback.textContent='Datos copiados ('+count+' carrera'+(count===1?'':'s')+'). Abre ChatGPT y pega el texto.';
         }else{
           feedback.textContent='Tu navegador impide copiar automáticamente. Selecciona el informe de este campo y cópialo manualmente.';
           const fallback=document.createElement('textarea');
           fallback.value=data;fallback.readOnly=true;
           fallback.setAttribute('aria-label','Informe de calibración para copiar manualmente');
           fallback.style.cssText='display:block;box-sizing:border-box;width:100%;height:90px;color:#e9faff;background:#091f2d';
           panel.append(fallback);fallback.focus();fallback.select();
         }
       };
       const currentReport=notebook.find(row=>row.key===roomId)?.report;
       if(currentReport&&count>1){
         const onlyThis=document.createElement('button');
         onlyThis.type='button';
         onlyThis.textContent='COPIAR SOLO ESTA CARRERA';
         onlyThis.setAttribute('aria-label','Copiar únicamente la última carrera, sin repetir las anteriores');
         onlyThis.onclick=async()=>{
           const data=formatLive4CalibrationHistory([{key:roomId,report:currentReport}]);
           const success=await copyLive4CalibrationText(data);
           if(success){
             onlyThis.textContent='CARRERA ACTUAL COPIADA';
             feedback.textContent='Solo se ha copiado esta carrera. Los informes anteriores siguen guardados por si los necesitas.';
           }else{
             const fallback=document.createElement('textarea');
             fallback.value=data;fallback.readOnly=true;
             fallback.setAttribute('aria-label','Informe de esta carrera para copiar manualmente');
             fallback.style.cssText='display:block;box-sizing:border-box;width:100%;height:90px;color:#e9faff;background:#091f2d';
             panel.append(fallback);fallback.focus();fallback.select();
             feedback.textContent='Selecciona y copia el informe de esta carrera.';
           }
         };
         const reset=document.createElement('button');
         reset.type='button';
         reset.textContent='NUEVA TANDA · BORRAR INFORMES ANTERIORES';
         reset.setAttribute('aria-label','Iniciar una tanda nueva conservando únicamente esta carrera');
         reset.onclick=()=>{
           if(globalThis.confirm?.('¿Iniciar nueva tanda? Se borrarán solo los informes de carreras anteriores. Esta carrera se conserva. Los récords y el progreso no cambian.')===false)return;
           const updated=startNewLive4CalibrationBatch(store,roomId,currentReport);
           notebook=updated.history;
           calibrationMemory=notebook;
           calibrationPersisted=updated.persisted;
           count=1;
           copy.textContent='COPIAR INFORME IA · 1 CARRERA';
           copy.setAttribute('aria-label','Copiar resultados y dados de esta carrera');
           onlyThis.remove();
           reset.remove();
           feedback.textContent=updated.persisted
             ?'Nueva tanda iniciada: se conserva esta carrera y se han borrado solo los informes anteriores.'
             :'Nueva tanda iniciada en memoria. Copia esta carrera antes de salir: no se pudo guardar el cambio en el dispositivo.';
         };
         panel.append(copy,onlyThis,reset,feedback);
       }else{
         panel.append(copy,feedback);
       }
       if(playerFirstMotionMs!==null){
         const startNote=document.createElement('p');
         startNote.className='cr4-result-note';
         startNote.textContent='SALIDA · PRIMER MOVIMIENTO '+(playerFirstMotionMs/1000).toFixed(3)+
           ' s después del GO · umbral '+FIRST_MOTION_PX_S+' px/s · tiempo incluido en V1';
         panel.append(startNote);
       }
     }
   }
   // Authenticated rematch: only the previous host can propose. Former
   // human participants can accept without a second invitation code.
   if(!friendlyRoom&&allFinished&&!localFinish.invalid&&!unposted&&linkReady){
     if(isHost&&!rematchRoomId){
       const repeat=document.createElement('button');
       repeat.type='button';repeat.textContent='REVANCHA · MISMA PARRILLA';
       repeat.onclick=async()=>{
         repeat.disabled=true;repeat.textContent='CREANDO REVANCHA…';
         try{
           const next=await requestLiveV2Rematch(roomId);
           setLive4GuidedGForRoom(next.id,guidedGTrial);
           openRematchLobby(next);
         }catch(e){
           status.textContent='Revancha: '+(e?.message||'No disponible');
           repeat.disabled=false;repeat.textContent='REINTENTAR REVANCHA';
         }
       };
       panel.append(repeat);
     }else if(!isHost&&rematchRoomId){
       const accept=document.createElement('button');
       accept.type='button';accept.textContent='ACEPTAR REVANCHA';
       accept.onclick=async()=>{
         accept.disabled=true;accept.textContent='UNIÉNDOTE A LA REVANCHA…';
         try{openRematchLobby(await acceptLiveV2Rematch(roomId));}
         catch(e){
           status.textContent='Revancha: '+(e?.message||'No disponible');
           accept.disabled=false;accept.textContent='REINTENTAR REVANCHA';
         }
       };
       panel.append(accept);
     }else if(!isHost){
       const hint=document.createElement('p');hint.className='cr4-result-note';
       hint.textContent='Esperando a que el organizador proponga una revancha…';
       panel.append(hint);
     }
   }
   const back=document.createElement('button');back.type='button';
   if(friendlyRoom){
     // A visible lap time isn't necessarily committed yet. Leave the race
     // transport running until every locked seat has a saved result.
     const saved=new Set(currentRoomSnapshot.results?.map(row=>row.seat));
     const canReturn=roster.every(entry=>saved.has(entry.seat));
     back.textContent=canReturn?'VOLVER A LA SALA':'ESPERANDO RESULTADOS PARA VOLVER';
     back.disabled=!canReturn;
     back.onclick=()=>{
       if(!canReturn)return;
       back.disabled=true;
       radioReturn=radioView?.handoff()??null;
       openOnlineProgram(scene,{...currentRoomSnapshot,
         localRoomContinuation:{chat:session.roomChat||[],radio:radioReturn}});
     };
     if(!canReturn){
       const exit=document.createElement('button');exit.type='button';
       exit.textContent='SALIR DE LA SALA';
       exit.onclick=()=>openOnlineProgram(scene);
       panel.append(exit);
     }
   }else{
     back.textContent='VOLVER AL MENÚ';
     back.onclick=()=>scene.scene.start('menu');
   }
   if(field){
     const download=document.createElement('button');download.type='button';
     if(fieldVisual){
       const measurement=document.createElement('p');
       measurement.textContent=field.visualBeta
         ?'PrediSync '+field.workerVersion+' · Fotogramas con corrección visual: '+field.visualFrames+
           (field.workerVersion==='v0.23'?' · Con memoria de carrera: '+field.memoryVisualFrames:'')
         :'PrediSync no se activó · Interpolación de CraftRace';
       panel.append(measurement);
     }
     download.textContent='EXPORTAR TELEMETRÍA · FIELD 001';
     download.onclick=()=>field.download();panel.append(download);
   }
   panel.append(back);results.append(panel);
   panel.scrollTop=Math.min(savedScrollTop,
     Math.max(0,panel.scrollHeight-panel.clientHeight));
 };
 const finishCheck=now=>{
   if(!scene._raceStarted||localFinish)return;
   if(jinamarClock){
     const body=scene.carBody;
     const at=Math.max(0,now-localStartPerf);
     jinamarClock.step(body,at,Math.max(80,Number(scene.maxFwd||scene.carParams?.maxFwd||420)));
     const state=jinamarClock.position();
     scene._jinamarOnlinePass=state.pass;
     scene.carRig?.setDepth(state.grade>=2?38:30);
     const finish=jinamarClock.result();
     if(!finish&&!state.invalid)return;
     localFinish=finish?{seat:localSeat,...finish}:{seat:localSeat,invalid:true,elapsedMs:null};
     if(state.invalid)scene._jinamarHudError=true;
     scene._raceStarted=false;
     scene._duelFinished=true;
     body.setVelocity?.(0,0);
     if(body.body)body.body.moves=false;
     showResults();
     return;
   }
   const done=Math.max(0,Math.floor(Number(scene.lapCount)||0));
   if(done>completed&&done===completed+1&&localStartPerf!==null){
     const total=Math.round(now-localStartPerf);
     const lastTotal=lapTimes.reduce((a,b)=>a+b,0);
     const lap=total-lastTotal;
     if(lap>=500&&total<=7200000)lapTimes.push(lap);
     completed=done;
   }
   if(done>=room.laps&&lapTimes.length===room.laps){
     const elapsedMs=lapTimes.reduce((a,b)=>a+b,0);
     localFinish={seat:localSeat,lapTimes:[...lapTimes],elapsedMs};
     scene._raceStarted=false;
     scene.carBody?.body?.setVelocity?.(0,0);
     scene.carBody?.body?.setAngularVelocity?.(0);
     showResults();
   }
 };
 const update=(now,deltaMs=16.667)=>{
   if(stopped)return;
   if(scene._startState==='COUNTDOWN')scene._crafRaceLiveReadyRequested=true;
   // Server had already verified readiness before locking the roster.
   // The client still blocks GO until an authenticated private channel joins.
   if(scene._startState==='COUNTDOWN'){
     ackGrid(now);
     scene._crafRaceLiveStartAt=startAt||null;
     if(!linkReady||aiError||!startAt){
       if(scene._startStatus)scene._startStatus.setText(aiError?
         'ERROR IA FÍSICA · SALIDA BLOQUEADA':!linkReady?
         (jinamar?'CONECTANDO CON TU RIVAL':'CONECTANDO PILOTOS · LIVE 4'):
         (jinamar?'ESPERANDO A LOS DOS PILOTOS':'ESPERANDO CARGA DE LOS PILOTOS · LIVE 4'));
     }
   }
   reconnectLink(now);
   if(scene._raceStarted&&localStartPerf===null)
     localStartPerf=jinamar&&startAt?now-Math.max(0,Date.now()+clockOffset-startAt):now;
   if(scene._raceStarted&&!localFinish&&localStartPerf!==null&&playerFirstMotionMs===null){
     const v=scene.carBody?.body?.velocity;
     if(Math.hypot(Number(v?.x)||0,Number(v?.y)||0)>=FIRST_MOTION_PX_S)
       playerFirstMotionMs=Math.max(0,Math.round(now-localStartPerf));
   }
   finishCheck(now);
   // Update only remotely controlled rigs; never mutate local car dynamics.
   let fieldPose=null,fieldDrawn=null,fieldAge=null,fieldVisible=false;
   const remotePositions=model.positions(now);
   for(const item of remotePositions){
     if(field)fieldAge=item.ageMs;
     const visual=paint.get(item.seat);
     if(!visual)continue;
     if(item.disconnected||!item.pose){
       visual.rig.setVisible(false);visual.label.setVisible(false);
       continue;
     }
     const baseline=item.pose;
     // This pose may drive only the visual rig and name label. Transport,
     // drafting, race timing and scoring still consume the original model.
     const pose=scene._raceStarted&&!localFinish&&item.kind==='human'&&prediSync
       ?prediSync.render(item,now)
       :fieldVisual&&scene._raceStarted&&!localFinish&&item.kind==='human'
         ?field.renderPose(now,baseline,item.ageMs):baseline;
     const textured=syncLive4CarVisual(scene,visual.visual,visual.tint);
     const dt=visual.lastDrawn?Math.max(0,Math.min(80,now-visual.lastDrawn)):16.667;
     visual.lastDrawn=now;
     const blend=visual.rig.visible?1-Math.exp(-dt/(prediSync&&pose!==baseline&&item.kind==='human'?18:115)):1;
     const x=visual.rig.visible?visual.rig.x+(pose.x-visual.rig.x)*blend:pose.x;
     const y=visual.rig.visible?visual.rig.y+(pose.y-visual.rig.y)*blend:pose.y;
     const target=pose.angle+(scene._carVisualRotOffset||0);
     const offset=Math.atan2(Math.sin(target-visual.rig.rotation),Math.cos(target-visual.rig.rotation));
     visual.rig.setPosition(x,y)
       .setRotation(visual.rig.visible?visual.rig.rotation+offset*blend:target)
       .setVisible(textured);
     if(remoteGrade){
       const grade=routeGrade(venue,remoteGrade,{x,y,rotation:pose.angle});
       visual.rig.setDepth(grade>=2?38:29);
       visual.label.setDepth(grade>=2?40:31);
     }
     visual.label.setPosition(x,y-40).setVisible(textured);
     if(field){fieldPose=baseline;fieldDrawn=[x,y,visual.rig.rotation];fieldVisible=textured;}

   }
   if(field&&scene._raceStarted)try{
     field.frame(now,deltaMs,scene.lapCount||0,linkReady,fieldPose,fieldDrawn,fieldAge,fieldVisible);
   }catch{}
   if(scene.carBody?.active&&linkReady&&(!localFinish)){
     const body=scene.carBody,v=body.body?.velocity;
     const moving=Math.hypot(v?.x||0,v?.y||0)>1;
     const interval=scene._raceStarted&&moving?150:moving?500:1600;
     if(now-lastLocalSend>=interval){
       lastLocalSend=now;
       sendPose(localSeat,{x:body.x,y:body.y,angle:body.rotation,
         speed:Math.hypot(v?.x||0,v?.y||0),
         tick:Math.max(0,Math.floor(scene.simTick||0)),
         lap:jinamar?scene._jinamarOnlinePass:Math.max(0,Math.floor(scene.lapCount||0)),
         ...(prediSync?{psWire:1,...(hasPositionClock?{psSentAt:Math.round(Date.now()+clockOffset)}:{})}:{}),
         ...(drafting?{draftV:1,draftAck:model.draftReady(now,false,states)?1:0}:{})});
     }
   }
   // LIVE 4 host physics must advance even if the private Realtime link
   // goes offline. Network readiness only controls packet transmission.
   if(drafting){
     const active=linkReady&&model.draftReady(now,true,states)&&(scene._raceStarted||Boolean(localFinish));
     const leaders=active?remotePositions.filter(({seat,kind,ageMs,pose})=>
       ageMs<=550&&pose&&!pose.stale&&!states.has(seat)&&(!isHost||kind!=='ai')):[];
     drafting.step(active,Boolean(localFinish),(Number(deltaMs)||16.667)/1000,leaders);
   }
   advanceHostedLive4Bots({
     director,deltaMs,now,drafting,
     started:scene._raceStarted||Boolean(localFinish),
     linkReady,sendPose,
     onBotFinish:bot=>{
       const local=states.get(bot.seat);
       if(local?.elapsedMs!==bot.elapsedMs){
         states.set(bot.seat,{seat:bot.seat,elapsedMs:bot.elapsedMs,
           lapTimes:bot.lapTimes,kind:'ai'});
         if(localFinish)showResults();
       }
       if(!postedBots.has(bot.seat))saveResult(bot.seat,bot,now);
     }
   });
   if(localFinish&&!localFinish.invalid&&!localFinishPosted)saveResult(localSeat,localFinish,now);
   // Aggregate perf only every five seconds. Never render diagnostics each frame.
   if(lastUpdate){
     const ms=Math.max(0,now-lastUpdate);
     // Exclude the pause after tab/app backgrounding from active-play FPS.
     if(ms>0&&ms<=250&&document.visibilityState!=='hidden'){
       frameCount++;elapsedWindow+=ms;
       if(ms>33.4)slowFrames++;
       frameTimes.push(ms);
     }
   }
   lastUpdate=now;
   if(now-lastReport>=5000){
     const stats=model.stats(),ai=director?.stats()||{count:0,botCpuMeanMs:0};
     const sorted=frameTimes.sort((a,b)=>a-b);
     const p95=sorted.length?sorted[Math.min(sorted.length-1,Math.ceil(sorted.length*.95)-1)]:0;
     const fps=Math.round(frameCount*1000/Math.max(1,elapsedWindow));
     const record={fps,p95FrameMs:+p95.toFixed(1),slowFrames,
       remoteCars:stats.remoteCount,received:stats.accepted,rejected:stats.rejected,
       localSent:localPosCount,aiCars:ai.count,
       botCpuMeanMs:+ai.botCpuMeanMs.toFixed(3),realtime:linkReady};
     if(scene._raceStarted||localFinish)console.info('[LIVE 4 PERF]',record);
     if(!stopped){
       perfCompact=frameCount?fps+' FPS':'FPS · —';
       perfDetails='LIVE 4'+(guidedGTrial?' · G':'')+' · '+(frameCount?fps+' FPS':'SIN MUESTRAS')+
         ' · P95 '+(frameCount?p95.toFixed(1):'—')+' ms'+
         ' · IA '+ai.count+' ('+record.botCpuMeanMs.toFixed(2)+' ms)'+
         ' · RIVALES '+stats.remoteCount+
         ' · RED '+(linkReady?'OK':'SIN ENLACE')+
         (prediSync?' · PS '+prediSync.applied+' visual / '+(link?.compressed||0)+' compactos':'')+
         (director?' · IA HITCH '+(ai.timing?.hitches||0)+
           ' · Δ '+(ai.timing?.droppedSeconds||0).toFixed(1)+'s':
           '');
       renderPerfHud();
       perfHud.style.color=frameCount&&fps<45?'#ffd2ad':'#aaf7df';
     }
     frameCount=0;elapsedWindow=0;slowFrames=0;frameTimes=[];lastReport=now;
   }
 };
 const stop=()=>{
   if(stopped)return;
   stopped=true;if(field)try{field.stop();}catch{}
   prediSync?.stop();monitor.stop();void link?.close();
   radioView?.unmount({keep:!!radioReturn});scene._pitRadioDuck=1;
   drafting?.destroy();director?.destroy();
   for(const v of paint.values()){v.rig.destroy();v.label.destroy();}
   paint.clear();results.remove();perfHud.remove();
 };
 scene.events.once('shutdown',stop);
 return{update,stop,drafting,get ownReady(){return linkReady&&!aiError;},
   get otherReady(){return linkReady&&!aiError;},
   get serverOffsetMs(){return clockOffset;}};
}
