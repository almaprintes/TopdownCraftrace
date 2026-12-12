import {renderWeeklyGp} from '../weeklyGp/weeklyGpUi.js';
import {renderStoryDashboard} from '../story/storyUi.js';
import {hasTrack} from '../tracks/trackRegistry.js';
import {presentJinamarDuelIntro} from '../ui/jinamarDuelIntro.js';
import {duelTrackGroups,isDuelCourse} from './duelCatalog.js';
import {getTrackPublicName} from '../tracks/trackPublicNames.js';
import {circuitVariantParent,circuitVariantFor,isCircuitAlternate,saveCircuitDirection,selectedCircuitRaceId} from '../tracks/trackReverseVariant.js';
import {devFullTrackAccessEnabled,isTrackUnlocked} from '../tracks/trackUnlocks.js';
import {selectorPhotoPath} from '../tracks/trackSelectorPhotos.js';
import {JINAMAR_NATIVE_TRACK} from '../jinamar/nativeVenue.mjs';
import {practiceGarageCars} from '../cars/practiceCars.js';
import {getLanguage} from '../i18n/index.js';
import {getPilotProfile} from '../social/pilotProfile.js';
import {DUEL_CAR,clock,formatGap,rankDuel,readDuels,duelTurn,createDuel,cancelDuel,saveDuelFinish,launchSavedDuel} from './duelState.js';
import {mountDuelVenueCard} from './duelGrid.js';
import {mountPhotoFinish} from './photoFinish.js';
import {AI_ELO_PILOTS} from '../ai/craftraceAiEloLeague.js';
import {LOCAL_AI_PLAYER_START_ELO,readAiRaceHistory} from '../ai/aiPilotCareer.js';
import {currentAiCareerScope} from '../ai/aiPilotCareerScope.js';
import {RALLY_EDITIONS} from '../rally/rallyEditions.mjs';
import {resultPortrait} from '../ui/raceResultsPresentation.js';
import {formatRaceResultTime,formatRaceResultGap} from '../ui/raceResultTime.js';
import {aiRaceEloBadge} from '../ui/aiRaceEloBadge.js';
import './duelUi.css';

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
const trackRaceData=turn=>({gameMode:'timeattack',trackKey:turn.track,carId:DUEL_CAR,localDuelTurn:turn});
function sheet(host,title,label,back,focusFrom){
  const root=el('section','','tdr-duel-sheet tdr-duel-program');
  root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-label',title);
  const card=el('div','','tdr-duel-page'),header=el('header','','tdr-duel-top');
  const brand=el('div','','tdr-duel-brand');brand.append(logo(),el('span',label));
  header.append(brand);
  if(back)header.append(button(msg('Volver','Back'),()=>{root.remove();back();focusFrom?.focus({preventScroll:true});}));
  card.append(header,el('h1',title));root.append(card);host.append(root);
  return {root,card};
}
function tile(parent,title,kicker,description,kind,action){
  const b=button('',action||(()=>{}),'tdr-duel-tile');b.dataset.kind=kind;
  b.disabled=!action;
  b.append(el('span',kicker),el('strong',title),el('small',description));parent.append(b);
  return b;
}

export function mountRaceProgram(scene,lobby,_openOriginal,play,{initial}={}){
  if(!lobby?.isConnected||lobby.inert)return;
  lobby.inert=true;
  const host=el('div');document.body.append(host);
  const dispose=()=>{host.remove();lobby.inert=false;};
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
  let discipline='circuit';
  function lobbyModes(){
    host.replaceChildren();
    const {card}=sheet(host,msg('Elige tu carrera','Choose your race'),msg('PROGRAMA DE CARRERA','RACE PROGRAMME'),()=>{
      close();play?.focus({preventScroll:true});
    });
    const grid=raceTiles(card);
    tile(grid,msg('Campaña','Campaign'),msg('01 · MODO HISTORIA','01 · STORY MODE'),
      msg('Tu carrera, tu parrilla y tu sucesor','Your career, your grid and your successor'),'story',story);
    tile(grid,msg('Circuito','Circuit'),msg('02 · CARRERAS POR VUELTAS','02 · LAP RACING'),
      msg('Contrarreloj, IA y amigos por turnos','Time trial, AI and pass-and-play'),'circuit',()=>arena());
    tile(grid,msg('Rally','Rally'),msg('03 · TRAMOS Y JINÁMAR','03 · STAGES AND JINÁMAR'),
      msg('Tramos, rallies completos y el duelo de Jinámar','Stages, full rallies and the Jinámar duel'),'rally',rallyMenu);
    tile(grid,msg('Práctica','Practice'),msg('04 · SIN PROGRESO','04 · NO PROGRESSION'),
      msg('Todas las pistas, sin Elo ni premios','Every track, no Elo or rewards'),'practice',()=>practise(true));
  }
  function story(){
    host.replaceChildren();
    const {card}=sheet(host,msg('Campaña','Campaign'),msg('CRAFTRACE · MODO HISTORIA','CRAFTRACE · STORY MODE'),lobbyModes);
    renderStoryDashboard(card,scene);
  }
  function rallyMenu(){
    discipline='rally';host.replaceChildren();
    const {card}=sheet(host,msg('Rally','Rally'),msg('TRAMOS, RALLIES Y JINÁMAR','STAGES, RALLIES AND JINÁMAR'),lobbyModes);
    const grid=raceTiles(card);
    tile(grid,msg('Todos los rallies','All rallies'),msg('01 · CATÁLOGO','01 · CATALOGUE'),
      msg('Corre un tramo o un rally completo','Race a stage or a full rally'),'rally',()=>{
        close();scene.scene.start('TrackGarageScene',{mode:'player',rallyCatalogOnly:true});
      });
    tile(grid,msg('Contra la IA','Against AI'),msg('02 · COMPETICIÓN PUNTUABLE','02 · RATED COMPETITION'),
      msg('Ediciones con clasificación','Editions with standings'),'ai',()=>{
        close();scene.scene.start('TrackGarageScene',{mode:'player',localAiRallyMode:true});
      });
    tile(grid,'Jinámar',msg('03 · DOS CARRILES','03 · TWO LANES'),
      msg('Carrera de Campeones contra la IA','Race of Champions against AI'),'duel',()=>{
        if(document.querySelector('.tdr-jinamar-intro'))return;
        const dismiss=presentJinamarDuelIntro({onContinue:pilot=>{
          if(card.isConnected)scene.scene.start('race',{trackKey:JINAMAR_NATIVE_TRACK,gameMode:'duel',jinamarPilotId:pilot.id});
        }});
        scene.events.once('shutdown',dismiss);
      });
    tile(grid,msg('Amigos por turnos','Pass-and-play'),msg('04 · MISMO DISPOSITIVO','04 · SAME DEVICE'),
      msg('Tramos y Jinámar','Stages and Jinámar'),'duel',setup);
    const foot=el('div','','tdr-program-footer');
    foot.append(button(msg('Mis carreras IA','My AI races'),()=>aiArchive(rallyMenu)),
      button(msg('Palmarés · Duelos por turnos','History · Pass-and-play'),archive));card.append(foot);
  }
  const goDiscipline=()=>discipline==='rally'?rallyMenu():arena('duel');
  const modeTrack=(id,mode)=>{
   if(!isDuelCourse(id))return false;
   const {circuits}=duelTrackGroups();
   const isCircuit=id!==JINAMAR_NATIVE_TRACK&&circuits.includes(id);
   return mode==='circuit'?isCircuit:!isCircuit;
  };
  function weeklyGp(){
    discipline='circuit';host.replaceChildren();
    const {card}=sheet(host,msg('Gran Premio semanal','Weekly Grand Prix'),
      msg('CIRCUITO · CLASIFICACIÓN Y CARRERA','CIRCUIT · QUALIFYING AND RACE'),()=>arena('weekly-gp'));
    renderWeeklyGp(card,scene);
  }
  function arena(previous){
    discipline='circuit';host.replaceChildren();
    const {card}=sheet(host,msg('Circuito','Circuit'),msg('CARRERAS POR VUELTAS','LAP RACING'),lobbyModes);
    let pending=null;
    try{pending=readDuels().pending;}catch{}
    const grid=raceTiles(card);
    const practice=tile(grid,msg('Contrarreloj','Time trial'),msg('01 · EN SOLITARIO','01 · SOLO'),
      msg('Tus marcas y la progresión de siempre','Your times and regular progression'),'practice',()=>practise(false));
    tile(grid,msg('Contra la IA','Against AI'),msg('02 · COMPETICIÓN LOCAL','02 · LOCAL COMPETITION'),
      msg('Carreras y duelos por vueltas','Lap races and duels'),'ai',()=>{
        close();scene._openOfflineFourSetup(4,{rated:true});
      });
    tile(grid,msg('Amigos por turnos','Pass-and-play'),msg('03 · MISMO DISPOSITIVO','03 · SAME DEVICE'),
      pending?msg('Duelo en curso · Continuar','Duel in progress · Continue'):msg('Dos pilotos, un mismo reto','Two drivers, one challenge'),'duel',setup);
    tile(grid,msg('Gran Premio semanal','Weekly Grand Prix'),msg('04 · CLASIFICACIÓN Y CARRERA','04 · QUALIFYING AND RACE'),
      msg('Una pista por semana, 16 rivales IA','One circuit a week, 16 AI rivals'),'weekly-gp',weeklyGp);
    const foot=el('div','','tdr-program-footer');
    const history=button(msg('Palmarés · Duelos por turnos','History · Pass-and-play'),archive);
    const aiHistory=button(msg('Mis carreras IA','My AI races'),()=>aiArchive(()=>arena('ai-history')));
    foot.append(aiHistory,history);card.append(foot);
    const target=previous==='ai-history'?aiHistory:previous==='history'?history:previous?grid.querySelector(`[data-kind="${previous}"]`):practice;
    target?.focus({preventScroll:true});
  }
  function practise(isolated){
    host.replaceChildren();
    const {card}=sheet(host,isolated?msg('Práctica','Practice'):msg('Contrarreloj','Time trial'),
     isolated?msg('SIN ELO, RÉCORDS NI PREMIOS','NO ELO, RECORDS OR REWARDS'):msg('CIRCUITO · EN SOLITARIO','CIRCUIT · SOLO'),
     isolated?lobbyModes:()=>arena('practice'));
    const layout=el('div','','tdr-program-practice');
    const venue=mountDuelVenueCard({name:course,photo:trackArt,english:en()});
    const options=el('section','','tdr-program-practice-controls');
    const label=el('label',msg('Pista','Track'));
    const select=el('select');select.setAttribute('aria-label',msg('Pista','Track'));
    const available=id=>isolated?hasTrack(id)&&isDuelCourse(id):modeTrack(id,'circuit')&&
      (devFullTrackAccessEnabled()||isTrackUnlocked(id));
    const {circuits,rallies}=duelTrackGroups();
    function add(label,ids){
      const group=el('optgroup');group.label=label;
      for(const id of ids.filter(available)){
        const opt=el('option',course(id));opt.value=id;group.append(opt);
      }
      if(group.children.length)select.append(group);
    }
    add(msg('Circuitos','Circuits'),circuits.filter(id=>id!==JINAMAR_NATIVE_TRACK));
    if(isolated){
      for(const rally of rallies)add(rally.name,rally.tracks);
    }
    try{
      const current=selectedCircuitRaceId(scene.selectedTrackKey,localStorage);
      if(available(current))select.value=current;
    }catch{}
    const carLabel=el('label',msg('Coche','Car'));
    const carSelect=el('select');carSelect.setAttribute('aria-label',msg('Coche','Car'));
    const cars=new Map(practiceGarageCars().map(spec=>[spec.id,spec]));
    for(const spec of cars.values()){
      const opt=el('option',spec.name);opt.value=spec.id;carSelect.append(opt);
    }
    if(cars.has(scene.selectedCarId))carSelect.value=scene.selectedCarId;
    const showCar=()=>venue.setPracticeCar(cars.get(carSelect.value));
    carSelect.addEventListener('change',showCar);
    venue.update(select.value);showCar();
    select.addEventListener('change',()=>venue.update(select.value));
    const issue=el('p','','tdr-duel-error');issue.setAttribute('role','status');
    if(!cars.size)issue.textContent=msg('No hay coches disponibles en tu garaje.','No cars are available in your garage.');
    const go=button(msg('Entrar en pista','Start driving'),async()=>{
      const id=select.value;
      const practiceCarId=carSelect.value;
      if(!cars.has(practiceCarId)||!available(id)||typeof scene._startSelectedMode!=='function')return;
      if(isolated){
        go.disabled=true;
        try{
          if(await globalThis.__tdrWarmRaceScene?.()!==true)throw Error();
          if(!card.isConnected)return;
          scene.scene.start('race',{gameMode:'timeattack',trackKey:id,carId:practiceCarId,practiceSession:true});
        }catch{issue.textContent=msg('No se pudo cargar la pista.','Could not load the track.');}
        finally{go.disabled=false;}
        return;
      }
      // Preserve the same track preferences and normal time-trial departure.
      // Tenerife's historic base is anti-clockwise; other bases are normal.
      try{
        const base=circuitVariantParent(id)||id;
        localStorage.setItem('tdr2:trackKey',base);
        if(circuitVariantFor(base))
          saveCircuitDirection(localStorage,base,(base==='karting-tenerife'?id!==base:id===base)?'normal':'inverse');
        if(selectedCircuitRaceId(base,localStorage)!==id)throw Error('track direction unavailable');
      }catch{
        issue.textContent=msg('No se pudo seleccionar la pista.','Could not select the track.');return;
      }
      close();scene._startSelectedMode('timeattack',{practiceCarId});
    },'is-primary');
    go.disabled=!cars.size||!select.value||typeof scene._startSelectedMode!=='function';
    label.append(select);carLabel.append(carSelect);
    const picks=el('div','','tdr-program-practice-picks');picks.append(label,carLabel);
    options.append(picks,el('p',isolated?
      msg('No se guardan récords ni se ganan materiales, XP o Elo.','No records, materials, XP or Elo are saved.'):
      msg('Corre contra tu propio tiempo. No altera el Elo.','Race against your own time. Elo is not affected.')),go);
    if(!isolated&&typeof scene._openOfflineFourSetup==='function'){
      const ai=button(msg('Practicar contra la IA','Practice against AI'),()=>{
        const practiceCarId=carSelect.value;
        if(!cars.has(practiceCarId))return;
        close();scene._openOfflineFourSetup(4,{rated:false,practiceCarId,practiceTrackKey:select.value});
      });
      ai.disabled=!cars.size;options.append(ai);
    }
    options.append(issue);
    layout.append(venue.root,options);card.append(layout);
    select.focus({preventScroll:true});
  }
  function aiArchive(returnTo,restore=null){
    host.replaceChildren();
    const title=msg('Mis carreras IA','My AI races');
    const {root,card}=sheet(host,title,msg('HISTORIAL · ESTE DISPOSITIVO','HISTORY · THIS DEVICE'),returnTo);
    const races=readAiRaceHistory(currentAiCareerScope());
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
    try{entry=readDuels().pending;}catch{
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
    cockpit.append(start,el('small',msg('Dos pilotos · Un dispositivo · Palmarés local','Two drivers · One device · Local duel history')),error);
    form.addEventListener('submit',e=>{
      e.preventDefault();
      try{
        if(modeTrack(select.value,discipline)&&createDuel([a.value,b.value],select.value))setup();
        else error.textContent=msg('Escribe dos nombres distintos de al menos tres caracteres.','Enter two different names with at least three characters.');
      }catch{error.textContent=msg('No se pudo guardar el duelo en este dispositivo.','Could not save the duel on this device.');}
    });
    card.append(form);
  }
  function archive(){
    host.replaceChildren();
    const {card}=sheet(host,msg('Palmarés','Duel history'),msg('ARCHIVO · DUELOS LOCALES','ARCHIVE · LOCAL DUELS'),goDiscipline);
    let list;
    try{list=readDuels().history;}catch{card.append(el('p',msg('No se pudo leer el palmarés.','Could not read duel history.')));return;}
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
  }
  if(initial==='story')story();else if(initial==='practice')practise(true);
  else if(initial==='rally')rallyMenu();else if(initial==='weekly-gp')weeklyGp();else lobbyModes();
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

export function presentDuelFinish(scene,ms){
  if(!scene._localDuelIsolation||scene._localDuelOverlay?.isConnected)return;
  scene._sessionFinalizing=true;
  scene._tdrPauseMenuOpen=true;
  scene._stopRaceAudioNow?.();
  scene.physics?.world?.pause?.();
  scene._setSharedRaceControlsVisible?.(false);
  let result=null;
  try{result=saveDuelFinish(scene._localDuelTurn,{track:scene.trackKey,car:scene.carId,ms});}catch{}
  const home=()=>scene.scene.start('menu');
  if(result&&!result.next){
    scene._localDuelOverlay=mountPhotoFinish(document.body,result.entry,{
      trackName:course(scene.trackKey),actionLabel:msg('VOLVER AL GARAJE','BACK TO GARAGE'),onClose:home,en:en()
    });
    if(scene._localDuelOverlay){
      dressCourse(scene._localDuelOverlay,scene.trackKey);return;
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
  card.append(button(msg('Volver al garaje','Back to garage'),()=>{root.remove();home();}));
}
