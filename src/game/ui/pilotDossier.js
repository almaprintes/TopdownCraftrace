import {getPilotProfile,setPilotName} from '../social/pilotProfile.js';
import {getMyCraftStudioAccount,getMyRaceControlProfile,hasSavedRaceControlSession,listAvailableStudioAvatars,chooseMyStudioAvatar} from '../online/raceControlOnline.js';
import {loadPlayerStatsPersisted} from '../stats/playerStats.js';
import {readPersonalCircuitRecords} from '../stats/localRaceRecords.js';
import {rallyStageEdition,readRallyStageBests} from '../stats/rallyStageRecords.js';
import {partitionSelectorTracks} from '../tracks/trackSelectorRallyGroups.js';
import {mountLapChallengeShare} from './lapChallengeUi.js';
import {personalLapDetail} from '../stats/personalLapDetail.js';
import {carPreviewCandidates,attachCarPreviewFallback} from './carPreviewAssets.js';
import {readCurrentPlayerAiElo,hydrateAiCareer} from '../ai/aiPilotCareer.js';
import {currentAiCareerScope} from '../ai/aiPilotCareerScope.js';
import './pilot-dossier.css';
import './app-header.css';

const ID='tdr-pilot-dossier';
const catalogBase='https://almaprintes.github.io/TopdownCraftrace/studio-assets/avatars/';
const rawBase='https://raw.githubusercontent.com/almaprintes/TopdownCraftrace/main/studio/assets/avatars/';
const pad=(n,length=2)=>String(n).padStart(length,'0');
const timeLabel=ms=>`${Math.floor(ms/60000)}:${pad(Math.floor(ms/1000)%60)}.${pad(ms%1000,3)}`;

function renderLapDetail(card,record,catalog,tx,en){
  const stage=record.stageRecord;
  const detail=stage?{carId:stage.carId,recordedAt:stage.recordedAt,
    sectorsMs:[stage.s1,stage.s2-stage.s1,stage.timedMs-stage.s2],penaltyMs:stage.penaltyMs}:personalLapDetail(record);
  const create=(tag,cls,label)=>{
    const el=document.createElement(tag);if(cls)el.className=cls;if(label)el.textContent=label;return el;
  };
  const top=create('div','pd-lap-top'),art=create('div','pd-lap-art');
  const emblem=create('span',null,'🏁');emblem.setAttribute('aria-hidden','true');
  art.append(emblem);
  const info=create('div','pd-lap-info');
  info.append(create('p','pd-kicker',record.historical?tx('MARCA HISTÓRICA','HISTORICAL TIME'):
    stage?tx('RÉCORD PERSONAL DE TRAMO','PERSONAL STAGE RECORD'):tx('VUELTA RÉCORD','PERSONAL BEST LAP')));
  const id=detail?.carId;
  const spec=id&&Object.hasOwn(catalog,id)?catalog[id]:null;
  info.append(create('strong',null,spec?.name||id||tx('Coche no guardado','Car not recorded')));
  if(detail?.recordedAt&&detail.recordedAt>=946684800000){
    const date=new Date(detail.recordedAt);
    const value=create('time','pd-lap-date',new Intl.DateTimeFormat(en?'en':'es',{dateStyle:'medium'}).format(date));
    value.dateTime=date.toISOString();info.append(value);
  }
  if(spec){
    const image=create('img');image.alt='';image.decoding='async';image.hidden=true;
    art.append(image);
    const paths=carPreviewCandidates(id,spec);
    const sorted=[...paths.filter(url=>url.includes('/cars/lobby/')),...paths.filter(url=>!url.includes('/cars/lobby/'))];
    attachCarPreviewFallback(image,sorted,{onLoad:()=>{emblem.hidden=true;},onExhausted:()=>{emblem.hidden=false;}});
  }
  top.append(art,info);card.append(top);
  const values=detail?.sectorsMs||[];
  if(values.length){
    const sectors=create('dl','pd-lap-sectors');sectors.setAttribute('aria-label',tx('Tiempos por sector','Sector times'));
    values.forEach((value,i)=>{
      const cell=create('div','pd-lap-sector');
      const term=create('dt',null,tx('SECTOR ','SECTOR ')+(i+1));
      const data=create('dd',null,value==null?'—':timeLabel(value));
      if(value==null)data.setAttribute('aria-label',tx('No guardado','Not recorded'));
      cell.append(term,data);sectors.append(cell);
    });
    card.append(sectors);
  }
  if(values.length===0||values.includes(null)){
    card.append(create('p','pd-lap-note',values.length
      ?tx('Algunos parciales no se guardaron en esta vuelta.','Some sector times were not recorded for this lap.')
      :tx('Esta vuelta se guardó sin parciales.','No sector times were recorded for this lap.')));
  }
  if(detail?.penaltyMs>0)card.append(create('p','pd-lap-penalty',
    tx('Penalización: +','Penalty: +')+timeLabel(detail.penaltyMs)));
  if(stage){
    card.append(create('p','pd-lap-note',record.historical
      ?tx('Conservada de otra revisión. No se compara con el trazado actual.','Kept from a previous revision. Not compared with the current route.')
      :tx('Marca personal del trazado actual. No publicada en un ranking.','Personal best on the current route. Not published to a leaderboard.')));
  }else if(!record.historical)mountLapChallengeShare(card,record,detail);
}

function portraitSources(account){
  const filename=account?.catalogUrl?.startsWith(catalogBase)?account.catalogUrl.slice(catalogBase.length):'';
  if(/^(?:avatar_[0-9]{2,4}|founder_[a-z0-9_]+)\.webp$/.test(filename))return [rawBase+filename,catalogBase+filename];
  if(['webp','png','jpg'].some(ext=>account?.avatarPath===account?.id+'/pilot.'+ext))
    return ['https://juukbnkjboiazqggqcyv.supabase.co/storage/v1/object/public/craft-avatars/'+account.avatarPath];
  return [];
}

export function openPilotDossier({en=false,trackCatalog={},carCatalog={},onAccount,onStats,onReturn,initialScroll}={}){
  const existing=document.getElementById(ID);
  if(existing?.open)return ()=>existing.close();
  const tx=(es,eng)=>en?eng:es;
  const dialog=document.createElement('dialog');
  dialog.id=ID;dialog.setAttribute('aria-labelledby','tdr-pilot-dossier-title');
  dialog.innerHTML=`
    <div class="pd-shell">
      <header class="pd-top">
        <button type="button" class="tdr-app-back" data-pd-back autofocus>${tx('Volver','Back')}</button>
        <span class="pd-wordmark" id="tdr-pilot-dossier-title">${tx('Mi piloto','My driver')}</span>
        <button type="button" data-pd-account>${tx('Ajustes de cuenta','Account settings')}</button>
      </header>
      <main class="pd-content">
        <div class="pd-hero">
          <div class="pd-portrait">
            <img data-pd-image hidden alt="">
            <svg data-pd-crest viewBox="0 0 64 64" aria-hidden="true"><path d="M32 5 54 13V34c0 11-10 19-22 26C20 53 10 45 10 34V13z" fill="#19283a" stroke="#f8ae60" stroke-width="2"/><path d="M23 44V20m0 1c6-6 12 6 21 0v15c-9 6-15-6-21 0" fill="none" stroke="#ffba72" stroke-width="2.4" stroke-linecap="round"/><path d="M24 24h6v5h-6m6 0h6v5h-6m6-10h6v5h-6" fill="#ffba72"/></svg>
          </div>
          <div class="pd-identity">
            <p class="pd-kicker">${tx('CARNÉ DE PILOTO','DRIVER CARD')}</p>
            <h1 data-pd-name>${tx('Mi piloto','My driver')}</h1>
            <div class="pd-driver-meta">
              <p class="pd-status" data-pd-state role="status"></p>
              <p class="pd-elo"><span>${tx('Elo local','Local Elo')}</span> <strong data-pd-elo></strong></p>
            </div>
            <div class="pd-actions">
              <button type="button" data-pd-edit aria-expanded="false" aria-controls="pd-name-form">${tx('Editar nombre','Edit name')}</button>
              <button type="button" data-pd-avatar hidden aria-expanded="false" aria-controls="pd-avatar-panel">${tx('Cambiar avatar','Change avatar')}</button>
            </div>
            <form id="pd-name-form" data-pd-form hidden>
              <label for="pd-name-input">${tx('Nombre de piloto','Driver name')}</label>
              <div><input id="pd-name-input" maxlength="16" minlength="3" required autocomplete="nickname">
                <button type="submit">${tx('Guardar','Save')}</button></div>
              <p data-pd-edit-status role="status"></p>
            </form>
          </div>
        </div>
        <section id="pd-avatar-panel" class="pd-panel" data-pd-avatar-panel hidden>
          <h2>${tx('Avatares','Avatars')}</h2><p data-pd-avatar-status role="status"></p><div class="pd-avatars" data-pd-avatars></div>
        </section>
        <section aria-label="${tx('Progreso en este dispositivo','Progress on this device')}" class="pd-metrics">
          <div><strong data-pd-km>—</strong><span>${tx('Kilómetros recorridos','Kilometers driven')}</span></div>
          <div><strong data-pd-races>—</strong><span>${tx('Carreras iniciadas','Races started')}</span></div>
          <div><strong data-pd-marks>—</strong><span>${tx('Pistas con marca','Tracks with a time')}</span></div>
        </section>
        <div class="pd-panels">
          <section class="pd-panel pd-marks">
            <header><div><p class="pd-kicker">${tx('EN ESTE DISPOSITIVO','ON THIS DEVICE')}</p><h2>${tx('Mis marcas','Personal bests')}</h2></div>
              <button type="button" data-pd-stats>${tx('Ver estadísticas','See statistics')}</button></header>
            <ul data-pd-records></ul><p data-pd-empty hidden>${tx('Tus mejores tiempos aparecerán aquí al registrar una marca válida.','Your best times appear here when you record a valid run.')}</p>
          </section>
          <section class="pd-panel pd-honors">
            <p class="pd-kicker">${tx('RETOS Y CAMPEONATOS','CHALLENGES AND CHAMPIONSHIPS')}</p>
            <h2>${tx('Palmarés','Honors')}</h2>
            <p>${tx('Aquí quedarán tus victorias, podios y clasificaciones oficiales cuando estén disponibles los campeonatos.','Your official wins, podiums and standings will appear here when championships are available.')}</p>
          </section>
        </div>
      </main>
    </div>`;
  const q=(sel)=>dialog.querySelector(sel);
  const local=getPilotProfile();
  const name=q('[data-pd-name]'),state=q('[data-pd-state]'),img=q('[data-pd-image]'),crest=q('[data-pd-crest]');
  const back=q('[data-pd-back]'),form=q('[data-pd-form]'),input=q('#pd-name-input'),edit=q('[data-pd-edit]');
  const avatarButton=q('[data-pd-avatar]'),avatarPanel=q('[data-pd-avatar-panel]'),avatarStatus=q('[data-pd-avatar-status]');
  let account=null, avatarRequest=0, linked=false, disposed=false, changingAvatar=false, edited=false;
  const open=()=>dialog.isConnected&&dialog.open;
  const updateName=value=>{name.textContent=value||tx('Mi piloto','My driver');input.value=value||'';};
  updateName(local.name);
  q('[data-pd-elo]').textContent=String(readCurrentPlayerAiElo(currentAiCareerScope()));
  const eloScope=currentAiCareerScope();
  void hydrateAiCareer(eloScope).then(()=>{
    if(open()&&currentAiCareerScope()===eloScope)q('[data-pd-elo]').textContent=String(readCurrentPlayerAiElo(eloScope));
  });
  const fmt=new Intl.NumberFormat(en?'en':'es',{maximumFractionDigits:1});
  const stats=loadPlayerStatsPersisted();
  const stages=Object.values(trackCatalog).filter(t=>rallyStageEdition(t?.id||t?.key));
  const {groups:rallies}=partitionSelectorTracks(stages);
  const rallyName=new Map(rallies.flatMap(rally=>rally.indices.map(i=>[stages[i].id||stages[i].key,rally.name])));
  const stageBests=readRallyStageBests().map(stage=>({
    trackId:stage.trackId,bestLapMs:stage.elapsedMs,bestCarId:stage.carId,recordedAt:stage.recordedAt,
    stageRecord:stage,historical:stage.recordState==='historical',
  }));
  const records=[...readPersonalCircuitRecords().map(row=>({...row,historical:!!rallyStageEdition(row.trackId)})),...stageBests]
    .filter(row=>Number.isSafeInteger(row.bestLapMs)&&row.bestLapMs>0&&Object.hasOwn(trackCatalog,row.trackId))
    .sort((a,b)=>Number(a.historical)-Number(b.historical)||b.recordedAt-a.recordedAt||a.trackId.localeCompare(b.trackId));
  q('[data-pd-km]').textContent=fmt.format(stats.totalMeters/1000)+' km';
  q('[data-pd-races]').textContent=fmt.format(Object.values(stats.cars).reduce((n,car)=>n+car.races,0));
  q('[data-pd-marks]').textContent=fmt.format(new Set(records.map(row=>row.trackId)).size);
  q('[data-pd-empty]').hidden=records.length>0;
  const recordList=q('[data-pd-records]');
  let expanded=null;
  for(const record of records){
    const row=document.createElement('li'),labels=document.createElement('span'),circuit=document.createElement('strong');
    const car=document.createElement('small'),time=document.createElement('time');
    row.dataset.pdTrack=record.trackId;
    circuit.textContent=trackCatalog[record.trackId]?.name||record.trackId;
    const carName=carCatalog[record.bestCarId]?.name||record.bestCarId||'';
    car.textContent=[rallyName.get(record.trackId),carName,record.historical?tx('Histórica','Historical'):null].filter(Boolean).join(' · ');
    if(record.stageRecord)row.dataset.pdStageRecord=record.stageRecord.recordState;
    time.textContent=timeLabel(record.bestLapMs);time.dateTime='PT'+record.bestLapMs/1000+'S';
    const button=document.createElement('button'),card=document.createElement('div'),action=document.createElement('span');
    button.type='button';button.className='pd-record-toggle';button.setAttribute('aria-expanded','false');
    card.id='pd-lap-'+recordList.childElementCount;card.className='pd-lap-detail';card.hidden=true;
    button.setAttribute('aria-controls',card.id);
    action.className='pd-record-side';
    const chevron=document.createElement('i');chevron.className='pd-record-chevron';chevron.setAttribute('aria-hidden','true');
    action.append(time,chevron);labels.append(circuit,car);button.append(labels,action);row.append(button,card);recordList.append(row);
    button.addEventListener('click',()=>{
      const next=card.hidden;
      if(expanded){expanded.card.hidden=true;expanded.button.setAttribute('aria-expanded','false');expanded=null;}
      if(next){
        if(!card.hasChildNodes())renderLapDetail(card,record,carCatalog,tx,en);
        card.hidden=false;button.setAttribute('aria-expanded','true');expanded={button,card};
        // Reveal the attached card while keeping its result under the sticky header.
        const top=dialog.querySelector('.pd-top').getBoundingClientRect().bottom+6;
        const spaceAbove=button.getBoundingClientRect().top-top;
        const overflowBelow=card.getBoundingClientRect().bottom-dialog.getBoundingClientRect().bottom+8;
        if(spaceAbove<0)dialog.scrollTop+=spaceAbove;
        else if(overflowBelow>0)dialog.scrollTop+=Math.min(spaceAbove,overflowBelow);
      }
    });
  }
  function showPortrait(){
    img.hidden=true;crest.hidden=false;img.removeAttribute('src');
    const sources=portraitSources(account);
    img.onload=()=>{img.hidden=false;crest.hidden=true;};
    img.onerror=()=>{if(sources.length)img.src=sources.shift();else {img.hidden=true;crest.hidden=false;}};
    if(sources.length)img.src=sources.shift();
  }
  const close=()=>{if(dialog.open)dialog.close();dispose();};
  function dispose(){
    if(disposed)return;disposed=true;avatarRequest++;dialog.remove();onReturn?.();
  }
  back.addEventListener('click',close);
  dialog.addEventListener('close',dispose);
  const openChild=fn=>{
    const scroll=q('.pd-content')?.scrollTop||0;close();fn?.(scroll);
  };
  q('[data-pd-account]').addEventListener('click',()=>openChild(onAccount));
  q('[data-pd-stats]').addEventListener('click',()=>openChild(onStats));
  function hideAvatars(){
    avatarRequest++;avatarPanel.hidden=true;avatarButton.setAttribute('aria-expanded','false');
  }
  edit.addEventListener('click',()=>{
    form.hidden=!form.hidden;edit.setAttribute('aria-expanded',String(!form.hidden));
    if(!form.hidden){hideAvatars();input.focus();}
  });
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    const label=q('[data-pd-edit-status]'),save=form.querySelector('button');
    if(save.disabled)return;
    save.disabled=true;label.textContent='';
    try{
      edited=true;const updated=await setPilotName(input.value);
      if(!open())return;
      updateName(updated.name);form.hidden=true;edit.setAttribute('aria-expanded','false');edit.focus();
    }catch(error){if(open())label.textContent=en?'The name could not be saved. Check it and try again.':String(error?.message||'No se pudo guardar el nombre.');}
    finally{save.disabled=false;}
  });
  async function loadAvatars(){
    const token=++avatarRequest;
    const list=q('[data-pd-avatars]');
    list.replaceChildren();avatarStatus.textContent=tx('Cargando avatares…','Loading avatars…');
    try{
      const models=await listAvailableStudioAvatars();
      if(!open()||token!==avatarRequest)return;
      avatarStatus.textContent='';
      for(const model of [{id:null,label:tx('Sin avatar','No avatar')},...models]){
        const tile=document.createElement('button');tile.type='button';
        tile.setAttribute('aria-pressed',String((account?.avatarId||null)===model.id));
        if(model.image_url){
          const icon=document.createElement('img');icon.alt='';icon.loading='lazy';icon.src=model.image_url;
          icon.addEventListener('error',()=>{icon.src=rawBase+model.image_url.split('/').pop();},{once:true});tile.append(icon);
        }
        const label=document.createElement('span');label.textContent=model.label;tile.append(label);
        tile.addEventListener('click',async()=>{
          if(changingAvatar)return;
          changingAvatar=true;list.querySelectorAll('button').forEach(button=>button.disabled=true);
          avatarStatus.textContent=tx('Guardando avatar…','Saving avatar…');
          try{
            await chooseMyStudioAvatar(model.id);
            window.dispatchEvent(new CustomEvent('tdr:studio-avatar-selected'));
            if(!open())return;
            account={...account,avatarId:model.id,catalogUrl:model.image_url||null,avatarPath:null};
            showPortrait();hideAvatars();avatarButton.focus();
          }catch{if(open())avatarStatus.textContent=tx('No se pudo cambiar el avatar. Inténtalo otra vez.','Could not update the avatar. Try again.');}
          finally{changingAvatar=false;list.querySelectorAll('button').forEach(button=>button.disabled=false);}
        });
        list.append(tile);
      }
    }catch{
      if(open()&&token===avatarRequest)avatarStatus.textContent=tx('No se pudo cargar el catálogo. Vuelve a abrirlo para reintentar.','Could not load avatars. Reopen to try again.');
    }
  }
  avatarButton.addEventListener('click',()=>{
    if(!linked)return;
    if(!avatarPanel.hidden){hideAvatars();return;}
    form.hidden=true;edit.setAttribute('aria-expanded','false');
    avatarPanel.hidden=false;avatarButton.setAttribute('aria-expanded','true');void loadAvatars();
  });
  document.body.append(dialog);dialog.showModal();
  if(Number.isFinite(initialScroll)&&initialScroll>0)requestAnimationFrame(()=>{const body=q('.pd-content');if(body)body.scrollTop=initialScroll;});
  const hasSession=hasSavedRaceControlSession();
  state.textContent=hasSession?tx('Comprobando identidad…','Checking account…'):tx('Piloto local','Local driver');
  if(hasSession) void getMyCraftStudioAccount().then(studio=>{
    if(!open())return;
    if(!studio){state.textContent=tx('Piloto local','Local driver');return;}
    account=studio;linked=true;avatarButton.hidden=false;
    state.textContent='CraftRace Studio';
    if(!edited&&form.hidden&&!getPilotProfile().name)updateName(studio.nickname);
    showPortrait();
    void getMyRaceControlProfile().then(profile=>{
      if(open()&&!edited&&form.hidden&&profile?.nick)updateName(profile.nick);
    }).catch(()=>{});
  }).catch(()=>{if(open())state.textContent=tx('No se pudo comprobar la cuenta','Could not check the account');});
  return close;
}
