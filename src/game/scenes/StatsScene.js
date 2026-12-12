import {profileReturn,returnFromPilotChild} from '../navigation/gameNavigation.js';
import { formatOdometerKm } from '../stats/odometerFormat.js';
import Phaser from 'phaser';
import {observeAppHeader,appBackLabel} from '../ui/TdrAppHeader.js';
import { getLanguage, t } from '../i18n/index.js';
import { unlockedCarIds } from '../cars/carUnlocks.js';
import { CAR_SPECS } from '../cars/carSpecs.js';
import {carVisualCandidates} from '../skins/carDisplayArt.js';
import {IS_PROD_BUILD} from '../buildTarget.js';
import { TRACK_REGISTRY } from '../tracks/trackRegistry.js';
import { PUBLISHED_TRACK_IDS, isTrackUnlocked } from '../tracks/trackUnlocks.js';
import { playableStatisticsTrackIds } from '../stats/playableStatisticsTracks.js';
import { getTrackPublicName } from '../tracks/trackPublicNames.js';
import { loadPlayerStats, reconcileTimeTrialHistory } from '../stats/playerStats.js';
import { masteryInfoForMeters, masteryWheelDataUri } from '../stats/carMastery.js';

const BASE=import.meta.env.BASE_URL||'/';
const fmtLap=(ms)=>{ms=Number(ms);if(!Number.isFinite(ms)||ms<=0)return'—';const m=Math.floor(ms/60000),s=(ms-m*60000)/1000;return`${m}:${s.toFixed(3).padStart(6,'0')}`;};
const fmtKm=(meters,lang)=>formatOdometerKm(meters,lang);
const esc=value=>String(value??'').replace(/[&<>\"]/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[ch]));
const trackName=(id,lang)=>getTrackPublicName(TRACK_REGISTRY?.[id]||id,lang);
function bestForCar(car,playable){let best=null,bestTrack=null;for(const [trackId,row] of Object.entries(car?.tracks||{})){if(!playable.has(trackId))continue;const ms=Number(row?.bestLapMs);if(Number.isFinite(ms)&&ms>0&&(best==null||ms<best)){best=ms;bestTrack=trackId;}}return{best,bestTrack};}

export class StatsScene extends Phaser.Scene{
  constructor(){super('StatsScene');this._root=null;this._selectedCar=null;this._selectedTrack=null;}
  create(data){
    this._statsNavigation=profileReturn(data);
    const host=this.game?.canvas?.parentElement||document.getElementById('app')||document.body;
    const root=document.createElement('div');root.className='tdr-stats-hub';host.appendChild(root);this._root=root;
    this._appHeaderDispose=observeAppHeader(root,'.sh-head');
    reconcileTimeTrialHistory();this._renderCars();
    this.events.once('shutdown',()=>{this._appHeaderDispose?.();this._appHeaderDispose=null;try{root.remove();}catch{}this._root=null;});
  }
  _playableTracks(){return playableStatisticsTrackIds(TRACK_REGISTRY,PUBLISHED_TRACK_IDS,isTrackUnlocked);}
  _data(){
    const stats=loadPlayerStats();
    const ids=unlockedCarIds().filter(id=>CAR_SPECS?.[id]);
    const playable=new Set(this._playableTracks());
    return ids.map(id=>{const spec=CAR_SPECS[id]||{};const car=stats.cars?.[id]||{meters:0,races:0,laps:0,tracks:{}};const mastery=masteryInfoForMeters(car.meters||0);return{id,spec,car,mastery,...bestForCar(car,playable)};});
  }
  _shell(title,backLabel){return `<style>
.tdr-stats-hub{position:absolute;inset:0;z-index:12000;background:radial-gradient(circle at 50% 0%,rgba(36,86,115,.25),transparent 40%),linear-gradient(180deg,#07131f,#020a11);color:#fff;font-family:Inter,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;box-sizing:border-box;padding:max(8px,var(--tdr-safe-top,8px)) max(10px,var(--tdr-safe-right,10px)) max(8px,var(--tdr-safe-bottom,8px)) max(10px,var(--tdr-safe-left,10px));display:grid;grid-template-rows:auto minmax(0,1fr);overflow:hidden}.tdr-stats-hub *{box-sizing:border-box}.sh-head{display:flex;align-items:center;gap:clamp(12px,2vw,24px);min-height:clamp(48px,9vh,72px);border-bottom:1px solid rgba(70,221,255,.28);padding:0 clamp(6px,1vw,14px)}.sh-back{min-width:clamp(92px,12vw,155px);height:clamp(36px,6.5vh,50px);border:1px solid #4e6d82;background:#0b1d2b;color:#fff;font-weight:900;letter-spacing:.08em}.sh-title{margin:0;font-size:clamp(22px,3.5vw,42px);line-height:1;font-weight:950}.sh-body{min-height:0;overflow:auto;padding:clamp(10px,1.8vh,18px) clamp(6px,1vw,14px) 10px}.sh-summary{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-bottom:12px}.sh-sum{border:1px solid rgba(255,255,255,.09);background:#081722;padding:10px 13px;min-height:68px}.sh-sum small{display:block;color:#8297a8;font-size:clamp(7px,.75vw,10px);font-weight:900;letter-spacing:.13em}.sh-sum strong{display:block;margin-top:4px;font-size:clamp(18px,2.3vw,30px);white-space:nowrap}.sh-sum.gold strong{color:#f4c554}.sh-sum.cyan strong{color:#6feaff}.sh-sum.green strong{color:#63f3a5}
.sh-cars{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(360px,100%),1fr));gap:10px}.sh-car{position:relative;overflow:hidden;border:1px solid rgba(70,221,255,.28);background:linear-gradient(145deg,#0a1f2d,#06131d);height:clamp(180px,30vh,235px);padding:10px;cursor:pointer;display:grid;grid-template-columns:minmax(125px,36%) minmax(0,1fr);gap:12px;clip-path:polygon(12px 0,100% 0,100% calc(100% - 12px),calc(100% - 12px) 100%,0 100%,0 12px)}.sh-car__art{min-width:0;min-height:0;display:grid;place-items:center;padding:16px 12px;overflow:hidden}.sh-car__art img{display:block;width:86%;height:86%;max-width:86%;max-height:86%;object-fit:contain;filter:drop-shadow(0 7px 9px rgba(0,0,0,.55))}.sh-car__info{min-width:0;display:grid;grid-template-rows:auto 1fr auto}.sh-car__top{display:flex;justify-content:space-between;gap:8px;z-index:2}.sh-car__name strong{display:block;font-size:clamp(15px,1.5vw,21px)}.sh-car__name small{display:block;margin-top:2px;color:#8297a8;font-size:9px;letter-spacing:.1em}.sh-car__badge{width:54px;height:54px;flex:0 0 auto}.sh-car__badge img{width:100%;height:100%;object-fit:contain}.sh-car__stats{align-self:end;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;border-top:1px solid rgba(255,255,255,.08);padding-top:7px}.sh-car__stats small{display:block;color:#7f94a5;font-size:7px;font-weight:900;letter-spacing:.08em}.sh-car__stats strong{display:block;margin-top:2px;font-size:clamp(12px,1.2vw,16px);white-space:nowrap}
.sh-detail-hero{display:grid;grid-template-columns:minmax(280px,.8fr) minmax(0,1.6fr);gap:10px;margin-bottom:10px}.sh-detail-card{border:1px solid rgba(70,221,255,.28);background:linear-gradient(145deg,#0a1f2d,#06131d);padding:10px;min-height:120px;display:grid;grid-template-columns:minmax(100px,42%) 1fr;align-items:center;gap:10px}.sh-detail-title{display:contents}.sh-detail-title img.car{display:block;width:88%;height:100px;object-fit:contain;margin:auto;filter:drop-shadow(0 6px 8px rgba(0,0,0,.5))}.sh-detail-title h2{margin:0;font-size:clamp(20px,2.6vw,34px)}.sh-detail-title p{margin:4px 0 0;color:#8fa5b5;font-size:11px}.sh-detail-metrics{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.sh-metric{border:1px solid rgba(255,255,255,.08);background:#081722;padding:10px;display:flex;flex-direction:column;justify-content:center}.sh-metric small{color:#8297a8;font-size:8px;font-weight:900}.sh-metric strong{margin-top:4px;font-size:clamp(18px,2vw,28px)}
.sh-track-compare{border:1px solid rgba(70,221,255,.25);background:#06131d;padding:10px}.sh-track-compare__head{display:flex;align-items:end;justify-content:space-between;gap:12px;margin-bottom:8px}.sh-track-compare__head h3{margin:0;font-size:clamp(14px,1.7vw,21px)}.sh-track-compare__head small{color:#8297a8}.sh-track-picker{display:flex;gap:6px;overflow-x:auto;padding:2px 0 9px;scrollbar-width:thin}.sh-track-pill{flex:0 0 auto;border:1px solid #38566b;background:#0a1a27;color:#b5c5d0;padding:7px 11px;font-size:9px;font-weight:900;white-space:nowrap;cursor:pointer}.sh-track-pill.active{border-color:#63f3a5;background:#103328;color:#fff;box-shadow:0 0 0 1px rgba(99,243,165,.16)}.sh-track-focus{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:14px;align-items:end;border:1px solid rgba(99,243,165,.28);background:linear-gradient(100deg,rgba(20,59,50,.55),rgba(8,23,34,.94));padding:11px 14px;margin-bottom:8px}.sh-track-focus small{display:block;color:#63f3a5;font-size:7px;font-weight:1000;letter-spacing:.14em}.sh-track-focus h2{margin:2px 0 0;font-size:clamp(20px,2.8vw,34px);line-height:1}.sh-track-record{text-align:right}.sh-track-record span{display:block;color:#8297a8;font-size:7px;font-weight:900;letter-spacing:.1em}.sh-track-record strong{display:block;margin-top:2px;color:#f4c554;font-size:clamp(18px,2.4vw,30px)}.sh-track-record em{display:block;color:#c6d7e2;font-size:8px;font-style:normal;font-weight:800}.sh-table-wrap{border-top:1px solid rgba(255,255,255,.08);padding-top:4px;overflow:auto}.sh-table{width:100%;border-collapse:collapse;min-width:620px}.sh-table th,.sh-table td{padding:8px;border-bottom:1px solid rgba(255,255,255,.09);text-align:left}.sh-table th{color:#7f95a7;font-size:8px}.sh-table td.time{color:#f4c554;font-weight:900}.sh-table td.km{color:#6feaff;font-weight:900}.sh-table td.unknown{color:#6f8392;font-weight:800}.sh-rank{font-weight:1000;color:#63f3a5;width:44px}.sh-compare-car{display:flex;align-items:center;gap:8px;min-width:180px}.sh-compare-car img{width:48px;height:34px;object-fit:contain}.sh-compare-car strong{display:block}.sh-compare-car small{display:block;color:#778d9d;font-size:8px}.sh-selected-row{background:rgba(70,221,255,.06)}.sh-empty{text-align:center;color:#71899b;padding:24px!important}
@media(max-height:430px){.sh-head{min-height:42px}.sh-body{padding-top:7px}.sh-summary{margin-bottom:8px}.sh-sum{min-height:52px;padding:6px 10px}.sh-car{height:clamp(156px,50vh,184px);padding:7px;grid-template-columns:minmax(105px,34%) minmax(0,1fr)}.sh-car__art{padding:13px 10px}.sh-car__art img{width:80%;height:80%;max-width:80%;max-height:80%}.sh-car__badge{width:42px;height:42px}.sh-detail-title img.car{height:82px}.sh-detail-card{min-height:92px}.sh-track-pill{padding:5px 9px}.sh-track-focus{padding:7px 10px}.sh-track-focus h2{font-size:19px}}
@media(max-width:850px){.sh-summary{grid-template-columns:repeat(2,1fr)}.sh-detail-hero{grid-template-columns:1fr}.sh-detail-metrics{grid-template-columns:repeat(2,1fr)}.sh-track-focus{grid-template-columns:1fr}.sh-track-record{text-align:left}}
</style><header class="sh-head"><button class="sh-back" type="button">${appBackLabel()}</button><h1 class="sh-title">${title}</h1></header><main class="sh-body"></main>`;}
  _renderCars(){
    const lang=getLanguage()==='en'?'en':'es',rows=this._data();
    const totalMeters=rows.reduce((s,r)=>s+(Number(r.car.meters)||0),0),totalLaps=rows.reduce((s,r)=>s+(Number(r.car.laps)||0),0),totalRaces=rows.reduce((s,r)=>s+(Number(r.car.races)||0),0);
    let fastest=null;for(const r of rows)if(r.best&&(!fastest||r.best<fastest.best))fastest=r;
    this._root.innerHTML=this._shell(t('stats.statistics'),t('common.back'));
    const body=this._root.querySelector('.sh-body');
    body.innerHTML=`<section class="sh-summary"><article class="sh-sum cyan"><small>${t('stats.totalDistance')}</small><strong>${fmtKm(totalMeters,lang)} KM</strong></article><article class="sh-sum"><small>${t('stats.timedLaps')}</small><strong>${totalLaps}</strong></article><article class="sh-sum green"><small>${t('stats.races')}</small><strong>${totalRaces}</strong></article><article class="sh-sum gold"><small>${t('stats.bestLap')}</small><strong>${fastest?fmtLap(fastest.best):'—'}</strong></article></section><section class="sh-cars">${rows.map(r=>`<article class="sh-car" data-car="${esc(r.id)}"><div class="sh-car__art"><img src="${BASE}assets/skins/${encodeURIComponent(r.spec.skin||'')}" alt="${esc(r.spec.name||r.id)}"></div><div class="sh-car__info"><div class="sh-car__top"><div class="sh-car__name"><strong>${esc(r.spec.name||r.id)}</strong><small>${esc(r.spec.brand||'')} · ${esc(r.spec.category||'')}</small></div><div class="sh-car__badge"><img src="${masteryWheelDataUri(r.mastery.level,{size:128,blackBackground:true})}" alt=""></div></div><div></div><div class="sh-car__stats"><div><small>${t('stats.distance')}</small><strong>${fmtKm(r.car.meters,lang)} KM</strong></div><div><small>${t('stats.bestLap')}</small><strong>${fmtLap(r.best)}</strong></div><div><small>${t('stats.mastery')}</small><strong>${r.mastery.level}/9</strong></div></div></div></article>`).join('')}</section>`;
    this._root.querySelector('.sh-back')?.addEventListener('click',()=>returnFromPilotChild(this,this._statsNavigation));
    this._root.querySelectorAll('[data-car]').forEach(el=>el.addEventListener('click',()=>this._renderCarDetail(el.dataset.car)));
  }
  _ranking(rows,trackId,selectedCarId,lang){
    const ranked=rows.map(r=>{const st=r.car.tracks?.[trackId]||{};const ms=Number(st.bestLapMs);return{...r,trackStats:st,trackBest:Number.isFinite(ms)&&ms>0?ms:null};}).sort((a,b)=>{if(a.trackBest&&b.trackBest)return a.trackBest-b.trackBest;if(a.trackBest)return-1;if(b.trackBest)return 1;return String(a.spec.brand||'').localeCompare(String(b.spec.brand||''))||String(a.spec.name||'').localeCompare(String(b.spec.name||''));});
    let rank=0;
    const html=ranked.map(r=>{if(r.trackBest)rank++;const st=r.trackStats,hasMileage=Number(st.meters)>0||Number(st.races)>0||Number(st.laps)>0;return`<tr class="${r.id===selectedCarId?'sh-selected-row':''}"><td class="sh-rank">${r.trackBest?rank:'—'}</td><td><div class="sh-compare-car"><img src="${carVisualCandidates(r.id,r.spec,{base:BASE,dev:!IS_PROD_BUILD})[0]||''}" alt=""><span><strong>${esc(r.spec.name||r.id)}</strong><small>${esc(r.spec.brand||'')}</small></span></div></td><td class="${r.trackBest?'time':'unknown'}">${fmtLap(r.trackBest)}</td><td>${Number(st.laps)||0}</td><td class="${hasMileage?'km':'unknown'}">${hasMileage?`${fmtKm(st.meters,lang)} KM`:'—'}</td></tr>`;}).join('');
    const leader=ranked.find(r=>r.trackBest)||null;
    return{html,leader};
  }
  _updateTrackComparison(carId,trackId){
    const lang=getLanguage()==='en'?'en':'es',rows=this._data();
    if(!this._playableTracks().includes(trackId))return;
    this._selectedTrack=trackId;
    const {html,leader}=this._ranking(rows,trackId,carId,lang);
    const focus=this._root?.querySelector('[data-track-focus]');
    if(focus)focus.innerHTML=`<div><small>${t('stats.selectedCircuit')}</small><h2>${esc(trackName(trackId,lang))}</h2></div><div class="sh-track-record"><span>${t('stats.circuitRecord')}</span><strong>${leader?fmtLap(leader.trackBest):'—'}</strong><em>${leader?esc(leader.spec.name||leader.id):t('stats.noTimesYet')}</em></div>`;
    const tbody=this._root?.querySelector('[data-ranking-body]');if(tbody)tbody.innerHTML=html||`<tr><td class="sh-empty" colspan="5">${t('stats.noTimesYetLong')}</td></tr>`;
    this._root?.querySelectorAll('[data-track]').forEach(el=>el.classList.toggle('active',el.dataset.track===trackId));
    const active=this._root?.querySelector(`[data-track="${CSS.escape(trackId)}"]`);active?.scrollIntoView?.({behavior:'smooth',block:'nearest',inline:'center'});
  }
  _renderCarDetail(carId,preferredTrack=null){
    const lang=getLanguage()==='en'?'en':'es',rows=this._data(),row=rows.find(r=>r.id===carId);if(!row){this._renderCars();return;}
    this._selectedCar=carId;
    // Statistics use exactly the unlocked published circuits, never the full
    // internal registry of drafts, withdrawn circuits and editor test tracks.
    const list=this._playableTracks().map(id=>({id,track:TRACK_REGISTRY[id]}));
    const playable=new Set(list.map(t=>t.id));
    const fallback=playable.has(row.bestTrack)?row.bestTrack:(list[0]?.id||null);
    const selected=playable.has(preferredTrack)?preferredTrack:(playable.has(this._selectedTrack)?this._selectedTrack:fallback);
    this._selectedTrack=selected;
    this._root.innerHTML=this._shell(esc(row.spec.name||carId),t('stats.cars'));
    const body=this._root.querySelector('.sh-body');
    const pills=list.map(t=>`<button class="sh-track-pill ${t.id===selected?'active':''}" type="button" data-track="${esc(t.id)}">${esc(trackName(t.id,lang))}</button>`).join('');
    const {html:rankingRows}=selected?this._ranking(rows,selected,carId,lang):{html:''};
    body.innerHTML=`<section class="sh-detail-hero"><article class="sh-detail-card"><div class="sh-detail-title"><img class="car" src="${BASE}assets/skins/${encodeURIComponent(row.spec.skin||'')}" alt=""><div><h2>${esc(row.spec.name||carId)}</h2><p>${esc(row.spec.brand||'')} · ${esc(row.spec.category||'')}</p></div></div></article><section class="sh-detail-metrics"><article class="sh-metric"><small>${t('stats.distance')}</small><strong>${fmtKm(row.car.meters,lang)} KM</strong></article><article class="sh-metric"><small>${t('stats.bestLap')}</small><strong>${fmtLap(row.best)}</strong></article><article class="sh-metric"><small>${t('stats.laps')}</small><strong>${Number(row.car.laps)||0}</strong></article><article class="sh-metric"><small>${t('stats.mastery')}</small><strong>${row.mastery.level}/9</strong></article></section></section><section class="sh-track-compare"><div class="sh-track-compare__head"><div><h3>${t('stats.compareCarsByCircuit')}</h3><small>${t('stats.tapCircuitHint')}</small></div></div><div class="sh-track-picker">${pills}</div><div class="sh-track-focus" data-track-focus></div><div class="sh-table-wrap"><table class="sh-table"><thead><tr><th>#</th><th>${t('raceControl.car')}</th><th>${t('stats.bestLap')}</th><th>${t('stats.laps')}</th><th>${t('stats.distance')}</th></tr></thead><tbody data-ranking-body>${rankingRows}</tbody></table></div></section>`;
    this._root.querySelector('.sh-back')?.addEventListener('click',()=>{this._selectedTrack=null;this._selectedCar=null;this._renderCars();});
    this._root.querySelectorAll('[data-track]').forEach(el=>el.addEventListener('click',event=>{event.preventDefault();event.stopPropagation();this._updateTrackComparison(carId,el.dataset.track);}));
    if(selected)this._updateTrackComparison(carId,selected);
    else {const focus=this._root?.querySelector('[data-track-focus]');if(focus)focus.textContent=t('stats.noTimesYetLong');}
  }
}

// DEV 1.1.115 validation trigger: statistics hub copy uses i18n keys.
