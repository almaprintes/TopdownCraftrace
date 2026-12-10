import {duelTrackGroups,isDuelCourse} from './duelCatalog.js';
import {getTrackPublicName} from '../tracks/trackPublicNames.js';
import {isCircuitAlternate,selectedCircuitRaceId} from '../tracks/trackReverseVariant.js';
import {selectorPhotoPath} from '../tracks/trackSelectorPhotos.js';
import {JINAMAR_NATIVE_TRACK} from '../jinamar/nativeVenue.mjs';
import {getLanguage} from '../i18n/index.js';
import {getPilotProfile} from '../social/pilotProfile.js';
import {DUEL_CAR,clock,formatGap,rankDuel,readDuels,duelTurn,createDuel,cancelDuel,saveDuelFinish,launchSavedDuel} from './duelState.js';
import {mountDuelVenueCard} from './duelGrid.js';
import {mountPhotoFinish} from './photoFinish.js';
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
  const b=button('',action,'tdr-duel-tile');b.dataset.kind=kind;
  b.append(el('span',kicker),el('strong',title),el('small',description));parent.append(b);
  return b;
}

export function mountRaceProgram(scene,lobby,openOriginal,play){
  if(!lobby?.isConnected||lobby.inert)return;
  lobby.inert=true;
  const host=el('div');document.body.append(host);
  const dispose=()=>{host.remove();lobby.inert=false;};
  scene.events.once('shutdown',dispose);
  function close(){
    dispose();scene.events.off('shutdown',dispose);
  }
  function arena(){
    host.replaceChildren();
    const {card}=sheet(host,msg('Elige tu carrera','Choose your race'),msg('PROGRAMA DE CARRERA','RACE PROGRAMME'),()=>{
      close();play?.focus({preventScroll:true});
    });
    let pending=null;
    try{pending=readDuels().pending;}catch{}
    const grid=el('div','','tdr-duel-tiles');
    const original=tile(grid,msg('Modos de carrera','Race modes'),msg('01 · CRAFTRACE','01 · CRAFTRACE'),
      msg('Circuitos, rallies y tus modos de siempre','Circuits, rallies and all existing modes'),'race',()=>{
        close();openOriginal();
      });
    tile(grid,msg('Duelo por turnos','Pass-and-play'),msg('02 · CARA A CARA','02 · HEAD TO HEAD'),
      pending?msg('Duelo en curso · Continuar','Duel in progress · Continue'):msg('Dos pilotos · Un solo dispositivo','Two drivers · One device'),'duel',setup);
    tile(grid,msg('Palmarés','Duel history'),msg('03 · RESULTADOS','03 · RESULTS'),
      msg('Duelos guardados · Ver comparativas','Saved duels · Compare results'),'history',archive);
    card.append(grid);original.focus({preventScroll:true});
  }
  function setup(){
    host.replaceChildren();
    const {root,card}=sheet(host,msg('Duelo por turnos','Pass-and-play'),msg('CRAFTRACE · CARA A CARA','CRAFTRACE · HEAD TO HEAD'),arena);
    root.classList.add('tdr-grid-shell');
    const venue=mountDuelVenueCard({name:course,photo:trackArt,english:en()});
    const cockpit=el('section','','tdr-grid-cockpit');
    const error=el('p','','tdr-duel-error');error.setAttribute('role','alert');
    let entry;
    try{entry=readDuels().pending;}catch{
      error.textContent=msg('No se pudo leer el duelo guardado.','Could not read the saved duel.');card.append(error);return;
    }
    const turn=duelTurn(entry);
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
    options(msg('Circuitos','Circuits'),circuits);
    for(const rally of rallies)options(rally.name,rally.tracks);
    const selected=scene.selectedTrackKey;
    try{
      const startTrack=isCircuitAlternate(selected)?selected:selectedCircuitRaceId(selected,localStorage);
      if(isDuelCourse(startTrack))select.value=startTrack;
    }catch{}
    pick.append(el('span',msg('Pista','Track')),select);cockpit.append(pick);
    venue.update(select.value);
    select.addEventListener('change',()=>venue.update(select.value));
    const start=el('button',msg('Preparar duelo','Set up duel'),'is-primary');start.type='submit';
    cockpit.append(start,el('small',msg('Dos pilotos · Un dispositivo · Palmarés local','Two drivers · One device · Local duel history')),error);
    form.addEventListener('submit',e=>{
      e.preventDefault();
      try{
        if(isDuelCourse(select.value)&&createDuel([a.value,b.value],select.value))setup();
        else error.textContent=msg('Escribe dos nombres distintos de al menos tres caracteres.','Enter two different names with at least three characters.');
      }catch{error.textContent=msg('No se pudo guardar el duelo en este dispositivo.','Could not save the duel on this device.');}
    });
    card.append(form);
  }
  function archive(){
    host.replaceChildren();
    const {card}=sheet(host,msg('Palmarés','Duel history'),msg('ARCHIVO · DUELOS LOCALES','ARCHIVE · LOCAL DUELS'),arena);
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
  arena();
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
