import { isSoloRallyTrack, rallyReferenceSpeedPxps } from '../tracks/rallyDrivingProfile.js';
import { loadPlayerStatsPersisted } from '../stats/playerStats.js';
import { formatOdometerKm } from '../stats/odometerFormat.js';
import { getLanguage } from '../i18n/index.js';
import { getTrackPublicName } from '../tracks/trackPublicNames.js';
import { resolveSessionReportTrackName } from './sessionReportTrackIdentity.js';
import { CAR_SPECS } from '../cars/carSpecs.js';
import { IS_PROD_BUILD } from '../buildTarget.js';
import {resultPortrait} from './raceResultsPresentation.js';
import {JINAMAR_NATIVE_TRACK,JINAMAR_AI_FINISH_GRACE_MS} from '../jinamar/nativeVenue.mjs';
import {activeDuelDriver,duelDriverLabel} from './localDuelDriverLabel.js';
import {getPilotProfile} from '../social/pilotProfile.js';
import {makeRallyStageProgress} from './rallyStageProgress.js';
import './raceInstrumentHud.css';

const BASE=import.meta.env.BASE_URL||'/';
const CAR_BRANDS={helix:'HÉLIX',crown:'CROWN',avenir:'AVENIR',forge:'FORGE',veloce:'VELOCE'};

function fmtLap(ms){
  if(!Number.isFinite(Number(ms)))return '--:--.--';
  const t=Math.max(0,Number(ms));
  const m=Math.floor(t/60000),s=Math.floor((t%60000)/1000),cs=Math.floor((t%1000)/10);
  return `${m}:${String(s).padStart(2,'0')}.${String(cs).padStart(2,'0')}`;
}

function readRacePosition(scene){
  const systems=[scene.standingsSystem,scene.standings,scene._standings].filter(Boolean);
  const ids=[scene.playerStandingsId,'player','you','user',scene.carId].filter(Boolean).map(String);
  for(const sys of systems){
    if(typeof sys?.getPosition!=='function')continue;
    for(const id of ids){
      try{
        const pos=Number(sys.getPosition(id));
        if(Number.isFinite(pos)&&pos>0){
          const total=typeof sys.getCarCount==='function'?Number(sys.getCarCount()||0):0;
          return {pos,total};
        }
      }catch{}
    }
  }
  return null;
}

function carBadge(scene){
  const carId=String(scene?.carId||scene?.selectedCarId||'stock').trim();
  const id=carId.toLowerCase(),parts=id.split('_'),brand=parts.shift(),model=parts.join(' ').toUpperCase();
  const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const graphic=CAR_BRANDS[brand]
    ?`<img class="tdr-race-car-logo" src="${BASE}assets/logos/logo_${brand}_negativo.webp" alt=""><span class="tdr-race-car-model">${escape(model||CAR_SPECS[carId]?.name||carId)}</span>`
    :`<span class="tdr-race-car-model">${escape(CAR_SPECS[carId]?.name||carId)}</span>`;
  return `<div class="tdr-race-car-id">${graphic}<span class="tdr-race-odometer" aria-label="Kilometraje total del coche"><span class="tdr-race-odometer-label">ODO</span><b data-odometer>0,00</b><span class="tdr-race-odometer-unit">KM</span></span></div>`;
}
function mileageReading(scene){
 const id=String(scene?._mileageCarId||scene?.carId||scene?.selectedCarId||'').trim();
 if(!id)return 0;
 const pending=Math.max(0,Number(scene?._mileagePendingMeters)||0);
 if(scene._hudOdometerCarId!==id||pending+0.00001<(scene._hudOdometerPending||0)){
   scene._hudOdometerCarId=id;
   scene._hudOdometerSaved=Number(loadPlayerStatsPersisted().cars?.[id]?.meters)||0;
 }
 scene._hudOdometerPending=pending;
 return Math.max(0,scene._hudOdometerSaved||0)+pending;
}

export function destroyRaceInstrumentHud(scene){
  try{scene?._raceHudDom?.remove?.();}catch{}
  if(scene){scene._raceHudDom=null;scene._raceHudRefs=null;scene._hudOdometerCarId=null;scene._hudOdometerPending=0;scene._tdrOdometerAbOff=false;}
}

export function mountRaceInstrumentHud(scene){
  if(typeof document==='undefined'||!scene)return null;
  destroyRaceInstrumentHud(scene);
  const canvas=scene.game?.canvas;
  const host=canvas?.parentElement||document.getElementById('app')||document.body;
  if(!host)return null;
  try{if(getComputedStyle(host).position==='static')host.style.position='relative';}catch{}

  const root=document.createElement('div');
  root.className='tdr-race-hud';
  root.dataset.tdrRaceUi='1';
  root.innerHTML=`
    <div class="tdr-race-hud-top">
      <div class="tdr-race-venue-name" data-track-name></div>
      <div class="tdr-race-lap"><small>${scene._sharedRallyScale?'TRAMO':'VUELTA'}</small><b data-lap>1</b></div>
      <div class="tdr-race-sector"><div class="tdr-race-sector-label">SECTOR <b data-sector>1/3</b></div><div class="tdr-race-sector-bars"><i></i><i></i><i></i></div></div>
      <div class="tdr-race-times"><div class="tdr-race-time"><span>LAST</span><b data-last>--:--.--</b></div><div class="tdr-race-time"><span>BEST</span><b data-best>--:--.--</b></div><div class="tdr-race-time tdr-race-delta"><span>DELTA</span><b data-delta>--</b></div></div>
    </div>
    <div class="tdr-race-hud-bottom">
      <div class="tdr-race-speedbar">${Array.from({length:18},(_,i)=>`<i class="${i>=15?'red':i>=12?'hot':''}"></i>`).join('')}</div>
      ${carBadge(scene)}
      <div class="tdr-race-speed-wrap"><b class="tdr-race-speed" data-speed>000</b><span class="tdr-race-unit">KM/H</span></div>
      <div class="tdr-race-clock"><small>TIEMPO</small><b data-clock>0:00.00</b></div><div class="tdr-race-pos" data-pos></div>
    </div>`;
  // The started scene owns the identity, not the last choice in the menu.
  const jinamar=!!scene._jinamarDuel;
  const venue=jinamar?getTrackPublicName(JINAMAR_NATIVE_TRACK):resolveSessionReportTrackName(scene,getTrackPublicName);
  const title=root.querySelector('[data-track-name]');
  title.textContent=venue;
  title.title=venue;
  if(!jinamar){
    const runner=duelDriverLabel(scene,{english:getLanguage()==='en'});
    if(runner)title.after(runner);
  }
  const duel=jinamar?mountJinamarDuelInfo(scene,root):null;
  const stage=mountRallyStagePilot(scene,root);
  host.appendChild(root);
  scene._raceHudDom=root;
  scene._raceHudRefs={
    duel,stage,
    lap:root.querySelector('[data-lap]'),sector:root.querySelector('[data-sector]'),last:root.querySelector('[data-last]'),best:root.querySelector('[data-best]'),
    delta:root.querySelector('[data-delta]'),speed:root.querySelector('[data-speed]'),odometer:root.querySelector('[data-odometer]'),clock:root.querySelector('[data-clock]'),pos:root.querySelector('[data-pos]'),
    sectorBars:Array.from(root.querySelectorAll('.tdr-race-sector-bars i')),speedBars:Array.from(root.querySelectorAll('.tdr-race-speedbar i'))
  };
  scene._raceHudAccum=100;
  // DEV-only A/B: tap the odometer to suspend its UI calculation and writes.
  // Distance accumulation, periodic persistence, and car stats remain active.
  // Deliberately leave ON identical to DEV 1.2.255 for an honest comparison.
  if (!IS_PROD_BUILD && scene._raceHudRefs.odometer) {
    const badge=root.querySelector('.tdr-race-odometer');
    if(badge){
      badge.dataset.odoAb='1';
      badge.setAttribute('role','button');
      badge.setAttribute('tabindex','0');
      badge.setAttribute('aria-pressed','false');
      badge.setAttribute('aria-label','Prueba DEV: activar o pausar la actualización visual del cuentakilómetros');
      const toggle=event=>{
        event?.preventDefault?.();
        event?.stopPropagation?.();
        scene._tdrOdometerAbOff=!scene._tdrOdometerAbOff;
        badge.dataset.odoOff=scene._tdrOdometerAbOff?'1':'0';
        badge.setAttribute('aria-pressed',String(scene._tdrOdometerAbOff));
        if(scene._tdrOdometerAbOff){
          scene._raceHudRefs.odometer.textContent='PAUSA';
        }else{
          // Reset the cached storage snapshot; the normal refresh will pick
          // up the current value, including any 12-second mileage flush.
          scene._hudOdometerCarId=null;
          scene._raceHudAccum=100;
          updateRaceInstrumentHud(scene,0);
        }
      };
      badge.addEventListener('pointerup',toggle);
      badge.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){toggle(e);}});
    }
  }
  return root;
}

function mountRallyStagePilot(scene,root){
  if(!isSoloRallyTrack(scene.trackKey)||scene.track?.closed!==false||
     scene._tdrEmbeddedReplay||scene.statsEmbeddedReplay||scene._isoraStudioTrack||scene._testMode)return null;
  const english=getLanguage()==='en';
  const turn=activeDuelDriver(scene),name=turn?.name||getPilotProfile().name||(english?'Driver':'Piloto');
  const panel=document.createElement('aside');
  panel.className='tdr-rally-stage-pilot';
  panel.dataset.rallyStagePilot='';
  const caption=document.createElement('span');
  caption.className='tdr-rally-stage-caption';
  caption.textContent=english?'STAGE':'TRAMO';
  caption.setAttribute('aria-hidden','true');
  const percent=document.createElement('b');
  percent.dataset.rallyStagePercent='';
  percent.setAttribute('role','progressbar');
  percent.setAttribute('aria-label',english?'Stage completed':'Tramo completado');
  percent.setAttribute('aria-valuemin','0');
  percent.setAttribute('aria-valuemax','100');
  percent.setAttribute('aria-valuenow','0');
  const value=document.createTextNode('0'),unit=document.createElement('small');
  unit.textContent='%';
  percent.append(value,unit);
  const rail=document.createElement('span'),fill=document.createElement('i');
  rail.className='tdr-rally-stage-rail';rail.setAttribute('aria-hidden','true');
  rail.append(fill);
  const identity=document.createElement('div'),driver=document.createElement('strong');
  identity.className='tdr-rally-stage-identity';
  driver.textContent=name;driver.title=name;
  identity.append(resultPortrait({name,human:!turn}),driver);
  panel.append(caption,percent,rail,identity);
  root.append(panel);
  return {percent,number:value,fill,tracker:makeSceneStageProgress(scene),value:0};
}

function makeSceneStageProgress(scene){
  return makeRallyStageProgress({
    centerline:scene.track?.meta?.centerline,metrics:scene._ttCl,
    checkpoints:scene.checkpoints,width:scene.track?.meta?.trackWidth
  });
}

function updateRallyStagePilot(scene,stage){
  if(!stage)return;
  const started=scene.timing?.started===true&&!scene._stageWaitingForStart;
  if(started&&!stage.tracker)stage.tracker=makeSceneStageProgress(scene);
  const car=scene.carBody??scene.car;
  const next=scene._openStageFinished===true?100:(stage.tracker?.({
    x:car?.x,y:car?.y,started,phase:scene._cpState
  })??0);
  if(next!==stage.value){
    stage.value=next;
    stage.number.data=String(next);
    stage.fill.style.transform='scaleX('+(next/100)+')';
    stage.percent.setAttribute('aria-valuenow',String(next));
  }
}

function mountJinamarDuelInfo(scene,root){
  root.classList.add('tdr-race-hud--jinamar');
  const row=document.createElement('div');row.className='tdr-race-jinamar-info';
  const rival=document.createElement('span');rival.className='tdr-race-jinamar-rival';
  const name=document.createElement('strong');name.dataset.jinamarRivalName='';
  const runner=scene._jinamarLocal?duelDriverLabel(scene,{english:getLanguage()==='en'}):null;
  if(runner)rival.append(runner);
  else{
    name.textContent=scene._jinamarLocal?'Piloto':scene._jinamarOnlinePilot||scene._jinamarPilot?.name||'Rival';
    if(scene._jinamarPilot)rival.append(resultPortrait({name:name.textContent,aiId:scene._jinamarPilot.id}));
    rival.append(name);
  }
  const state=document.createElement('b');state.dataset.jinamarPass='';state.textContent='Pasada 1/2';
  row.append(rival,state);root.querySelector('.tdr-race-hud-top')?.append(row);
  return state;
}
function updateJinamarDuelInfo(scene,state){
  if(!state)return;
  const c=scene._jinamarClocks,a=c?.player;
  const remaining=a?.elapsedMs!=null
    ?Math.max(0,Math.ceil((JINAMAR_AI_FINISH_GRACE_MS-(c.elapsed-a.elapsedMs))/1000)):0;
  let next='Pasada '+(a?.passes>=1?'2/2':'1/2');
  if(scene._jinamarOnline)next='Pasada '+(scene._jinamarOnlinePass>=1?'2/2':'1/2');
  if(scene._jinamarHudError)next=scene._jinamarOnline?'Control pendiente':'Rival no disponible';
  else if(scene._duelFinished)next='Duelo terminado';
  else if(a?.elapsedMs!=null)next=`Meta · esperando (${remaining} s)`;
  else if(a?.firstPassIssue?.evidence?.kind==='route-gap')next+=' · recorrido incompleto';
  else if(a?.missedGate||a?.firstPassIssue){
    const id=a.firstPassIssue?.gateId||a.missedGate?.id;
    const match=/^(out|back)-(\d+)$/.exec(id||'');
    const label=match?'Control '+(Number(match[2])+1):'Control';
    if(a.firstPassIssue||!a.pendingRecovery)next+=' · '+label+' pendiente';
  }
  if(state.textContent!==next)state.textContent=next;
}

export function updateRaceInstrumentHud(scene,delta=0){
  const root=scene?._raceHudDom,refs=scene?._raceHudRefs;
  if(!root?.isConnected||!refs)return;
  scene._raceHudAccum=(Number(scene._raceHudAccum)||0)+Math.max(0,Number(delta)||0);
  if(scene._raceHudAccum<80)return;
  scene._raceHudAccum=0;
  updateJinamarDuelInfo(scene,refs.duel);
  updateRallyStagePilot(scene,refs.stage);

  const now=performance.now();
  const body=scene.carBody?.body;
  const vx=Number(body?.velocity?.x||0),vy=Number(body?.velocity?.y||0);
  const kmh=Math.max(0,rallyReferenceSpeedPxps(scene,Math.hypot(vx,vy))*0.185);
  const started=!!scene.timing?.started&&scene.timing?.lapStart!=null;
  const elapsed=started?Math.max(0,now-Number(scene.timing.lapStart)):0;
  const lap=Math.max(1,Number(scene.lapCount||0)+1);
  const cp=Math.max(0,Math.min(2,Number(scene._cpState||0)));
  const sector=cp+1;
  const pos=readRacePosition(scene);
  const hist=Array.isArray(scene.ttHistory)?scene.ttHistory:[];
  const histLast=hist.length?Number(hist[hist.length-1]?.lapMs):NaN;
  // The AI bridge uses its own common physical lap clock; never display
  // a Contrarreloj PB or the legacy timing.lastLap for an AI race.
  const ai=scene._offlineFourBridge,aiRace=!!scene._offlineFourRace;
  const lastMs=aiRace?(ai?.lastLapMs??NaN):Number.isFinite(Number(scene.timing?.lastLap))?Number(scene.timing.lastLap):histLast;
  const bestMs=aiRace?(ai?.bestLapMs??NaN):Number(scene.ttBest?.lapMs);

  let deltaMs=NaN;
  if(!aiRace&&cp>=2&&Number.isFinite(Number(scene.timing?.s2))&&Number.isFinite(Number(scene.ttBest?.s2)))deltaMs=Number(scene.timing.s2)-Number(scene.ttBest.s2);
  else if(!aiRace&&cp>=1&&Number.isFinite(Number(scene.timing?.s1))&&Number.isFinite(Number(scene.ttBest?.s1)))deltaMs=Number(scene.timing.s1)-Number(scene.ttBest.s1);
  const deltaTxt=Number.isFinite(deltaMs)?`${deltaMs>=0?'+':'−'}${(Math.abs(deltaMs)/1000).toFixed(2)}`:'--';

  refs.lap.textContent=String(lap);
  refs.sector.textContent=`${sector}/3`;
  refs.last.textContent=fmtLap(lastMs);
  refs.best.textContent=fmtLap(bestMs);
  refs.delta.textContent=deltaTxt;
  refs.delta.parentElement?.classList.toggle('good',Number.isFinite(deltaMs)&&deltaMs<0);
  refs.delta.parentElement?.classList.toggle('bad',Number.isFinite(deltaMs)&&deltaMs>0);
  refs.speed.textContent=String(Math.round(kmh)).padStart(3,'0');
  // In DEV A/B OFF, do not execute formatting, stats reads or DOM writes.
  if(!scene._tdrOdometerAbOff){
    if(refs.odometer)refs.odometer.textContent=formatOdometerKm(mileageReading(scene),getLanguage());
  }
  const neutral=scene._recalviProcedure;
  const finishMs=neutral&&(neutral.phase==='stop'||neutral.phase==='done')?neutral.elapsed:null;
  refs.clock.textContent=fmtLap(scene._jinamarClocks?.player?.elapsedMs??finishMs??elapsed);
  refs.pos.innerHTML=pos&&pos.total>1?`POS <b>${pos.pos}/${pos.total}</b>`:'';
  for(let i=0;i<refs.sectorBars.length;i++)refs.sectorBars[i].classList.toggle('on',i<sector);
  const fill=Math.max(0,Math.min(18,Math.round(kmh/200*18)));
  for(let i=0;i<refs.speedBars.length;i++)refs.speedBars[i].classList.toggle('on',i<fill);
}
