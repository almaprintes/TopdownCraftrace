import {hydrateAiCareer} from '../ai/aiPilotCareer.js';
import {takeJinamarInvite} from '../online/jinamarRoomInvite.js';
import {canOpenJinamarOnline} from '../online/jinamarOnlineRace.mjs';
import {recoverCircuitWorkshop} from '../ai/circuitWorkshopRuntime.js';
import {currentAiCareerScope} from '../ai/aiPilotCareerScope.js';
import {consumeMenuEntry,normalizedProgramSetup} from '../navigation/gameNavigation.js';
import {mountIncomingLapChallenge} from '../ui/lapChallengeUi.js';
import { ISORA_RALLY_TRACK_ID, isSoloRallyTrack } from '../tracks/rallyDrivingProfile.js';
import '../ui/offlineAiSetup.css';
import '../ui/racingMenu.css';
import '../ui/app-header.css';
import {createTrack,hasTrack,TRACK_REGISTRY} from '../tracks/trackRegistry.js';
import {PUBLISHED_TRACK_IDS,isDevSelectableCircuit} from '../tracks/trackUnlocks.js';
import {CAR_SPECS} from '../cars/carSpecs.js';
import {makeLive4StartingGrid,live4CompactGridTrack} from '../online/craftraceLiveV2GridGeometry.js';
import { MenuScene as CurrentMenuScene } from './MenuSeasonScene.js';
import { t, getLanguage } from '../i18n/index.js';
import {IS_PROD_BUILD} from '../buildTarget.js';
import {makeOfflineFourRace,prepareOfflineFourLaunch,OFFLINE_FOUR_TRACKS,OFFLINE_FOUR_LAPS,OFFLINE_DEFAULT_CONTACT,OFFLINE_FULL_TRACKS,offlineFourUsesClassicGhost} from '../ai/offlineFourRace.js';
import {isCircuitDraftVenue} from '../ai/speedRingDraft.js';
import {selectedCircuitRaceId} from '../tracks/trackReverseVariant.js';

const MODE_KEY='tdr2:gameMode';
const BASE=import.meta.env.BASE_URL||'/';

const MODES=[
  {key:'timeattack',asset:'contrarreloj.webp'},
  {key:'ghost',asset:'fantasma.webp'},
  ...(IS_PROD_BUILD?[{key:'duel',asset:'duelo.webp'}]:[]),
  ...(!IS_PROD_BUILD?[{key:'offline-ai',asset:'race-ai-race.webp'}]:[])
];

const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));

export class MenuScene extends CurrentMenuScene {
  create(data){
    const invite=canOpenJinamarOnline(IS_PROD_BUILD)?takeJinamarInvite():null;
    this._entryOnlineInvite=invite;
    const program=consumeMenuEntry(this.sys.settings,data);
    this._entryGameProgram=invite?'online':program;
    this._entryOnlineRoom=this._entryGameProgram==='online'?data?.onlineRoom:null;
    this._focusModeSettings=this._entryGameProgram==='modes'&&data?.focusModeSettings===true;
    this._entryGameProgramSetup=normalizedProgramSetup(data?.programSetup);
    this._entryPilot=data?.openPilot===true?{scroll:Number(data?.pilotScroll)||0}:null;
    if(typeof super.create==='function')super.create(data);
    try{
      const started=Number(window.__tdrBootStartedAt)||performance.now();
      requestAnimationFrame(()=>requestAnimationFrame(()=>{
        const elapsedMs=Math.max(0,Math.round(performance.now()-started));
        window.__tdrBootLast={phase:'menu-ready',elapsedMs};
        window.dispatchEvent(new CustomEvent('tdr:bootphase',{detail:{phase:'menu-ready',elapsedMs}}));
        window.dispatchEvent(new CustomEvent('tdr:bootready'));
      }));
    }catch{}
    this._mountAripePilotLauncher();
    mountIncomingLapChallenge(this);
    this.events?.once?.('shutdown',()=>this._closeGameModeModal());
    this.events?.once?.('destroy',()=>this._closeGameModeModal());
  }

  _mountAripePilotLauncher(){
    if(IS_PROD_BUILD||typeof document==='undefined'||!hasTrack(ISORA_RALLY_TRACK_ID)||
      new URLSearchParams(window.location.search).get('rally')!=='aripe')return;
    const c=document.createElement('aside');
    c.style.cssText='position:fixed;z-index:21000;top:calc(env(safe-area-inset-top,0px) + 52px);left:50%;transform:translateX(-50%);background:#101b23f5;border:1px solid #6bd8c0;border-radius:12px;padding:8px 14px;text-align:center;color:#fff;font:700 13px system-ui;max-width:90vw';
    c.innerHTML='<button style="cursor:pointer;border:none;border-radius:7px;min-height:44px;background:#a5f3d9;color:#122226;padding:0 12px;font:800 14px system-ui">PROBAR ARIPE–CHÍO · 6,05 km</button><small style="display:block;margin-top:3px">Contrarreloj DEV · sin récords · IGR-RT / PNOA</small>';
    const go=c.querySelector('button');
    go.addEventListener('click',()=>{
      go.disabled=true;
      this.scene.start('race',{trackKey:ISORA_RALLY_TRACK_ID,gameMode:'timeattack',carId:this.selectedCarId||'stock'});
    });
    document.body.appendChild(c);
    this.events?.once('shutdown',()=>c.remove());
  }

  _isRallySelected(){
    let track=this.selectedTrackKey;
    try{track=localStorage.getItem('tdr2:trackKey')||track;}catch{}
    return isSoloRallyTrack(track);
  }

  _selectedModeKey(){
    if(this._isRallySelected())return 'timeattack';
    try{
      let key=localStorage.getItem(MODE_KEY)||'timeattack';
      // Migrate the old dev Duel selection into the unified AI menu.
      if(!IS_PROD_BUILD&&key==='duel'){key='offline-ai';localStorage.setItem(MODE_KEY,key);}
      return MODES.some(m=>m.key===key)?key:'timeattack';
    }catch{return'timeattack';}
  }

  _openGameModeModal(){
    if(typeof document==='undefined'||this._gameModeDom?.isConnected)return;
    const modes=this._isRallySelected()?MODES.filter(m=>m.key==='timeattack'):MODES;
    const selected=this._selectedModeKey();
    let index=Math.max(0,modes.findIndex(m=>m.key===selected));
    let launching=false;

    const root=document.createElement('div');
    root.className='tdr-mode-dom-root';
    root.dataset.tdrMenuUi='1';
    root.innerHTML=`<style>
.tdr-mode-dom-root{position:fixed;inset:0;z-index:2147482000;display:flex;align-items:center;justify-content:center;padding:10px;background:rgba(2,7,13,.84);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#fff;touch-action:manipulation;overscroll-behavior:none}
.tdr-mode-panel{position:relative;width:min(94vw,1080px);height:min(86vh,440px);min-height:315px;border:1px solid rgba(255,159,67,.82);background:#07131b;box-shadow:0 24px 80px rgba(0,0,0,.58);overflow:hidden;display:flex;flex-direction:column;padding:14px 58px 12px}
.tdr-mode-title{text-align:center;font-size:22px;font-weight:900;line-height:1.1;margin-top:2px}.tdr-mode-help{text-align:center;color:#a9bac9;font-size:9px;margin-top:5px;letter-spacing:.04em}
.tdr-mode-close{position:absolute;right:11px;top:8px;width:42px;height:42px;border:0;background:transparent;color:#a9bac9;font:800 30px/1 system-ui;z-index:5}
.tdr-mode-carousel{flex:1;display:flex;gap:22px;align-items:center;overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory;scroll-behavior:smooth;-webkit-overflow-scrolling:touch;padding:8px calc(50% - 112px) 4px;scrollbar-width:none;touch-action:pan-x}.tdr-mode-carousel::-webkit-scrollbar{display:none}
.tdr-mode-card{flex:0 0 224px;height:min(67vh,300px);max-height:300px;min-height:220px;scroll-snap-align:center;scroll-snap-stop:always;border:0;background:transparent;padding:0;opacity:.44;transform:scale(.78);transition:transform .18s ease,opacity .18s ease;outline:none;touch-action:manipulation}.tdr-mode-card img{display:block;width:100%;height:100%;object-fit:contain;pointer-events:none;user-select:none;-webkit-user-drag:none;filter:drop-shadow(0 12px 18px rgba(0,0,0,.48))}.tdr-mode-card.active{opacity:1;transform:scale(1)}
.tdr-mode-ai-art{height:96%;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;background:linear-gradient(145deg,#112e42,#07131b);border:2px solid #ff9f43;border-radius:16px;color:#fff;text-align:center;padding:12px;font:900 19px system-ui}.tdr-mode-ai-art b{font-size:38px}.tdr-mode-ai-art small{font:600 12px system-ui;color:#b9d4e4}
.tdr-mode-arrow{position:absolute;top:50%;transform:translateY(-35%);width:48px;height:48px;border-radius:50%;border:1px solid #ffb04c;background:#102435;color:#fff;font:800 34px/1 system-ui;z-index:4}.tdr-mode-arrow.prev{left:10px}.tdr-mode-arrow.next{right:10px}.tdr-mode-arrow:disabled{opacity:.3;border-color:#425261}
.tdr-mode-dots{height:18px;display:flex;justify-content:center;align-items:center;gap:12px}.tdr-mode-dot{width:8px;height:8px;border-radius:50%;background:#51606d;opacity:.7}.tdr-mode-dot.active{width:10px;height:10px;background:#ff9f43;opacity:1}
@media(max-height:430px){.tdr-mode-panel{height:94vh;min-height:280px;padding-top:9px;padding-bottom:7px}.tdr-mode-title{font-size:19px}.tdr-mode-help{margin-top:2px}.tdr-mode-card{height:230px;min-height:190px;flex-basis:174px}.tdr-mode-carousel{padding-left:calc(50% - 87px);padding-right:calc(50% - 87px)}}
</style><div class="tdr-mode-panel" role="dialog" aria-modal="true" aria-label="${t('modes.title')}"><button class="tdr-mode-close" type="button" aria-label="Cerrar">×</button><div class="tdr-mode-title">${t('modes.title')}</div><div class="tdr-mode-help">${t('modes.swipe')}</div><button class="tdr-mode-arrow prev" type="button" aria-label="Anterior">‹</button><div class="tdr-mode-carousel">${modes.map((m,i)=>`<button class="tdr-mode-card${i===index?' active':''}" type="button" data-index="${i}" data-key="${m.key}">${m.key==='offline-ai'?`<span class="tdr-mode-ai-tile"><img src="${BASE}assets/ui/game-modes/${m.asset}" alt="" draggable="false"><strong>${getLanguage()==='en'?'AI RACE':'CARRERAS IA'}</strong><small>${getLanguage()==='en'?'Race offline':'Compite sin conexión'}</small></span>`:m.asset?`<img src="${BASE}assets/ui/game-modes/${m.asset}" alt="${m.key}" draggable="false" loading="eager" decoding="async">`:`<span class="tdr-mode-ai-art"><b>🏁</b>${getLanguage()==='en'?'AI RACE':'CARRERA IA'}<small>${getLanguage()==='en'?'1 player · 3 AI · Offline':'1 jugador · 3 IA · Sin conexión'}</small></span>`}</button>`).join('')}</div><button class="tdr-mode-arrow next" type="button" aria-label="Siguiente">›</button><div class="tdr-mode-dots">${modes.map((_,i)=>`<span class="tdr-mode-dot${i===index?' active':''}" data-dot="${i}"></span>`).join('')}</div></div>`;

    const carousel=root.querySelector('.tdr-mode-carousel');
    const cards=[...root.querySelectorAll('.tdr-mode-card')];
    const dots=[...root.querySelectorAll('.tdr-mode-dot')];
    const prev=root.querySelector('.tdr-mode-arrow.prev');
    const next=root.querySelector('.tdr-mode-arrow.next');
    const close=root.querySelector('.tdr-mode-close');

    const update=(nextIndex,{scroll=false,instant=false}={})=>{
      index=clamp(Number(nextIndex)||0,0,modes.length-1);
      cards.forEach((card,i)=>card.classList.toggle('active',i===index));
      dots.forEach((dot,i)=>dot.classList.toggle('active',i===index));
      if(prev)prev.disabled=index===0;if(next)next.disabled=index===modes.length-1;
      if(scroll){
        try{cards[index]?.scrollIntoView?.({behavior:instant?'auto':'smooth',block:'nearest',inline:'center'});}catch{}
      }
    };

    const startCurrent=()=>{
      if(launching)return;
      launching=true;
      const key=modes[index]?.key||'timeattack';
      if(!IS_PROD_BUILD&&key==='offline-ai'){this._closeGameModeModal();this._openOfflineFourSetup(4);return;}
      try{localStorage.setItem(MODE_KEY,key);}catch{}
      this._closeGameModeModal();
      try{this._startSelectedMode?.(key);}catch(err){launching=false;console.error('[game-mode-dom] start failed',err);}
    };

    let scrollTimer=0;
    const settleFromScroll=()=>{
      window.clearTimeout(scrollTimer);
      scrollTimer=window.setTimeout(()=>{
        if(!carousel?.isConnected)return;
        const center=carousel.scrollLeft+carousel.clientWidth/2;
        let best=index,bestDist=Infinity;
        cards.forEach((card,i)=>{const cardCenter=card.offsetLeft+card.offsetWidth/2;const d=Math.abs(cardCenter-center);if(d<bestDist){best=i;bestDist=d;}});
        update(best);
      },70);
    };
    carousel?.addEventListener('scroll',settleFromScroll,{passive:true});
    carousel?.addEventListener('scrollend',()=>settleFromScroll(),{passive:true});

    cards.forEach((card,i)=>card.addEventListener('click',()=>{
      if(i!==index){update(i,{scroll:true});return;}
      startCurrent();
    }));
    prev?.addEventListener('click',()=>update(index-1,{scroll:true}));
    next?.addEventListener('click',()=>update(index+1,{scroll:true}));
    close?.addEventListener('click',()=>this._closeGameModeModal());
    root.addEventListener('click',e=>{if(e.target===root)this._closeGameModeModal();});

    document.body.appendChild(root);
    this._gameModeDom=root;
    this._gameModeModal=root;
    requestAnimationFrame(()=>requestAnimationFrame(()=>update(index,{scroll:true,instant:true})));
  }

  _startSelectedMode(mode,options){
    if(this._isRallySelected())return super._startSelectedMode('timeattack',options);
    // Any remaining legacy menu callback in DEV must open the new setup, never CPU1.
    if(!IS_PROD_BUILD&&(mode==='duel'||mode==='offline-ai')){
      this._closeGameModeModal();this._openOfflineFourSetup(mode==='duel'?2:4);return;
    }
    return super._startSelectedMode(mode,options);
  }

  _openOfflineFourSetup(initialCapacity=4,{rated=false,practiceCarId,practiceTrackKey,onBack,programSetup,fromClock=false}={}){
    if(IS_PROD_BUILD||this._gameModeDom?.isConnected)return;
    if(rated&&onBack)void recoverCircuitWorkshop(currentAiCareerScope(),{activeScope:currentAiCareerScope});
    const restored=normalizedProgramSetup(programSetup);
    initialCapacity=restored.capacity||initialCapacity;
    const english=getLanguage()==='en';
    const tr=(es,en)=>english?en:es;
    const root=document.createElement('div');root.className='tdr-mode-dom-root';root.dataset.tdrMenuUi='1';
    root.classList.add('tdr-ai-setup-root','tdr-racing-menu');
    const panel=document.createElement('section');panel.className='tdr-ai-setup';
    panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-label',tr('Elige tu carrera','Choose your race'));
    panel.style.setProperty('--ai-frame','url("'+BASE+'assets/ui/game-modes/race-ai-frame.webp")');
    const node=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!=null)el.textContent=text;return el;};
    const header=node('header','tdr-ai-header');header.append(node('span','tdr-ai-brand','TOP DOWN RACE'),node('h2','',tr('Contra la IA','Against AI')),node('p','',rated?tr('Elige tu parrilla','Choose your grid'):tr('Entrena con rivales','Practice with rivals')));panel.append(header);
    const modes=node('div','tdr-ai-modes');panel.append(modes);
    const makeSelect=(options)=>{const select=node('select','');for(const [value,text] of options){const option=node('option','',text);option.value=value;select.append(option);}return select;};
    const capacity=makeSelect([[2,'2'],[4,'4'],[17,'17']]);capacity.hidden=true;capacity.value=String(initialCapacity);panel.append(capacity);
    const modeButtons=[];
    for(const [n,art,title,description] of [[2,'duel',tr('Duelo IA','AI Duel'),tr('Tú contra 1 rival','You against 1 rival')],[4,'race',tr('Carrera IA','AI Race'),tr('4 pilotos · rápido y directo','4 drivers · quick racing')],[17,'full',tr('Parrilla completa','Full Grid'),tr('17 pilotos en pista','17 drivers on track')]]){
      const b=node('button','tdr-ai-mode');b.type='button';b.dataset.capacity=String(n);
      const img=node('img','');img.src=BASE+'assets/ui/game-modes/race-ai-'+art+'.webp';img.alt='';img.draggable=false;
      const copy=node('span','tdr-ai-mode-copy');copy.append(node('strong','',title),node('small','',description));
      b.append(img,copy);modes.append(b);modeButtons.push(b);
      b.onclick=()=>{capacity.value=String(n);capacity.dispatchEvent(new Event('change'));};
    }
    const settings=node('div','tdr-ai-settings');panel.append(settings);
    const field=(label,cls='')=>{const wrap=node('div','tdr-ai-field '+cls);wrap.append(node('div','tdr-ai-label',label));settings.append(wrap);return wrap;};
    const trackField=field(tr('Circuito','Circuit'));
    const trackNames={'speed-ring':'Speed Ring','speed-ring-gp':'Speed Ring GP','volcano-tri-oval':'Volcano Tri-Oval','santa-cruz':'Santa Cruz','santa-cruz-inverso':tr('Santa Cruz · Inverso','Santa Cruz · Reverse'),
      'karting-canarias-4096':'Karting Canarias','karting-canarias-4096-inverso':tr('Karting Canarias · Inverso','Karting Canarias · Reverse'),
      'karting-canarias':'Karting Canarias','karting-canarias-inverso':tr('Karting Canarias · Inverso','Karting Canarias · Reverse'),
      'karting-tenerife-horario':'Karting Tenerife','karting-tenerife':tr('Karting Tenerife · Inverso','Karting Tenerife · Reverse'),
      'karting-americas':'Karting Américas','karting-americas-inverso':tr('Karting Américas · Inverso','Karting Américas · Reverse'),
      'circuito-atlantico':tr('Circuito Atlántico','Atlantic Circuit'),'circuito-atlantico-inverso':tr('Circuito Atlántico · Inverso','Atlantic Circuit · Reverse'),
      'siete-picos':tr('7 Picos','7 Picos'),'siete-picos-inverso':tr('7 Picos · Inverso','7 Picos · Reverse')};
    const installed=OFFLINE_FOUR_TRACKS.filter(id=>(PUBLISHED_TRACK_IDS.includes(id)||isDevSelectableCircuit(id))&&hasTrack(id)&&createTrack(id).closed!==false);
    const draftMenu=rated&&!!onBack;
    const official=new Set(installed);
    // The test follows the authored catalogue, not a list of hardcoded ovals.
    // Extra test venues do not become rated/reward-bearing circuits.
    const extraDrafts=draftMenu?Object.values(TRACK_REGISTRY)
      .filter(track=>isCircuitDraftVenue(track)&&!official.has(track.key))
      .sort((a,b)=>a.name.localeCompare(b.name)).map(track=>track.key):[];
    const selectable=[...installed,...extraDrafts];
    const tracks=makeSelect(selectable.map(id=>[id,trackNames[id]||TRACK_REGISTRY[id]?.name||id]));
    tracks.setAttribute('aria-label',tr('Circuito','Circuit'));trackField.append(tracks);
    try{const chosen=selectedCircuitRaceId(this.selectedTrackKey,localStorage);if(installed.includes(chosen))tracks.value=chosen;}catch{}
    if(!rated&&installed.includes(practiceTrackKey))tracks.value=practiceTrackKey;
    if(selectable.includes(restored.trackKey))tracks.value=restored.trackKey;
    let carId=(restored.carId&&CAR_SPECS[restored.carId]?restored.carId:null)||(!rated&&practiceCarId)||this.selectedCarId;if(!carId)try{carId=localStorage.getItem('tdr2:carId');}catch{}
    const carField=field(tr('Tu coche','Your car'));carField.append(node('div','tdr-ai-car',CAR_SPECS[carId]?.name||carId||tr('Selecciona un coche en el garaje','Choose a car in the garage')));
    const pills=(label,options,cls)=>{const wrap=field(label,cls),select=makeSelect(options),group=node('div','tdr-ai-pills');select.hidden=true;wrap.append(select,group);const buttons=options.map(([value,name])=>{const b=node('button','',name);b.type='button';b.dataset.value=String(value);b.onclick=()=>{select.value=String(value);select.dispatchEvent(new Event('change'));};group.append(b);return b;});const sync=()=>buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.value===select.value)));select.addEventListener('change',sync);return {select,sync,buttons,wrap};};
    const lapPills=pills(tr('Vueltas','Laps'),OFFLINE_FOUR_LAPS.map(n=>[n,String(n)]),'tdr-ai-laps');const laps=lapPills.select;laps.value=restored.laps?String(restored.laps):initialCapacity===17?'5':'3';
    const diffPills=pills(tr('Dificultad','Difficulty'),[[1,tr('Principiante','Rookie')],[2,tr('Competitivo','Competitive')],[3,tr('Experto','Expert')]],'tdr-ai-difficulty');const difficulty=diffPills.select;difficulty.value=rated?'3':String(restored.difficulty||2);
    if(rated){
      diffPills.wrap.remove();
    }
    const contactField=field(tr('Contacto','Contact'),'tdr-ai-contact');
    const contact=makeSelect([['ghost',tr('Fantasma · Sin contacto','Ghost · No contact')],['soft',tr('Contacto suave','Soft contact')],['full',tr('Contacto completo','Full contact')]]);contact.setAttribute('aria-label',tr('Contacto','Contact'));contact.value=restored.contact||OFFLINE_DEFAULT_CONTACT;contactField.append(contact);
    const extra=node('details','tdr-ai-extra');
    extra.append(node('summary','',tr('Más opciones','More options')));
    const extraFields=node('div','tdr-ai-extra-fields');
    if(!rated)extraFields.append(diffPills.wrap);
    extraFields.append(contactField);
    extra.append(extraFields,node('p','',rated?tr('Coche de serie. La carrera cuenta para tu Elo local y da materiales para el taller.','Stock car. The race counts towards your local Elo and earns workshop materials.'):
      tr('Esta sesión no cambia tu Elo.','This session does not affect your Elo.')));
    panel.append(extra);
    const note=node('small','tdr-ai-note');note.setAttribute('role','status');panel.append(note);
    let previousCapacity=initialCapacity,shortLaps='3';
    let contactChoice=contact.value||OFFLINE_DEFAULT_CONTACT,forcedGhost=false;
    contact.addEventListener('change',()=>{if(!forcedGhost)contactChoice=contact.value;});
    const syncCapacity=()=>{
      const full=capacity.value==='17';
      if(full&&previousCapacity!==17){shortLaps=laps.value;laps.value='5';}
      else if(!full&&previousCapacity===17)laps.value=shortLaps;
      previousCapacity=Number(capacity.value);
      for(const option of tracks.options)option.disabled=full&&!OFFLINE_FULL_TRACKS.includes(option.value)&&!(draftMenu&&isCircuitDraftVenue(TRACK_REGISTRY[option.value]));
      if(full&&!OFFLINE_FULL_TRACKS.includes(tracks.value)&&!(draftMenu&&isCircuitDraftVenue(TRACK_REGISTRY[tracks.value])))tracks.value='santa-cruz';
      modeButtons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.capacity===capacity.value)));
      forcedGhost=offlineFourUsesClassicGhost(tracks.value,Number(capacity.value));
      contact.value=forcedGhost?'ghost':contactChoice;
      contact.disabled=forcedGhost;
      const fullCaption=modeButtons.find(b=>b.dataset.capacity==='17')?.querySelector('small');
      if(fullCaption)fullCaption.textContent=forcedGhost?tr('17 pilotos · Sin contacto','17 drivers · No contact'):tr('17 pilotos en pista','17 drivers on track');
      lapPills.sync();diffPills.sync();

    };
    capacity.onchange=syncCapacity;syncCapacity();
    const actions=node('div','tdr-ai-actions');
    const button=(text,primary)=>{const b=node('button',primary?'tdr-ai-start':'tdr-ai-back tdr-app-back',text);b.type='button';actions.append(b);return b;};
    const back=button(tr('Volver','Back'),false);back.onclick=()=>{
      const snapshot={trackKey:tracks.value,carId,laps:Number(laps.value),capacity:Number(capacity.value),
        difficulty:Number(difficulty.value),contact:contactChoice,rated,fromClock};
      this._closeGameModeModal();
      if(onBack)onBack(snapshot);else this._openGameModeModal();
    };
    header.prepend(back);
    const start=button(tr('COMENZAR CARRERA','START RACE'),true);
    const draft=node('button','tdr-ai-draft',tr('ENTRENAR · SIN ELO','PRACTISE · UNRATED'));
    draft.type='button';actions.prepend(draft);
    const syncDraft=()=>{
      draft.hidden=!(draftMenu&&isCircuitDraftVenue(TRACK_REGISTRY[tracks.value]));
      start.hidden=draftMenu&&!official.has(tracks.value);
      actions.classList.toggle('has-draft',!draft.hidden);
      actions.classList.toggle('draft-only',start.hidden);
    };
    tracks.addEventListener('change',()=>{syncCapacity();syncDraft();});syncDraft();
    const launch=async(useDraft=false)=>{
      if(start.disabled||(useDraft?draft.hidden:start.hidden))return;
      start.disabled=true;back.disabled=true;
      const controls=[...panel.querySelectorAll('button,select')].filter(el=>el!==start&&el!==back);const oldDisabled=controls.map(el=>el.disabled);controls.forEach(el=>el.disabled=true);
      note.textContent=tr('Preparando circuito y rivales…','Preparing circuit and rivals…');
      try{
        // Use the garage car shown above, including the temporary practice selection.
        const venue=useDraft?TRACK_REGISTRY[tracks.value]:null;
        const config=makeOfflineFourRace({trackKey:tracks.value,carId,laps:Number(laps.value),difficulty:Number(difficulty.value),rated:rated&&!useDraft,draftTest:useDraft,capacity:Number(capacity.value),contact:contact.value},venue);
        // Validate actual geometry while the setup is still visible, for every circuit.
        const track=createTrack(config.trackKey),full=config.capacity===17;
        if(track.closed===false)throw Error(tr('La IA por vueltas requiere un circuito cerrado','AI lap racing requires a closed circuit'));
        const atlantic=full&&config.trackKey==='circuito-atlantico';
        if(atlantic&&track.meta?.imageNative?.worldScale!==.7)throw Error('Atlántico: geometría oficial no disponible');
        makeLive4StartingGrid({start:track.start,trackWidth:track.trackWidth,carScale:track.carScale,
          capacity:config.capacity,centerline:track.raceCenterline||track.centerline,finishLine:track.finishLine,
          compact:full||live4CompactGridTrack(config.trackKey),trackShape:track.trackShape,
          vehicleVisualScale:CAR_SPECS[carId]?.visualScale??1,offlineFullGrid:full,
          offlineAtlanticGrid:atlantic,offlineSafeGrid:full&&!atlantic&&config.trackKey!=='santa-cruz',
          offlineClassicGhost:offlineFourUsesClassicGhost(config.trackKey,config.capacity)});
        if(config.rated)await hydrateAiCareer(currentAiCareerScope());
        const data=await prepareOfflineFourLaunch(config,async()=>{
          if(typeof globalThis.__tdrWarmRaceScene!=='function')return false;
          if(await globalThis.__tdrWarmRaceScene()!==true)return false;
          const module=await import('../ai/offlineFourRaceBridge.js');
          return typeof module.attachOfflineFourRace==='function';
        },venue);
        if(!root.isConnected||this._gameModeDom!==root||this.sys?.isActive?.()===false)return;
        try{localStorage.setItem(MODE_KEY,'offline-ai');}catch{}
        // Keep configuration visible until Phaser actually shuts down the lobby.
        this.scene.start('race',{...data,...(onBack?{raceProgramOrigin:'circuit-ai',offlineFromClock:fromClock}:{} )});
      }catch(error){
        console.error('[Offline IA] Launch failed',error);
        if(root.isConnected){note.textContent=tr('No se pudo iniciar: ','Could not start: ')+String(error?.message||error);start.disabled=false;back.disabled=false;controls.forEach((el,i)=>el.disabled=oldDisabled[i]);}
      }
    };
    start.onclick=()=>void launch();draft.onclick=()=>void launch(true);
    panel.append(actions);root.append(panel);document.body.append(root);this._gameModeDom=root;this._gameModeModal=root;
  }

  _closeGameModeModal(){
    try{this._gameModeDom?.remove?.();}catch{}
    this._gameModeDom=null;
    this._gameModeModal=null;
  }
}

