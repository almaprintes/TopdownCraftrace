import {createTrack} from '../tracks/trackRegistry.js';
import {CAR_SPECS} from '../cars/carSpecs.js';
import {makeLive4StartingGrid} from '../online/craftraceLiveV2GridGeometry.js';
import { MenuScene as CurrentMenuScene } from './MenuSeasonScene.js';
import { t, getLanguage } from '../i18n/index.js';
import {IS_PROD_BUILD} from '../buildTarget.js';
import {makeOfflineFourRace,prepareOfflineFourLaunch,OFFLINE_FOUR_TRACKS,OFFLINE_FOUR_LAPS,OFFLINE_DEFAULT_CONTACT,OFFLINE_FULL_TRACKS} from '../ai/offlineFourRace.js';
import {selectedCircuitRaceId} from '../tracks/trackReverseVariant.js';

const MODE_KEY='tdr2:gameMode';
const BASE=import.meta.env.BASE_URL||'/';

const MODES=[
  {key:'timeattack',asset:'contrarreloj.webp'},
  {key:'ghost',asset:'fantasma.webp'},
  {key:'duel',asset:'duelo.webp'},
  ...(!IS_PROD_BUILD?[{key:'offline-ai',asset:null}]:[])
];

const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));

export class MenuScene extends CurrentMenuScene {
  create(data){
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
    this.events?.once?.('shutdown',()=>this._closeGameModeModal());
    this.events?.once?.('destroy',()=>this._closeGameModeModal());
  }

  _selectedModeKey(){
    try{
      const key=localStorage.getItem(MODE_KEY)||'timeattack';
      return MODES.some(m=>m.key===key)?key:'timeattack';
    }catch{return'timeattack';}
  }

  _openGameModeModal(){
    if(typeof document==='undefined'||this._gameModeDom?.isConnected)return;
    const selected=this._selectedModeKey();
    let index=Math.max(0,MODES.findIndex(m=>m.key===selected));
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
</style><div class="tdr-mode-panel" role="dialog" aria-modal="true" aria-label="${t('modes.title')}"><button class="tdr-mode-close" type="button" aria-label="Cerrar">×</button><div class="tdr-mode-title">${t('modes.title')}</div><div class="tdr-mode-help">${t('modes.swipe')}</div><button class="tdr-mode-arrow prev" type="button" aria-label="Anterior">‹</button><div class="tdr-mode-carousel">${MODES.map((m,i)=>`<button class="tdr-mode-card${i===index?' active':''}" type="button" data-index="${i}" data-key="${m.key}">${m.asset?`<img src="${BASE}assets/ui/game-modes/${m.asset}" alt="${m.key}" draggable="false" loading="eager" decoding="async">`:`<span class="tdr-mode-ai-art"><b>🏁</b>${getLanguage()==='en'?'AI RACE':'CARRERA IA'}<small>${getLanguage()==='en'?'1 player · 3 AI · Offline':'1 jugador · 3 IA · Sin conexión'}</small></span>`}</button>`).join('')}</div><button class="tdr-mode-arrow next" type="button" aria-label="Siguiente">›</button><div class="tdr-mode-dots">${MODES.map((_,i)=>`<span class="tdr-mode-dot${i===index?' active':''}" data-dot="${i}"></span>`).join('')}</div></div>`;

    const carousel=root.querySelector('.tdr-mode-carousel');
    const cards=[...root.querySelectorAll('.tdr-mode-card')];
    const dots=[...root.querySelectorAll('.tdr-mode-dot')];
    const prev=root.querySelector('.tdr-mode-arrow.prev');
    const next=root.querySelector('.tdr-mode-arrow.next');
    const close=root.querySelector('.tdr-mode-close');

    const update=(nextIndex,{scroll=false,instant=false}={})=>{
      index=clamp(Number(nextIndex)||0,0,MODES.length-1);
      cards.forEach((card,i)=>card.classList.toggle('active',i===index));
      dots.forEach((dot,i)=>dot.classList.toggle('active',i===index));
      if(prev)prev.disabled=index===0;if(next)next.disabled=index===MODES.length-1;
      if(scroll){
        try{cards[index]?.scrollIntoView?.({behavior:instant?'auto':'smooth',block:'nearest',inline:'center'});}catch{}
      }
    };

    const startCurrent=()=>{
      if(launching)return;
      launching=true;
      const key=MODES[index]?.key||'timeattack';
      if(!IS_PROD_BUILD&&(key==='offline-ai'||key==='duel')){this._closeGameModeModal();this._openOfflineFourSetup(key==='duel'?2:4);return;}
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

  _openOfflineFourSetup(initialCapacity=4){
    if(IS_PROD_BUILD||this._gameModeDom?.isConnected)return;
    const english=getLanguage()==='en';
    const tr=(es,en)=>english?en:es;
    const root=document.createElement('div');root.className='tdr-mode-dom-root';root.dataset.tdrMenuUi='1';
    root.style.cssText='position:fixed;inset:0;z-index:2147482000;background:rgba(2,7,13,.9);display:grid;place-items:center;font-family:system-ui;color:#fff;padding:12px';
    const panel=document.createElement('section');panel.setAttribute('role','dialog');panel.setAttribute('aria-label',tr('Carrera IA','AI Race'));
    panel.style.cssText='box-sizing:border-box;width:min(92vw,720px);max-height:94vh;overflow:auto;background:#0b1c29;border:1px solid #ff9f43;border-radius:14px;padding:12px;display:grid;gap:8px';
    const title=document.createElement('h2');title.style.cssText='margin:0;text-align:center;font-size:19px';title.textContent=initialCapacity===2?tr('DUELO IA · 2 COCHES','AI DUEL · 2 CARS'):tr('CARRERA IA','AI RACE');panel.append(title);
    const makeSelect=(label,options)=>{const wrap=document.createElement('label');wrap.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:12px;font-weight:700';wrap.textContent=label;const select=document.createElement('select');select.style.cssText='width:60%;min-height:36px;background:#152e40;color:white;border:1px solid #678;border-radius:6px;font:inherit';for(const [value,text] of options){const option=document.createElement('option');option.value=value;option.textContent=text;select.append(option);}wrap.append(select);panel.append(wrap);return select;};
    const capacity=makeSelect(tr('Participantes','Drivers'),initialCapacity===2?[[2,tr('2 · Tú + 1 IA','2 · You + 1 AI')]]:[[4,tr('4 · Tú + 3 IA','4 · You + 3 AI')],[17,tr('17 · Plantilla completa · EXP','17 · Full roster · EXP')]]);
    capacity.value=String(initialCapacity);
    const tracks=makeSelect(tr('Circuito','Circuit'),OFFLINE_FOUR_TRACKS.map(id=>[id,({'santa-cruz':'Santa Cruz','karting-canarias-4096':'Karting Canarias','karting-tenerife-horario':'Karting Tenerife · Normal','circuito-atlantico':tr('Circuito Atlántico · EXP','Atlantic Circuit · EXP')})[id]]));
    try{const chosen=selectedCircuitRaceId(this.selectedTrackKey,localStorage);if(OFFLINE_FOUR_TRACKS.includes(chosen))tracks.value=chosen;}catch{}
    const laps=makeSelect(tr('Vueltas','Laps'),OFFLINE_FOUR_LAPS.map(n=>[n,String(n)+(n===3?tr(' · Sprint',' · Sprint'):n===5?tr(' · Estándar',' · Standard'):n>=10?tr(' · Larga',' · Long'):'')]));laps.value='3';
    const difficulty=makeSelect(tr('Dificultad','Difficulty'),[[1,tr('Principiante','Rookie')],[2,tr('Competitivo','Competitive')],[3,tr('Experto','Expert')]]);difficulty.value='2';
    const contact=makeSelect(tr('Colisiones','Collisions'),[['ghost',tr('Fantasma · Sin contacto','Ghost · No contact')],['soft',tr('Contacto suave','Soft contact')],['full',tr('Contacto completo · EXP','Full contact · EXP')]]);contact.value=OFFLINE_DEFAULT_CONTACT;
    const note=document.createElement('small');note.textContent=tr('Prueba DEV · Sin clasificación online · Premios simulados sin abono.','DEV test · No online ranking · Simulated prizes only.');panel.append(note);
    let previousCapacity=initialCapacity,shortLaps='3';
    const syncCapacity=()=>{
      const full=capacity.value==='17';
      if(full&&previousCapacity!==17){shortLaps=laps.value;laps.value='5';}
      else if(!full&&previousCapacity===17)laps.value=shortLaps;
      previousCapacity=Number(capacity.value);
      for(const option of tracks.options)option.disabled=full&&!OFFLINE_FULL_TRACKS.includes(option.value);
      if(full){if(!OFFLINE_FULL_TRACKS.includes(tracks.value))tracks.value='santa-cruz';difficulty.value='3';}
      note.textContent=full?tr('EXPERIMENTAL · 16 IA únicas · Santa Cruz / Atlántico · Premios simulados','EXPERIMENTAL · 16 unique AI · Santa Cruz / Atlantic · Simulated prizes'):tr('Prueba DEV · Sin clasificación online · Premios simulados sin abono.','DEV test · No online ranking · Simulated prizes only.');
    };
    const syncTrackNote=()=>{if(capacity.value!=='17')note.textContent=tracks.value==='circuito-atlantico'?tr('Atlántico · Bézier probada en Experto · Premios simulados','Atlantic · Expert Bézier tested · Simulated prizes'):tr('Prueba DEV · Sin clasificación online · Premios simulados sin abono.','DEV test · No online ranking · Simulated prizes only.');};
    tracks.onchange=syncTrackNote;capacity.onchange=()=>{syncCapacity();syncTrackNote();};syncCapacity();syncTrackNote();
    const actions=document.createElement('div');actions.style.cssText='display:flex;gap:10px';
    const button=(text,primary)=>{const b=document.createElement('button');b.type='button';b.textContent=text;b.style.cssText='flex:1;min-height:40px;border:1px solid #ff9f43;border-radius:8px;background:'+(primary?'#ff9f43;color:#111':'#14283a;color:#fff')+';font:800 13px system-ui';actions.append(b);return b;};
    const back=button(tr('VOLVER','BACK'),false);back.onclick=()=>{this._closeGameModeModal();this._openGameModeModal();};
    const start=button(tr('COMENZAR CARRERA','START RACE'),true);
    start.onclick=async()=>{
      if(start.disabled)return;
      start.disabled=true;back.disabled=true;
      note.textContent=tr('Preparando circuito y rivales…','Preparing circuit and rivals…');
      try{
        let carId=this.selectedCarId;
        if(!carId)try{carId=localStorage.getItem('tdr2:carId');}catch{}
        const config=makeOfflineFourRace({trackKey:tracks.value,carId,laps:Number(laps.value),difficulty:Number(difficulty.value),capacity:Number(capacity.value),contact:contact.value});
        if(config.capacity===17&&config.trackKey==='circuito-atlantico'){
          const track=createTrack(config.trackKey);
          if(track.meta?.imageNative?.worldScale!==.7)throw Error('Atlántico: geometría oficial no disponible');
          makeLive4StartingGrid({start:track.start,trackWidth:track.trackWidth,carScale:track.carScale,
            capacity:17,centerline:track.raceCenterline||track.centerline,finishLine:track.finishLine,
            compact:true,trackShape:track.trackShape,vehicleVisualScale:CAR_SPECS[carId]?.visualScale??1,
            offlineFullGrid:true,offlineAtlanticGrid:true});
        }
        const data=await prepareOfflineFourLaunch(config,async()=>{
          if(typeof globalThis.__tdrWarmRaceScene!=='function')return false;
          if(await globalThis.__tdrWarmRaceScene()!==true)return false;
          const module=await import('../ai/offlineFourRaceBridge.js');
          return typeof module.attachOfflineFourRace==='function';
        });
        if(!root.isConnected||this._gameModeDom!==root||this.sys?.isActive?.()===false)return;
        try{localStorage.setItem(MODE_KEY,initialCapacity===2?'duel':'offline-ai');}catch{}
        // Keep configuration visible until Phaser actually shuts down the lobby.
        this.scene.start('race',data);
      }catch(error){
        console.error('[Offline IA] Launch failed',error);
        if(root.isConnected){note.textContent=tr('No se pudo iniciar: ','Could not start: ')+String(error?.message||error);start.disabled=false;back.disabled=false;}
      }
    };
    panel.append(actions);root.append(panel);document.body.append(root);this._gameModeDom=root;this._gameModeModal=root;
  }

  _closeGameModeModal(){
    try{this._gameModeDom?.remove?.();}catch{}
    this._gameModeDom=null;
    this._gameModeModal=null;
  }
}
