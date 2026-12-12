import {availableCarSkins,hasAlternativeSkins,getEquippedCarSkin,equipCarSkin,skinIsUnlocked,hasPublishedCarArt} from '../skins/carSkins.js';
import {carCardFile,carCardUrl} from '../cars/carCardArt.js';
import {IS_PROD_BUILD} from '../buildTarget.js';
import {returnToLobbyFromGarage} from '../ui/LobbyGarageLiftTransition.js';
import { GarageScene as CurrentGarageScene } from './GarageResponsiveHeroScene.js';
import { BaseScene } from './BaseScene.js';
import {createAppHeader,disposeAppWallets} from '../ui/TdrAppHeader.js';
import { CAR_SPECS } from '../cars/carSpecs.js';
import { recordGarageVisit } from '../seasons/seasonTelemetry.js';
import { devFullCarAccessEnabled, isCarUnlocked, STARTER_CAR_ID } from '../cars/carUnlocks.js';
import { resolveCarParamsWithTuning } from '../cars/resolveCarParams.js';
import { getEffectiveCarSpec } from '../cars/getEffectiveCarSpec.js';
import { attainableTopSpeedKmh, zeroToKmhSeconds } from '../cars/speedUnits.js';
import { getVehicleClass, internalPr } from '../cars/performanceRating.js';
import { loadGarage, garageInternalStats, garageTuning } from '../garage/garageStore.js';
import { t, getLanguage } from '../i18n/index.js';
import { syncGarageHeroCardMedia } from '../ui/garageLockedVisuals.js';

const cardFileFor=carCardFile;
const LEGACY_IDS=new Set(['stock','touring','power']);
const BASE=import.meta.env.BASE_URL||'/';
const DOM_ID='tdr-garage-player-dom';
const STYLE_ID='tdr-garage-player-dom-style';
// Cards represent the stock car and never display player skins.
const skinPreview=(id,spec)=>carCardUrl(id,spec,BASE);

function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function savedSpec(carId){try{const raw=localStorage.getItem(`tdr2:carSpecs:${carId}`),obj=raw?JSON.parse(raw):null;return obj&&typeof obj==='object'?obj:{};}catch{return {};}}
function playableCars(){return Object.keys(CAR_SPECS).filter(id=>!LEGACY_IDS.has(id)&&hasPublishedCarArt(id)).map(id=>({id,spec:CAR_SPECS[id]})).filter(x=>x.spec);}
function labels(){const en=getLanguage()==='en';return en?{garage:'GARAGE',collection:'COLLECTION',selected:'SELECTED CAR',mystery:'MYSTERY CAR',locked:'LOCKED',discover:'Unlock it through seasons, events or progression.',category:'CATEGORY',rarity:'RARITY',collectionNo:'COLLECTION',role:'ROLE',top:'TOP SPEED',accel:'ACCELERATION',brake:'BRAKING',zero100:'0–100 KM/H',pr:'PR',select:'SELECT',back:'BACK'}:{garage:'GARAJE',collection:'COLECCIÓN',selected:'COCHE SELECCIONADO',mystery:'COCHE MISTERIOSO',locked:'BLOQUEADO',discover:'Consíguelo mediante temporadas, eventos o progresión.',category:'CATEGORÍA',rarity:'RAREZA',collectionNo:'COLECCIÓN',role:'ROL',top:'VEL. PUNTA',accel:'ACELERACIÓN',brake:'FRENADA',zero100:'0–100 KM/H',pr:'PR',select:'SELECCIONAR',back:'VOLVER'};}
function localizedValue(value,type){
  const raw=String(value??'—');
  const key=raw.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  const en=getLanguage()==='en';
  const rarity={
    'comun':en?'Common':'Común','common':en?'Common':'Común',
    'poco comun':en?'Uncommon':'Poco común','uncommon':en?'Uncommon':'Poco común',
    'raro':en?'Rare':'Raro','rare':en?'Rare':'Raro',
    'elite':'Élite','legendario':en?'Legendary':'Legendario','legendary':en?'Legendary':'Legendario'
  };
  const category={
    'all-rounder':en?'All-Rounder':'Polivalente',
    'tecnico (grip)':en?'Technical (Grip)':'Técnico (Grip)',
    'technical (grip)':en?'Technical (Grip)':'Técnico (Grip)',
    'velocidad':en?'Speed':'Velocidad','speed':en?'Speed':'Velocidad',
    'potencia':en?'Power':'Potencia','power':en?'Power':'Potencia'
  };
  const table=type==='rarity'?rarity:category;
  return table[key]||raw;
}

export class GarageScene extends CurrentGarageScene {
  preload(){
    // Player garage is pure DOM and uses browser images directly. Loading all 16
    // cards into Phaser's TextureManager duplicates decoded image memory on iOS.
    if(this._mode!=='admin')return;
    super.preload?.();
    this.load.setPath('assets/cars/runtime');
    for(const {id,spec} of playableCars()){const key=`card_${id}`,file=cardFileFor(id,spec);if(!this.textures.exists(key)){if(file.endsWith('.svg'))this.load.svg(key,file);else this.load.image(key,file);}}
    this.load.setPath('');
  }

  _fullAccess(){return this._mode==='admin'||devFullCarAccessEnabled();}
  _lockedCar(carId){return !this._fullAccess()&&!isCarUnlocked(carId);}

  create(){
    // Reset whenever the reused player-garage scene is entered.
    this._garageReturnPending=false;
    if(this._mode==='admin'){
      super.create();
      recordGarageVisit();
      return;
    }

    // Do not build the legacy Phaser garage at all in player mode. Previously the
    // DOM garage was accidentally gated by !devFullCarAccessEnabled(), so a stale
    // development flag silently sent iPhone back through the expensive old scene.
    BaseScene.prototype.create.call(this);
    this.cameras.main.setBackgroundColor('#09142d');
    this._cars=playableCars();
    let savedCarId=null;try{savedCarId=localStorage.getItem('tdr2:carId');}catch{}
    let index=this._cars.findIndex(car=>car.id===this._garageFocusCar);
    if(index<0)index=this._cars.findIndex(car=>car.id===savedCarId);
    if(index<0||this._lockedCar(this._cars[index]?.id)){
      const starterIndex=this._cars.findIndex(car=>car.id===STARTER_CAR_ID);
      index=starterIndex>=0?starterIndex:0;
      const starter=this._cars[index];
      if(starter)try{localStorage.setItem('tdr2:carId',starter.id);}catch{}
    }
    this._selectedIndex=Math.max(0,index);
    this._installPlayerDomGarage();
    recordGarageVisit();
    this.events.once('shutdown',()=>this._removePlayerDomGarage());
  }

  _ensurePlayerDomStyle(){
    if(document.getElementById(STYLE_ID))return;
    const s=document.createElement('style');s.id=STYLE_ID;s.textContent=`
#${DOM_ID}{position:absolute;inset:0;z-index:23500;pointer-events:auto;color:#fff;font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:radial-gradient(circle at 72% 22%,rgba(43,123,255,.18),transparent 34%),radial-gradient(circle at 65% 82%,rgba(43,255,136,.08),transparent 35%),#09142d;display:grid;grid-template-rows:62px minmax(0,1fr);padding:8px 14px 14px;box-sizing:border-box;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
#${DOM_ID} *{box-sizing:border-box}#${DOM_ID} button{font:inherit;color:inherit;touch-action:manipulation}#${DOM_ID} img{-webkit-user-drag:none;user-select:none}
.tdr-garage-dom-head{display:grid;grid-template-columns:64px 1fr 64px;align-items:center;border:1px solid rgba(70,221,255,.34);border-radius:13px;background:#06121df2;position:relative}.tdr-garage-dom-head:before{content:'';position:absolute;left:16px;top:-1px;width:min(245px,25vw);height:2px;background:#e6b84e}.tdr-garage-dom-head h1{margin:0;text-align:center;font-size:clamp(22px,3.2vw,34px);line-height:1}.tdr-garage-dom-back{width:52px;height:46px;margin-left:5px;border:0;background:transparent;font-size:27px;border-radius:10px}.tdr-garage-dom-back:active{background:#13273a}
.tdr-garage-dom-layout{min-height:0;display:grid;grid-template-columns:minmax(245px,30%) minmax(0,1fr);gap:14px;padding-top:10px}.tdr-garage-dom-listpanel,.tdr-garage-dom-hero{min-height:0;border:1px solid rgba(183,192,255,.20);border-radius:22px;background:rgba(7,14,31,.76);overflow:hidden}.tdr-garage-dom-listpanel{display:grid;grid-template-rows:42px minmax(0,1fr)}.tdr-garage-dom-kicker{padding:13px 16px 8px;font-size:13px;font-weight:900;letter-spacing:.06em}.tdr-garage-dom-list{min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;touch-action:pan-y;padding:2px 10px 12px;scrollbar-width:thin}.tdr-garage-dom-car{width:100%;min-height:92px;display:grid;grid-template-columns:76px minmax(0,1fr);gap:10px;align-items:center;margin:0 0 9px;padding:7px 9px;border:1px solid rgba(183,192,255,.18);border-left:7px solid #2b7bff;border-radius:9px;background:#111a3380;text-align:left;cursor:pointer}.tdr-garage-dom-car.is-selected{border-color:rgba(43,255,136,.68);border-left-color:#2bff88;background:#111a33d1}.tdr-garage-dom-car.is-locked{border-left-color:#52606d}.tdr-garage-dom-car img{width:70px;height:78px;object-fit:contain;display:block}.tdr-garage-dom-lockthumb{display:grid;place-items:center;width:70px;height:78px;border:1px dashed rgba(119,179,206,.38);border-radius:9px;background:linear-gradient(145deg,#07131f,#15253a);font-size:30px;font-weight:1000;color:#abc7d9;text-shadow:0 0 14px rgba(70,221,255,.28)}.tdr-garage-dom-carname{font-size:14px;font-weight:1000;line-height:1.1;margin-bottom:7px}.tdr-garage-dom-carmeta{font-size:10px;line-height:1.45;color:#aebbe1;font-weight:700}
.tdr-garage-dom-hero{display:grid;grid-template-columns:minmax(230px,46%) minmax(0,1fr);gap:16px;padding:16px;position:relative}.tdr-garage-dom-cardzone{min-width:0;min-height:0;height:100%;display:flex;align-items:center;justify-content:center;padding:8px 2px;overflow:hidden}.tdr-garage-dom-cardzone img{display:block;max-width:100%;max-height:94%;width:auto;height:auto;object-fit:contain;filter:drop-shadow(0 10px 16px rgba(0,0,0,.32))}.tdr-garage-dom-cardzone img[hidden]{display:none!important}.tdr-garage-dom-mystery-card{display:none;width:min(84%,270px);height:min(91%,340px);max-height:100%;box-sizing:border-box;place-items:center;position:relative;border:2px solid rgba(117,174,201,.48);border-radius:17px;background:radial-gradient(circle at 50% 43%,#264159 0%,#102338 48%,#07121f 100%);box-shadow:inset 0 0 32px rgba(56,132,161,.13),0 13px 28px rgba(0,0,0,.3);font-size:clamp(75px,11vw,140px);font-weight:1000;color:#bfd4e4;text-shadow:0 0 26px rgba(70,221,255,.22)}.tdr-garage-dom-mystery-card:before{content:'🔒';position:absolute;top:7%;right:10%;font-size:clamp(15px,2.4vw,27px);text-shadow:none}.tdr-garage-dom-cardzone.is-locked .tdr-garage-dom-mystery-card{display:grid}.tdr-garage-dom-info{min-width:0;min-height:0;display:grid;grid-template-rows:minmax(0,1fr) auto;overflow:hidden}.tdr-garage-dom-content{min-width:0;min-height:0;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding-right:3px}.tdr-garage-dom-footer{position:relative;z-index:2;background:#09142d;padding-top:6px}.tdr-garage-dom-selected{font-size:10px;color:#7f94b8;font-weight:900;letter-spacing:.08em;margin:2px 0 5px}.tdr-garage-dom-title{font-size:clamp(22px,2.6vw,31px);font-weight:1000;line-height:1.05;margin:0}.tdr-garage-dom-brand{font-size:14px;font-weight:900;color:#2bff88;margin-top:7px}.tdr-garage-dom-meta{display:grid;grid-template-columns:1fr 1fr;gap:7px 12px;margin-top:13px}.tdr-garage-dom-meta div{padding:7px 9px;background:#0d1830;border:1px solid rgba(183,192,255,.10);border-radius:6px}.tdr-garage-dom-meta span{display:block;color:#788aaf;font-size:8px;font-weight:900}.tdr-garage-dom-meta strong{display:block;font-size:11px;margin-top:2px}.tdr-garage-dom-personality{font-size:10px;line-height:1.4;color:#dce4ff;font-style:italic;margin:10px 2px 0}.tdr-garage-dom-stats{width:100%;min-width:0;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:5px;margin-top:auto;padding-top:10px;overflow:hidden}.tdr-garage-dom-stat{min-width:0;background:#111a33;border:1px solid rgba(255,255,255,.10);border-radius:7px;padding:6px 4px;text-align:center;overflow:hidden}.tdr-garage-dom-stat span{display:block;min-width:0;font-size:clamp(6px,.72vw,8px);line-height:1.15;color:#8fa1c7;font-weight:900;overflow-wrap:anywhere}.tdr-garage-dom-stat strong{display:block;min-width:0;font-size:clamp(10px,1.15vw,14px);line-height:1.15;margin-top:3px;overflow-wrap:anywhere}.tdr-garage-dom-actions{display:grid;grid-template-columns:minmax(130px,1.55fr) minmax(90px,1fr);gap:9px;margin-top:10px}.tdr-garage-dom-actions button{height:42px;border-radius:6px;font-weight:1000;border:1px solid rgba(183,192,255,.22);background:#141b33}.tdr-garage-dom-actions .primary{background:#2bff88;color:#07131b;border-color:#8dffc8}.tdr-garage-dom-actions button:disabled{background:#2b3445;color:#8e9caf;border-color:#556172}
@media(max-height:430px){#${DOM_ID}{grid-template-rows:54px minmax(0,1fr);padding:6px 10px 10px}.tdr-garage-dom-layout{padding-top:7px;gap:9px}.tdr-garage-dom-listpanel{grid-template-rows:34px}.tdr-garage-dom-kicker{padding:9px 13px 5px;font-size:11px}.tdr-garage-dom-car{min-height:78px;grid-template-columns:60px 1fr;padding:5px 7px;margin-bottom:6px}.tdr-garage-dom-car img{width:55px;height:65px}.tdr-garage-dom-lockthumb{width:55px;height:65px;font-size:25px}.tdr-garage-dom-carname{font-size:12px;margin-bottom:4px}.tdr-garage-dom-carmeta{font-size:9px}.tdr-garage-dom-hero{padding:10px;gap:10px;grid-template-columns:minmax(190px,43%) minmax(0,1fr)}.tdr-garage-dom-cardzone{padding:6px 2px}.tdr-garage-dom-cardzone img{max-height:92%}.tdr-garage-dom-meta{margin-top:7px;gap:5px}.tdr-garage-dom-meta div{padding:4px 6px}.tdr-garage-dom-personality{margin-top:6px;font-size:9px}.tdr-garage-dom-stats{padding-top:6px;gap:5px}.tdr-garage-dom-stat{padding:5px}.tdr-garage-dom-actions{margin-top:6px}.tdr-garage-dom-actions button{height:34px;font-size:11px}}
`;
    s.textContent+=`
      #tdr-garage-player-dom .tdr-garage-skin-tray{padding:9px 0 4px;display:grid;gap:7px;}
      #tdr-garage-player-dom .tdr-garage-skin-title{font:900 11px system-ui;letter-spacing:.08em;color:#ffe1a1;}
      #tdr-garage-player-dom .tdr-garage-skin-choices{display:flex;gap:8px;max-width:100%;overflow-x:auto;touch-action:pan-x;-webkit-overflow-scrolling:touch;}
      #tdr-garage-player-dom .tdr-garage-skin-choices button{min-width:110px;max-width:140px;display:grid;justify-items:center;gap:3px;padding:5px;border:1px solid rgba(105,211,238,.32);border-radius:10px;background:rgba(5,22,35,.78);font:800 10px system-ui;cursor:pointer;touch-action:manipulation;}
      #tdr-garage-player-dom .tdr-garage-skin-choices button.is-equipped{border-color:#efc56a;background:rgba(99,74,31,.25);}
      #tdr-garage-player-dom .tdr-garage-skin-choices button:disabled{opacity:.52;cursor:default;}
      #tdr-garage-player-dom .tdr-garage-skin-choices img{width:52px;height:78px;object-fit:contain;max-height:23vh;}
      #tdr-garage-player-dom .tdr-garage-skin-choices small{font-size:9px;color:#92d8eb;text-align:center;}
      @media(max-height:430px){#tdr-garage-player-dom .tdr-garage-skin-choices img{height:44px;}#tdr-garage-player-dom .tdr-garage-skin-choices button{min-width:87px;}}
    `;
    document.head.appendChild(s);
  }

  _installPlayerDomGarage(){
    if(this._mode!=='player')return;
    this._removePlayerDomGarage();this._ensurePlayerDomStyle();
    const canvas=this.game?.canvas,host=canvas?.parentElement||document.getElementById('app')||document.body;if(!host)return;
    if(getComputedStyle(host).position==='static')host.style.position='relative';
    const root=document.createElement('div');root.id=DOM_ID;host.appendChild(root);this._playerGarageDom=root;
    const L=labels();
    root.innerHTML=`<main class="tdr-garage-dom-layout"><section class="tdr-garage-dom-listpanel"><div class="tdr-garage-dom-kicker">${esc(L.collection)}</div><div class="tdr-garage-dom-list"></div></section><section class="tdr-garage-dom-hero"><div class="tdr-garage-dom-cardzone"><img alt="" draggable="false" decoding="async" hidden><div class="tdr-garage-dom-mystery-card" aria-hidden="true">?</div></div><div class="tdr-garage-dom-info"><div class="tdr-garage-dom-content"></div><div class="tdr-garage-dom-footer"></div></div></section></main>`;
    // Player Garage skips legacy _rebuild; mount header in the actual visible DOM.
    const header=createAppHeader({title:L.garage,onBack:()=>returnToLobbyFromGarage(this)});
    header.classList.remove('tdr-store-header');header.classList.add('tdr-player-garage-head');root.prepend(header);
    const list=root.querySelector('.tdr-garage-dom-list');
    (this._cars||[]).forEach((car,index)=>{
      const locked=this._lockedCar(car.id),spec=car.spec||{},btn=document.createElement('button');
      btn.type='button';btn.className=`tdr-garage-dom-car${index===this._selectedIndex?' is-selected':''}${locked?' is-locked':''}`;btn.dataset.index=String(index);
      // No silhouettes or actual artwork are requested before unlock.
      const src=locked?null:skinPreview(car.id,spec);
      const category=locked?'':getVehicleClass(spec),rarity=locked?'':localizedValue(spec.rarity,'rarity');
      btn.innerHTML=`${locked?'<span class="tdr-garage-dom-lockthumb" aria-hidden="true">?</span>':src?`<img src="${src}" alt="" draggable="false" loading="lazy" decoding="async">`:''}<div><div class="tdr-garage-dom-carname">${locked?'???':esc(String(spec.name||car.id).toUpperCase())}</div><div class="tdr-garage-dom-carmeta">${locked?`🔒 ${esc(L.locked)}`:`${esc(spec.brand||'—')} · ${esc(category)}<br>${esc(rarity)} · #${String(spec.collectionNo||0).padStart(3,'0')}`}</div></div>`;
      btn.addEventListener('click',()=>{this._selectedIndex=index;this._renderPlayerDomSelection();});
      list?.appendChild(btn);
    });
    this._renderPlayerDomSelection();
    // The shared centered rail owns initial positioning and native momentum.
  }

  _renderPlayerDomSelection(){
    const root=this._playerGarageDom;if(!root?.isConnected)return;
    const selected=this._cars?.[this._selectedIndex];if(!selected)return;
    const L=labels(),locked=this._lockedCar(selected.id),spec=selected.spec||{};
    root.querySelectorAll('.tdr-garage-dom-car').forEach((node,i)=>node.classList.toggle('is-selected',i===this._selectedIndex));
    const zone=root.querySelector('.tdr-garage-dom-cardzone'),img=zone?.querySelector('img');
    // Switching to a locked car clears even the previously displayed image URL.
    syncGarageHeroCardMedia(zone,img,locked,locked?null:skinPreview(selected.id,spec));
    const info=root.querySelector('.tdr-garage-dom-content'),footer=root.querySelector('.tdr-garage-dom-footer');if(!info)return;
    if(locked){
      // Locked cars never expose a performance panel or a car-card image.
      info.innerHTML=`<div class="tdr-garage-dom-selected">${esc(L.selected)}</div><h2 class="tdr-garage-dom-title">???</h2><div class="tdr-garage-dom-brand">${esc(L.mystery)}</div><p class="tdr-garage-dom-personality">🔒 ${esc(L.discover)}</p>`;footer.innerHTML=`<div class="tdr-garage-dom-actions"><button type="button" class="primary" disabled>${esc(L.locked)}</button><button type="button" data-back>${esc(L.back)}</button></div>`;
    }else{
      const live=getEffectiveCarSpec(selected.id),garage=loadGarage(),tuning=garageTuning(garage,selected.id),resolved=resolveCarParamsWithTuning(live,tuning),top=Math.round(attainableTopSpeedKmh(resolved)),accel=Math.round(resolved.accel||0),brake=Math.round(resolved.brakeForce||0),zero100=zeroToKmhSeconds(resolved,100),zero100Text=zero100==null?'—':`${zero100.toFixed(2)} s`,pr=internalPr(garageInternalStats(spec,garage,selected.id));
      let personality='';try{personality=t(`garage.personality.${selected.id}`)||'';}catch{}
      const category=getVehicleClass(spec),rarity=localizedValue(spec.rarity,'rarity');
      info.innerHTML=`<div class="tdr-garage-dom-selected">${esc(L.selected)}</div><h2 class="tdr-garage-dom-title">${esc(String(spec.name||selected.id).toUpperCase())}</h2><div class="tdr-garage-dom-brand">${esc(String(spec.brand||'—').toUpperCase())}</div><div class="tdr-garage-dom-meta"><div><span>${esc(L.category)}</span><strong>${esc(category)}</strong></div><div><span>${esc(L.rarity)}</span><strong>${esc(rarity)}</strong></div><div><span>${esc(L.collectionNo)}</span><strong>#${String(spec.collectionNo||0).padStart(3,'0')}</strong></div><div><span>${esc(L.role)}</span><strong>${esc(spec.role||'—')}</strong></div></div>${personality?`<p class="tdr-garage-dom-personality">${esc(personality)}</p>`:''}<div class="tdr-garage-dom-stats"><div class="tdr-garage-dom-stat"><span>${esc(L.top)}</span><strong>${top} km/h</strong></div><div class="tdr-garage-dom-stat"><span>${esc(L.accel)}</span><strong>${accel}</strong></div><div class="tdr-garage-dom-stat"><span>${esc(L.brake)}</span><strong>${brake}</strong></div><div class="tdr-garage-dom-stat"><span>${esc(L.zero100)}</span><strong>${esc(zero100Text)}</strong></div><div class="tdr-garage-dom-stat"><span>${esc(L.pr)}</span><strong>${pr}</strong></div></div>`;footer.innerHTML=`<div class="tdr-garage-dom-actions"><button type="button" class="primary" data-select>${esc(L.select)}</button><button type="button" data-back>${esc(L.back)}</button></div>`;
      if(hasAlternativeSkins(selected.id)){
        const equipped=getEquippedCarSkin(selected.id,{spec,dev:!IS_PROD_BUILD});
        const skinTray=document.createElement('section');skinTray.className='tdr-garage-skin-tray';
        skinTray.innerHTML=`<strong class="tdr-garage-skin-title">PERSONALIZAR · SKINS</strong><div class="tdr-garage-skin-choices">${availableCarSkins(selected.id,spec).map(s=>{
          const unlocked=skinIsUnlocked(selected.id,s.id,{dev:!IS_PROD_BUILD});
          return `<button type="button" data-skin="${s.id}" class="${equipped.id===s.id?'is-equipped':''}" ${unlocked?'':'disabled aria-disabled="true"'} title="${esc(s.name)}"><img src="${BASE}assets/skins/${s.file}" alt="" draggable="false"><span>${s.premium?'★ ':''}${esc(s.name)}</span><small>${equipped.id===s.id?'EQUIPADA':unlocked?'EQUIPAR':'PREMIUM · BLOQUEADA'}</small></button>`;
        }).join('')}</div>`;
        info.appendChild(skinTray);
        skinTray.querySelectorAll('[data-skin]').forEach(button=>button.addEventListener('click',()=>{
          if(this._lockedCar(selected.id))return;
          const result=equipCarSkin(selected.id,button.dataset.skin,{spec,dev:!IS_PROD_BUILD});
          if(result.ok)this._renderPlayerDomSelection(); // Fixed collection card remains unchanged.
        }));
      }
    }
    footer.querySelector('[data-select]')?.addEventListener('click',()=>{if(this._lockedCar(selected.id))return;try{localStorage.setItem('tdr2:carId',selected.id);}catch{}returnToLobbyFromGarage(this);});
    footer.querySelector('[data-back]')?.addEventListener('click',()=>returnToLobbyFromGarage(this));
  }

  _removePlayerDomGarage(){disposeAppWallets(this._playerGarageDom);try{this._playerGarageDom?.remove();}catch{}this._playerGarageDom=null;}
}
