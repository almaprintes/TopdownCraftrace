import { StatsScene as MasteryStatsScene } from './StatsMasteryScene.js';
import { getLanguage, t } from '../i18n/index.js';
import { TRACK_REGISTRY } from '../tracks/trackRegistry.js';
import { getTrackPublicName } from '../tracks/trackPublicNames.js';
import { CAR_SPECS } from '../cars/carSpecs.js';
import { carVisualCandidates,applyCarVisual } from '../skins/carDisplayArt.js';
import { IS_PROD_BUILD } from '../buildTarget.js';
import { getPersonalCircuitRecords, cloudSnapshotPolicy, saveCloudSnapshot } from '../stats/localRaceRecords.js';
import { needsRaceControlCacheRecovery } from '../online/raceControlSnapshotRecovery.js';

import { submitRaceControlRecordWithGhost, submitRaceControlRecordWithoutGhost, getRaceControlSnapshot, getPublicRaceControlSnapshot, getRaceControlTrackCreatorBadges, withRaceControlCreatorBadges, getMyRaceControlRecord, raceControlOnlineIsActive, savedRaceControlIdentity } from '../online/raceControlOnline.js';
import { classifyRaceControlPublication, createRaceControlPublicationChecks } from '../ui/raceControlPublicationStatus.js';
import { findExactLocalPbReplay } from '../tracks/exactLocalReplay.js';
import { ghostReplayCompatibility } from '../tracks/ghostTrackCompatibility.js';
import { ensureRaceControlPilotProfile, explainPilotIdentityFailure } from '../online/onlinePilotIdentity.js';
import { verifiedRecordPublishClaims } from '../online/verifiedRecordPublishClaims.js';
import { encodeOnlineGhostNative, encodeOnlineGhostNativeBinary } from '../online/onlineGhostCodec.js';
import { showRewardedAd } from '../monetization/RewardedAdsProvider.js';
import {isAdFreePromoActive} from '../monetization/adFreeNovember.js';
import { REWARDED_PLACEMENTS, raceControlPublishClaimId, verifiedReward, rewardActionAllowed } from '../monetization/rewardedActions.js';

const BASE=import.meta.env.BASE_URL||'/';
const esc=v=>String(v??'').replace(/[&<>\"]/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[ch]));
const fmtLap=ms=>{ms=Number(ms);if(!Number.isFinite(ms)||ms<=0)return'—';const m=Math.floor(ms/60000),s=(ms-m*60000)/1000;return`${m}:${s.toFixed(3).padStart(6,'0')}`;};
const trackName=(id,lang)=>getTrackPublicName(TRACK_REGISTRY?.[id]||id,lang);
const carName=id=>CAR_SPECS?.[id]?.name||id||'—';
// Race Control groups each CURRENT road with its Inverso variant.
const RACE_CONTROL_CIRCUIT_ORDER=Object.freeze([
  'KARTING TENERIFE','KARTING CANARIAS','KARTING AMÉRICAS',
  'CIRCUITO ATLÁNTICO','SANTA CRUZ','7 PICOS','ARAFO → LOS LOROS'
]);
const raceControlCircuitOrder=id=>{
  const name=trackName(id,'es'),inverse=/ INVERSO$/.test(name);
  const basic=name.replace(/ INVERSO$/,'');
  const idx=RACE_CONTROL_CIRCUIT_ORDER.indexOf(basic);
  return (idx<0?100:idx)*2+(inverse?1:0);
};
// Cuper has original / Gold sprites in assets/skins, not a lobby WebP.
 // Resolve visuals using the shared garage/lobby selection with a safe fallback.
const carSrc=id=>carVisualCandidates(id,CAR_SPECS?.[id],{base:BASE,dev:!IS_PROD_BUILD})[0]||'';
const trackBeauty=id=>`./assets/tracks/${id}/beauty/${id}-beauty-preview.webp`;
const OFFICIAL_BRANDS=new Set(['avenir','crown','forge','helix','veloce']);
const carBrand=id=>{const brand=String(id||'').split('_')[0].toLowerCase();return OFFICIAL_BRANDS.has(brand)?brand:null;};
const brandLogoSrc=id=>{const brand=carBrand(id);return brand?`${BASE}assets/logos/logo_${brand}_negativo.webp`:null;};
function ago(ms){if(!Number.isFinite(ms)||ms===Infinity)return t('raceControl.notSynced');const min=Math.floor(ms/60000);if(min<1)return t('raceControl.now');if(min<60)return t('raceControl.minutesAgo',{count:min});const h=Math.floor(min/60);return t('raceControl.hoursAgo',{count:h});}
function progressSvg(points){if(!points?.length)return`<div class="br-empty-chart">${t('raceControl.noProgressData')}</div>`;const vals=points.map(p=>Number(p.lapMs)).filter(Number.isFinite),min=Math.min(...vals),max=Math.max(...vals),span=Math.max(1,max-min),w=720,h=150,pad=14;const coords=vals.map((v,i)=>[pad+(i/Math.max(1,vals.length-1))*(w-pad*2),pad+((v-min)/span)*(h-pad*2)]);const line=coords.map(p=>p.join(',')).join(' ');const dots=coords.map((p,i)=>`<circle cx="${p[0]}" cy="${p[1]}" r="${i===coords.length-1?5:3}"/>`).join('');return`<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="brFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#51edff" stop-opacity=".28"/><stop offset="1" stop-color="#51edff" stop-opacity="0"/></linearGradient></defs><polygon points="${pad},${h-pad} ${line} ${w-pad},${h-pad}" fill="url(#brFill)"/><polyline points="${line}" fill="none" stroke="#5ff1ff" stroke-width="3" vector-effect="non-scaling-stroke"/>${dots}</svg>`;}

export class StatsScene extends MasteryStatsScene{
  create(...args){
    // Unlike the nested Statistics button, this route has one-tap access
    // from the lobby and should return there when BACK is pressed.
    this._onlineFromLobby=args[0]?.onlineFromLobby===true;
    super.create(...args);
    this._installBroadcastTab();
  }
  _installBroadcastTab(){
    const head=this._root?.querySelector('.sh-head');if(!head||head.querySelector('.br-records-tab'))return;
    const btn=document.createElement('button');btn.className='br-records-tab';btn.type='button';btn.innerHTML=`<span>◉</span> ${t('raceControl.records')}`;btn.addEventListener('click',()=>this._renderBroadcastRecords());head.appendChild(btn);
    this._installBroadcastStyles();
  }
  _installBroadcastStyles(){if(this._root?.querySelector('[data-broadcast-records-style]'))return;const s=document.createElement('style');s.dataset.broadcastRecordsStyle='1';s.textContent=`
.br-grid.br-grid-online{display:grid!important;grid-template-columns:210px minmax(0,1fr)!important;gap:10px!important;width:100%!important}.br-grid.br-grid-online>.br-circuits{grid-column:1!important}.br-grid.br-grid-online>.br-main{grid-column:2!important;width:100%!important;min-width:0!important;max-width:none!important}.br-grid.br-grid-online .br-hero{min-height:180px}.br-online-arena{padding:10px 14px;min-height:390px}.br-board-toolbar{display:grid;grid-template-columns:minmax(150px,.48fr) minmax(360px,1.55fr) minmax(92px,.35fr);align-items:end;gap:14px;padding-bottom:10px;border-bottom:1px solid rgba(82,227,255,.18)}.br-board-toolbar strong{font-size:18px}.br-board-tabs{margin:0;display:grid;grid-template-columns:repeat(4,1fr);gap:6px}.br-board-tabs button{height:42px}.br-board-tabs button.active{border-color:#5cf1ff;color:#fff;background:linear-gradient(180deg,#17445a,#0a2532);box-shadow:inset 0 -3px #5cf1ff,0 0 16px rgba(92,241,255,.16)}.br-board-net{text-align:right;font-size:7px;color:#73909f;font-weight:900}.br-board-net span{display:block;margin-bottom:4px}.br-board-net button{width:100%;border:1px solid #31586b;background:#081d28;color:#70efff;padding:7px 8px;font-size:7px;font-weight:1000;white-space:nowrap}.br-online-head{display:grid;grid-template-columns:58px minmax(190px,1.2fr) minmax(240px,1fr) 132px 92px;gap:10px;padding:8px 10px 5px;color:#638293;font-size:7px;font-weight:1000;letter-spacing:.12em}.br-online-board{display:grid;gap:3px;max-height:300px;overflow:auto;padding-right:4px;scrollbar-width:thin}.br-online-row{min-height:52px;display:grid;grid-template-columns:58px minmax(190px,1.2fr) minmax(240px,1fr) 132px 92px;align-items:center;gap:10px;padding:4px 10px;border:1px solid rgba(82,227,255,.14);background:linear-gradient(90deg,rgba(9,35,48,.9),rgba(4,16,24,.94))}.br-online-row.me{border-color:rgba(244,200,93,.75);box-shadow:inset 5px 0 #f4c85d;background:linear-gradient(90deg,rgba(244,200,93,.1),rgba(4,16,24,.94) 45%)}.br-online-rank{font-size:29px;color:#65efff}.br-online-pilot small,.br-online-car small{display:block;font-size:6px;color:#718999;font-weight:900;letter-spacing:.1em}.br-online-pilot strong{font-size:12px}.br-online-car{display:grid;grid-template-columns:88px 1fr;align-items:center;gap:7px}.br-online-car img{width:84px;height:48px;object-fit:contain;filter:drop-shadow(0 5px 5px rgba(0,0,0,.55))}.br-online-row time{font-size:20px;font-weight:1000;color:#f4c85d}.br-vs{height:46px;border:1px solid #61efff;background:radial-gradient(circle,rgba(83,234,255,.24),rgba(5,20,29,.96));color:#fff;font-weight:1000;transform:skew(-6deg);box-shadow:inset 0 0 12px rgba(92,241,255,.08)}.br-vs i{display:block;font-style:normal;font-size:21px;line-height:18px;color:#6cf2ff}.br-vs small{font-size:6px;letter-spacing:.12em}.br-online-row.me .br-vs{border-color:#e7bd54;background:linear-gradient(135deg,#31270a,#765a0d,#201a08);box-shadow:inset 0 0 14px rgba(255,210,76,.22)}.br-online-row.me .br-vs i{color:#ffd45f}.br-vs-off{text-align:center;color:#536d7c}.br-publish-hero{position:absolute;right:14px;bottom:10px;z-index:5;border:1px solid #e7bd54;background:linear-gradient(180deg,#3b3219,#171408);color:#ffe18a;padding:9px 15px;font-size:8px;font-weight:1000;letter-spacing:.08em}@media(max-width:1100px){.br-grid.br-grid-online{grid-template-columns:190px minmax(0,1fr)!important}.br-online-head,.br-online-row{grid-template-columns:48px minmax(150px,1.1fr) minmax(170px,1fr) 110px 72px}.br-board-toolbar{grid-template-columns:160px minmax(330px,1fr) auto}}.br-grid-online .br-hero{overflow:hidden}.br-grid-online .br-track-beauty{position:absolute;left:0;top:0;width:100%;height:48%;object-fit:cover;object-position:center 46%;opacity:.16;filter:saturate(.7) contrast(1.1);pointer-events:none}.br-grid-online .br-hero-head,.br-grid-online .br-car-strip,.br-grid-online .br-publish-hero{position:relative;z-index:2}.br-grid-online .br-car-meta{padding-bottom:0;padding-right:230px}.br-grid-online .br-publish-hero{right:16px;bottom:14px;min-width:205px;max-width:220px}.br-grid-online .br-online-arena{overflow:visible}.br-grid-online .br-online-head,.br-grid-online .br-online-row{box-sizing:border-box;width:100%}.br-grid.br-grid-online{box-sizing:border-box;max-width:100%;overflow:hidden}.br-grid.br-grid-online>*{box-sizing:border-box;min-width:0}.br-grid.br-grid-online>.br-main{overflow:hidden}.br-grid-online .br-panel{box-sizing:border-box;max-width:100%}.br-grid-online .br-hero-head{box-sizing:border-box;width:100%;min-width:0}.br-grid-online .br-pb{min-width:0;max-width:48%;overflow:hidden;padding-right:4px}.br-grid-online .br-pb strong{font-size:clamp(27px,3.6vw,46px);white-space:nowrap}.br-grid-online .br-board-toolbar{box-sizing:border-box;width:100%;min-width:0;grid-template-columns:minmax(145px,.42fr) minmax(0,1.45fr) minmax(96px,.28fr)}.br-grid-online .br-board-tabs{min-width:0}.br-grid-online .br-board-net{min-width:0;overflow:hidden}.br-grid-online .br-board-net span,.br-grid-online .br-board-net button{box-sizing:border-box;max-width:100%;overflow:hidden;text-overflow:ellipsis}.br-grid-online .br-online-head,.br-grid-online .br-online-row{grid-template-columns:50px minmax(150px,1.15fr) minmax(170px,.95fr) minmax(100px,.5fr) 76px;min-width:0}.br-grid-online .br-car-meta{padding-right:245px}.br-grid-online .br-publish-hero{left:auto;right:16px;bottom:12px;width:215px;min-width:0;max-width:calc(100% - 32px)}@media(max-width:1100px){.br-grid-online .br-board-toolbar{grid-template-columns:135px minmax(0,1fr) 90px}.br-grid-online .br-online-head,.br-grid-online .br-online-row{grid-template-columns:44px minmax(125px,1fr) minmax(145px,.85fr) 96px 64px}.br-grid-online .br-car-meta{padding-right:205px}.br-grid-online .br-publish-hero{width:180px}}.br-records-tab{margin-left:auto;height:clamp(36px,6.5vh,50px);padding:0 18px;border:1px solid #4ee9ff;background:linear-gradient(180deg,#123447,#071923);color:#fff;font-weight:1000;letter-spacing:.12em;box-shadow:inset 0 0 18px rgba(67,226,255,.08),0 0 18px rgba(67,226,255,.08)}.br-records-tab span{color:#61f3ff}.br-shell{min-height:100%;position:relative;background:radial-gradient(circle at 58% 10%,rgba(30,118,153,.18),transparent 34%);padding-bottom:8px}.br-shell:before{content:"";position:fixed;inset:0;pointer-events:none;opacity:.13;background:repeating-linear-gradient(0deg,transparent 0 3px,rgba(255,255,255,.025) 4px)}.br-topline{display:flex;align-items:center;gap:10px;margin-bottom:9px}.br-live{border:1px solid #ff5364;color:#ff7a86;padding:5px 9px;font-size:8px;font-weight:1000;letter-spacing:.18em}.br-topline h2{margin:0;font-size:clamp(18px,2.2vw,30px);letter-spacing:.03em}.br-topline p{margin:0 0 0 auto;color:#7893a5;font-size:8px;font-weight:900;letter-spacing:.1em}.br-grid{display:grid;grid-template-columns:minmax(250px,.72fr) minmax(390px,1.35fr) minmax(250px,.83fr);gap:9px}.br-panel{position:relative;border:1px solid rgba(82,227,255,.26);background:linear-gradient(145deg,rgba(8,27,39,.96),rgba(3,12,19,.98));box-shadow:inset 0 1px rgba(255,255,255,.025),0 12px 30px rgba(0,0,0,.22);overflow:hidden}.br-panel:after{content:"";position:absolute;left:0;top:0;width:44px;height:2px;background:#57efff;box-shadow:0 0 12px #57efff}.br-label{color:#6cefff;font-size:7px;font-weight:1000;letter-spacing:.17em}.br-circuits{padding:10px;min-height:390px}.br-circuit{width:100%;border:0;border-bottom:1px solid rgba(255,255,255,.07);background:transparent;color:#fff;text-align:left;padding:9px 8px;display:grid;grid-template-columns:28px 1fr auto;gap:8px;align-items:center;cursor:pointer}.br-circuit.active{background:linear-gradient(90deg,rgba(66,230,255,.17),rgba(66,230,255,.025));box-shadow:inset 3px 0 #55efff}.br-pos{font-size:17px;font-weight:1000;color:#536d7c}.br-circuit.active .br-pos{color:#5cf1ff}.br-circuit strong{display:block;font-size:11px}.br-circuit small{display:block;margin-top:2px;color:#718999;font-size:7px;font-weight:850}.br-circuit time{font-size:13px;font-weight:1000;color:#f4c85d;font-variant-numeric:tabular-nums}.br-main{display:grid;gap:9px}.br-hero{padding:12px 15px;min-height:172px;background:radial-gradient(circle at 75% 50%,rgba(70,226,255,.13),transparent 36%),linear-gradient(115deg,#0a2433,#06131c)}.br-hero-head{display:flex;justify-content:space-between;gap:12px}.br-hero h3{margin:3px 0 0;font-size:clamp(22px,3vw,38px);line-height:.95}.br-pb{text-align:right}.br-pb small{display:block;color:#f1c75c;font-size:7px;font-weight:1000;letter-spacing:.15em}.br-pb strong{display:block;font-size:clamp(27px,4vw,50px);line-height:1;color:#fff;font-variant-numeric:tabular-nums;text-shadow:0 0 24px rgba(91,235,255,.16)}.br-pb em{font-style:normal;color:#7d96a6;font-size:7px;font-weight:900}.br-car-strip{height:78px;margin-top:7px;position:relative;isolation:isolate;overflow:hidden;display:grid;grid-template-columns:minmax(0,1fr) minmax(130px,.45fr);align-items:center;border-top:1px solid rgba(255,255,255,.07);background:linear-gradient(107deg,rgba(93,235,255,.035),transparent 43%),linear-gradient(90deg,rgba(7,29,41,.82),rgba(3,12,19,.96))}.br-car-strip:after{content:"";position:absolute;z-index:1;left:18%;top:-34%;width:2px;height:168%;background:rgba(93,235,255,.17);transform:rotate(25deg);box-shadow:42px 0 rgba(93,235,255,.045),84px 0 rgba(93,235,255,.025);pointer-events:none}.br-brand-watermark{position:absolute;z-index:0;left:-13%;top:50%;width:78%;height:154%;object-fit:contain;opacity:.15;transform:translateY(-50%) rotate(-13deg) scale(1.18);transform-origin:center;pointer-events:none;user-select:none}.br-record-car-stage{position:relative;z-index:2;height:100%;display:grid;place-items:center end;padding-right:0;overflow:visible}.br-record-car-stage .br-record-car{width:76%;height:104px;object-fit:contain;justify-self:end;transform:translateX(17%) rotate(14deg) scale(1.14);transform-origin:center;filter:drop-shadow(0 11px 11px rgba(0,0,0,.65));transition:transform .18s ease}.br-car-meta{position:relative;z-index:3;height:100%;display:flex;flex-direction:column;justify-content:center;border-left:1px solid rgba(255,255,255,.1);padding-left:12px;background:linear-gradient(90deg,rgba(3,12,19,.18),rgba(3,12,19,.76) 32%,rgba(3,12,19,.94))}.br-car-meta small{display:block;color:#718999;font-size:7px;font-weight:900}.br-car-meta strong{font-size:15px}.br-chart{padding:10px 12px;min-height:184px}.br-chart-head{display:flex;justify-content:space-between;align-items:end}.br-chart-head strong{font-size:12px}.br-chart-head span{font-size:8px;color:#5ef0b1;font-weight:1000}.br-chart svg{display:block;width:100%;height:125px;margin-top:6px}.br-chart circle{fill:#07141c;stroke:#61f2ff;stroke-width:2}.br-empty-chart{height:125px;display:grid;place-items:center;color:#536d7c;font-size:8px;font-weight:900}.br-side{display:grid;gap:9px;align-content:start}.br-top10{padding:10px}.br-top10 h4,.br-sync h4{margin:3px 0 8px;font-size:14px}.br-lap{display:grid;grid-template-columns:26px 1fr auto;gap:7px;align-items:center;padding:6px 4px;border-top:1px solid rgba(255,255,255,.065)}.br-lap b{color:#637b8a}.br-lap strong{font-size:9px}.br-lap small{display:block;color:#6f8796;font-size:7px}.br-lap time{font-size:11px;font-weight:1000;font-variant-numeric:tabular-nums}.br-lap:first-of-type time{color:#f4c85d}.br-sync{padding:10px;background:linear-gradient(145deg,rgba(12,41,51,.96),rgba(4,16,23,.98))}.br-sync-row{display:flex;justify-content:space-between;gap:8px;border-top:1px solid rgba(255,255,255,.06);padding:7px 0;font-size:8px;font-weight:900}.br-sync-row span{color:#7891a1}.br-sync-row strong{color:#5df0b0}.br-cloud-tabs{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin-top:8px}.br-cloud-tabs button{border:1px solid #294a5b;background:#071923;color:#607c8d;padding:7px 2px;font-size:7px;font-weight:1000}.br-cloud-tabs button:first-child{border-color:#3f788e;color:#93b5c5}.br-cloud-note{margin:7px 0 0;color:#5f7888;font-size:7px;line-height:1.35}.br-online-activate{width:100%;margin-top:8px;height:30px;border:1px solid #3f788e;background:#0a2531;color:#7af0ff;font-size:8px;font-weight:1000;letter-spacing:.08em}.br-online-activate:disabled{opacity:.55}.br-foot{display:grid;grid-template-columns:repeat(4,1fr);gap:7px;margin-top:9px}.br-kpi{padding:8px 10px}.br-kpi small{display:block;color:#6f8797;font-size:7px;font-weight:1000;letter-spacing:.1em}.br-kpi strong{display:block;margin-top:2px;font-size:15px}.br-kpi.cyan strong{color:#61efff}.br-kpi.gold strong{color:#f4c85d}.br-kpi.green strong{color:#5df0b0}@media(max-height:430px){.br-circuits{min-height:310px}.br-hero{min-height:138px;padding:9px 12px}.br-car-strip{height:55px}.br-record-car-stage .br-record-car{height:76px;width:78%;transform:translateX(17%) rotate(14deg) scale(1.12)}.br-brand-watermark{height:154%;width:78%}.br-chart{min-height:145px}.br-chart svg,.br-empty-chart{height:91px}.br-circuit{padding:6px}.br-lap{padding:4px}.br-foot{margin-top:6px}.br-kpi{padding:5px 8px}}@media(max-width:900px){.br-grid{grid-template-columns:minmax(180px,.7fr) minmax(350px,1.4fr)}.br-side{grid-column:1/-1;grid-template-columns:1.2fr .8fr}.br-top10{display:grid;grid-template-columns:repeat(2,1fr);column-gap:12px}.br-top10 h4,.br-top10 .br-label{grid-column:1/-1}}
`;
    s.textContent+=`
      .br-online-pilot .br-creator-badge{display:inline-flex;vertical-align:middle;align-items:center;\n        gap:3px;margin-left:7px;padding:3px 7px;border-radius:14px;white-space:nowrap;\n        border:1px solid #ad843d;background:linear-gradient(135deg,#49300b,#20180a);\n        color:#ffdb88;font:900 8px/1.1 system-ui;letter-spacing:.08em;\n        box-shadow:inset 0 1px rgba(255,227,134,.22)}\n      @media(max-width:900px){.br-online-pilot .br-creator-badge{margin-left:4px;\n        font-size:7px;padding:2px 5px;letter-spacing:.035em}}\n    `;
    this._root.appendChild(s);}
  _renderBroadcastRecords(trackId=null){
    const lang=getLanguage()==='en'?'en':'es';this._root.innerHTML=this._shell(t('raceControl.title'),t('common.back'));this._installBroadcastStyles();
    const recorded=getPersonalCircuitRecords();const playable=(this._raceControlOnlineTracks?.()||this._playableTracks()).sort((a,b)=>raceControlCircuitOrder(a)-raceControlCircuitOrder(b));
    const records=playable.map(id=>recorded.find(r=>r.trackId===id)||{trackId:id,topLaps:[],progression:[],validLaps:0,bestLapMs:0});
    if(!records.length){const body=this._root.querySelector('.sh-body');body.innerHTML=`<div class="br-empty-chart">${t('raceControl.completeTimedLap')}</div>`;this._root.querySelector('.sh-back')?.addEventListener('click',()=>this._onlineFromLobby?this.scene.start('menu'):this._renderCars());return;}
    const selected=records.find(r=>r.trackId===trackId)||records.find(r=>r.validLaps>0)||records[0];const policy=cloudSnapshotPolicy(selected.trackId);const snapshotRows=Array.isArray(policy.cached?.payload)?policy.cached.payload:[];const scope=this._raceControlScope||'global';const cloudRows=snapshotRows.filter(r=>r.scope===scope);
    // Without a local snapshot the ranking used to stay blank until ACTUALIZAR
    // even when Supabase already held records. Fetch once per visible circuit.
    if(needsRaceControlCacheRecovery(policy))void this._recoverRaceControlSnapshot(selected.trackId);
    this._raceControlRenderedTrack=selected.trackId;
    // Users returning with a pre-1.2.297 cached leaderboard should see the
    // server-verified badge automatically, without pressing ACTUALIZAR.
    // Maximum one badge RPC per circuit per scene (never per racer).
    const requested=this._raceControlBadgeRequests||(this._raceControlBadgeRequests=new Set());
    if(snapshotRows.length && snapshotRows.some(r=>r.creator_badge_checked!==true) && !requested.has(selected.trackId)){
      requested.add(selected.trackId);
      void getRaceControlTrackCreatorBadges(selected.trackId).then(badges=>{
        const latest=cloudSnapshotPolicy(selected.trackId).cached?.payload;
        if(!Array.isArray(latest)||!latest.length||latest.every(r=>r.creator_badge_checked===true))return;
        saveCloudSnapshot(selected.trackId,withRaceControlCreatorBadges(latest,badges));
        if(this._raceControlRenderedTrack===selected.trackId&&this._root?.querySelector('.br-online-board'))
          this._renderBroadcastRecords(selected.trackId);
      }).catch(err=>console.warn('[race-control] cached creator badge unavailable',err));
    }
    const exactLocalReplay=findExactLocalPbReplay(selected);
    const bestCar=selected.bestCarId;const brandLogo=brandLogoSrc(bestCar);const improvement=selected.progression?.length>1?(selected.progression[0].lapMs-selected.progression[selected.progression.length-1].lapMs):0;const body=this._root.querySelector('.sh-body');
    body.innerHTML=`<div class="br-shell"><div class="br-topline"><span class="br-live">● ${t('raceControl.localLive')}</span><h2>${t('raceControl.intelligenceSuite')}</h2><p>TOP DOWN RACE // ${t('raceControl.timingData')}</p></div><div class="br-grid br-grid-online"><section class="br-panel br-circuits"><div class="br-label">${t('raceControl.myCircuits')}</div>${records.length?records.map((r,i)=>`<button type="button" class="br-circuit ${r.trackId===selected.trackId?'active':''}" data-br-track="${esc(r.trackId)}" aria-pressed="${r.trackId===selected.trackId?'true':'false'}"><span class="br-pos">${String(i+1).padStart(2,'0')}</span><strong class="br-circuit-name">${esc(trackName(r.trackId,lang))}</strong><small class="br-circuit-meta">${r.validLaps} ${t('raceControl.validLaps')} · ${esc(carName(r.bestCarId))}</small><time class="br-circuit-best">${fmtLap(r.bestLapMs)}</time></button>`).join(''):`<div class="br-empty-chart">${t('raceControl.completeTimedLap')}</div>`}</section><div class="br-main"><section class="br-panel br-hero br-hero--compact"><img class="br-track-beauty" src="${trackBeauty(selected.trackId)}" alt="" onerror="this.style.display='none'"><div class="br-hero-head"><div><div class="br-label">${t('raceControl.circuitControl')}</div><h3>${esc(trackName(selected.trackId,lang))}</h3></div><div class="br-pb"><small>${t('raceControl.personalBest')}</small><strong>${fmtLap(selected.bestLapMs)}</strong><em>${selected.recordedAt?new Date(selected.recordedAt).toLocaleDateString(lang==='en'?'en-GB':'es-ES'):t('raceControl.localRecord')}</em></div><div class="br-car-strip br-record-brand-banner">${brandLogo?`<img class="br-brand-watermark" src="${brandLogo}" alt="" aria-hidden="true">`:''}<div class="br-record-car-stage">${bestCar?`<img class="br-record-car" data-br-car-image="${esc(bestCar)}" src="${carSrc(bestCar)}" alt="">`:''}</div><div class="br-car-meta"><small>${t('raceControl.recordCar')}</small><strong>${esc(carName(bestCar))}</strong><small>${exactLocalReplay?t('raceControl.ghostReady'):'SIN REPLAY · TIEMPO LOCAL'}</small></div></div>${Number(selected.bestLapMs)>1000?`<button type="button" class="br-publish-hero" data-br-publish>${t('raceControl.publishPb',{time:fmtLap(selected.bestLapMs)})}</button>`:''}</div></section><section class="br-panel br-chart br-online-arena"><div class="br-board-toolbar"><div><div class="br-label">${t('raceControl.onlineChallenges')}</div><strong>${esc(trackName(selected.trackId,lang))}</strong></div><div class="br-cloud-tabs br-board-tabs"><button class="${scope==='global'?'active':''}" data-br-scope="global">${t('raceControl.global')}</button><button class="${scope==='continent'?'active':''}" data-br-scope="continent">${t('raceControl.continent')}</button><button class="${scope==='country'?'active':''}" data-br-scope="country">${t('raceControl.country')}</button><button class="${scope==='region'?'active':''}" data-br-scope="region">${t('raceControl.region')}</button></div><div class="br-board-net"><span>${Number.isFinite(policy.ageMs)?t('raceControl.cached',{age:ago(policy.ageMs)}):t('raceControl.noCache')}</span><button type="button" data-br-online>↻ ${t('raceControl.update')}</button></div></div><div class="br-online-head"><span>#</span><span>${t('raceControl.player')}</span><span>${t('raceControl.car')}</span><span>${t('raceControl.time')}</span><span>VS</span></div><div class="br-online-board">${cloudRows.length?cloudRows.map(r=>`<div class="br-online-row ${r.is_me?'me':''}"><b class="br-online-rank">${String(r.rank).padStart(2,'0')}</b><span class="br-online-pilot"><small>${r.is_me?t('raceControl.you'):t('raceControl.rival')}</small><strong>${esc(r.nick)}</strong>${r.creator_badge==='CREADOR'?'<span class="br-creator-badge" aria-label="Creador verificado">✓ CREADOR</span>':''}</span><span class="br-online-car"><img data-br-car-image="${esc(r.car_id)}" src="${carSrc(r.car_id)}" alt=""><small>${esc(carName(r.car_id))}</small></span><time>${fmtLap(r.best_time_ms)}</time>${r.ghost_available?`<button class="br-vs" data-br-vs="${esc(r.record_ref)}"><i>VS</i><small>${t('raceControl.ghost')}</small></button>`:'<span class="br-vs-off">—</span>'}</div>`).join(''):`<div class="br-empty-chart">${t('raceControl.updateRanking')}</div>`}</div></section></div></div><div class="br-foot"><section class="br-panel br-kpi cyan"><small>${t('raceControl.validLaps')}</small><strong>${selected.validLaps||0}</strong></section><section class="br-panel br-kpi gold"><small>${t('raceControl.personalBest')}</small><strong>${fmtLap(selected.bestLapMs)}</strong></section><section class="br-panel br-kpi green"><small>${t('raceControl.pbImprovements')}</small><strong>${selected.progression?.length||0}</strong></section><section class="br-panel br-kpi"><small>${t('raceControl.status')}</small><strong>${t('raceControl.localVerified')}</strong></section></div></div>`;
    // The hero is always the LOCAL record. Remote times are independently
    // authenticated, and must never be silently labeled as local PBs.
    // Only current playable circuits are listed; no obsolete-edition notice.
     const localPbLabel=body.querySelector('.br-pb small');
    if(localPbLabel)localPbLabel.textContent='PERSONAL BEST · LOCAL';
    // The local PB and the online PB belong to different stores.
    // Only the authenticated own-best RPC may certify the ONLINE label.
    // Applies the real equipped Cuper skin and installs fallback onerror.
    // Runs after every render (different track / scope / refreshed ranking).
    body.querySelectorAll('[data-br-car-image]').forEach(img=>{
      const id=img.dataset.brCarImage;
      applyCarVisual(img,id,CAR_SPECS?.[id],{base:BASE,dev:!IS_PROD_BUILD});
    });
    const note=this._raceControlNotice;
    if(note&&(!note.trackId||note.trackId===selected.trackId))
      this._showRaceControlNotice(note.message);
    // Local rewarded-ad receipts are not evidence of a server-published record.
    // Verify the selected normal/inverse circuit under the current account.
    this._syncRaceControlPublicationStatus(selected);
    this._root.querySelector('[data-br-online]')?.addEventListener('click',async e=>{
      const b=e.currentTarget;
      b.disabled=true;b.textContent=t('raceControl.connecting');
      const stillViewing=()=>b.isConnected&&this._raceControlRenderedTrack===selected.trackId;
      try{
        await ensureRaceControlPilotProfile();
        const snap=await getRaceControlSnapshot(selected.trackId);
        saveCloudSnapshot(selected.trackId,snap);
        this._raceControlPublicationChecks?.invalidate(savedRaceControlIdentity(),selected.trackId);
        if(!stillViewing())return;
        this._raceControlNotice=null;
        this._raceControlPublicMode=false;
        this._renderBroadcastRecords(selected.trackId);
      }catch(err){
        console.warn('[race-control] authenticated ranking unavailable',err);
        const detail=explainPilotIdentityFailure(err);
        // Even an account with an unresolved nickname can see GLOBAL records
        // without misidentifying itself or getting private ghost references.
        try{
          const global=await getPublicRaceControlSnapshot(selected.trackId);
          saveCloudSnapshot(selected.trackId,global);
          if(!stillViewing())return;
          this._raceControlScope='global';
          this._raceControlPublicMode=true;
          this._raceControlNotice={trackId:selected.trackId,
            message:'Clasificación pública GLOBAL (sin VS). Para publicar o acceder a País/Región: '+detail};
          this._renderBroadcastRecords(selected.trackId);
        }catch(publicErr){
          if(!stillViewing())return;
          const message=detail+' · '+String(publicErr?.message||publicErr);
          this._showRaceControlNotice(message);
          b.textContent=t('raceControl.errorRetry');b.disabled=false;
        }
      }
    });
    this._root.querySelector('[data-br-publish]')?.addEventListener('click',e=>this._publishRaceControlRecord(selected,e.currentTarget));this._root.querySelectorAll('[data-br-vs]').forEach(el=>el.addEventListener('click',()=>{const row=cloudRows.find(r=>String(r.record_ref)===String(el.dataset.brVs));if(!row)return;const unlocked=localStorage.getItem('tdr2:onlineGhostUnlocked:'+row.record_ref)==='1';const message=unlocked?t('raceControl.challengeGhost'):(isAdFreePromoActive()?'desafiar gratis a este fantasma?':t('raceControl.unlockGhostRewarded'));if(!window.confirm(message))return;el.dataset.brVsConfirmed='1';el.textContent=unlocked?'VS ✓':(isAdFreePromoActive()?'VS GRATIS':t('raceControl.rewardRequired'));}));this._root.querySelectorAll('[data-br-scope]').forEach(el=>el.addEventListener('click',()=>{if(this._raceControlPublicMode&&el.dataset.brScope!=='global'){this._showRaceControlNotice('Recupera o vincula tu perfil de piloto para consultar clasificaciones regionales.');return;}this._raceControlScope=el.dataset.brScope;this._renderBroadcastRecords(selected.trackId);}));this._root.querySelector('.sh-back')?.addEventListener('click',()=>{
      if(this._onlineFromLobby)this.scene.start('menu');
      else this._renderCars();
    });this._root.querySelectorAll('[data-br-track]').forEach(el=>el.addEventListener('click',()=>this._renderBroadcastRecords(el.dataset.brTrack)));
  }
  async _recoverRaceControlSnapshot(trackId){
    const id=String(trackId||'');
    if(!id)return;
    const attempted=this._raceControlRecoveryAttempted||(this._raceControlRecoveryAttempted=new Set());
    if(attempted.has(id))return; // one attempt per circuit and scene, no polling
    attempted.add(id);
    try{
      await ensureRaceControlPilotProfile();
      const rows=await getRaceControlSnapshot(id);
      if(!Array.isArray(rows))throw new Error('La clasificación no devolvió una lista válida.');
      saveCloudSnapshot(id,rows);
      this._raceControlPublicMode=false;
    }catch(authError){
      // Guest-safe fallback: a public GLOBAL ranking is better than a blank
      // board. Do not expose ghost refs or pretend to be the player's account.
      try{
        const rows=await getPublicRaceControlSnapshot(id);
        if(!Array.isArray(rows))throw new Error('Clasificación pública no disponible.');
        saveCloudSnapshot(id,rows);
        this._raceControlScope='global';
        this._raceControlPublicMode=true;
        this._raceControlNotice={trackId:id,message:'Clasificación pública GLOBAL (sin VS). Vincula tu perfil para ver clasificaciones regionales.'};
      }catch(publicError){
        if(this._raceControlRenderedTrack===id&&this._root?.querySelector('.br-online-board'))
          this._showRaceControlNotice('No se pudo cargar la clasificación online. Pulsa ACTUALIZAR para reintentar.');
        console.warn('[race-control] uncached ranking recovery failed',authError,publicError);
        return;
      }
    }
    if(this._raceControlRenderedTrack===id&&this._root?.querySelector('.br-online-board'))
      this._renderBroadcastRecords(id);
  }
  _showRaceControlNotice(message){
    const arena=this._root?.querySelector('.br-online-arena');
    if(!arena)return;
    let el=arena.querySelector('[data-br-auth-notice]');
    if(!el){el=document.createElement('p');el.dataset.brAuthNotice='1';
      el.setAttribute('role','status');
      el.style.cssText='margin:8px 0 12px;padding:9px 12px;color:#ffe7b2;background:rgba(85,49,20,.45);border-left:3px solid #f5c66b;font:750 11px/1.4 system-ui;overflow-wrap:anywhere';
      arena.insertBefore(el,arena.firstChild);
    }
    el.textContent=String(message||'');
  }

  _raceControlPublicationCache(){
    return this._raceControlPublicationChecks||(
      this._raceControlPublicationChecks=createRaceControlPublicationChecks(getMyRaceControlRecord)
    );
  }

  _syncRaceControlPublicationStatus(selected){
    const button=this._root?.querySelector('[data-br-publish]');
    if(!button||!(Number(selected?.bestLapMs)>1000))return;
    const account=savedRaceControlIdentity();
    if(!raceControlOnlineIsActive()||!account){
      button.disabled=false;
      button.textContent='COMPROBAR ONLINE';
      button.title='Identifica tu cuenta antes de comprobar si este récord está publicado.';
      return;
    }
    const track=selected.trackId,localMs=Number(selected.bestLapMs);
    button.disabled=true;button.textContent='COMPROBANDO ONLINE…';
    const cache=this._raceControlPublicationCache();
    void cache.read(account,track).then(onlineMs=>{
      if(!button.isConnected||this._raceControlRenderedTrack!==track||
         savedRaceControlIdentity()!==account||button.dataset.brPublishing==='1')return;
      const state=classifyRaceControlPublication(localMs,onlineMs);
      const panel=this._root?.querySelector('.br-pb');
      panel?.querySelector('[data-br-online-personal-best]')?.remove();
      if(onlineMs!=null&&panel){
        const label=document.createElement('small');
        label.dataset.brOnlinePersonalBest='1';
        label.textContent='ONLINE '+fmtLap(onlineMs);
        label.style.cssText='display:block;color:#81cde2;letter-spacing:.05em;margin:3px 0;font-size:9px;';
        panel.append(label);
      }
      if(state==='published'){
        button.textContent=t('raceControl.published');
        button.disabled=true;
      }else if(state==='online-better'){
        button.textContent='ONLINE MÁS RÁPIDO';
        button.disabled=true;
        button.title='El servidor conserva una marca mejor que la de este dispositivo.';
      }else{
        button.textContent=t('raceControl.publishPb',{time:fmtLap(localMs)});
        button.disabled=false;
        button.title='Esta marca local mejora la marca de esta cuenta o todavía no se ha publicado.';
      }
    }).catch(error=>{
      if(!button.isConnected||this._raceControlRenderedTrack!==track||
         savedRaceControlIdentity()!==account||button.dataset.brPublishing==='1')return;
      console.warn('[race-control] own PB status unavailable',error);
      button.textContent='COMPROBAR ESTADO';
      button.disabled=false;
      button.title='No se pudo verificar el récord personal online. Reintenta antes de publicar.';
    });
  }

  async _publishRaceControlRecord(selected,button){
    if(!selected?.trackId||!(Number(selected.bestLapMs)>1000)||!button||button.dataset.brPublishing==='1')return;
    const claimId=raceControlPublishClaimId(selected.trackId,selected.bestLapMs);
    let credit=verifiedRecordPublishClaims.get(claimId)||null;
    button.dataset.brPublishing='1';
    button.disabled=true;
    button.textContent='COMPROBANDO ONLINE…';
    let submitted=false,preflightDone=false;
    try{
      // A receipt from a previous session (or another account) must never
      // mark a PB as published without an authenticated server comparison.
      // Check BEFORE confirmation or any rewarded advertisement.
      await ensureRaceControlPilotProfile();
      const account=savedRaceControlIdentity();
      const ownOnline=await getMyRaceControlRecord(selected.trackId);
      if(!button.isConnected||this._raceControlRenderedTrack!==selected.trackId)return;
      if(account&&ownOnline)this._raceControlPublicationCache()
        .remember(account,selected.trackId,Number(ownOnline.best_time_ms));
      const publishState=classifyRaceControlPublication(selected.bestLapMs,ownOnline?.best_time_ms);
      if(publishState==='published'||publishState==='online-better'){
        this._showRaceControlNotice(publishState==='published'
          ?'Tu mejor tiempo LOCAL '+fmtLap(selected.bestLapMs)+' ya está publicado en tu cuenta ONLINE. No se ha solicitado ningún anuncio.'
          :'Tu mejor tiempo LOCAL '+fmtLap(selected.bestLapMs)+
            ' no supera tu marca ONLINE '+fmtLap(ownOnline.best_time_ms)+
            '. Se conserva el récord online. No se ha solicitado ningún anuncio.');
        button.textContent=publishState==='published'?t('raceControl.published'):'ONLINE MÁS RÁPIDO';
        button.disabled=true;
        return;
      }
      preflightDone=true;
      if(!window.confirm(isAdFreePromoActive()?'publicar tu mejor vuelta GRATIS en Race Control?':t('raceControl.publishRewardedConfirm'))){
        button.textContent=t('raceControl.publishPb',{time:fmtLap(selected.bestLapMs)});
        button.disabled=false;
        return;
      }
      button.textContent=t('raceControl.publishing');
      // Never send an obsolete replay for the PB shown in Race Control.
      const exact=findExactLocalPbReplay(selected);
      const raw=exact?.ghost;
      let replay=null;
      if(raw&&ghostReplayCompatibility(raw,selected.trackId,TRACK_REGISTRY[selected.trackId]).compatible){
        try{
          const packet=encodeOnlineGhostNative(raw);
          const bytes=encodeOnlineGhostNativeBinary(packet);
          if(packet.p.length>=2&&packet.p.length<=20000&&bytes.byteLength<=131072)
            replay={bytes,count:packet.p.length};
        }catch(error){console.warn('[race-control] exact PB replay unavailable; publishing time only',error);}
      }
      if(!replay&&!window.confirm('No hay repetición exacta de esta marca. ¿Quieres publicar SOLO EL TIEMPO? Figurará en el ranking sin REPLAY ni VS fantasma.'))
        throw new Error('Publicación cancelada. Tu marca sigue guardada y puedes volver a intentarlo.');
      if(savedRaceControlIdentity()!==account)
        throw new Error('La cuenta cambió durante la preparación de la publicación. No se ha solicitado ningún anuncio.');
      if(credit?.adVerified!==true&&!(credit?.promotionGranted===true&&isAdFreePromoActive())){
        const ad=await showRewardedAd(this,{
          title:t('raceControl.publishRewardedTitle'),
          placement:REWARDED_PLACEMENTS.RACE_CONTROL_PUBLISH,
          claimId
        });
        if(!rewardActionAllowed(ad))throw new Error('La publicación no está disponible ahora; tu récord sigue guardado.');
        credit={adVerified:verifiedReward(ad),promotionGranted:ad?.promotion===true,published:false};
        verifiedRecordPublishClaims.set(claimId,credit);
      }
      if(savedRaceControlIdentity()!==account)
        throw new Error('La cuenta cambió. No se ha enviado ningún récord a Supabase.');
      const out=replay
        ?await submitRaceControlRecordWithGhost({
          trackId:selected.trackId,bestTimeMs:selected.bestLapMs,
          carId:selected.bestCarId||raw.carId,ghostBytes:replay.bytes,
          ghostSampleCount:replay.count
        })
        :await submitRaceControlRecordWithoutGhost({
          trackId:selected.trackId,bestTimeMs:selected.bestLapMs,
          carId:selected.bestCarId
        });
      const row=Array.isArray(out)?out[0]:out;
      if(!row||(replay?!row.record_ref:row.track_id!==selected.trackId))
        throw new Error('Supabase no confirmó la publicación. Puedes reintentar sin otro anuncio.');
      if(row.improved!==true){
        if(account)this._raceControlPublicationCache().remember(account,selected.trackId,Number(row.best_time_ms));
        this._showRaceControlNotice('El servidor conservó tu récord online '+fmtLap(row.best_time_ms)+
          ': la nueva vuelta no lo ha mejorado. No se ha cambiado la clasificación.');
        button.textContent='ONLINE CONSERVADO';
        button.disabled=true;
        return;
      }
      submitted=true;
      if(account)this._raceControlPublicationCache().remember(account,selected.trackId,Number(row.best_time_ms));
      verifiedRecordPublishClaims.set(claimId,{adVerified:credit?.adVerified===true,promotionGranted:credit?.promotionGranted===true,published:true});
      button.textContent=t('raceControl.published');
      if(!replay)this._showRaceControlNotice('Tiempo publicado sin replay: aparece en el ranking, sin desafío VS.');
      // A subsequent refresh failure cannot undo a server-confirmed upload
      // or charge the player a second rewarded ad.
      try{
        const snapshot=await getRaceControlSnapshot(selected.trackId);
        saveCloudSnapshot(selected.trackId,snapshot);
        if(!button.isConnected||this._raceControlRenderedTrack!==selected.trackId)return;
        this._raceControlNotice=null;
        this._raceControlPublicMode=false;
        this._renderBroadcastRecords(selected.trackId);
      }catch(refreshError){
        this._showRaceControlNotice('Récord publicado en Supabase. La clasificación no se ha podido actualizar todavía: '+String(refreshError?.message||refreshError));
      }
    }catch(err){
      console.error('[race-control] rewarded publish failed',err);
      const message=explainPilotIdentityFailure(err);
      this._showRaceControlNotice(message);
      button.textContent=!preflightDone?'COMPROBAR ESTADO':
        (credit?.adVerified===true||credit?.promotionGranted===true)?
          'REINTENTAR · GRATIS':t('raceControl.publishErrorRetry');
      button.disabled=false;
    }finally{
      if(submitted)button.disabled=true;
      delete button.dataset.brPublishing;
    }
  }
  _renderCars(){super._renderCars();this._installBroadcastTab();}
  _renderCarDetail(carId){super._renderCarDetail(carId);this._installBroadcastTab();}
}

// DEV 1.1.111 validation trigger: Race Control primary copy uses i18n keys.

// DEV 1.1.112 validation trigger: Race Control visible copy migration complete.
