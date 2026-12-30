import { mountJinamarDirtDetail } from '../jinamar/nativeDirt.mjs';
import {competitionWorkshopReceipt} from '../garage/competitionWorkshopReceipts.js';
import {settleStandaloneJinamarWorkshop} from '../ai/circuitWorkshopRuntime.js';
import {attachWorkshopNotice} from '../ui/competitionWorkshopNotice.js';
import {storyJinamarRaceContext,showStoryJinamarOutcome,returnToStoryJinamar} from '../story/storyJinamarRuntime.js';
import {returnFromRace} from '../navigation/gameNavigation.js';
import {finishFreePractice} from '../story/practiceFinish.js';
import {newAiRaceId,persistAiCareerRace,readAiRaceElo,currentAiPilotRatings,readAiRouteRepetitions,aiRouteFamiliarity} from '../ai/aiPilotCareer.js';
import {aiRaceEloBadge} from '../ui/aiRaceEloBadge.js';
import {currentAiCareerScope} from '../ai/aiPilotCareerScope.js';
import {IS_PROD_BUILD} from '../buildTarget.js';
import {peekLive4RaceSession} from '../online/craftraceLiveV2RaceSession.js';
import {canOpenJinamarOnline,JINAMAR_ONLINE_FORMAT,makeJinamarOnlineHandoff} from '../online/jinamarOnlineRace.mjs';
import {getJinamarVenue} from '../jinamar/nativeVenueData.js';
import { jinamarSceneryPlan } from '../jinamar/nativeSceneryManifest.js';
import { jinamarSceneryAvailable, mountJinamarScenery, useCompactJinamarOnlineArt } from '../jinamar/nativeScenery.mjs';
import {makeJinamarClock,stepJinamarClock,routeGrade,jinamarDuelTiming,JINAMAR_NATIVE_TRACK} from '../jinamar/nativeVenue.mjs';
import { hideRaceUi } from '../ui/raceUiVisibility.js';
import {dressResultPanel,resultHero} from '../ui/raceResultsPresentation.js';
import {selectJinamarPilot,jinamarPilotPlan} from '../ai/jinamarPilot.js';
import {AI_ELO_PILOTS} from '../ai/craftraceAiEloLeague.js';
import {presentJinamarDuelIntro} from '../ui/jinamarDuelIntro.js';
import { RaceScene as CurrentRaceScene } from './RaceKartingTenerifePitReportScene.js';
import { buildTrackRacingLineModel } from '../ai/trackRacingLinePlanner.js';
import { buildTrackSpeedProfile } from '../ai/trackSpeedProfilePlanner.js';
import { buildTrackManeuverPlan } from '../ai/trackManeuverPlanner.js';
import { updateSurvivalPhysicalBot as updateDuelPhysicalBot } from '../ai/survivalPhysicalBotController.js';

const DUEL_LAPS_KEY='tdr2:duelLaps';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));

function readDuelLaps(){
  try{const n=Number(localStorage.getItem(DUEL_LAPS_KEY)||15);return[5,10,15].includes(n)?n:15;}catch{return 15;}
}
function visualCarSprite(scene){
  const seen=new Set();
  const isVisual=obj=>obj?.visible!==false&&obj?.texture?.key&&obj.texture.key!=='__BODY__'&&scene?.textures?.exists?.(obj.texture.key);
  const visit=obj=>{
    if(!obj||seen.has(obj))return null;
    seen.add(obj);
    if(obj!==scene?.carRig&&isVisual(obj))return obj;
    if(Array.isArray(obj?.list)){
      for(const child of obj.list){
        const found=visit(child);
        if(found)return found;
      }
    }
    return null;
  };
  return visit(scene?.carRig)||(isVisual(scene?.car)?scene.car:null);
}
function centerline(scene){
  const cl=scene.track?.meta?.raceCenterline||scene.track?.meta?.centerline||scene.track?.raceCenterline||scene.track?.centerline;
  return Array.isArray(cl)?cl:[];
}
function pt(raw){
  if(Array.isArray(raw))return{x:Number(raw[0]),y:Number(raw[1])};
  return{x:Number(raw?.x),y:Number(raw?.y)};
}
function nearestProgress(cl,x,y){
  if(!Array.isArray(cl)||cl.length<2)return 0;
  let best=0,bestD=Infinity;
  for(let i=0;i<cl.length;i++){
    const p=pt(cl[i]);if(!Number.isFinite(p.x)||!Number.isFinite(p.y))continue;
    const d=(p.x-x)*(p.x-x)+(p.y-y)*(p.y-y);
    if(d<bestD){bestD=d;best=i;}
  }
  return best/cl.length;
}
function gate(scene){
  const g=scene.finishLine||scene.track?.meta?.finishLine||scene.track?.meta?.finish;
  if(!g?.a||!g?.b)return null;
  const ax=Number(g.a.x),ay=Number(g.a.y),bx=Number(g.b.x),by=Number(g.b.y);
  if(![ax,ay,bx,by].every(Number.isFinite))return null;
  return{ax,ay,bx,by};
}
function segIntersect(ax,ay,bx,by,cx,cy,dx,dy){
  const rX=bx-ax,rY=by-ay,sX=dx-cx,sY=dy-cy,den=rX*sY-rY*sX;
  if(Math.abs(den)<1e-8)return false;
  const qpx=cx-ax,qpy=cy-ay,t=(qpx*sY-qpy*sX)/den,u=(qpx*rY-qpy*rX)/den;
  return t>=0&&t<=1&&u>=0&&u<=1;
}
const jinamarGateLabel=id=>{
  const numbered=/^(out|back)-(\d+)$/.exec(id||'');
  return numbered?`control ${Number(numbered[2])+1} de la ${numbered[1]==='out'?'primera':'segunda'} pasada`:
    id==='start'?'la salida':id==='split'?'el cambio de carril':'un control del trazado';
};
// Explain measured evidence, rather than asking the player to guess where
// an invisible timing gate was missed. No extra telemetry or network writes.
const jinamarGateIssueDetail=evidence=>{
  switch(evidence?.kind){
    case 'route-gap':return Number.isFinite(evidence.stationM)?`No se pudo verificar la continuidad del recorrido a partir del metro ${Math.round(evidence.stationM)} de esa pasada.`:'No se pudo verificar la continuidad del recorrido.';
    case 'outside-shoulder':return Number.isFinite(evidence.outsideM)?`Paso a ${evidence.outsideM.toFixed(1)} m del borde, fuera del margen válido.`:'Paso fuera del margen válido.';
    case 'left-corridor':return 'Se perdió la continuidad del carril antes del siguiente control.';
    case 'motion-gap':return 'Se detectó un salto de posición al cruzarlo.';
    case 'awaiting-next':return 'No se confirmó el siguiente control.';
    case 'unverified-lane':return 'No se confirmó el paso por el carril correcto.';
    default:return '';
  }
};
// Match the advance Phaser applies to the car sprite during World.postUpdate.
// Timing must use the visible chassis anchor, not an offset collision circle.
function duelTimingPoint(obj,world){
  const b=obj?.body;
  if(!world?.stepsLastFrame||!b?.moves||!b.position||!b.prevFrame)return obj;
  const dx=b.position.x-b.prevFrame.x,dy=b.position.y-b.prevFrame.y;
  const mx=b.deltaMax?.x||0,my=b.deltaMax?.y||0;
  return {x:obj.x+(mx?clamp(dx,-mx,mx):dx),y:obj.y+(my?clamp(dy,-my,my):dy)};
}
function fmtLap(ms){
  ms=Number(ms);if(!Number.isFinite(ms)||ms<=0)return'--:--.--';
  const m=Math.floor(ms/60000),s=(ms-m*60000)/1000;
  return`${m}:${s.toFixed(2).padStart(5,'0')}`;
}

export class RaceScene extends CurrentRaceScene {
  init(data){
    this._jinamarOnline=null;
    this._jinamarOnlinePilot=null;
    this._compactJinamarOnlineArt=false;
    if(data?.gameMode==='online'&&data.trackKey===JINAMAR_NATIVE_TRACK){
      const session=peekLive4RaceSession(data.liveV2RoomId);
      if(!canOpenJinamarOnline(IS_PROD_BUILD)||!session||data.carId!==JINAMAR_ONLINE_FORMAT.carId)
        throw Error('Abre una sala válida de Jinámar antes de entrar a pista.');
      this._jinamarOnline=makeJinamarOnlineHandoff(getJinamarVenue(),session.room,session.identity.id);
      this._compactJinamarOnlineArt=useCompactJinamarOnlineArt(this._jinamarOnline);
      this._jinamarOnlinePilot=session.room.members?.find(m=>m.player_id===this._jinamarOnline.remoteId)?.nick;
    }
    this._storyJinamarContext=IS_PROD_BUILD?null:storyJinamarRaceContext(data);
    this._returnToStoryJinamar=this._storyJinamarContext?()=>returnToStoryJinamar(this):null;
    if(data?.storyJinamarToken&&!this._storyJinamarContext)throw Error('Esta eliminatoria de Jinámar ya no está disponible.');
    return super.init?.(data);
  }
  create(data={}){
    const entry=this._raceEntryData||{};
    const requested=String(data?.gameMode||entry.gameMode||(()=>{try{return localStorage.getItem('tdr2:gameMode')||'timeattack';}catch{return'timeattack';}})());
    // The new AI competition owns its roster and HUD, including capacity 2.
    this._duelStandalone=requested==='duel'&&!data?.offlineFourRace;
    this._jinamarDuel=!IS_PROD_BUILD&&this._duelStandalone&&(data?.trackKey||entry.trackKey)===JINAMAR_NATIVE_TRACK?getJinamarVenue():null;
    const introPilotId=data?.jinamarPilotId||entry.jinamarPilotId;
    this._jinamarLocal=!!this._localDuelIsolation&&this.trackKey===JINAMAR_NATIVE_TRACK;
    this._jinamarPractice=this._practiceSession&&this.trackKey===JINAMAR_NATIVE_TRACK;
    if(this._jinamarLocal||this._jinamarPractice||this._jinamarOnline)this._jinamarDuel=getJinamarVenue();
    this._jinamarPilot=this._jinamarDuel&&!this._jinamarLocal&&!this._jinamarPractice&&!this._jinamarOnline
      ?this._storyJinamarContext?.heat.rival||AI_ELO_PILOTS.find(p=>p.id===introPilotId)||
        selectJinamarPilot({previousId:data?.jinamarPreviousPilotId||entry.jinamarPreviousPilotId})
      :null;

    this._jinamarSceneryActive=!!this._jinamarDuel&&jinamarSceneryAvailable(this,jinamarSceneryPlan);
    this._jinamarClocks=this._jinamarDuel&&!this._jinamarOnline?{player:makeJinamarClock(this._jinamarDuel.seats.A,{recoverEdge:true}),cpu:(this._jinamarLocal||this._jinamarPractice)?null:makeJinamarClock(this._jinamarDuel.seats.B,{recoverEdge:true}),elapsed:0}:null;
    this._duelLapTarget=this._jinamarDuel?1:this._duelStandalone?readDuelLaps():0;
    this._duelBot=null;
    this._duelProfile=null;
    this._duelTrackModel=null;
    this._duelFinished=false;this._jinamarOutcome=null;this._jinamarHudError=null;
    this._jinamarCareerElo=null;this._jinamarCareerSave=null;
    this._jinamarCareerScope=this._jinamarPilot&&!this._storyJinamarContext?currentAiCareerScope():null;
    if(this._jinamarCareerScope){
      const elo=currentAiPilotRatings(this._jinamarCareerScope)[this._jinamarPilot.id];
      if(Number.isFinite(elo))this._jinamarPilot={...this._jinamarPilot,elo};
    }
    const practice=this._jinamarCareerScope
      ?readAiRouteRepetitions(this._jinamarCareerScope,[this.trackKey])[this.trackKey]?.[this._jinamarPilot.id]:0;
    this._jinamarPilotPlan=this._jinamarPilot?jinamarPilotPlan(this._jinamarPilot,Math.random,aiRouteFamiliarity(practice)):null;
    this._jinamarCareerId=this._jinamarCareerScope?newAiRaceId():null;
    this._standaloneJinamarWorkshop=null;
    this._duelResultDom=null;
    this._duelHud=null;
    this._duelPlayer={armed:false,laps:0,lastLapAt:0,lapTimes:[],distance:0,prevX:null,prevY:null,lastProgress:null};
    this._duelCpu={armed:false,laps:0,lastLapAt:0,lapTimes:[],distance:0,prevX:null,prevY:null,lastProgress:null};

    // Important: pass DUEL through unchanged. RaceSurvivalModeScene only enables
    // itself for the literal 'survival', so none of its grid/elimination code runs.
    const result=super.create(data);
    if(this._jinamarSceneryActive){
      this._jinamarScenery=mountJinamarScenery(this,jinamarSceneryPlan,{iosOnline:this._compactJinamarOnlineArt});
      if(!IS_PROD_BUILD&&!this._jinamarOnline)
        mountJinamarDirtDetail(this,this._jinamarDuel,jinamarSceneryPlan.deck);
    }
    if(this._jinamarLocal||this._jinamarPractice||this._jinamarOnline)this._installJinamarDeck();
    if(this._duelStandalone){
      this._tdrGameMode='duel';
      this.time?.delayedCall?.(300,()=>this._initStandaloneDuel());
      this.time?.delayedCall?.(850,()=>{if(!this._duelBot)this._initStandaloneDuel();});
      this.events?.once?.('shutdown',()=>this._destroyStandaloneDuel());
      this.events?.once?.('destroy',()=>this._destroyStandaloneDuel());
    }
    return result;
  }

  _duelRivalName(){return this._jinamarPilot?.name||'CPU1';}

  _initStandaloneDuel(){
    if(!this._duelStandalone||this._duelBot||this._duelFinished)return;
    const cl=this._jinamarDuel?.seats.B.raceCenterline||centerline(this),visual=visualCarSprite(this),player=this.carBody;
    if(cl.length<4||!visual?.texture?.key||!player?.scene)return;

    const trackWidth=Math.max(80,Number(this.track?.meta?.trackWidth||this.track?.trackWidth||140));
    this._duelTrackModel=buildTrackRacingLineModel({raceCenterline:cl,trackWidth,offsetScale:1,apexCommitment:.20});
    const plan=this._jinamarPilotPlan||{lateralAccel:1500,minCornerSpeed:125};
    this._duelProfile=buildTrackManeuverPlan(buildTrackSpeedProfile(this._duelTrackModel,plan));
    if(!this._duelProfile?.valid||!Array.isArray(this._duelProfile.samples)||this._duelProfile.samples.length<4){
      this._showDuelInitError(`No se pudo calcular la trazada de ${this._duelRivalName()}`);return;
    }

    // Start CPU1 beside the player on the same grid row and heading.
    // Derive the lateral axis from the player's physical heading and never add
    // a longitudinal offset: Duel should read as a true side-by-side start.
    const cpuStart=this._jinamarDuel?.seats.B.spawn,rot=cpuStart?.r??Number(player.rotation||0),fx=Math.cos(rot),fy=Math.sin(rot),rx=-fy,ry=fx;
    const playerVisualWidth=Math.min(Number(visual.displayWidth||28),Number(visual.displayHeight||48));
    const sideGap=Math.max(26,Math.min(trackWidth*.24,playerVisualWidth*1.15));
    const startX=cpuStart?.x??Number(player.x)+rx*sideGap;
    const startY=cpuStart?.y??Number(player.y)+ry*sideGap;
    const sprite=this.add.image(startX,startY,visual.texture.key)
      .setOrigin(visual.originX??.5,visual.originY??.5)
      .setScale(Number(visual.scaleX||1),Number(visual.scaleY||1))
      .setDepth(Math.max(31,Number(this.carRig?.depth||30)+1));
    sprite.clearTint?.();sprite.setAlpha(1).setBlendMode('NORMAL');
    try{this.uiCam?.ignore?.(sprite);}catch{}

    const body=this.physics.add.sprite(startX,startY,'__BODY__');
    body.setVisible(false);
    body.setCircle(Math.max(7,Math.round(Math.min(Number(sprite.displayWidth||28),Number(sprite.displayHeight||48))*.22)));
    body.setCollideWorldBounds(true);body.setBounce(0);body.setDrag(0,0);body.rotation=rot;body.setVelocity(0,0);
    // Match the visible orientation immediately on the grid. The normal update
    // loop keeps applying the same visual offset once the race starts.
    sprite.rotation=rot+Number(this._carVisualRotOffset||0);

    const samples=this._duelProfile.samples;
    let nearest=0,bestD=Infinity;
    for(let i=0;i<samples.length;i++){
      const p=samples[i],dx=Number(p.x)-startX,dy=Number(p.y)-startY,d=dx*dx+dy*dy;
      if(d<bestD){bestD=d;nearest=i;}
    }
    const bot={id:this._jinamarPilot?.id||'CPU1',pilot:this._jinamarPilot,active:true,sprite,plannerBody:body,_plannerSampleIndex:nearest,_plannerFrac:nearest/samples.length,_plannerControl:null};
    this._duelBot=bot;
    this._duelCpu.prevX=startX;this._duelCpu.prevY=startY;
    this._duelCpu.lastProgress=nearestProgress(cl,startX,startY);
    this._duelPlayer.prevX=Number(player.x);this._duelPlayer.prevY=Number(player.y);
    this._duelPlayer.lastProgress=nearestProgress(cl,Number(player.x),Number(player.y));
    this._createStandaloneDuelHud();
    if(this._jinamarDuel)this._installJinamarDeck();
  }

  _createStandaloneDuelHud(){
    if(this._jinamarDuel||this._duelHud?.scene)return;
    const c=this.add.container(this.scale.width/2,14).setDepth(7200).setScrollFactor(0);
    const bg=this.add.rectangle(0,0,370,44,0x101720,.90).setOrigin(.5,0).setStrokeStyle(1,0xff9f43,.82);
    const title=this.add.text(0,6,`🏎️ DUELO · TÚ VS ${this._duelRivalName()}`,{fontFamily:'system-ui,-apple-system,Segoe UI,Arial',fontSize:'11px',fontStyle:'bold',color:'#ffc27a'}).setOrigin(.5,0);
    const state=this.add.text(0,24,this._jinamarDuel?'PARRILLA · DOS PASADAS':`PARRILLA · ${this._duelLapTarget} VUELTAS`,{fontFamily:'system-ui,-apple-system,Segoe UI,Arial',fontSize:'8px',color:'#d9e4ed'}).setOrigin(.5,0);
    c.add([bg,title,state]);c._state=state;c._title=title;this._duelHud=c;
  }

  _showDuelInitError(message){
    if(this._duelFinished)return;
    if(this._jinamarDuel)this._jinamarHudError=message;
    this._duelFinished=true;
    try{this.physics?.world?.pause?.();}catch{}
    this._createStandaloneDuelHud();
    this._duelHud?._title?.setText?.(`🏎️ DUELO · ${this._duelRivalName()} NO DISPONIBLE`).setColor?.('#ff7788');
    this._duelHud?._state?.setText?.(message);
  }

  _updateProgressState(state,x,y,cl){
    const p=nearestProgress(cl,x,y),prev=Number(state.lastProgress);
    if(Number.isFinite(prev)){
      let d=p-prev;if(d<-.5)d+=1;if(d>.5)d-=1;
      if(d>0)state.distance+=d;
    }
    state.lastProgress=p;
  }

  _crossDuelFinish(state,isPlayer){
    const now=performance.now();
    if(!state.armed){
      state.armed=true;state.distance=0;state.lastLapAt=now;return;
    }
    if(state.distance<.70)return;
    const lapMs=now-Number(state.lastLapAt||now);
    state.laps+=1;state.distance=0;state.lastLapAt=now;
    if(Number.isFinite(lapMs)&&lapMs>1000)state.lapTimes.push(lapMs);
    if(state.laps>=this._duelLapTarget)this._finishStandaloneDuel(isPlayer?'player':'cpu1');
  }

  _finishStandaloneDuel(winner,outcome=null){
    if(this._duelFinished)return;
    this._duelFinished=true;this._duelWinner=winner;this._jinamarOutcome=outcome;
    const clocks=this._jinamarClocks;
    if(this._jinamarCareerScope&&this._jinamarPilot&&outcome?.status==='finished'&&!outcome.rivalDnf&&
       Number.isFinite(clocks?.player?.elapsedMs)&&Number.isFinite(clocks?.cpu?.elapsedMs)){
      const scope=this._jinamarCareerScope,id=this._jinamarCareerId;
      this._jinamarCareerSave=persistAiCareerRace(scope,{id,at:Date.now(),
        track:'Circuito Islas Canarias · Jinámar',routes:[this.trackKey],finishers:[
          {id:'human',elapsedMs:Math.round(clocks.player.elapsedMs)},
          {id:this._jinamarPilot.id,elapsedMs:Math.round(clocks.cpu.elapsedMs)}
        ]},{rated:true,activeScope:currentAiCareerScope}).then(saved=>{
        if(saved&&this._jinamarCareerId===id&&this._jinamarCareerScope===scope)this._jinamarCareerElo=readAiRaceElo(scope,id);
        return saved;
      });
    }
    if(this._raceEntryData?.rallyFromCatalog===true&&this._jinamarCareerScope&&this._jinamarPilot&&
       !this._jinamarPractice&&!this._jinamarLocal&&outcome?.status==='finished'){
      const scope=this._jinamarCareerScope;
      const receipt=competitionWorkshopReceipt('jinamar',this._jinamarCareerId,
        Math.round(clocks?.player?.elapsedMs),outcome.rivalDnf?[]:[Math.round(clocks?.cpu?.elapsedMs)],150000);
      if(receipt){
        const settle=()=>settleStandaloneJinamarWorkshop(scope,receipt,{activeScope:currentAiCareerScope});
        this._standaloneJinamarWorkshop={receipt,settle,initial:settle()};
      }
    }
    try{this.physics?.world?.pause?.();}catch{}
    this._duelHud?._title?.setText?.(winner==='unclassified'?'DUELO · SIN CLASIFICAR':winner==='player'?'🏆 DUELO · VICTORIA':`🏎️ DUELO · ${this._duelRivalName()} GANA`);
    this._duelHud?._state?.setText?.(this._jinamarDuel?(winner==='unclassified'?'CONTROL PENDIENTE':'2/2 PASADAS · FIN'):`${this._duelLapTarget}/${this._duelLapTarget} VUELTAS · FIN`);
    this.time?.delayedCall?.(450,()=>this._showStandaloneDuelResult());
  }

  _showStandaloneDuelResult(){
    if(typeof document==='undefined'||this._duelResultDom)return;
    if(this._jinamarDuel){
      hideRaceUi(this);
      this._setSharedRaceControlsVisible?.(false);
    }
    if(this._storyJinamarContext&&showStoryJinamarOutcome(this))return;
    const rivalName=this._duelRivalName();
    const p=this._duelPlayer.lapTimes,c=this._duelCpu.lapTimes,pb=p.length?Math.min(...p):null,cb=c.length?Math.min(...c):null;
    const root=document.createElement('div');root.dataset.tdrRaceUi='1';
    root.innerHTML=`<style>.duel-v{position:fixed;inset:0;z-index:15000;background:#02060cd9;display:flex;align-items:center;justify-content:center;font-family:system-ui,-apple-system,Segoe UI,sans-serif}.duel-c{width:min(88vw,500px);background:#091722;border:2px solid #ff9f43;padding:22px;color:white}.duel-k{font-size:9px;font-weight:900;letter-spacing:.16em;color:#ffb45f}.duel-t{font-size:27px;font-weight:950;margin:5px 0 16px}.duel-g{display:grid;grid-template-columns:1fr 1fr;gap:9px}.duel-s{background:#111f2b;border:1px solid #314353;padding:12px;text-align:center}.duel-s small{display:block;color:#8fa2b4;font-size:8px;font-weight:900;margin-bottom:5px}.duel-s b{font-size:18px}.duel-a{display:grid;grid-template-columns:1fr 1fr;gap:9px;margin-top:16px}.duel-a button{height:44px;border:1px solid #526b7d;background:#122536;color:white;font:900 10px system-ui}.duel-a .p{border-color:#ff9f43;background:#4a2b10}</style><div class="duel-v"><div class="duel-c"><div class="duel-k">DUELO · ${this._jinamarDuel?'DOS PASADAS':`${this._duelLapTarget} VUELTAS`}</div><div class="duel-t"></div><div class="duel-g"><div class="duel-s"><small>${this._jinamarDuel?'TU TIEMPO':'TU MEJOR VUELTA'}</small><b>${fmtLap(pb)}</b></div><div class="duel-s"><small></small><b>${fmtLap(cb)}</b></div></div><div class="duel-a"><button class="p" data-a="again">OTRO DUELO</button><button data-a="menu">MENÚ</button></div></div></div>`;
    const card=root.querySelector('.duel-c');dressResultPanel(card);
    const invalid=this._duelWinner==='unclassified';
    card.querySelector('.duel-t').textContent=invalid?'Sin clasificar':this._duelWinner==='player'?'🏆 VICTORIA':rivalName+' GANA';
    if(invalid||this._jinamarOutcome?.rivalDnf){
      const reason=document.createElement('p');reason.style.cssText='color:#ffdcab;font:600 13px/1.35 system-ui;margin:2px 0 12px';
      reason.textContent=invalid
        ? `${this._jinamarOutcome?.reason?.evidence?.kind==='route-gap'?'Recorrido incompleto.':`No quedó registrado ${jinamarGateLabel(this._jinamarOutcome?.reason?.gateId)}.`} ${jinamarGateIssueDetail(this._jinamarOutcome?.reason?.evidence)} El crono no cuenta.`
        : rivalName+' no completó las dos pasadas dentro del tiempo de espera.';
      card.querySelector('.duel-t').after(reason);
    }
    const ratingCards=card.querySelectorAll('.duel-s');
    for(const [index,id] of ['human',this._jinamarPilot?.id].entries()){
      const change=aiRaceEloBadge(this._jinamarCareerElo?.get(id));if(change)ratingCards[index]?.append(change);
    }
    if(this._jinamarCareerSave&&!this._jinamarCareerElo){
      const pending=document.createElement('p');pending.textContent='Guardando Elo…';card.append(pending);
      void this._jinamarCareerSave.then(saved=>{
        if(!root.isConnected)return;
        if(!saved){pending.textContent='No se pudo guardar el Elo';return;}
        pending.remove();
        for(const [index,id] of ['human',this._jinamarPilot?.id].entries()){
          const change=aiRaceEloBadge(this._jinamarCareerElo?.get(id));if(change)ratingCards[index]?.append(change);
        }
      });
    }
    if(invalid)root.querySelector('[data-a="again"]').textContent='VOLVER A CORRER';
    card.querySelectorAll('.duel-s small')[1].textContent=this._jinamarDuel?'TIEMPO · '+rivalName:'MEJOR CPU1';
    if(this._jinamarOutcome?.rivalDnf)card.querySelectorAll('.duel-s b')[1].textContent='No finalizó';
    const drivers=[{name:'TÚ',human:true,time:p.length>=this._duelLapTarget?fmtLap(p.reduce((a,b)=>a+b,0)):'—'},{name:rivalName,aiId:this._jinamarPilot?.id||'generic-cpu',time:c.length>=this._duelLapTarget?fmtLap(c.reduce((a,b)=>a+b,0)):'—'}];
    if(this._duelWinner==='cpu1')drivers.reverse();
    card.insertBefore(invalid?resultHero([drivers[0]],{solo:true}):resultHero(drivers),card.querySelector('.duel-g'));
    if(this._jinamarSceneryActive){
      const credit=document.createElement('a');
      credit.href=`${jinamarSceneryPlan.root}credits.txt`;
      credit.target='_blank';credit.rel='noopener';
      credit.textContent='Base cartográfica: PNOA 2005 (IGN) · CC BY 4.0';
      credit.style.cssText='display:block;color:#a8bed0;text-align:center;margin-top:8px;font-size:9px';
      card.appendChild(credit);
    }
    document.body.appendChild(root);this._duelResultDom=root;
    const workshop=this._standaloneJinamarWorkshop;
    if(workshop)attachWorkshopNotice(card,{ids:[workshop.receipt.id],settle:()=>{
      const initial=workshop.initial;workshop.initial=null;return initial??workshop.settle();
    }});
    root.querySelector('[data-a="again"]')?.addEventListener('click',()=>{
      const restart=(pilot)=>{
        root.remove();this._duelResultDom=null;
        try{this.physics?.world?.resume?.();}catch{}
        this.scene.restart({carId:this.carId||this.selectedCarId,trackKey:this.trackKey,gameMode:'duel',jinamarPilotId:pilot?.id,rallyFromCatalog:this._raceEntryData?.rallyFromCatalog===true});
      };
      if(!this._jinamarDuel){restart();return;}
      if(document.querySelector('.tdr-jinamar-intro'))return;
      const dismiss=presentJinamarDuelIntro({previousId:this._jinamarPilot?.id,onContinue:restart});
      this.events?.once?.('shutdown',dismiss);
    });
    root.querySelector('[data-a="menu"]')?.addEventListener('click',()=>{try{root.remove();}catch{}this._duelResultDom=null;try{this.physics?.world?.resume?.();}catch{}returnFromRace(this);});
  }

  _destroyStandaloneDuel(){
    try{this._duelBot?.sprite?.destroy?.();}catch{}
    try{this._duelBot?.plannerBody?.destroy?.();}catch{}
    try{this._duelHud?.destroy?.(true);}catch{}
    try{this._duelResultDom?.remove?.();}catch{}
    this._duelBot=null;this._duelHud=null;this._duelResultDom=null;
  }

  _installJinamarDeck(){
    if(this._jinamarDeck?.scene)return;
    // Draw the deck in normal Phaser world space; the lower car is occluded
    // while the actual upper-lane car is drawn above it.
    const v=this._jinamarDuel;
    const lane=Object.keys(v.paths).find(id=>v.paths[id].some(p=>p.z>=3));
    const centre=v.bridgeStations[lane];
    const points=v.paths[lane].filter(p=>Math.abs(p.s-centre)<=10);
    if(points.length<2)return;
    const deck=this.add.graphics().setDepth(37);
    const stroke=(width,color)=>{deck.lineStyle(width,color,1);deck.strokePoints(points,false,false);};
    stroke(v.paths[lane][0].width*1.35,0x353947);
    stroke(v.paths[lane][0].width*1.27,0xd4c2a3);
    stroke(v.paths[lane][0].width*1.0,0x4d5058);
    this.uiCam?.ignore?.(deck);
    this._jinamarDeck=deck;
  }

  _updateJinamarDuel(player,bot,delta,maxFwd){
    const c=this._jinamarClocks,v=this._jinamarDuel,dt=clamp(Number(delta||16.667),0,100);
    const world=this.physics?.world;
    const motionMs=world?.fixedStep&&world.fps>0 ? (world.stepsLastFrame||0)*1000/world.fps : dt;
    c.elapsed+=dt;
    const cpu=bot?.plannerBody;
    const runners=[['player',player,this.carRig||this.car]];
    if(cpu)runners.push(['cpu',cpu,bot.sprite]);
    for(const [id,obj,visual] of runners){
      const p=c[id];
      const field=id==='player'?this._field002:null;
      const observedAt=field?performance.now():null;
      stepJinamarClock(p,duelTimingPoint(obj,world),c.elapsed,dt,maxFwd,motionMs,field?
        (gate,elapsed,valid,fraction,pass)=>field.event(gate===p.seat.gates[0]?'start':gate.id==='finish'?'finish':'checkpoint',
          {gateId:gate.id,elapsedMs:elapsed,valid,lap:pass+1,cross:false,fraction,officialMonoMs:observedAt-(c.elapsed-elapsed)}):null);
      const above=routeGrade(v,p,obj)>=2;
      if(visual?.setDepth){
        if(p.baseDepth==null)p.baseDepth=visual.depth;
        const depth=above?Math.max(38,p.baseDepth):Math.min(36,p.baseDepth);
        if(visual.depth!==depth)visual.setDepth(depth);
      }
    }
    const a=c.player,b=c.cpu;
    if(this._jinamarLocal||this._jinamarPractice){
      if(a.elapsedMs!==null||a.invalid){
        this._duelFinished=true;
        if(this._jinamarPractice)finishFreePractice(this,a.invalid?NaN:a.elapsedMs);
        else this._completeLocalDuelLap?.(a.invalid?NaN:a.elapsedMs);
      }
      return;
    }
    const outcome=jinamarDuelTiming(a,b,c.elapsed);
    const state=a.missedGate?`PENDIENTE · ${jinamarGateLabel(a.missedGate.id)}`:
      `PASADAS · TÚ ${a.passes}/2 · ${this._duelRivalName()} ${b.passes}/2`;
    this._duelHud?._state?.setText?.(state);
    if(a.elapsedMs!==null){
      this._duelPlayer.laps=1;this._duelPlayer.lapTimes=[a.elapsedMs];
      player.setVelocity?.(0,0);
      if(player.body)player.body.moves=false;
    }
    if(b.elapsedMs!==null||b.invalid){
      if(b.elapsedMs!==null){this._duelCpu.laps=1;this._duelCpu.lapTimes=[b.elapsedMs];}
      cpu.setVelocity?.(0,0);
      if(cpu.body)cpu.body.moves=false;
    }
    if(outcome.status==='invalid')this._finishStandaloneDuel('unclassified',outcome);
    else if(outcome.status==='finished')this._finishStandaloneDuel(outcome.winner,outcome);
  }

  update(time,delta){
    const result=super.update?.(time,delta);
    if(this._tdrPauseMenuOpen)return result;
    if(this._jinamarLocal||this._jinamarPractice){
      if(!this._duelFinished&&this._raceStarted&&this.carBody?.body)
        this._updateJinamarDuel(this.carBody,null,delta,Math.max(80,Number(this.maxFwd||this.carParams?.maxFwd||420)));
      return result;
    }
    if(!this._duelStandalone||this._duelFinished)return result;
    if(!this._duelBot){return result;}
    const bot=this._duelBot,body=bot.plannerBody,player=this.carBody;
    if(!body?.body||!player?.scene)return result;

    if(!this._raceStarted){
      body.setVelocity(0,0);
      this._duelHud?._state?.setText?.(this._jinamarDuel?'PARRILLA · DOS PASADAS':`PARRILLA · ${this._duelLapTarget} VUELTAS`);
      return result;
    }

    const maxFwd=Math.max(80,Number(this.maxFwd||this.carParams?.maxFwd||420));
    const cpuClock=this._jinamarClocks?.cpu;
    const control=cpuClock&&(cpuClock.elapsedMs!==null||cpuClock.invalid)?null:updateDuelPhysicalBot(bot,this._duelProfile,{
      dt:clamp(Number(delta||16.67)/1000,.001,.05),
      spacing:Number(this._duelTrackModel?.spacing||10),
      maxFwd:maxFwd*.88,
      cornerRisk:this._jinamarPilotPlan?.cornerRisk??.35,
      live4GDriverSkill:this._jinamarPilotPlan?.cornerSkill,
      accel:Number(this.accel||this.carParams?.accel||520),
      brakeForce:Number(this.brakeForce||this.carParams?.brakeForce||720),
      linearDrag:Number(this.linearDrag||this.carParams?.linearDrag||.004),
      turnRate:Number(this.turnRate||this.carParams?.turnRate||2.4),
      steering:this.carParams?.steering||{}
    });
    bot._plannerControl=control;
    bot.sprite.setPosition(Number(body.x),Number(body.y));
    bot.sprite.rotation=Number(body.rotation||0)+Number(this._carVisualRotOffset||0);
    bot.sprite.setVisible(true).setAlpha(1);

    if(this._jinamarDuel){this._updateJinamarDuel(player,bot,delta,maxFwd);return result;}
    const cl=centerline(this),g=gate(this);
    const px=Number(player.x),py=Number(player.y),cx=Number(body.x),cy=Number(body.y);
    this._updateProgressState(this._duelPlayer,px,py,cl);
    this._updateProgressState(this._duelCpu,cx,cy,cl);
    if(g){
      const ps=this._duelPlayer,cs=this._duelCpu;
      if(Number.isFinite(ps.prevX)&&Number.isFinite(ps.prevY)&&segIntersect(ps.prevX,ps.prevY,px,py,g.ax,g.ay,g.bx,g.by))this._crossDuelFinish(ps,true);
      if(!this._duelFinished&&Number.isFinite(cs.prevX)&&Number.isFinite(cs.prevY)&&segIntersect(cs.prevX,cs.prevY,cx,cy,g.ax,g.ay,g.bx,g.by))this._crossDuelFinish(cs,false);
    }
    this._duelPlayer.prevX=px;this._duelPlayer.prevY=py;this._duelCpu.prevX=cx;this._duelCpu.prevY=cy;

    const leader=(this._duelPlayer.laps+Number(this._duelPlayer.lastProgress||0))>=(this._duelCpu.laps+Number(this._duelCpu.lastProgress||0))?'TÚ':'CPU1';
    this._duelHud?._state?.setText?.(`VUELTAS · TÚ ${this._duelPlayer.laps}/${this._duelLapTarget} · CPU1 ${this._duelCpu.laps}/${this._duelLapTarget} · LÍDER ${leader}`);
    return result;
  }
}

// DEV 1.1.135 validation trigger: CPU1 starts side-by-side with matching grid orientation.
