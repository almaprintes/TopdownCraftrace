import {FIELD_TRACK,FIELD_VISUAL,fieldMode,fieldRoom,fieldWorkerVersion,selectFieldWorker} from '../online/live4FieldCapture.mjs';
import {isSoloRallyTrack} from '../tracks/rallyDrivingProfile.js';
// CraftRace LIVE 4 — default multiplayer lobby on the browser DEV route only.
// Race start remains server-authorized, unofficial, and isolated from public/native builds.
import {createLiveV2Lobby,joinLiveV2Lobby,configureLiveV2Lobby,
  setReadyLiveV2Lobby,leaveLiveV2Lobby,startLiveV2Lobby,setLiveV2Venue,
  CrafRaceLiveV2LobbyMonitor} from '../online/craftraceLiveV2LobbyClient.js';
import {stageLive4RaceSession} from '../online/craftraceLiveV2RaceSession.js';
import {liveIdentity} from '../online/craftraceLiveTransport.js';
import {live4SeatName} from '../online/craftraceLiveV2PilotNames.js';
import {LIVE4_AI_CHOICES,live4PilotHighRollChance,
 readLive4AiSelections,chooseLive4AiSeat,saveLive4AiSelections,
 resolveLive4AiPilots,resolvedLive4AiPilotIds}
 from '../online/craftraceLive4AiSelection.js';
import {isLive4GuidedGSupported,setLive4GuidedGForRoom,hasLive4GuidedGForRoom,guidedGTrackLabel}
  from '../online/craftraceLive4GuidedGExperiment.js';
import {selectedCircuitRaceId} from '../tracks/trackReverseVariant.js';
import {getTrackPublicName} from '../tracks/trackPublicNames.js';
import {TRACK_REGISTRY} from '../tracks/trackIdentity.js';
import {CAR_SPECS} from '../cars/carSpecs.js';
import {liveV2ErrorMessage} from './craftraceLiveV2ErrorMessage.js';
import {unlockedCarIds,STARTER_CAR_ID} from '../cars/carUnlocks.js';
import './craftraceLiveV2Lobby.css';

export function openCrafRaceLiveV2Lobby(scene,{carId=null,trackId=null,onOpenClassic=null,initialRoom=null,onExit=null,rematchExpectedHumans=1,fieldTest=null}={}){
  if(document.getElementById('cr-live4'))return;
  const race4Enabled=(window.location.pathname.includes('/dev/')||
    ['localhost','127.0.0.1'].includes(window.location.hostname))&&
    !globalThis.Capacitor?.isNativePlatform?.();
  const field=fieldTest&&fieldTest===fieldMode()?fieldTest:null;
  const initialCar=String(carId||scene?.selectedCarId||localStorage.getItem('tdr2:carId')||STARTER_CAR_ID);
  const initialTrack=String(trackId||selectedCircuitRaceId(scene?.selectedTrackKey||'track01',localStorage));
  const trackChoices=[...new Map(Object.values(TRACK_REGISTRY)
    .filter(t=>t?.id&&t.closed!==false&&t.raceType!=='stage'&&
      !t.meta?.hiddenFromTrackSelect)
    .map(t=>[t.id,{id:t.id,name:getTrackPublicName(t)}])).values()]
    .sort((a,b)=>a.name.localeCompare(b.name,'es'));
  if(TRACK_REGISTRY[initialTrack]&&TRACK_REGISTRY[initialTrack].closed!==false&&TRACK_REGISTRY[initialTrack].raceType!=='stage'&&!trackChoices.some(t=>t.id===initialTrack))
    trackChoices.unshift({id:initialTrack,name:getTrackPublicName(initialTrack)});
  const carChoices=[...new Set([...unlockedCarIds(),initialCar])]
    .filter(id=>Object.hasOwn(CAR_SPECS,id))
    .map(id=>({id,name:CAR_SPECS[id].name||id}))
    .sort((a,b)=>a.name.localeCompare(b.name,'es'));
  if(!carChoices.length)carChoices.push({id:STARTER_CAR_ID,name:CAR_SPECS[STARTER_CAR_ID]?.name||'HÉLIX Spark'});
  const car=carChoices.some(c=>c.id===initialCar)?initialCar:carChoices[0].id;
  const track=trackChoices.some(t=>t.id===initialTrack)?initialTrack:trackChoices[0]?.id||initialTrack;
  const root=document.createElement('section');root.id='cr-live4';
  root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');
  root.setAttribute('aria-label','CraftRace LIVE 4 · Beta en pruebas');
  root.innerHTML=`
    <div class="cr4-panel">
      <header class="cr4-header">
        <div><small>TOP DOWN RACE · MULTIJUGADOR EXPERIMENTAL</small>
          <div class="cr4-title"><h2>CRAFT RACE <em>LIVE 4</em></h2><strong class="cr4-beta">BETA · EN PRUEBAS</strong></div>
          <p>2–4 PILOTOS · HUMANOS E IA · PRUEBA DE PARRILLA</p>
        </div><div class="cr4-header-buttons">
          <button type="button" data-classic>LIVE 2 · CLÁSICO</button>
          <button type="button" data-close aria-label="Cerrar">✕</button>
        </div>
      </header>
      <p class="cr4-status" data-status role="status" aria-live="polite">
        Salas privadas de 2–4 pilotos. Las carreras beta no dan premios ni guardan récords.</p>
      <div class="cr4-entry" data-entry>
        <section class="cr4-card">
          <h3>CREAR UNA PISTA</h3>
          <div class="cr4-venue-select">
            <label>Circuito<select data-select-track aria-label="Circuito de LIVE 4"></select></label>
            <label>Tu coche<select data-select-car aria-label="Coche para LIVE 4"></select></label>
          </div>
          <p class="cr4-track" data-track></p>
          <div class="cr4-fields">
            <label>Plazas<select data-capacity>
              <option value="2">2</option><option value="3">3</option><option value="4" selected>4</option>
            </select></label>
            <label>Vueltas<select data-laps>
              <option>1</option><option selected>3</option><option>5</option>
              <option>10</option><option>20</option>
            </select></label>
            <label class="cr4-check"><input type="checkbox" data-fill checked> Completar con IA</label>
            <label>Nivel de IA<select data-ai>
              <option value="1">1 · Principiante</option>
              <option value="2" selected>2 · Competitivo</option>
              <option value="3">3 · Experto</option>
            </select></label>
            <label class="cr4-check" data-g-option><input type="checkbox" data-guided-g>
              <span data-g-label>COMPETIR CONTRA EXPERTOS BÉZIER + DADOS · DEV</span></label>
          </div>
          <button type="button" data-create class="cr4-primary">CREAR PISTA</button>
          <p class="cr4-note" data-g-howto hidden>PARA CORRER CONTRA 3 EXPERTOS: 4 PLAZAS · COMPLETAR CON IA · NIVEL 3 · CREAR PISTA · ESTOY LISTO · INICIAR CARRERA. Sin premios ni récords.</p>
          <div class="cr4-director-entry">
            <label>Dificultad IA del Realizador<select data-director-ai aria-label="Dificultad de las cuatro IA del Realizador">
              <option value="1">1 · Principiante</option>
              <option value="2">2 · Competitivo</option>
              <option value="3" selected>3 · Experto</option>
            </select></label>
            <button type="button" data-director class="cr4-secondary">REALIZADOR · 4 IA</button>
          </div>
          <p>Realizador: EXPERTO por defecto. Nivel independiente de la pista online.
          Prueba local sin premios ni récords.</p>
        </section>
        <section class="cr4-card">
          <h3>UNIRSE A UNA PISTA</h3>
          <p>Introduce el mismo código que te envíe el organizador.</p>
          <label>Tu coche<select data-join-car aria-label="Tu coche al unirte"></select></label>
          <label>Código de invitación<input data-code autocomplete="off" autocapitalize="characters"
            maxlength="7" spellcheck="false" placeholder="7 CARACTERES" aria-label="Código de pista"></label>
          <button type="button" data-join class="cr4-secondary">UNIRME</button>
        </section>
      </div>
      <div data-room hidden>
        <div class="cr4-code">
          <div><small>PISTA PRIVADA</small><strong data-roomcode></strong></div>
          <button type="button" data-copy>COPIAR CÓDIGO</button>
        </div>
        <p class="cr4-track" data-rules></p>
        <div class="cr4-seats" data-seats aria-live="polite"></div>
        <div class="cr4-controls">
          <div data-host-settings hidden>
            <label>Circuito<select data-edit-track aria-label="Cambiar circuito de la pista"></select></label>
            <label>Coche oficial<select data-edit-car aria-label="Cambiar coche de la pista"></select></label>
            <label>Plazas<select data-edit-capacity>
              <option value="2">2</option><option value="3">3</option><option value="4">4</option>
            </select></label>
            <label class="cr4-check"><input type="checkbox" data-edit-fill> Completar con IA</label>
            <label>Dificultad<select data-edit-ai>
              <option value="1">1 · Principiante</option>
              <option value="2">2 · Competitivo</option>
              <option value="3">3 · Experto</option>
            </select></label>
            <label class="cr4-check" data-g-option-edit><input type="checkbox" data-edit-guided-g>
              <span data-edit-g-label>COMPETIR CONTRA EXPERTOS BÉZIER + DADOS · DEV</span></label>
            <button type="button" data-apply>APLICAR CAMBIOS</button>
          </div>
          <div class="cr4-actions">
            <button type="button" data-ready class="cr4-primary">ESTOY LISTO</button>
            <button type="button" data-start class="cr4-secondary" hidden>INICIAR CARRERA · BETA</button>
            <button type="button" data-leave>ABANDONAR PISTA</button>
          </div>
        </div>
        <p class="cr4-note" data-rosterstatus></p>
        <p class="cr4-note cr4-note--warning" data-race-warning>La salida de carrera 4P
          requiere el modo experimental y no otorga premios ni récords.</p>
      </div>
      <footer>CRAFT RACE STUDIO · SOLO DEV · SIN PREMIOS NI RÉCORDS</footer>
    </div>`;
  document.body.append(root);
  const $=selector=>root.querySelector(selector);
  const classicButton=$('[data-classic]');
  const addOptions=(selector,choices,selected)=>{
    const select=$(selector);
    for(const item of choices){
      const opt=document.createElement('option');
      opt.value=item.id;opt.textContent=item.name;select.append(opt);
    }
    select.value=selected;
  };
  for(const selector of ['[data-select-track]','[data-edit-track]'])
    addOptions(selector,trackChoices,track);
  for(const selector of ['[data-select-car]','[data-join-car]','[data-edit-car]'])
    addOptions(selector,carChoices,car);
  let gSupported=false;
  const syncGuidedAvailability=()=>{
    const selectedTrack=$('[data-select-track]').value;
    gSupported=isLive4GuidedGSupported({trackId:selectedTrack,dev:race4Enabled,aiDifficulty:3});
    $('[data-g-option]').hidden=!gSupported;
    $('[data-g-label]').textContent='COMPETIR CONTRA IA EXPERTO · BÉZIER + DADOS · '+guidedGTrackLabel(selectedTrack)+' · DEV';
    $('[data-guided-g]').disabled=!gSupported;
    $('[data-g-howto]').hidden=!gSupported;
    if(!gSupported)$('[data-guided-g]').checked=false;
    $('[data-track]').textContent=getTrackPublicName(selectedTrack);
    const editSupported=isLive4GuidedGSupported({
      trackId:$('[data-edit-track]').value,dev:race4Enabled,aiDifficulty:3});
    $('[data-g-option-edit]').hidden=!editSupported;
    $('[data-edit-g-label]').textContent='COMPETIR CONTRA IA EXPERTO · BÉZIER + DADOS · '+guidedGTrackLabel($('[data-edit-track]').value)+' · DEV';
    $('[data-edit-guided-g]').disabled=!editSupported;
    if(!editSupported)$('[data-edit-guided-g]').checked=false;
  };
  $('[data-select-track]').addEventListener('change',()=>{
    syncGuidedAvailability();
    // The authoring circuit's explicit option remains reversible: uncheck G
    // to race with the original level-3 expert planner.
    if(gSupported){
      $('[data-guided-g]').checked=true;
      $('[data-ai]').value='3';
      $('[data-fill]').checked=true;
    }
  });
  $('[data-edit-track]').addEventListener('change',syncGuidedAvailability);
  syncGuidedAvailability();
  $('[data-guided-g]').checked=gSupported;
  if(gSupported)$('[data-ai]').value='3';
  $('[data-guided-g]').addEventListener('change',()=>{
    if($('[data-guided-g]').checked){$('[data-ai]').value='3';$('[data-fill]').checked=true;}
  });
  $('[data-ai]').addEventListener('change',()=>{
    if($('[data-ai]').value!=='3')$('[data-guided-g]').checked=false;
  });
  $('[data-edit-guided-g]').addEventListener('change',()=>{
    if($('[data-edit-guided-g]').checked){$('[data-edit-ai]').value='3';$('[data-edit-fill]').checked=true;}
  });
  $('[data-edit-ai]').addEventListener('change',()=>{
    if($('[data-edit-ai]').value!=='3')$('[data-edit-guided-g]').checked=false;
  });
  classicButton.hidden=typeof onOpenClassic!=='function';
  $('[data-director]').hidden=!race4Enabled||!!field;
  if(field){
    $('[data-select-track]').value=FIELD_TRACK;
    $('[data-capacity]').value='2';$('[data-laps]').value='5';$('[data-fill]').checked=false;
    for(const selector of ['[data-select-track]','[data-capacity]','[data-laps]','[data-fill]','[data-ai]'])
      $(selector).disabled=true;
    $('[data-g-option]').hidden=true;
    $('[data-g-howto]').hidden=true;
    $('[data-director]').closest('.cr4-director-entry').hidden=true;
    $('[data-apply]').hidden=true;
    const visual=field===FIELD_VISUAL;
    $('.cr4-title h2').textContent=visual?'PREDISYNC · BETA VISUAL':'FIELD TEST 001';
    $('.cr4-header p').textContent='KARTING TENERIFE · 2 PILOTOS · 5 VUELTAS'+(visual?'':' · MODO SOMBRA');
    $('[data-status]').textContent=visual
      ?'La beta ajusta solo el coche rival en pantalla si faltan datos. No modifica la carrera.'
      :'Captura local voluntaria. La prueba no cambia el coche visible ni la conexión real.';
    const label=document.createElement('label');
    label.textContent='PrediSync · Selecciona el archivo privado en este móvil ';
    const file=document.createElement('input');file.type='file';file.accept='.js,application/javascript,text/javascript';
    const state=document.createElement('small');state.setAttribute('role','status');
    const readyCopy=()=>visual?'PrediSync '+fieldWorkerVersion()+' listo para la prueba visual. El archivo queda en este móvil.'
      :'PrediSync '+fieldWorkerVersion()+' listo en sombra. El archivo queda en este móvil.';
    state.textContent=fieldWorkerVersion()?readyCopy()
      :visual?'Sin archivo: interpolación de CraftRace.':'Sin archivo: solo telemetría y comparación posterior.';
    let verification=0;
    file.onchange=async()=>{
      const request=++verification;
      state.textContent='Verificando el archivo…';
      try{
        const ok=await selectFieldWorker(file.files?.[0]);
        if(request===verification)state.textContent=ok?readyCopy():'Archivo no válido. Se mantendrá la interpolación de CraftRace.';
      }catch{if(request===verification)state.textContent='No se pudo leer el archivo. Se mantendrá la interpolación de CraftRace.';}
    };
    label.append(file,state);
    $('[data-status]').after(label);
  }
  let closed=false,loading=false,room=null,identity=null,monitor=null,hydrated=false,launching=false;
  const aiSelectionsByTrack=new Map();
  const getAiSelection=trackId=>{
    if(!aiSelectionsByTrack.has(trackId))
      aiSelectionsByTrack.set(trackId,readLive4AiSelections(trackId));
    return aiSelectionsByTrack.get(trackId);
  };
  $('[data-race-warning]').textContent=race4Enabled
    ?'CARRERA 4P EXPERIMENTAL · NO HOMOLOGADA · sin monedas ni récords. Comprueba primero la conexión.'
    :'Parrilla de pruebas. La carrera solo puede iniciarse desde el enlace DEV con race4=1.';
  const say=msg=>{if(!closed)$('[data-status]').textContent=msg;};
  const setBusy=on=>{
    loading=on;
    for(const b of root.querySelectorAll('[data-create],[data-director],[data-join],[data-apply],[data-ready],[data-leave],[data-start]'))
      b.disabled=on;
    if(!on&&room?.state!=='waiting')$('[data-ready]').disabled=true;
  };
  const syncOptions=s=>{
    if(hydrated)return;
    $('[data-edit-track]').value=s.track_id;
    $('[data-edit-car]').value=s.car_id;
    $('[data-edit-capacity]').value=String(s.capacity);
    $('[data-edit-fill]').checked=Boolean(s.fill_ai);
    $('[data-edit-ai]').value=String(s.ai_difficulty);
    syncGuidedAvailability();
    $('[data-edit-guided-g]').checked=!$('[data-g-option-edit]').hidden&&
      hasLive4GuidedGForRoom(s.id);
    hydrated=true;
  };
  const update=(s,grid)=>{
    if(closed||!room||s.id!==room.id)return;
    room=s;
    classicButton.hidden=true;
    const host=s.host_id===identity.id;
    $('[data-roomcode]').textContent=s.code;
    $('[data-rules]').textContent=getTrackPublicName(s.track_id)+' · '+s.laps+(s.laps===1?' VUELTA':' VUELTAS');
    $('[data-host-settings]').hidden=!host||s.state!=='waiting';
    syncOptions(s);
    const row=$('[data-seats]');
    // Host-only G analysis: independent identities, preserved by circuit for
    // rematches. Multi-human rooms keep server-seed names on every device
    // until a server-synchronized selection protocol is available.
    const canSelectAi=Boolean(race4Enabled&&host&&s.state==='waiting'&&
      s.members.length===1&&s.fill_ai&&s.ai_difficulty===3&&
      isLive4GuidedGSupported({trackId:s.track_id,dev:race4Enabled,aiDifficulty:3})&&
      hasLive4GuidedGForRoom(s.id));
    const aiSeats=grid.seats.filter(seat=>seat.kind==='ai').map(seat=>seat.index);
    const prefs=canSelectAi?getAiSelection(s.track_id):{};
    const actualPilots=canSelectAi?resolveLive4AiPilots(
      s.ai_identity_seed||s.id,aiSeats,prefs):{};
    // Polling the lobby every 1.2 seconds must NOT close an open native
    // dropdown on iPhone. Only rebuild when seat or selection data changes.
    const seatSignature=JSON.stringify({
      seats:grid.seats.map(seat=>[seat.index,seat.kind,seat.playerId,
        seat.online,seat.ready,seat.difficulty]),
      members:s.members.map(member=>[member.player_id,member.nick]),
      canSelectAi,prefs,aiPilots:Object.values(actualPilots).map(p=>p.id)
    });
    if(row.dataset.signature!==seatSignature){
      row.dataset.signature=seatSignature;
      row.replaceChildren();
      for(const seat of grid.seats){
        const card=document.createElement('article');
        card.className='cr4-seat cr4-seat--'+seat.kind;
        const label=document.createElement('small');
        label.textContent='PLAZA '+(seat.index+1);card.append(label);
        const pilot=actualPilots[seat.index];
        const status=document.createElement('span');
        if(seat.kind==='ai'&&canSelectAi&&pilot){
          const select=document.createElement('select');
          select.className='cr4-ai-pilot-select';
          select.setAttribute('aria-label','Seleccionar IA en plaza '+(seat.index+1));
          const automatic=document.createElement('option');
          automatic.value='';
          automatic.textContent='AUTO · '+pilot.name+' · ELO '+pilot.elo;
          select.append(automatic);
          for(const choice of LIVE4_AI_CHOICES){
            const option=document.createElement('option');
            option.value=choice.id;
            option.textContent=choice.name+' · ELO '+choice.elo+
              ' · '+choice.style+' · dado 5–6 '+live4PilotHighRollChance(choice)+'%';
            option.disabled=Object.entries(prefs).some(([other,id])=>
              Number(other)!==seat.index&&id===choice.id);
            select.append(option);
          }
          select.value=prefs[seat.index]||'';
          select.addEventListener('change',()=>{
            try{
              const next=chooseLive4AiSeat(getAiSelection(s.track_id),seat.index,select.value);
              aiSelectionsByTrack.set(s.track_id,next);
              const saved=saveLive4AiSelections(s.track_id,next);
              update(s,grid);
              say(saved?'Piloto seleccionado para esta pista y próximas revanchas.'
                :'Piloto elegido para esta sesión. El navegador no permite guardar la preferencia.');
            }catch(error){say(error.message);select.value=prefs[seat.index]||'';}
          });
          card.append(select);
          status.textContent='ELO '+pilot.elo+' · '+pilot.style.toUpperCase()+
            ' · DADO 5–6: '+live4PilotHighRollChance(pilot)+'%';
          card.classList.add('cr4-seat--selectable');
        }else{
          const name=document.createElement('strong');
          name.textContent=seat.kind==='human'
            ?live4SeatName({seat:seat.index,kind:'human',player_id:seat.playerId},
              s.members,s.ai_identity_seed||s.id)
            :seat.kind==='ai'
              ?live4SeatName({seat:seat.index,kind:'ai',difficulty:seat.difficulty},
                s.members,s.ai_identity_seed||s.id)
              :'LIBRE';
          card.append(name);
          status.textContent=seat.kind==='human'
            ?seat.online?(seat.ready?'LISTO':'CONECTADO'):'SIN CONEXIÓN'
            :seat.kind==='ai'?'PILOTO IA · ELO PROVISIONAL':'ESPERANDO INVITACIÓN';
        }
        card.append(status);row.append(card);
      }
    }
    const me=s.members.find(m=>m.player_id===identity.id);
    $('[data-ready]').disabled=loading||s.state!=='waiting';
    $('[data-ready]').textContent=me?.ready?'CANCELAR LISTO':'ESTOY LISTO';
    $('[data-start]').hidden=!(race4Enabled&&host&&s.state==='waiting');
    const needsReturningRivals=Boolean(initialRoom?.id)&&
      s.members.length<Math.max(1,Number(rematchExpectedHumans)||1);
    $('[data-start]').disabled=loading||!grid.canStart||needsReturningRivals;
    if(host&&isLive4GuidedGSupported({trackId:s.track_id,dev:race4Enabled,aiDifficulty:3})&&
       hasLive4GuidedGForRoom(s.id)&&s.ai_difficulty===3&&s.fill_ai)
      $('[data-rules]').textContent+=' · IA G BÉZIER + DADOS';
    $('[data-rosterstatus]').textContent=needsReturningRivals
      ?'REVANCHA · ESPERANDO A LOS '+Math.max(1,Number(rematchExpectedHumans)||1)+
        ' PILOTOS HUMANOS ANTERIORES ('+s.members.length+' CONFIRMADOS)'
      :grid.canStart
      ?'PARRILLA PREPARADA · '+grid.humanCount+' HUMANO(S) + '+grid.aiCount+' IA'
      :'PARA SALIR: MÍNIMO 2 PILOTOS Y TODOS LOS HUMANOS LISTOS Y CONECTADOS';
    if(s.state!=='waiting')say('La parrilla de esta pista ya fue bloqueada.');
  };
  const disconnect=()=>{
    monitor?.stop();monitor=null;room=null;hydrated=false;
    if(!closed){$('[data-room]').hidden=true;$('[data-entry]').hidden=false;
      classicButton.hidden=typeof onOpenClassic!=='function';}
  };
  const dispose=()=>{
    if(closed)return;closed=true;monitor?.stop();root.remove();
    scene?.events?.off?.('shutdown',dispose);
    document.removeEventListener('keydown',escape);
  };
  const close=()=>{dispose();onExit?.();};
  const escape=e=>{if(e.key==='Escape')close();};
  $('[data-close]').addEventListener('click',close);
  classicButton.addEventListener('click',()=>{
    if(closed||room||typeof onOpenClassic!=='function')return;
    dispose();onOpenClassic();
  });
  document.addEventListener('keydown',escape);
  scene?.events?.once?.('shutdown',dispose);
  const hostCarId=s=>{
    const selected=$('[data-join-car]').value;
    // The room host chooses the shared race car; guests may keep their own
    // unlocked car. None can select a car they do not own.
    return s.host_id===identity?.id
      ?(carChoices.some(c=>c.id===s.car_id)?s.car_id:car)
      :(carChoices.some(c=>c.id===selected)?selected:car);
  };
  const launch=(s)=>{
    if(isSoloRallyTrack(s?.track_id)){say('Este tramo solo admite contrarreloj individual.');return;}
    if(closed||launching||!race4Enabled||
       !['countdown','racing'].includes(s?.state)||
       !Array.isArray(s.locked_roster))return;
    const seat=s.members?.find(m=>m.player_id===identity?.id)?.seat;
    if(!Number.isInteger(seat)||seat<0||seat>3)return;
    // The server retains the same member seat for reconnection. The room TTL
    // (enforced by snapshot/join RPC) is the real validity limit; a 30-second
    // client guard would incorrectly strand pilots after a network drop.
    launching=true;
    const eligibleSelectedG=s.host_id===identity.id&&s.fill_ai===true&&
      s.ai_difficulty===3&&s.locked_roster.filter(x=>x.kind==='human').length===1&&
      isLive4GuidedGSupported({trackId:s.track_id,dev:race4Enabled,aiDifficulty:3})&&
      hasLive4GuidedGForRoom(s.id);
    const pilots=eligibleSelectedG?resolveLive4AiPilots(
      s.ai_identity_seed||s.id,
      s.locked_roster.filter(x=>x.kind==='ai').map(x=>x.seat),
      getAiSelection(s.track_id)):null;
    stageLive4RaceSession(s,identity,resolvedLive4AiPilotIds(pilots));
    dispose();
    const localCar=hostCarId(s);
    scene.scene.start('race',{
      carId:localCar,trackKey:s.track_id,gameMode:'online',liveV2RoomId:s.id,
      liveStartAt:Number.isFinite(s.start_at_ms)?s.start_at_ms:null,liveGridSlot:seat,testMode:false
    });
  };
  const enter=async result=>{
    if(field&&!fieldRoom(result))throw Error('La sala no corresponde a Field Test 001.');
    if(isSoloRallyTrack(result?.track_id))throw Error('Este tramo solo admite contrarreloj individual.');
    room=result;identity=await liveIdentity();
    if(closed)return;
    if(!result?.members?.some(m=>m.player_id===identity.id))throw Error('No perteneces a esta pista');
    $('[data-entry]').hidden=true;$('[data-room]').hidden=false;
    const {liveV2Grid}=await import('../online/craftraceLiveV2Roster.js');
    update(result,liveV2Grid(result));
    monitor=new CrafRaceLiveV2LobbyMonitor(result.id,{
      onSnapshot:(snapshot,grid)=>{
        update(snapshot,grid);
        if(snapshot.state==='countdown'||snapshot.state==='racing')launch(snapshot);
      },
      onError:e=>say('Comprobando conexión… '+e.message)
    });
    monitor.start();say('Pista conectada. Invita a más pilotos con el código.');
  };
  const action=async(task)=>{
    if(loading||closed)return;
    setBusy(true);
    try{await task();}catch(e){say(liveV2ErrorMessage(e));}
    finally{if(!closed)setBusy(false);}
  };
  $('[data-director]').addEventListener('click',()=>{
    if(closed||loading||!race4Enabled)return;
    const laps=Number($('[data-laps]').value);
    const difficulty=Number($('[data-director-ai]').value);
    if(![1,3,5,10,20].includes(laps)||![1,2,3].includes(difficulty))return;
    // This separate selector defaults to Expert; online hosts keep level 2
    // as their own existing default. No Supabase room/seat is created.
    dispose();
    scene.scene.start('race',{
      carId:$('[data-select-car]').value,trackKey:$('[data-select-track]').value,gameMode:'director',testMode:true,
      directorPreview:true,directorLaps:laps,directorAiDifficulty:difficulty
    });
  });
  $('[data-create]').addEventListener('click',()=>void action(async()=>{
    const s=await createLiveV2Lobby({
      trackId:$('[data-select-track]').value,carId:$('[data-select-car]').value,
      laps:Number($('[data-laps]').value),
      physicsVersion:1,direction:'forward'
    },{
      capacity:Number($('[data-capacity]').value),
      fillWithAi:$('[data-fill]').checked,aiDifficulty:Number($('[data-ai]').value)
    });
    setLive4GuidedGForRoom(s.id,gSupported&&$('[data-guided-g]').checked&&
      $('[data-ai]').value==='3'&&$('[data-fill]').checked);
    await enter(s);
  }));
  $('[data-code]').addEventListener('input',()=>{
    $('[data-code]').value=$('[data-code]').value.toUpperCase().replace(/[^ABCDEFGHJKLMNPQRSTUVWXYZ23456789]/g,'');
  });
  $('[data-join]').addEventListener('click',()=>void action(async()=>{
    await enter(await joinLiveV2Lobby($('[data-code]').value.trim().toUpperCase()));
  }));
  $('[data-copy]').addEventListener('click',async()=>{
    if(!room?.code)return;
    try{await navigator.clipboard.writeText(room.code);
      say('Código copiado. Envíalo a tus rivales.');}
    catch{say('Mantén pulsado el código para copiarlo.');}
  });
  $('[data-apply]').addEventListener('click',()=>void action(async()=>{
    if(!room||field)return;
    let state=await configureLiveV2Lobby(room.id,{
      capacity:Number($('[data-edit-capacity]').value),
      fillWithAi:$('[data-edit-fill]').checked,
      aiDifficulty:Number($('[data-edit-ai]').value)
    });
    const venueTrack=$('[data-edit-track]').value,venueCar=$('[data-edit-car]').value;
    if(venueTrack!==state.track_id||venueCar!==state.car_id)
      state=await setLiveV2Venue(room.id,venueTrack,venueCar);
    hydrated=false;
    setLive4GuidedGForRoom(room.id,isLive4GuidedGSupported({
      trackId:state.track_id,dev:race4Enabled,aiDifficulty:3})&&
      $('[data-edit-guided-g]').checked&&state.ai_difficulty===3&&state.fill_ai===true);
    const {liveV2Grid}=await import('../online/craftraceLiveV2Roster.js');
    await update(state,liveV2Grid(state));
    say('Cambios aplicados. Los pilotos deben confirmar de nuevo.');
  }));
  $('[data-start]').addEventListener('click',()=>void action(async()=>{
    if(!room||!race4Enabled||room.host_id!==identity?.id||
      (initialRoom?.id&&room.members.length<Math.max(1,Number(rematchExpectedHumans)||1)))return;
    if(field&&(!fieldRoom(room)||room.members.length!==2))throw Error('La prueba necesita dos pilotos humanos.');
    say(field?'Preparando la salida de los dos pilotos…':'Preparando la salida de los cuatro pilotos…');
    const state=await startLiveV2Lobby(room.id);
    launch(state);
  }));
  $('[data-ready]').addEventListener('click',()=>void action(async()=>{
    if(!room||!identity)return;
    const me=room.members.find(m=>m.player_id===identity.id);
    const state=await setReadyLiveV2Lobby(room.id,!me?.ready);
    const {liveV2Grid}=await import('../online/craftraceLiveV2Roster.js');
    await update(state,liveV2Grid(state));
    say(!me?.ready?'Preparado. Esperando al resto de pilotos.':'Preparación cancelada.');
  }));
  $('[data-leave]').addEventListener('click',()=>void action(async()=>{
    if(!room)return;
    const host=room.host_id===identity?.id;
    if(!confirm(host?'¿Cerrar la pista para todos los pilotos?':'¿Abandonar y liberar tu plaza?'))return;
    const state=await leaveLiveV2Lobby(room.id);
    if(state.rejoinable){say('Puedes volver con el mismo código. Tu plaza está reservada.');return;}
    disconnect();say(host?'Pista cerrada.':'Has abandonado la pista.');
  }));
  // Authenticated rematches arrive as new waiting rooms. Only prior
  // participants may enter through the server-authorized accept RPC.
  if(initialRoom?.id&&Array.isArray(initialRoom.members))
    void enter(initialRoom).catch(e=>say('No se pudo abrir la revancha: '+e.message));
  return dispose;
}
