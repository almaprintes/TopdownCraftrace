import {field002Enabled} from '../telemetry/field002Capture.mjs';
import '../telemetry/field002.css';
import {FIELD_TRACK,FIELD_VISUAL,fieldMode} from '../online/live4FieldCapture.mjs';
import {openModeSettings} from '../navigation/gameNavigation.js';
import {openRallyCatalogue,returnFromRace,normalizedProgramSetup} from '../navigation/gameNavigation.js';
import {renderWeeklyGp} from '../weeklyGp/weeklyGpUi.js';
import {renderStoryDashboard} from '../story/storyUi.js';
import {hasTrack} from '../tracks/trackRegistry.js';
import {duelTrackGroups,isDuelCourse} from './duelCatalog.js';
import {getTrackPublicName} from '../tracks/trackPublicNames.js';
import {isCircuitAlternate,selectedCircuitRaceId} from '../tracks/trackReverseVariant.js';
import {selectorPhotoPath} from '../tracks/trackSelectorPhotos.js';
import {JINAMAR_NATIVE_TRACK} from '../jinamar/nativeVenue.mjs';
// Bundle the ordinary Online shell with this menu so a resumed installed PWA
// can open it without fetching a possibly superseded entry chunk.
import {openJinamarOnlineLobby} from '../ui/jinamarOnlineLobby.js';
import {canOpenJinamarOnline} from '../online/jinamarOnlineRace.mjs';
import {IS_PROD_BUILD} from '../buildTarget.js';
import {practiceGarageCars} from '../cars/practiceCars.js';
import {readPracticeSelection,rememberPracticeSelection} from './practiceSelection.js';
import {recoverPracticeLoad} from './practiceLoadRecovery.js';
import {getLanguage} from '../i18n/index.js';
import {getPilotProfile} from '../social/pilotProfile.js';
import {DUEL_CAR,clock,formatGap,rankDuel,readDuels,duelTurn,createDuel,cancelDuel,saveDuelFinish,launchSavedDuel} from './duelState.js';
import {mountDuelVenueCard} from './duelGrid.js';
import {attachWorkshopNotice,settleCurrentWorkshop} from '../ui/competitionWorkshopNotice.js';
import {localDuelWorkshopReceipt,localDuelWorkshopReceipts} from './duelState.js';
import {mountPhotoFinish} from './photoFinish.js';
import {AI_ELO_PILOTS} from '../ai/craftraceAiEloLeague.js';
import {LOCAL_AI_PLAYER_START_ELO,readAiRaceHistory,hydrateAiCareer,readAiCircuitRecord} from '../ai/aiPilotCareer.js';
import {currentAiCareerScope} from '../ai/aiPilotCareerScope.js';
import {RALLY_EDITIONS} from '../rally/rallyEditions.mjs';
import {resultPortrait} from '../ui/raceResultsPresentation.js';
import {formatRaceResultTime,formatRaceResultGap} from '../ui/raceResultTime.js';
import {aiRaceEloBadge} from '../ui/aiRaceEloBadge.js';
import './duelUi.css';
import '../ui/racingMenu.css';
import '../ui/app-header.css';

const BASE=import.meta.env?.BASE_URL||'/';
const en=()=>getLanguage()==='en';
const msg=(es,eng)=>en()?eng:es;
const course=id=>getTrackPublicName(id,en()?'en':'es');
const trackArt=id=>id===JINAMAR_NATIVE_TRACK?'assets/tracks/jinamar-historico-v1/painted-v1/overview.webp':selectorPhotoPath(id);
function dressCourse(node,id){
  const photo=trackArt(id);
  if(photo)node.style.setProperty('--duel-course-art',`url("${BASE+photo}")`);
}
const el=(tag,value='',cls='')=>{
  const node=document.createElement(tag);node.textContent=value;node.className=cls;return node;
};
const button=(value,call,cls='')=>{
  const b=el('button',value,cls);b.type='button';b.addEventListener('click',call);return b;
};
const opponentNames=new Map(AI_ELO_PILOTS.map(p=>[p.id,p.name]));
const fullRallies=new Set(RALLY_EDITIONS.map(e=>e.name));
const archiveKind=r=>r.unrated?msg('Práctica IA','AI practice'):r.id.startsWith('rally-')?
  fullRallies.has(r.track)?msg('Rally completo','Full rally'):msg('Tramo puntuable','Rated stage'):
  r.standings.length===2?msg('Duelo IA','AI duel'):msg('Carrera IA','AI race');
const raceStamp=at=>new Intl.DateTimeFormat(en()?'en':'es',{dateStyle:'medium',timeStyle:'short'}).format(at);
const logo=()=>{const n=el('img');n.src=BASE+'assets/logo.webp';n.alt='';return n;};
function showDuelWorkshop(parent,entry,scope){
  const receipt=localDuelWorkshopReceipt(entry,scope);
  if(receipt&&parent)attachWorkshopNotice(parent,{scope,receipts:[receipt],ids:[receipt.id]});
}
const trackRaceData=turn=>({gameMode:'timeattack',trackKey:turn.track,carId:DUEL_CAR,localDuelTurn:turn});
function sheet(host,title,label,back,focusFrom,beforeBack){
  const root=el('section','','tdr-duel-sheet tdr-duel-program tdr-racing-menu');
  root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-label',title);
  const card=el('div','','tdr-duel-page'),header=el('header','','tdr-duel-top');
  const brand=el('div','','tdr-duel-brand');brand.append(logo(),el('span',label));
  const heading=el('h1',title,'tdr-duel-title'),identity=el('div','','tdr-duel-identity');
  identity.append(brand,heading);
  if(back){
    header.classList.add('tdr-duel-top--back');
    header.append(button(msg('Volver','Back'),()=>{if(beforeBack?.())return;root.remove();back();focusFrom?.focus({preventScroll:true});},'tdr-app-back'));
  }
  header.append(identity);
  card.append(header);root.append(card);host.append(root);
  return {root,card,header};
}
function tile(parent,title,kicker,description,kind,action){
  const b=button('',action||(()=>{}),'tdr-duel-tile');b.dataset.kind=kind;
  b.disabled=!action;
  const cover={
    progression:'lobby/lobby_background_topdown_garage.webp',story:'race-control/seasons.webp',circuit:'race-control/live-grid.webp',rally:'race-control/circuits.webp',
    practice:parent.dataset.program==='main'?'race-control/on-track.webp':'race-control/rankings.webp',
    ai:'game-modes/race-ai-race.webp',duel:'game-modes/race-ai-duel.webp','weekly-gp':'game-modes/race-ai-full.webp',
  }[kind];
  if(cover)b.style.setProperty('--tdr-entry-art',`url("${BASE}assets/ui/${cover}")`);
  if(kind==='progression'){
    const car=el('img','','tdr-entry-classic-car');car.src=BASE+'assets/cars/lobby/helix_spark.webp';
    car.alt='';car.draggable=false;b.append(car);
  }
  b.append(el('span',kicker,'tdr-entry-index'),el('strong',title),el('small',description));
  const arrow=el('i','›','tdr-entry-arrow');arrow.setAttribute('aria-hidden','true');b.append(arrow);
  parent.append(b);
  return b;
}

export function mountRaceProgram(scene,lobby,returnFocus,{initial,setup:rawSetup,focusSettings=false,onlineRoom=null,onlineInvite=null}={}){
  if(!lobby?.isConnected||lobby.inert)return;
  lobby.inert=true;lobby.dataset.modeChooserOpen='true';
  const host=el('div');document.body.append(host);
  const dispose=()=>{host.remove();lobby.inert=false;delete lobby.dataset.modeChooserOpen;};
  scene.events.once('shutdown',dispose);
  function close(){
    dispose();scene.events.off('shutdown',dispose);
  }
  function raceTiles(card,sub=false){
    const grid=el('div','',sub?'tdr-duel-tiles tdr-duel-tiles--pair':'tdr-duel-tiles tdr-duel-tiles--modes');
    grid.style.setProperty('--mode-ai-cover',`url("${BASE}assets/ui/game-modes/race-ai-race.webp")`);
    grid.style.setProperty('--mode-online-cover',`url("${BASE}assets/ui/race-control/live-grid.webp")`);
    card.append(grid);
    return grid;
  }
  let discipline='circuit',viewSetup=normalizedProgramSetup(rawSetup),cachedAiSetup={};
  function lobbyModes({autoOnline=false,focusOnline=false}={}){
    host.replaceChildren();
    const {root,card,header}=sheet(host,msg('Elige cómo jugar','Choose how to play'),msg('TOP DOWN RACE','TOP DOWN RACE'));
    root.classList.add('tdr-mode-home');
    const settings=button('',()=>openModeSettings(scene),'tdr-mode-settings');
    settings.dataset.modeSettings='1';
    settings.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M4 5h16M4 12h16M4 19h16"/><circle cx="9" cy="5" r="2" fill="#222b35"/><circle cx="15" cy="12" r="2" fill="#222b35"/><circle cx="8" cy="19" r="2" fill="#222b35"/></svg>';
    settings.append(el('span',msg('Configuración','Settings')));
    header.append(settings);
    if(focusSettings){focusSettings=false;settings.focus({preventScroll:true});}
    const grid=raceTiles(card);grid.dataset.program='main';
    tile(grid,msg('Progresión','Progression'),msg('CRAFTRACE CLÁSICO','CLASSIC CRAFTRACE'),
      msg('Gana materiales, fabrica piezas y desbloquea coches','Earn materials, craft parts and unlock cars'),'progression',()=>{
        close();returnFocus?.focus({preventScroll:true});
      });
    tile(grid,msg('Campaña','Campaign'),'01',
      msg('Debuta y hazte un nombre','Make your debut and build a legacy'),'story',story);
    tile(grid,msg('Circuito','Circuit'),'02',
      msg('De la parrilla a la bandera a cuadros','From the grid to the chequered flag'),'circuit',()=>arena());
    tile(grid,msg('Rally','Rally'),'03',
      msg('Tramos, rallies completos y Jinámar','Stages, full rallies and Jinámar'),'rally',rallyCatalogue);
    tile(grid,msg('Práctica','Practice'),'04',
      msg('Todas las pistas y coches, sin progreso','All tracks and cars, no progression'),'practice',practise);
    if(canOpenJinamarOnline(IS_PROD_BUILD)){
      grid.dataset.hasOnline='true';
      const open=async(initialRoom=null)=>{
        if(online.disabled)return;
        online.disabled=true;status.textContent='';
        try{
          const field=!IS_PROD_BUILD&&fieldMode();
          if(field){
            const {openCrafRaceLiveV2Lobby}=await import('../ui/craftraceLiveV2Lobby.js');
            if(!root.isConnected)return;
            openCrafRaceLiveV2Lobby(scene,{trackId:FIELD_TRACK,fieldTest:field,onExit:()=>lobbyModes({focusOnline:true})});
            root.remove();return;
          }
          if(!root.isConnected)return;
          const opened=openJinamarOnlineLobby(scene,{initialRoom,inviteCode:autoOnline?onlineInvite:null,onBack:()=>lobbyModes({focusOnline:true})});
          if(!opened)throw Error('Online unavailable');
          root.remove();
        }catch(error){
          console.warn('[CraftRace Online] could not mount',error?.name||'Error');
          if(root.isConnected){
            status.textContent=msg('No se pudo abrir Online. Vuelve a pulsar.','Could not open Online. Try again.');
            online.disabled=false;
            try{online.focus({preventScroll:true});}catch{}
          }
        }
      };
      const field=!IS_PROD_BUILD&&fieldMode();
      const online=field?tile(grid,field===FIELD_VISUAL?'PrediSync visual':'Field Test 001','BETA','Karting Tenerife · 2 pilotos · 5 vueltas','online',()=>void open()):
        tile(grid,'Online','BETA',msg('Jinámar y circuitos · Hasta 4 pilotos','Jinámar and circuits · Up to 4 drivers'),'online',()=>void open());
      dressCourse(online,field?FIELD_TRACK:JINAMAR_NATIVE_TRACK);
      const status=el('span','','tdr-online-entry-status');
      status.setAttribute('role','status');
      card.append(status);
      if(focusOnline)online.focus({preventScroll:true});
      if(autoOnline)void open(onlineRoom);
    }
  }
  function story(){
    host.replaceChildren();
    let returnToStory;
    const {card}=sheet(host,msg('Campaña','Campaign'),msg('TU CARRERA','YOUR CAREER'),lobbyModes,null,()=>returnToStory?.());
    returnToStory=renderStoryDashboard(card,scene);
  }
  function rallyCatalogue(){
    discipline='rally';openRallyCatalogue(scene);
  }
  const goDiscipline=()=>discipline==='rally'?rallyCatalogue():arena('duel');
  function configureAi(settings={}){
    // Leave the lobby inert and replace the old sheet, rather than stacking
    // the classic mode carousel below the new race setup.
    host.replaceChildren();
    scene._openOfflineFourSetup(settings.capacity||4,{
      rated:settings.rated!==false,practiceCarId:settings.carId,
      practiceTrackKey:settings.trackKey,programSetup:settings,fromClock:settings.fromClock===true,
      onBack:selection=>{
        viewSetup=normalizedProgramSetup(selection||settings);
        if(!settings.fromClock)cachedAiSetup=viewSetup;
        arena('ai');
      }
    });
  }
  const modeTrack=(id,mode)=>{
   if(!isDuelCourse(id))return false;
   const {circuits}=duelTrackGroups();
   const isCircuit=id!==JINAMAR_NATIVE_TRACK&&circuits.includes(id);
   return mode==='circuit'?isCircuit:!isCircuit;
  };
  function weeklyGp(){
    discipline='circuit';host.replaceChildren();
    const {card}=sheet(host,msg('Gran Premio semanal','Weekly Grand Prix'),
      msg('CIRCUITO','CIRCUIT'),()=>arena('weekly-gp'));
    renderWeeklyGp(card,scene);
  }
  function arena(previous){
    discipline='circuit';host.replaceChildren();
    const {card}=sheet(host,msg('Circuito','Circuit'),msg('JUGAR','PLAY'),lobbyModes);
    let pending=null;
    try{pending=readDuels().pending;}catch{}
    const grid=raceTiles(card);
    const aiTile=tile(grid,msg('Contra la IA','Against AI'),'01',
      msg('Elige tu parrilla y compite','Pick your grid and race'),'ai',()=>{
        configureAi({...cachedAiSetup,rated:true});
      });
    tile(grid,msg('Amigos por turnos','Pass-and-play'),'02',
      pending&&modeTrack(pending.tracks[0],discipline)?msg('Duelo en curso · Continuar','Duel in progress · Continue'):msg('Pásale el mando a un colega','Hand it over to a friend'),'duel',setup);
    tile(grid,msg('Gran Premio semanal','Weekly Grand Prix'),'03',
      msg('Nueva pista cada semana','A new track each week'),'weekly-gp',weeklyGp);
    const foot=el('div','','tdr-program-footer');
    const history=button(msg('Palmarés · Duelos por turnos','History · Pass-and-play'),archive);
    const aiHistory=button(msg('Mis carreras IA','My AI races'),()=>aiArchive(()=>arena('ai-history')));
    foot.append(aiHistory,history);card.append(foot);
    const target=previous==='ai-history'?aiHistory:previous==='history'?history:previous?grid.querySelector(`[data-kind="${previous}"]`):aiTile;
    target?.focus({preventScroll:true});
  }
  function practise(){
    host.replaceChildren();
    const {card}=sheet(host,msg('Práctica','Practice'),msg('ENTRENAMIENTO LIBRE','FREE PRACTICE'),lobbyModes);
    const layout=el('div','','tdr-program-practice');
    const remembered=readPracticeSelection(globalThis.localStorage);
    const selection=initial==='practice'?{...remembered,...normalizedProgramSetup(rawSetup)}:remembered;
    const venue=mountDuelVenueCard({name:course,photo:trackArt,english:en()});
    const options=el('section','','tdr-program-practice-controls');
    const field=field002Enabled();
    const label=el('label',msg('Pista','Track'));
    const select=el('select');select.setAttribute('aria-label',msg('Pista','Track'));
    const available=id=>hasTrack(id)&&isDuelCourse(id);
    const {circuits,rallies}=duelTrackGroups();
    function add(label,ids){
      const group=el('optgroup');group.label=label;
      for(const id of ids.filter(available)){
        const opt=el('option',course(id));opt.value=id;group.append(opt);
      }
      if(group.children.length)select.append(group);
    }
    add(msg('Circuitos','Circuits'),circuits.filter(id=>id!==JINAMAR_NATIVE_TRACK));
    for(const rally of rallies)add(rally.name,rally.tracks);
    try{
      const current=selectedCircuitRaceId(scene.selectedTrackKey,localStorage);
      if(available(current))select.value=current;
    }catch{}
    if(selection.trackKey&&available(selection.trackKey)&&Array.from(select.children).some(group=>Array.from(group.children).some(opt=>opt.value===selection.trackKey)))select.value=selection.trackKey;
    const carLabel=el('label',msg('Coche','Car'));
    const carSelect=el('select');carSelect.setAttribute('aria-label',msg('Coche','Car'));
    const cars=new Map(practiceGarageCars({allPublished:true}).map(spec=>[spec.id,spec]));
    for(const spec of cars.values()){
      const opt=el('option',spec.name);opt.value=spec.id;carSelect.append(opt);
    }
    if(cars.has(scene.selectedCarId))carSelect.value=scene.selectedCarId;
    if(cars.has(selection.carId))carSelect.value=selection.carId;
    const showCar=()=>venue.setPracticeCar(cars.get(carSelect.value));
    carSelect.addEventListener('change',showCar);
    venue.update(select.value);showCar();
    select.addEventListener('change',()=>venue.update(select.value));
    const issue=el('p','','tdr-duel-error');issue.setAttribute('role','status');
    if(!cars.size)issue.textContent=msg('No hay coches disponibles en tu garaje.','No cars are available in your garage.');
    const fieldChoice=field?el('input'):null;
    const launchCopy=()=>fieldChoice?.checked?msg('Entrar y grabar','Drive and record'):msg('Entrar en pista','Start driving');
    const go=button(launchCopy(),async()=>{
      const id=select.value;
      const practiceCarId=carSelect.value;
      if(go.disabled||!cars.has(practiceCarId)||!available(id))return;
      go.disabled=true;select.disabled=true;carSelect.disabled=true;
      if(fieldChoice)fieldChoice.disabled=true;
      go.textContent=msg('Cargando pista…','Loading track…');
      issue.textContent=msg('Preparando la pista seleccionada.','Preparing the selected track.');
      try{
        let ready=await globalThis.__tdrWarmRaceScene?.();
        // Retry failed resource loads before asking the page to refresh.
        if(ready!==true&&globalThis.__tdrRaceResourceFailed===true&&card.isConnected)
          ready=await globalThis.__tdrWarmRaceScene?.();
        if(ready!==true)throw Error('race bundle unavailable');
        if(!card.isConnected||scene.sys?.isActive?.()===false)return;
        rememberPracticeSelection(globalThis.localStorage,{trackKey:id,carId:practiceCarId});
        scene.scene.start('race',{gameMode:'timeattack',trackKey:id,carId:practiceCarId,practiceSession:true,...(fieldChoice?.checked?{predisyncField002:true}:{})});
      }catch(error){
        if(!card.isConnected)return;
        if(globalThis.__tdrRaceResourceFailed===true){
          try{
            rememberPracticeSelection(globalThis.localStorage,{trackKey:id,carId:practiceCarId});
            issue.textContent=msg('Actualizando el juego para recuperar la carga…','Refreshing the game to recover loading…');
            if(recoverPracticeLoad({storage:globalThis.sessionStorage,location:globalThis.location}))return;
          }catch{}
        }
        console.warn('[practice] Could not start',error);
        issue.textContent=msg('No se pudo cargar la pista. Reintenta o vuelve a abrir el juego.','Could not load the track. Retry or reopen the game.');
        go.disabled=false;select.disabled=false;carSelect.disabled=false;
        if(fieldChoice)fieldChoice.disabled=false;
        go.textContent=launchCopy();go.focus({preventScroll:true});
      }
    },'is-primary');
    go.disabled=!cars.size||!select.value;
    label.append(select);carLabel.append(carSelect);
    const picks=el('div','','tdr-program-practice-picks');picks.append(label,carLabel);
    options.append(picks);
    if(fieldChoice){
      const row=el('div','','tdr-ft002-practice'),choice=el('label',msg('Grabar telemetría · 002','Record telemetry · 002'));
      fieldChoice.type='checkbox';fieldChoice.checked=true;choice.prepend(fieldChoice);
      fieldChoice.addEventListener('change',()=>{go.textContent=launchCopy();});
      row.append(choice,button(msg('Grabaciones','Recordings'),async()=>{
        try{const {openField002Archive}=await import('../telemetry/field002Archive.js');
          if(card.isConnected)await openField002Archive(card,msg);
        }catch{issue.textContent=msg('No se pudieron abrir las grabaciones.','Could not open recordings.');}
      }));
      options.append(row);go.textContent=launchCopy();
    }else options.append(el('p',msg('Coches de serie. Sin premios, Elo ni récords.','Stock cars. No rewards, Elo or records.')));
    options.append(go);
    options.append(issue);
    layout.append(venue.root,options);card.append(layout);
    go.focus({preventScroll:true});
  }
  async function aiArchive(returnTo,restore=null){
    host.replaceChildren();
    const title=msg('Mis carreras IA','My AI races');
    const {root,card}=sheet(host,title,msg('HISTORIAL · ESTE DISPOSITIVO','HISTORY · THIS DEVICE'),returnTo);
    const scope=currentAiCareerScope();
    const loading=el('p',msg('Cargando resultados…','Loading results…'));card.append(loading);
    await hydrateAiCareer(scope);if(!root.isConnected||currentAiCareerScope()!==scope)return;loading.remove();
    const races=readAiRaceHistory(scope);
    if(!races.length){
      card.append(el('p',msg('Aún no hay resultados guardados en esta partida. Aquí aparecen las carreras, duelos y rallies completados contra la IA.',
        'There are no saved results in this game yet. Completed races, duels and rallies against AI appear here.')));
      card.querySelector('button')?.focus({preventScroll:true});return;
    }
    const list=el('ol','','tdr-ai-archive');
    const sliceSize=25;
    let visible=0,restoreButton=null;
    const more=button(msg('Ver anteriores','Show older races'),()=>paint(visible+sliceSize));
    function paint(limit){
      for(const race of races.slice(visible,limit)){
        const li=el('li');
        const open=button('',()=>aiResult(race,returnTo,{id:race.id,scroll:root.scrollTop,visible}),'tdr-ai-archive-row');
        const summary=el('span','','tdr-ai-race-summary');
        summary.append(el('small',archiveKind(race)+' · '+raceStamp(race.at)),el('strong',race.track));
        open.append(el('b','P'+race.player.position+' / '+race.standings.length),
          summary,el('time',formatRaceResultTime(race.player.elapsedMs)),el('span','›','tdr-ai-archive-arrow'));
        open.lastElementChild?.setAttribute('aria-hidden','true');
        if(race.id===restore?.id)restoreButton=open;
        li.append(open);list.append(li);
      }
      visible=Math.min(limit,races.length);
      more.hidden=visible>=races.length;
    }
    const rules=el('details','','tdr-ai-elo-rules');
    rules.append(el('summary',msg('Cómo funciona el Elo','How Elo works')),el('p',msg(
      'Empiezas con '+LOCAL_AI_PLAYER_START_ELO+' puntos. Cada rival cuenta como una victoria, un empate o una derrota. Se promedia la diferencia entre el resultado real y el esperado y se multiplica por 24. La diferencia de Elo se limita a 400 puntos al hacer el cálculo. Solo cuentan pruebas completas en Competición IA. La práctica no puntúa. Un rally completo puntúa una sola vez. No afecta al Elo online.',
      'Start with '+LOCAL_AI_PLAYER_START_ELO+' points. Each opponent counts as a win, draw or loss. The actual minus expected score is averaged, then multiplied by 24. Rating differences are capped at 400 for the calculation. Only completed AI competition races count. Practice is not rated. A full rally counts once. Online Elo is unaffected.')));
    card.append(list,more,rules);paint(restore?.visible||sliceSize);
    if(restoreButton){restoreButton.focus({preventScroll:true});root.scrollTop=restore.scroll;}
    else list.querySelector('button')?.focus({preventScroll:true});
  }
  function aiResult(race,returnTo,restore){
    host.replaceChildren();
    const {card}=sheet(host,race.track,archiveKind(race)+' · '+raceStamp(race.at),()=>aiArchive(returnTo,restore));
    const list=el('ol','','tdr-ai-archive tdr-ai-archive-result');
    list.setAttribute('aria-label',msg('Clasificación completa','Full standings'));
    for(const entry of race.standings){
      const human=entry.id==='human',name=human?msg('Tú','You'):opponentNames.get(entry.id);
      const li=el('li');li.dataset.human=human?'1':'0';
      const driver=el('div','','tdr-ai-race-summary');
      driver.append(el('strong',name));
      const change=aiRaceEloBadge(entry.elo);if(change)driver.append(change);
      else if(human)driver.append(el('span',race.unrated?msg('Práctica · Sin Elo','Practice · No Elo'):
        msg('Sin Elo de jugador en esta carrera','No player Elo for this race'),'tdr-ai-elo-legacy'));
      li.append(el('b','P'+entry.position),resultPortrait({human,name,aiId:human?null:entry.id}),
        driver,el('time',formatRaceResultTime(entry.elapsedMs)),
        el('small',entry.gapMs?formatRaceResultGap(entry.gapMs):'—'));
      list.append(li);
    }
    if(race.circuit){
      const pb=readAiCircuitRecord(currentAiCareerScope(),race.id);
      if(pb)card.append(el('p',msg('Vuelta rápida IA','AI fastest lap')+' · '+formatRaceResultTime(pb.lap)+
        ' · '+msg('Mejor carrera hasta esa fecha','Race best at that date')+' '+formatRaceResultTime(pb.bestRace)));
    }
    card.append(list);card.querySelector('button')?.focus({preventScroll:true});
  }
  function setup(){
    host.replaceChildren();
    const {root,card}=sheet(host,msg('Duelo por turnos','Pass-and-play'),msg('CRAFTRACE · CARA A CARA','CRAFTRACE · HEAD TO HEAD'),goDiscipline);
    root.classList.add('tdr-grid-shell');
    const venue=mountDuelVenueCard({name:course,photo:trackArt,english:en()});
    const cockpit=el('section','','tdr-grid-cockpit');
    const error=el('p','','tdr-duel-error');error.setAttribute('role','alert');
    let entry;
    const scope=currentAiCareerScope();
    try{
      const ledger=readDuels();entry=ledger.pending;
      void settleCurrentWorkshop(scope,localDuelWorkshopReceipts(ledger.history,scope));
    }catch{
      error.textContent=msg('No se pudo leer el duelo guardado.','Could not read the saved duel.');card.append(error);return;
    }
    const turn=duelTurn(entry);
    if(turn&&!modeTrack(turn.track,discipline)&&isDuelCourse(turn.track)){
      const mode=discipline==='circuit'?'rally':'circuit';
      card.append(el('p',msg('Tu duelo pendiente está en '+(mode==='rally'?'Rally.':'Circuito.'),
        'Your saved duel is in '+(mode==='rally'?'Rally.':'Circuit.'))),
        button(msg('Abrir el duelo pendiente','Open saved duel'),()=>{discipline=mode;setup();}));
      return;
    }
    if(turn){
      const available=isDuelCourse(turn.track);
      venue.update(turn.track);
      const roster=driverOrder(entry,turn,{compact:true});
      const go=button(msg('Tomar la salida','Start this turn'),async()=>{
        if(go.disabled||!isDuelCourse(turn.track))return;
        go.disabled=true;cancel.disabled=true;confirm.replaceChildren();
        const isCurrent=()=>root.isConnected&&scene.sys?.isActive?.()!==false;
        go.textContent=msg('Preparando pista…','Preparing track…');
        error.textContent='';
        const result=await launchSavedDuel(turn,{
          warmRace:()=>globalThis.__tdrWarmRaceScene?.(),
          isCurrent,
          // Phaser's shutdown event takes down the grid after navigation.
          start:data=>scene.scene.start('race',data)
        });
        if(!isCurrent()||result==='started')return;
        go.disabled=false;cancel.disabled=false;
        go.textContent=msg('Reintentar salida','Retry start');
        error.textContent=result==='changed'
          ?msg('El turno cambió. Vuelve a abrir el duelo.','The turn changed. Reopen the duel.')
          :msg('No se pudo cargar la carrera. Tu turno sigue guardado.','Could not load the race. Your turn is still saved.');
      },'is-primary');
      go.disabled=!available;
      if(!available)error.textContent=msg('Esta pista ya no está disponible. Puedes cancelar el duelo sin perder el Palmarés.',
        'This track is no longer available. You can cancel this duel without losing your history.');
      const confirm=el('p','','tdr-duel-actions');
      const cancel=button(msg('Cancelar este duelo','Cancel this duel'),()=>{
        if(confirm.children.length)return;
        confirm.append(el('span',msg('¿Descartar este duelo sin terminar?','Discard this unfinished duel?')),
          button(msg('Sí, descartar','Discard'),()=>{
            try{if(cancelDuel(entry.id))setup();}catch{error.textContent=msg('No se pudo guardar el cambio.','Could not save your change.');}
          }),button(msg('Conservar','Keep it'),()=>{confirm.replaceChildren();cancel.focus();}));
        confirm.querySelector('button')?.focus();
      });
      const actions=el('div','','tdr-grid-actions');actions.append(go,cancel);
      const layout=el('div','','tdr-grid-layout');layout.append(venue.root,cockpit);
      cockpit.append(roster,actions,confirm,error);
      card.append(layout);go.focus({preventScroll:true});
      return;
    }
    const form=el('form','','tdr-duel-form tdr-grid-form');
    form.append(venue.root,cockpit);cockpit.append(el('h2',msg('Parrilla de salida','Starting grid')));
    function nameField(label,value,seat){
      const wrapper=el('label','','tdr-grid-driver'),input=el('input');input.type='text';input.value=value;
      const number=el('i',seat);number.setAttribute('aria-hidden','true');
      input.setAttribute('aria-label',label);
      if(!value)input.placeholder=msg('Nombre del rival','Rival name');
      input.maxLength=20;input.minLength=3;input.required=true;input.autocomplete='off';
      wrapper.append(number,el('span',label),input);cockpit.append(wrapper);return input;
    }
    let pilot='';
    try{pilot=getPilotProfile().name||'';}catch{}
    const a=nameField(msg('Piloto 1','Driver 1'),pilot,'01');
    const b=nameField(msg('Piloto 2','Driver 2'),'','02');
    const pick=el('label','','tdr-grid-track'), select=el('select');
    select.setAttribute('aria-label',msg('Pista','Track'));
    const {circuits,rallies}=duelTrackGroups();
    function options(label,ids){
      const group=el('optgroup');group.label=label;
      for(const id of ids){const opt=el('option',course(id));opt.value=id;group.append(opt);}
      if(ids.length)select.append(group);
    }
    if(discipline==='circuit')options(msg('Circuitos','Circuits'),circuits.filter(id=>modeTrack(id,'circuit')));
    else{
      for(const rally of rallies)options(rally.name,rally.tracks);
    }
    const selected=scene.selectedTrackKey;
    try{
      const startTrack=isCircuitAlternate(selected)?selected:selectedCircuitRaceId(selected,localStorage);
      if(modeTrack(startTrack,discipline))select.value=startTrack;
    }catch{}
    pick.append(el('span',msg('Pista','Track')),select);cockpit.append(pick);
    venue.update(select.value);
    select.addEventListener('change',()=>venue.update(select.value));
    const start=el('button',msg('Preparar duelo','Set up duel'),'is-primary');start.type='submit';
    cockpit.append(start,el('small',msg('Tu primer duelo completo del día da 1 chatarra al taller.',
      'Your first completed duel of the day earns 1 scrap for the workshop.')),error);
    form.addEventListener('submit',e=>{
      e.preventDefault();
      try{
        if(modeTrack(select.value,discipline)&&createDuel([a.value,b.value],select.value,undefined,{scope}))setup();
        else error.textContent=msg('Escribe dos nombres distintos de al menos tres caracteres.','Enter two different names with at least three characters.');
      }catch{error.textContent=msg('No se pudo guardar el duelo en este dispositivo.','Could not save the duel on this device.');}
    });
    card.append(form);
  }
  function archive(){
    host.replaceChildren();
    const {card}=sheet(host,msg('Palmarés','Duel history'),msg('ARCHIVO · DUELOS LOCALES','ARCHIVE · LOCAL DUELS'),goDiscipline);
    let list;
    const scope=currentAiCareerScope();
    try{list=readDuels().history;}catch{card.append(el('p',msg('No se pudo leer el palmarés.','Could not read duel history.')));return;}
    void settleCurrentWorkshop(scope,localDuelWorkshopReceipts(list,scope));
    if(!list.length){card.append(el('p',msg('Termina un duelo para ver aquí los dos tiempos y la diferencia.','Finish a duel to see both times and the margin here.')));return;}
    const table=el('ol','','tdr-duel-archive');
    for(const entry of list){
      const [a,b]=rankDuel(entry),li=el('li');
      const label=el('div');
      label.append(el('small',course(entry.tracks[0])),el('strong',b.gap?msg(a.name+' gana',a.name+' wins'):msg('Empate','Tie')));
      const time=el('strong',b.gap?formatGap(b.gap,en()?'en':'es'):clock(a.time),'tdr-duel-margin');
      li.append(label,time,button(msg('Ver comparativa','Compare'),()=>comparison(entry)));table.append(li);
    }
    card.append(table);
  }
  function comparison(entry){
    host.replaceChildren();
    const {card}=sheet(host,msg('Resultado del duelo','Duel result'),msg('BANDERA A CUADROS','CHEQUERED FLAG'),archive);
    const [a,b]=rankDuel(entry);
    card.append(el('p',course(entry.tracks[0])+' · Hélix Spark'),el('h2',b.gap?formatGap(b.gap,en()?'en':'es'):msg('Empate','Tie'),'tdr-duel-margin'));
    const roster=el('ol','','tdr-duel-roster');
    for(const p of [a,b]){
      const row=el('li');row.dataset.rank=String(p.rank);
      row.append(el('span',String(p.rank).padStart(2,'0')),el('strong',p.name),el('time',clock(p.time)));roster.append(row);
    }
    card.append(roster);
    showDuelWorkshop(card,entry,currentAiCareerScope());
  }
  switch(initial){
    case 'online':lobbyModes({autoOnline:true});break;
    case 'story':story();break;
    case 'practice':practise();break;
    case 'rally-duel':discipline='rally';setup();break;
    case 'circuit-duel':setup();break;
    case 'rally-history':discipline='rally';archive();break;
    case 'circuit-history':archive();break;
    case 'rally-ai-history':discipline='rally';aiArchive(rallyCatalogue);break;
    case 'clock':close();break;
    case 'circuit-ai':configureAi(viewSetup);break;
    case 'circuit':arena();break;
    case 'weekly-gp':weeklyGp();break;
    default:lobbyModes();
  }
}

function driverOrder(entry,turn,{compact=false}={}){
  const box=el('section','',compact?'tdr-grid-turn':'tdr-duel-staging');box.dataset.course=entry.tracks[0];
  if(!compact)dressCourse(box,turn.track);
  box.append(el('h2',msg('Le toca a '+turn.driver,turn.driver+' is up')),
    el('p',course(turn.track)+' · '+msg('Hélix Spark de serie','Stock Hélix Spark')+
      (turn.track===JINAMAR_NATIVE_TRACK?msg(' · Dos pasadas',' · Two passes'):'')));
  const roster=el('ol','','tdr-duel-roster');
  entry.drivers.forEach((name,i)=>{
    const row=el('li');row.dataset.rank=String(i===turn.leg?1:2);
    row.append(el('span',msg('TURNO ','TURN ')+(i+1)),el('strong',name),el('time',entry.times[i]?clock(entry.times[i]):'—'));
    roster.append(row);
  });
  box.append(roster);
  if(turn.leg===1)box.append(el('p',msg('Tiempo a batir: ','Time to beat: ')+clock(entry.times[0])));
  return box;
}

export function presentDuelFinish(scene,ms,defer){
  if(!scene._localDuelIsolation||scene._localDuelOverlay?.isConnected)return;
  let result=null;
  const scope=currentAiCareerScope();
  try{result=saveDuelFinish(scene._localDuelTurn,{track:scene.trackKey,car:scene.carId,ms},undefined,{scope});}catch{}
  const show=()=>{
  scene._sessionFinalizing=true;
  scene._tdrPauseMenuOpen=true;
  scene._stopRaceAudioNow?.();
  scene.physics?.world?.pause?.();
  scene._setSharedRaceControlsVisible?.(false);
  const home=()=>returnFromRace(scene,{afterDuel:!!result&&!result.next});
  if(result&&!result.next){
    scene._localDuelOverlay=mountPhotoFinish(document.body,result.entry,{
      trackName:course(scene.trackKey),actionLabel:msg('VER PALMARÉS','VIEW RESULTS'),onClose:home,en:en()
    });
    if(scene._localDuelOverlay){
      dressCourse(scene._localDuelOverlay,scene.trackKey);
      const receipt=localDuelWorkshopReceipt(result.entry,scope);
      if(receipt){
        const foot=scene._localDuelOverlay.querySelector('.tdr-photo-foot');
        const payout=el('div','','tdr-photo-workshop');
        foot.insertBefore(payout,foot.querySelector('.tdr-photo-go'));
        attachWorkshopNotice(payout,{scope,receipts:[receipt],ids:[receipt.id]});
      }
      return;
    }
  }
  const {root,card}=sheet(document.body,result?msg('Turno guardado','Turn saved'):msg('No se guardó el tiempo','Time not saved'),
    msg('DUELO POR TURNOS','PASS-AND-PLAY'),null);
  scene._localDuelOverlay=root;
  if(result?.next){
    card.append(driverOrder(result.entry,result.next));
    card.append(button(msg('Iniciar segundo turno','Start second turn'),()=>{
      root.remove();scene.scene.restart(trackRaceData(result.next));
    },'is-primary'));
  }else{
    if(scene._jinamarClocks?.player?.invalid)card.append(el('p',msg('Faltó un control. Repite el turno para registrar un tiempo válido.','A checkpoint was missed. Retry this turn for a valid time.')));
    if(scene._localDuelTurn&&isDuelCourse(scene.trackKey))card.append(button(msg('Repetir turno','Retry turn'),()=>{
      root.remove();scene.scene.restart(trackRaceData(scene._localDuelTurn));
    },'is-primary'));
    card.append(el('p',msg('Puedes volver al garaje y retomar el turno desde Jugar.','You can return to the garage and resume the turn from Play.')));
  }
  card.append(button(msg('Volver a duelos','Back to duels'),()=>{root.remove();home();}));
  };
  if(defer)defer(show);else show();
}

