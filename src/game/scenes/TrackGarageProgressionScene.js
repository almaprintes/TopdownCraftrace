import {currentAiCareerScope} from '../ai/aiPilotCareerScope.js';
import {settleStandaloneJinamarWorkshop} from '../ai/circuitWorkshopRuntime.js';
import {openRallyCompetition} from '../ui/rallyCompetitionUi.js';
import {getRallyEdition} from '../rally/rallyEditions.mjs';
import { IS_PROD_BUILD } from '../buildTarget.js';
import {canOpenJinamarOnline} from '../online/jinamarOnlineRace.mjs';
import {presentJinamarDuelIntro} from '../ui/jinamarDuelIntro.js';
import { TrackGarageScene as CurrentTrackGarageScene } from './TrackGarageHideSpecialScene.js';
import { isTrackUnlocked, isDevSelectableStage, devFullTrackAccessEnabled } from '../tracks/trackUnlocks.js';
import { getLanguage } from '../i18n/index.js';
import { photoRallyTimedDistanceMeters } from '../tracks/rallyDrivingProfile.js';
import { getTrackPublicName } from '../tracks/trackPublicNames.js';
import {createAppHeader,disposeAppWallets} from '../ui/TdrAppHeader.js';
import {selectorPhotoUrl,selectorTrackKind} from '../tracks/trackSelectorPhotos.js';
import selectorPhotoCss from '../ui/trackSelectorPhoto.css?inline';
import selectorRallyCss from '../ui/trackSelectorRallyGroups.css?inline';
import '../ui/racingMenu.css';
import {partitionSelectorTracks,rallySelectorGroupId,selectRallyGroupIndex} from '../tracks/trackSelectorRallyGroups.js';

const FONT='system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif';
const ROOT_ID='tdr-track-selector-dom';
const STYLE_ID='tdr-track-selector-dom-style';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));

function pts(track){return (track?.centerline||[]).map(p=>Array.isArray(p)?{x:+p[0],y:+p[1]}:{x:+p?.x,y:+p?.y}).filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.y));}
function surface(track){return /dirt|tierra|gravel|grava/i.test(String(track?.surface||track?.meta?.trackSurface||track?.meta?.surface||''))?'TIERRA':'ASFALTO';}
function lengthWorld(track){const direct=Number(track?.length??track?.trackLength??track?.meta?.length??track?.meta?.trackLength);if(Number.isFinite(direct)&&direct>0)return direct;const p=pts(track);let d=0;const end=track?.closed===false?p.length-1:p.length;for(let i=0;i<end;i++){const a=p[i],b=p[(i+1)%p.length];d+=Math.hypot(b.x-a.x,b.y-a.y);}return d;}
function lengthM(track){return photoRallyTimedDistanceMeters(track)??Math.max(0,Math.round(lengthWorld(track)*.18));}
function sectors(track){const n=Number(track?.sectors);if(Number.isFinite(n)&&n>0)return Math.round(n);return Array.isArray(track?.checkpointFractions)?Math.max(1,track.checkpointFractions.length+1):3;}
function publicName(track){return getTrackPublicName(track,getLanguage()).toUpperCase();}

function selectorKindLabel(track,locked,lang) {
  const kind=selectorTrackKind(track,locked);
  return kind==='RALLY'?'RALLY':kind==='LOCKED'?(lang==='en'?'LOCKED':'BLOQUEADO'):(lang==='en'?'CIRCUIT':'CIRCUITO');
}
function selectorPhoto(track,locked,large=false) {
  const src=selectorPhotoUrl(track,locked,import.meta.env.BASE_URL||'/');
  return src?`<img class="tdr-ts-photo" src="${src}" alt="" draggable="false" loading="${large?'eager':'lazy'}" decoding="async">`:'';
}

function trackSvg(track,locked=false){
  if(locked)return '<div class="tdr-ts-lock">🔒</div>';
  const all=pts(track);if(all.length<3)return '<div class="tdr-ts-no-preview">—</div>';
  // The Arafo rally has 2241 points. Its little outline should not create
  // thousands of DOM SVG segments when the player taps through photos.
  const step=Math.max(1,Math.ceil(all.length/160));
  const p=all.filter((_,i)=>i%step===0);
  if(track?.closed===false && p.at(-1)!==all.at(-1))p.push(all.at(-1));
  const xs=p.map(q=>q.x),ys=p.map(q=>q.y),minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys),bw=Math.max(1,maxX-minX),bh=Math.max(1,maxY-minY),pad=12,scale=Math.min((240-pad*2)/bw,(130-pad*2)/bh),ox=(240-bw*scale)/2-minX*scale,oy=(130-bh*scale)/2-minY*scale;
  const d=p.map((q,i)=>`${i?'L':'M'} ${(q.x*scale+ox).toFixed(1)} ${(q.y*scale+oy).toFixed(1)}`).join(' ')+(track?.closed===false?'':' Z');
  return `<svg viewBox="0 0 240 130" aria-hidden="true"><path d="${d}" class="tdr-ts-track-shadow"/><path d="${d}" class="tdr-ts-track-road"/></svg>`;
}
function ensurePhotoStyle(){
  const ID='tdr-track-selector-photo-style';
  let style=document.getElementById(ID);
  if(!style){style=document.createElement('style');style.id=ID;style.textContent=selectorPhotoCss+'\n'+selectorRallyCss;}
  // Always last: overrides the original selector and paddock skins.
  document.head.appendChild(style);
}
function ensureStyle(){
  if(document.getElementById(STYLE_ID))return;
  const s=document.createElement('style');s.id=STYLE_ID;s.textContent=`#${ROOT_ID}{position:absolute;inset:0;z-index:23000;background:#07111b;color:#fff;font-family:${FONT};pointer-events:auto;display:grid;grid-template-rows:auto 1fr;overflow:hidden}#${ROOT_ID} *{box-sizing:border-box}.tdr-ts-top{height:64px;margin:8px 12px 0;border:1px solid rgba(70,221,255,.35);border-radius:13px;background:#06121d;display:flex;align-items:center;justify-content:space-between;padding:0 16px}.tdr-ts-top h1{font-size:20px;margin:0;letter-spacing:.02em}.tdr-ts-back{border:1px solid #36576a;background:#102332;color:#fff;border-radius:8px;padding:10px 14px;font-weight:800}.tdr-ts-body{min-height:0;display:grid;grid-template-columns:minmax(250px,31%) 1fr;gap:14px;padding:12px}.tdr-ts-list{min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding-right:3px}.tdr-ts-card{width:100%;display:grid;grid-template-columns:92px 1fr;gap:11px;align-items:center;border:1px solid rgba(183,192,255,.18);background:#111a33;border-radius:10px;padding:8px;margin:0 0 8px;text-align:left;color:#fff;min-height:88px}.tdr-ts-card.active{border:2px solid #2bff88;background:#12243a}.tdr-ts-card.locked{background:#070b11;color:#8091a1}.tdr-ts-thumb{height:70px;border-radius:8px;background:#071016;display:grid;place-items:center;overflow:hidden}.tdr-ts-thumb svg{width:100%;height:100%}.tdr-ts-track-shadow{fill:none;stroke:#0b0f12;stroke-width:13;stroke-linecap:round;stroke-linejoin:round}.tdr-ts-track-road{fill:none;stroke:#747d82;stroke-width:8;stroke-linecap:round;stroke-linejoin:round}.tdr-ts-lock{font-size:28px}.tdr-ts-card-title{font-weight:900;font-size:13px;line-height:1.1}.tdr-ts-card-meta{font-size:10px;color:#9cb0c2;margin-top:8px;line-height:1.45}.tdr-ts-hero{min-width:0;min-height:0;border:1px solid rgba(183,192,255,.16);border-radius:14px;background:#0c1724;display:grid;grid-template-rows:auto minmax(0,1fr) auto;overflow:hidden}.tdr-ts-hero-head{text-align:center;padding:16px 18px 8px}.tdr-ts-hero-kicker{font-size:10px;color:#6c8395;font-weight:900;letter-spacing:.12em}.tdr-ts-hero-name{font-size:28px;font-weight:1000;margin-top:4px}.tdr-ts-preview{margin:4px 20px 10px;border-radius:14px;background:radial-gradient(circle at 50% 45%,#24402f,#102218 65%,#08110d);display:grid;place-items:center;min-height:0;overflow:hidden}.tdr-ts-preview svg{width:min(88%,700px);height:88%}.tdr-ts-preview .tdr-ts-track-shadow{stroke-width:16}.tdr-ts-preview .tdr-ts-track-road{stroke-width:10}.tdr-ts-locked-hero{font-size:54px;text-align:center}.tdr-ts-locked-hero strong{display:block;font-size:34px;margin-top:8px}.tdr-ts-locked-hero span{display:block;font-size:12px;color:#91a6b6;margin-top:8px}.tdr-ts-footer{display:grid;grid-template-columns:1fr auto;gap:16px;align-items:center;padding:12px 18px 16px}.tdr-ts-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.tdr-ts-stat{border-right:1px solid rgba(183,192,255,.10);padding:0 10px}.tdr-ts-stat:last-child{border-right:0}.tdr-ts-stat small{display:block;color:#8295a6;font-size:8px;font-weight:900}.tdr-ts-stat strong{display:block;margin-top:4px;font-size:14px}.tdr-ts-select{min-width:220px;height:46px;border:0;border-radius:8px;background:#2bff88;color:#07131b;font-weight:1000;font-size:14px}.tdr-ts-select:disabled{background:#263542;color:#8ea0ad}@media(max-width:760px){.tdr-ts-body{grid-template-columns:43% 1fr;gap:8px;padding:8px}.tdr-ts-card{grid-template-columns:70px 1fr;padding:6px;min-height:76px}.tdr-ts-thumb{height:58px}.tdr-ts-card-title{font-size:11px}.tdr-ts-card-meta{font-size:9px;margin-top:5px}.tdr-ts-hero-name{font-size:20px}.tdr-ts-preview{margin:2px 10px 8px}.tdr-ts-footer{grid-template-columns:1fr;padding:8px 10px 12px}.tdr-ts-select{width:100%;min-width:0;height:40px}.tdr-ts-stats{gap:2px}.tdr-ts-stat{padding:0 5px}.tdr-ts-stat strong{font-size:11px}.tdr-ts-top{height:54px;margin:6px 8px 0}.tdr-ts-top h1{font-size:16px}}@media(max-height:520px){.tdr-ts-top{height:48px}.tdr-ts-body{padding-top:6px}.tdr-ts-card{min-height:68px}.tdr-ts-thumb{height:52px}.tdr-ts-hero-head{padding:8px 10px 4px}.tdr-ts-hero-name{font-size:18px}.tdr-ts-preview{margin-bottom:4px}.tdr-ts-footer{padding-top:5px;padding-bottom:7px}.tdr-ts-select{height:36px}}`;
  document.head.appendChild(s);
}

export class TrackGarageScene extends CurrentTrackGarageScene {
  _fullTrackAccess(){return this._mode==='admin'||devFullTrackAccessEnabled();}
  _lockedTrack(track){const key=track?.key||track?.id;return !this._fullTrackAccess()&&!isDevSelectableStage(key)&&!isTrackUnlocked(key);}

  init(data={}){
    super.init(data);
    this._localAiRallyMode=!IS_PROD_BUILD&&data.localAiRallyMode===true;
    this._rallyCatalogOnly=!IS_PROD_BUILD&&data.rallyCatalogOnly===true;
    if(this._localAiRallyMode||this._rallyCatalogOnly){this._trackCategory='rallies';this._trackRallyGroup=null;}
    this._localAiRallyContinue=this._localAiRallyMode&&getRallyEdition(data.localAiRallyContinue)?data.localAiRallyContinue:null;
    this._rallyCompetitionReturn=!IS_PROD_BUILD&&typeof data.rallyCompetitionReturn==='string'?data.rallyCompetitionReturn:null;
    this._rallyReturnTrack=!IS_PROD_BUILD&&typeof data.rallyReturnTrack==='string'?data.rallyReturnTrack:null;
  }

  create(){
    super.create();

    if(!this._fullTrackAccess()&&Array.isArray(this._tracks)&&this._tracks.length){
      const selectedKey=this._tracks?.[this._index]?.key||this._tracks?.[this._index]?.id;
      const originalOrder=new Map(this._tracks.map((track,i)=>[track?.key||track?.id,i]));
      this._tracks=[...this._tracks].sort((a,b)=>{const aLocked=this._lockedTrack(a)?1:0,bLocked=this._lockedTrack(b)?1:0;if(aLocked!==bLocked)return aLocked-bLocked;return (originalOrder.get(a?.key||a?.id)??0)-(originalOrder.get(b?.key||b?.id)??0);});
      let next=this._tracks.findIndex(t=>(t?.key||t?.id)===selectedKey);if(next<0||this._lockedTrack(this._tracks[next]))next=this._tracks.findIndex(t=>!this._lockedTrack(t));this._index=next>=0?next:0;
      try{this._commercial?.destroy?.(true);}catch{}this._commercial=null;try{this._buildCommercial?.();}catch{}
    }

    if(this._mode!=='admin')this._installDomSelector();
  }

  _openTrackCategory(category){
    const {groups,circuitIndices}=partitionSelectorTracks(this._tracks);
    if(category==='circuits'){
      if(!circuitIndices.includes(this._index)){
        this._index=selectRallyGroupIndex({indices:circuitIndices},this._lastCircuitIndex,i=>this._lockedTrack(this._tracks[i]))??this._index;
      }
    }else if(category!=='rallies'||!groups.length)return;
    this._trackCategory=category;
    this._trackRallyGroup=null;
    this._installDomSelector();
    requestAnimationFrame(()=>this._trackSelectorDom?.querySelector('[data-index].active,[data-rally-group]')?.focus?.({preventScroll:true}));
  }

  _openTrackRallyGroup(id){
    if(this._trackCategory!=='rallies')return;
    const group=partitionSelectorTracks(this._tracks).groups.find(g=>g.id===id);
    if(!group)return;
    const initial=this._index;
    if(!rallySelectorGroupId(this._tracks[initial])) this._lastCircuitIndex=initial;
    this._trackRallyGroup=id;
    this._index=selectRallyGroupIndex(group,this._rallyGroupLast?.[id]??initial,i=>this._lockedTrack(this._tracks[i]));
    this._installDomSelector();
    requestAnimationFrame(()=>this._trackSelectorDom?.querySelector('[data-index].active')?.focus?.({preventScroll:true}));
  }

  _leaveTrackRallyGroup(){
    const id=this._trackRallyGroup;
    (this._rallyGroupLast??={})[id]=this._index;
    this._trackRallyGroup=null;
    this._installDomSelector();
    requestAnimationFrame(()=>{
      const card=this._trackSelectorDom?.querySelector(`[data-rally-group="${id}"]`);
      card?.scrollIntoView?.({block:'nearest'});
      card?.focus?.({preventScroll:true});
    });
  }

  _backTrackCategory(){
    if(this._trackRallyGroup){this._leaveTrackRallyGroup();return;}
    const category=this._trackCategory;
    if(this._localAiRallyMode||this._rallyCatalogOnly){this.scene.start('menu',{openProgram:'modes'});return;}
    if(category==='home'){this.scene.start('menu');return;}
    if(category==='circuits')this._lastCircuitIndex=this._index;
    this._trackCategory='home';
    this._installDomSelector();
    requestAnimationFrame(()=>this._trackSelectorDom?.querySelector(`[data-track-category="${category}"]`)?.focus?.({preventScroll:true}));
  }

  _installDomSelector(){
    if(this._rallyCompetitionReturn){
      const group=partitionSelectorTracks(this._tracks).groups.find(g=>g.id===this._rallyCompetitionReturn);
      this._rallyCompetitionReturn=null;
      if(group){
        this._trackCategory='rallies';
        this._trackRallyGroup=group.id;
        const picked=group.indices.find(i=>{
          const track=this._tracks[i];return (track?.key||track?.id)===this._rallyReturnTrack&&!this._lockedTrack(track);
        });
        this._index=picked??selectRallyGroupIndex(group,this._index,i=>this._lockedTrack(this._tracks[i]))??this._index;
      }
    }
    ensureStyle();
    ensurePhotoStyle();
    try{this._commercial?.setVisible?.(false);}catch{}
    const host=this.game?.canvas?.parentElement||document.getElementById('app')||document.body;if(!host)return;
    if(getComputedStyle(host).position==='static')host.style.position='relative';
    const oldRoot=host.querySelector(`#${ROOT_ID}`);disposeAppWallets(oldRoot);oldRoot?.remove();
    const root=document.createElement('div');root.id=ROOT_ID;host.appendChild(root);this._trackSelectorDom=root;

    const racingMenu=this._rallyCatalogOnly||this._localAiRallyMode;
    root.classList.toggle('tdr-racing-menu',racingMenu);
    const render=()=>{
      const lang=getLanguage()==='en'?'en':'es',track=this._tracks?.[this._index],locked=this._lockedTrack(track);
      const scrollY=root.querySelector('.tdr-ts-list')?.scrollTop||0;
      const {groups:allGroups,circuitIndices}=partitionSelectorTracks(this._tracks);
      const groups=this._localAiRallyMode&&!this._rallyCatalogOnly?allGroups.filter(g=>getRallyEdition(g.id)):allGroups;
      const category=this._trackCategory??'home';
      const group=category==='rallies'?groups.find(g=>g.id===this._trackRallyGroup):null;
      const isCatalog=category==='home'||(category==='rallies'&&!group);
      root.dataset.rallyView=group?.id??category;
      root.classList.toggle('has-rally-groups',groups.length>0);
      const cards=(isCatalog?[]:group?.indices??circuitIndices).map((i,ordinal)=>{
        const t=this._tracks[i];
        const l=this._lockedTrack(t),kind=selectorTrackKind(t,l),name=l?'???':publicName(t);
        const tag=selectorKindLabel(t,l,lang);
        const timingCode=String(t?.meta?.eventStage??t?.meta?.meta?.eventStage??'');
        const badge=group&&!l&&/^TC ?[0-9/]+$/i.test(timingCode)?timingCode:String(ordinal+1).padStart(2,'0');
        return `<button class="tdr-ts-card ${i===this._index?'active':''} ${l?'locked':''} ${kind==='RALLY'?'is-rally':''}" data-index="${i}" type="button" aria-pressed="${i===this._index}">
          <div class="tdr-ts-thumb">${trackSvg(t,l)}${selectorPhoto(t,l)}<span class="tdr-ts-thumb-tag">${kind==='RALLY'?'⛰ ':'🏁 '}${tag}</span></div>
          <div class="tdr-ts-card-copy"><div class="tdr-ts-card-title">${name}</div>
          <div class="tdr-ts-card-meta">${racingMenu?(l?(lang==='en'?'LOCKED':'BLOQUEADO'):`${(lengthM(t)/1000).toLocaleString(lang,{maximumFractionDigits:2})} km`):`${badge} · ${l?(lang==='en'?'LOCKED':'BLOQUEADO'):surface(t)}<br>${l?'—':`${lengthM(t)} m · ${sectors(t)} ${lang==='en'?'sectors':'sectores'}`}`}</div></div></button>`;
      }).join('');
      let saved='';
      try{saved=localStorage.getItem('tdr2:trackKey');}catch{}
      const selectedGroup=rallySelectorGroupId({key:saved});
      const groupCards=category==='rallies'&&!group?groups.map(g=>{
        const coverIndex=g.indices.find(i=>(this._tracks[i]?.key||this._tracks[i]?.id)===g.coverId&&!this._lockedTrack(this._tracks[i]))
          ??g.indices.find(i=>!this._lockedTrack(this._tracks[i]));
        const cover=coverIndex===undefined?'':selectorPhoto(this._tracks[coverIndex],false);
        const count=g.standalone?(lang==='en'?'HILL CLIMB · 1 STAGE':'SUBIDA · 1 TRAMO')
          :`${g.indices.length} ${lang==='en'?(g.indices.length===1?'STAGE':'STAGES'):(g.indices.length===1?'TRAMO':'TRAMOS')}`;
        return `<button class="tdr-ts-rally-group ${g.id===selectedGroup?'has-selected':''}" data-rally-group="${g.id}" type="button">${cover}<span class="tdr-ts-rally-icon" aria-hidden="true">›</span><span class="tdr-ts-rally-name">${g.name}</span><span class="tdr-ts-rally-count">${count}</span></button>`;
      }).join(''):'';
      const heading=(text,type='')=>`<h2 class="tdr-ts-group-heading ${type}">${text}</h2>`;
      const circuitLabel=lang==='en'?'Circuits':'Circuitos';
      const rallyLabel='Rallies';
      const coverAt=indices=>indices.find(i=>!this._lockedTrack(this._tracks[i]));
      const categoryTile=(id,title,copy,index,disabled=false)=>{
        const cover=index===undefined?'':selectorPhoto(this._tracks[index],false,true);
        const icon=id==='circuits'?'◉':'▲';
        return `<button class="tdr-ts-category tdr-ts-category--${id}" data-track-category="${id}" type="button" aria-label="${title}" ${disabled?'disabled':''}>${cover}
          <span class="tdr-ts-category-icon" aria-hidden="true">${icon}</span>
          <span class="tdr-ts-category-copy"><strong>${title}</strong><span>${copy}</span></span>
          <span class="tdr-ts-category-arrow" aria-hidden="true">›</span>
        </button>`;
      };
      const catalog=category==='home'
        ?`<div class="tdr-ts-category-grid">
          ${categoryTile('circuits',circuitLabel,lang==='en'?'Closed tracks and duels':'Pistas cerradas y duelos',coverAt(circuitIndices),!circuitIndices.length&&IS_PROD_BUILD)}
          ${categoryTile('rallies',rallyLabel,groups.length?(lang==='en'?'Events, stages and hill climbs':'Rallies, tramos y subidas'):(lang==='en'?'No rallies available':'No hay rallies disponibles'),coverAt(groups.flatMap(g=>g.indices)),!groups.length)}
        </div>`
        :`<div class="tdr-ts-list tdr-ts-event-list"><div class="tdr-ts-rally-grid">${groupCards}</div></div>`;
      const edition=!IS_PROD_BUILD&&group?getRallyEdition(group.id):null;
      const rallyAction=edition&&edition.stages.every(stage=>group.indices.some(i=>!this._lockedTrack(this._tracks[i])&&(this._tracks[i]?.key||this._tracks[i]?.id)===stage.trackId))
        ?'<button class="tdr-ts-rally-compete" data-rally-compete type="button">'+(lang==='en'?'FULL RALLY · '+edition.stages.length+' STAGES':'RALLY COMPLETO · '+edition.stages.length+' TRAMOS')+'</button>':'';
      const list=group
        ?heading(group.standalone?(lang==='en'?'HILL CLIMB':'SUBIDA'):(lang==='en'?'RALLY STAGES':'TRAMOS DEL RALLY'),'tdr-ts-rally-breadcrumb')+rallyAction+cards
        :cards;
      disposeAppWallets(root);
      root.innerHTML=isCatalog?`<div class="tdr-ts-category-body">${catalog}</div>`:(()=>{
        const heroPhoto=selectorPhoto(track,locked,true);
        const hero=locked
          ?`<div class="tdr-ts-locked-hero">🔒<strong>???</strong><span>${lang==='en'?'TRACK LOCKED · DISCOVER IT BY PLAYING':'CIRCUITO BLOQUEADO · DESCÚBRELO JUGANDO'}</span></div>`
          :`${trackSvg(track,false)}${heroPhoto}<span class="tdr-ts-hero-badge">${selectorTrackKind(track)==='RALLY'?'⛰ ':'🏁 '}${selectorKindLabel(track,false,lang)}</span>
            <span class="tdr-ts-hero-caption">${publicName(track)}</span><span class="tdr-ts-route-mark">${trackSvg(track,false)}</span>`;
        const stageStats=`<div class="tdr-ts-stats"><div class="tdr-ts-stat"><small>${lang==='en'?'LENGTH':'LONGITUD'}</small><strong>${locked?'—':`${lengthM(track)} m`}</strong></div><div class="tdr-ts-stat"><small>${lang==='en'?'SECTORS':'SECTORES'}</small><strong>${locked?'—':sectors(track)}</strong></div><div class="tdr-ts-stat"><small>${lang==='en'?'SURFACE':'SUPERFICIE'}</small><strong>${locked?'—':surface(track)}</strong></div></div>`;
        return `<div class="tdr-ts-body">${!IS_PROD_BUILD&&category==='circuits'?'<div class="tdr-ts-circuit-rail">':''}<div class="tdr-ts-list">${list}</div>${!IS_PROD_BUILD&&category==='circuits'?'</div>':''}<section class="tdr-ts-hero ${selectorTrackKind(track,locked)==='RALLY'?'is-rally':''}"><div class="tdr-ts-hero-head"><div class="tdr-ts-hero-kicker">${lang==='en'?'SELECTED TRACK':'CIRCUITO SELECCIONADO'}</div><div class="tdr-ts-hero-name">${locked?'???':publicName(track)}</div></div><div class="tdr-ts-preview ${heroPhoto?'has-photo':''}">${hero}</div><div class="tdr-ts-footer">${racingMenu?`<details class="tdr-ts-stage-details"><summary>${lang==='en'?'Track details':'Datos del tramo'}</summary>${stageStats}</details>`:stageStats}<button class="tdr-ts-select" type="button" ${locked?'disabled':''}>${locked?(lang==='en'?'LOCKED':'BLOQUEADO'):(racingMenu?(lang==='en'?'RACE THIS STAGE':'CORRER TRAMO'):(lang==='en'?'SELECT TRACK':'SELECCIONAR'))}</button></div></section></div>`;
      })();
      // Jinámar belongs exclusively to Rally, including the shared catalogue.
      if(this._rallyCatalogOnly&&category==='rallies'&&!group){
        const scope=currentAiCareerScope();
        void settleStandaloneJinamarWorkshop(scope,null,{activeScope:currentAiCareerScope});
        const shortcuts=document.createElement('nav');shortcuts.className='tdr-rally-catalog-shortcuts';
        shortcuts.setAttribute('aria-label',lang==='en'?'Rally tools':'Opciones de Rally');
        for(const [view,es,en] of [['rally-duel','Amigos por turnos','Pass-and-play'],
          ['rally-ai-history','Mis carreras IA','My AI races'],['rally-history','Palmarés de duelos','Duel history']]){
          const button=document.createElement('button');button.type='button';button.className='tdr-ts-back';
          button.dataset.rallyShortcut=view;button.textContent=lang==='en'?en:es;
          button.onclick=()=>this.scene.start('menu',{openProgram:view});
          shortcuts.append(button);
        }
        root.querySelector('.tdr-ts-event-list')?.prepend(shortcuts);
      }
      if(!IS_PROD_BUILD&&category==='rallies'&&!group){
        const card=document.createElement('button');
        card.type='button';card.className='tdr-ts-rally-group tdr-ts-circuit-special';card.dataset.jinamarDuel='1';
        const specialPhoto=import.meta.env.BASE_URL+'assets/tracks/jinamar-historico-v1/painted-v1/overview.webp';
        card.innerHTML=(racingMenu?`<img class="tdr-ts-photo" src="${specialPhoto}" alt="" loading="lazy" decoding="async" draggable="false">`:'')+'<span class="tdr-ts-rally-icon" aria-hidden="true">›</span><span class="tdr-ts-rally-name">Circuito Islas Canarias · Jinámar</span><span class="tdr-ts-rally-count">'+(lang==='en'?'HEAD TO HEAD':'DUELO CARA A CARA')+'</span>';
        const eventList=root.querySelector('[data-rally-group]')?.parentElement;
        eventList?.prepend(card);
        if(this._rallyCatalogOnly&&canOpenJinamarOnline(IS_PROD_BUILD)){
          const online=card.cloneNode(true);
          delete online.dataset.jinamarDuel;
          online.dataset.jinamarOnlineEntry='1';
          online.querySelector('.tdr-ts-rally-name').textContent='Jinámar online';
          const badge=online.querySelector('.tdr-ts-rally-count');
          badge.textContent=lang==='en'?'BETA · TWO PLAYERS':'BETA · DOS PILOTOS';
          badge.style.color='#ff9494';
          online.onclick=()=>{
            online.disabled=true;
            void import('../ui/jinamarOnlineLobby.js').then(({openJinamarOnlineLobby})=>{
              if(root.isConnected)openJinamarOnlineLobby(this);
            }).catch(()=>{if(root.isConnected)online.querySelector('.tdr-ts-rally-name').textContent=
              lang==='en'?'Try opening Jinámar online again':'Vuelve a pulsar para abrir Jinámar online';})
              .finally(()=>{online.disabled=false;});
          };
          card.after(online);
        }
        card.addEventListener('click',()=>{
          if(card.disabled||document.querySelector('.tdr-jinamar-intro'))return;
          const dismiss=presentJinamarDuelIntro({onContinue:pilot=>{
            if(!root.isConnected)return;
            card.disabled=true;
            this.scene.start('race',{trackKey:'jinamar-historico-v1',gameMode:'duel',jinamarPilotId:pilot.id,rallyFromCatalog:this._rallyCatalogOnly});
          }});
          this.events?.once?.('shutdown',dismiss);
        });
      }
      const rail=root.querySelector('.tdr-ts-list');
      if(rail)rail.scrollTop=scrollY;
      root.querySelectorAll('img.tdr-ts-photo').forEach(img=>img.addEventListener('error',()=>{
        const holder=img.parentElement;
        img.remove();
        holder?.classList.remove('has-photo');
      }));
      const header=createAppHeader({title:group?.name||(category==='circuits'?circuitLabel:category==='rallies'?rallyLabel:lang==='en'?'TRACK SELECTOR':'SELECTOR DE PISTAS'),onBack:()=>this._backTrackCategory()});
      header.classList.remove('tdr-store-header');header.classList.add('tdr-ts-top');
      header.querySelector('.tdr-app-back')?.classList.add('tdr-ts-back');
      root.prepend(header);
      root.querySelectorAll('[data-track-category]').forEach(btn=>btn.addEventListener('click',()=>this._openTrackCategory(btn.dataset.trackCategory)));
      root.querySelectorAll('[data-rally-group]').forEach(btn=>btn.addEventListener('click',()=>this._openTrackRallyGroup(btn.dataset.rallyGroup)));
      root.querySelectorAll('[data-index]').forEach(btn=>btn.addEventListener('click',(event)=>{const index=clamp(Number(btn.dataset.index)||0,0,this._tracks.length-1);if(typeof this._selectTrackCard==='function'){this._selectTrackCard(index);if(!event.detail)requestAnimationFrame(()=>this._trackSelectorDom?.querySelector(`[data-index="${index}"]`)?.focus?.({preventScroll:true}));return;}this._index=index;render();requestAnimationFrame(()=>root.querySelector(`[data-index="${this._index}"]`)?.scrollIntoView?.({block:'nearest'}));}));
      root.querySelector('[data-rally-compete]')?.addEventListener('click',()=>openRallyCompetition(this,group.id,{rated:this._localAiRallyMode}));
      root.querySelector('.tdr-ts-select')?.addEventListener('click',()=>this._launchSelected());
    };
    render();
    if(!this._trackSelectorCleanupInstalled){
      this._trackSelectorCleanupInstalled=true;
      this.events.once('shutdown',()=>{
        this._trackSelectorCleanupInstalled=false;
        this._centeredTrackRail?.destroy?.();
        this._centeredTrackRail=null;
        const current=this._trackSelectorDom;
        disposeAppWallets(current);
        current?.remove();
        this._trackSelectorDom=null;
      });
    }
  }

  _trackItem(x,y,w,h,track,i){
    const out=super._trackItem(x,y,w,h,track,i);if(!out?.item||!this._lockedTrack(track))return out;
    const veil=this.add.rectangle(0,0,w,h,0x03070d,.88).setOrigin(0),lock=this.add.text(w/2,h/2-12,'🔒',{fontFamily:FONT,fontSize:'25px',color:'#ffffff'}).setOrigin(.5),mystery=this.add.text(w/2,h/2+22,'???',{fontFamily:FONT,fontSize:'17px',fontStyle:'bold',color:'#d7e4ee',letterSpacing:2}).setOrigin(.5);out.item.add([veil,lock,mystery]);try{out.item.bringToTop(out.hit);}catch{}return out;
  }

  _trackHero(root,g,x,y,w,h){
    const track=this._tracks?.[this._index];super._trackHero(root,g,x,y,w,h);if(!root||!this._lockedTrack(track))return;const veil=this.add.rectangle(x,y,w,h,0x03070d,.91).setOrigin(0).setStrokeStyle(2,0x526a7a,.75),lock=this.add.text(x+w/2,y+h*.39,'🔒',{fontFamily:FONT,fontSize:'44px',color:'#ffffff'}).setOrigin(.5),title=this.add.text(x+w/2,y+h*.54,'???',{fontFamily:FONT,fontSize:'34px',fontStyle:'bold',color:'#ffffff',letterSpacing:4}).setOrigin(.5),note=this.add.text(x+w/2,y+h*.66,'CIRCUITO BLOQUEADO\nDESCÚBRELO JUGANDO',{fontFamily:FONT,fontSize:'12px',fontStyle:'bold',color:'#8fa9ba',align:'center',lineSpacing:5}).setOrigin(.5);root.add([veil,lock,title,note]);
  }

  _launchSelected(...args){
    const track=this._tracks?.[this._index];if(this._lockedTrack(track)){return;}
    if(this._localAiRallyMode){
      const group=this._trackRallyGroup,soloTrackId=track?.key||track?.id;
      if(getRallyEdition(group)?.stages.some(s=>s.trackId===soloTrackId))
        return openRallyCompetition(this,group,{rated:true,soloTrackId});
      return;
    }
    if(this._rallyCatalogOnly){
      const id=track?.key||track?.id,group=this._trackRallyGroup;
      if(!group||!id)return;
      if(getRallyEdition(group)?.stages.some(s=>s.trackId===id))
        return openRallyCompetition(this,group,{rated:true,soloTrackId:id});
      this.scene.start('race',{trackKey:id,gameMode:'timeattack',
        carId:localStorage.getItem('tdr2:carId')||'helix_spark',rallyFromCatalog:true,rallyNavigation:{rallyId:group}});
      return;
    }
    return super._launchSelected(...args);
  }
}
