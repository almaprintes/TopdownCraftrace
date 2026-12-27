import {AI_ELO_PILOTS} from '../ai/craftraceAiEloLeague.js';
import {currentAiCareerScope} from '../ai/aiPilotCareerScope.js';
import {buildAiPilotCareers,readAiCareer,readAiRouteRepetitions,readCurrentPlayerAiElo} from '../ai/aiPilotCareer.js';
import {simulateLocalRallyGrid,timedRallyAiLine} from '../rally/localRallyAi.js';
import {recalviControls} from '../rally/recalviControlGeometry.js';
import {RECALVI_PROCEDURE_TRACK,RALLY_COUNTDOWN_MS,recalviStopSpeedLimit,postedAt,procedureOrder,isSoloRallyProcedure} from '../rally/recalviProcedure.mjs';
import {isoraGateDistance} from '../tracks/rallyDrivingProfile.js';
import {kmhToPxps} from '../cars/speedUnits.js';
import {getLanguage} from '../i18n/index.js';
import {getPilotProfile} from '../social/pilotProfile.js';
import {startRallyBroadcast,rallyBroadcastTime,beginRallyBroadcastRun,finishRallyBroadcastRun,showRallyBroadcastAfter,cancelRallyBroadcastClock} from '../rally/rallyBroadcast.js';
import {rallyBroadcastLineArrival,rallyBroadcastStopExpired,RALLY_STOP_LIMIT_MS} from '../rally/rallyBroadcastClock.js';
import {ratedRallyRoadSpec,showRallyCompetitionFinish} from './rallyCompetitionUi.js';
import {finishFreePractice} from '../story/practiceFinish.js';
import {saveRallyStageBest} from '../stats/rallyStageRecords.js';
import {mountRallyRoadTraffic} from '../rally/rallyTrafficVisual.js';
import {storyRallyRemaining} from '../rally/storyRallyControls.js';
import {simulateStoryRallyProcedure} from '../rally/storyRallyProcedure.js';
import {returnFromRace} from '../navigation/gameNavigation.js';
import {showStoryStageFinish} from '../story/storyUi.js';
import {resultPortrait} from './raceResultsPresentation.js';
import './recalviProcedure.css';

const T=(es,en)=>getLanguage()==='en'?en:es;
const make=(tag,text='',cls='')=>{const el=document.createElement(tag);el.className=cls;el.textContent=text;return el;};
const defaultNames=new Map(AI_ELO_PILOTS.map(p=>[p.id,p.name]));
const clock=ms=>Math.floor(ms/60000)+':'+((ms%60000)/1000).toFixed(3).padStart(6,'0');
const slot=ms=>String(14+Math.floor(ms/3600000)).padStart(2,'0')+':'+String(Math.floor(ms/60000)%60).padStart(2,'0')+':00';
const gap=ms=>(ms>0?'+':ms<0?'−':'±')+(Math.abs(ms)/1000).toLocaleString(getLanguage(),{minimumFractionDigits:2,maximumFractionDigits:2})+' s';
const limit=(body,kmh,blend=1)=>{const speed=body.velocity.length(),max=kmhToPxps(kmh);if(speed>max)body.velocity.scale(1-(1-max/speed)*blend);};
const pos=(p,x,y)=>(x-p.x)*p.nx+(y-p.y)*p.ny;
const lateral=(p,x,y)=>(y-p.y)*p.nx-(x-p.x)*p.ny;
// HUD estimates remaining distance between known road-book anchors.
const roadMetres=(px,gateGap,official)=>Math.max(0,Math.round(px*official/gateGap));
function gateCenter(g){
  return g?.a&&g?.b&&g.normal?{x:(g.a.x+g.b.x)/2,y:(g.a.y+g.b.y)/2,
    nx:g.normal.x,ny:g.normal.y,width:Math.hypot(g.b.x-g.a.x,g.b.y-g.a.y)}:null;
}
function drawMark(scene,p,colour,label,{symbol='',stripe=false,podium=false}={}){
  const g=scene.add.graphics().setDepth(88),w=p.width*.5;
  const texts=[];
  const point=(along,side)=>({x:p.x+p.nx*along-p.ny*side,y:p.y+p.ny*along+p.nx*side});
  if(stripe){
    for(let i=0;i<10;i++){
      const lo=-w+i*w*.20,hi=lo+w*.20;
      for(let j=0;j<2;j++){
        const a=point(-7+j*7,lo),b=point(-7+j*7,hi),c=point(j*7,hi),d=point(j*7,lo);
        g.fillStyle((i+j)%2===0?0xf9f3df:0x101923);
        g.fillTriangle(a.x,a.y,b.x,b.y,c.x,c.y);g.fillTriangle(a.x,a.y,c.x,c.y,d.x,d.y);
      }
    }
  }else{
    const a=point(0,-w),b=point(0,w);
    g.lineStyle(3,colour,.85);g.lineBetween(a.x,a.y,b.x,b.y);
  }
  for(const side of [-1,1]){
    const anchor=point(0,side*(w+32)),sign=anchor;
    g.fillStyle(0x121820,.7);g.fillCircle(sign.x+4,sign.y+5,28);
    g.fillStyle(0xf6f1e4);g.fillCircle(sign.x,sign.y,26);
    g.fillStyle(colour);g.fillCircle(sign.x,sign.y,22);
    texts.push(scene.add.text(sign.x,sign.y,symbol,{fontFamily:'system-ui',fontSize:symbol.length>2?'13px':'22px',
      fontStyle:'bold',color:'#ffffff',stroke:'#182029',strokeThickness:1}).setOrigin(.5).setDepth(89));
    if(podium){
      const booth=point(27,side*(w+38));
      g.fillStyle(0x101a24,.9);g.fillRoundedRect(booth.x-22,booth.y-21,44,42,5);
      g.fillStyle(colour,.9);g.fillRect(booth.x-22,booth.y-21,44,5);
      g.fillStyle(0xd2d9d4,.75);g.fillRect(booth.x-12,booth.y-9,24,10);
    }
  }
  const b=point(8,-w-70);
  texts.push(scene.add.text(b.x,b.y,label,{fontFamily:'system-ui',fontSize:'17px',fontStyle:'bold',
    backgroundColor:'#09131f',padding:{x:5,y:2},color:'#fff'}).setOrigin(.5).setDepth(89));
  scene.uiCam?.ignore?.([g,...texts]);
}
function stepBefore(g,along){
  return {...g,x:g.x-g.nx*along,y:g.y-g.ny*along};
}
function header(scene,state,label,detail=''){
  if(state.head.textContent!==label)state.head.textContent=label;
  if(state.detail.textContent!==detail)state.detail.textContent=detail;
  state.hud.hidden=false;
}
function sheet(scene,state,title,subtitle){
  const dialog=make('dialog','','tdr-recalvi-sheet');
  dialog.addEventListener('cancel',e=>e.preventDefault());
  const h=make('h2',title);h.id='tdr-recalvi-title';dialog.setAttribute('aria-labelledby',h.id);
  const body=make('div','','tdr-recalvi-sheet-body'), actions=make('div','','tdr-recalvi-sheet-actions');
  dialog.append(make('p',scene._recalviProcedureSetup?.campaign?T('CAMPAÑA · RALLY','CAMPAIGN · RALLY'):scene._recalviProcedureSetup?.generic?T('MANGA DE RALLY','RALLY HEAT'):T('RECALVI · PRUEBA SIN ELO','RECALVI · UNRATED TEST'),'tdr-recalvi-kicker'),h,make('p',subtitle),body,actions);
  document.body.append(dialog);dialog.showModal();state.dialog=dialog;
  return {body,actions};
}
function button(parent,text,fn,primary=false){
  const b=make('button',text,primary?'primary':'');b.type='button';b.onclick=fn;parent.append(b);return b;
}
export function leaveRecalviProcedure(scene){
  if(scene._recalviProcedureSetup?.campaign||scene._recalviProcedureSetup?.generic)return returnFromRace(scene);
  scene.scene.start('TrackGarageScene',{mode:'player',rallyCompetitionReturn:'adeje',localAiRallyMode:true});
}
function finishSheet(scene,state,runoutMs){
  const names=state.names;
  const {body,actions}=sheet(scene,state,T('Parada registrada','Stop registered'),T('Tu crono se cerró en meta.','Your time stopped at the finish line.')+' '+clock(state.elapsed));
  const content=make('div');body.append(content);
  function paint(settled){
    content.replaceChildren();
    const seen=postedAt(state.rows,2,settled?Infinity:(state.actualStartAt??state.human.startsAt)+(state.rawMs??state.elapsed)+runoutMs);
    const rows=[...seen,{id:'human',elapsedMs:state.elapsed}].sort((a,b)=>a.elapsedMs-b.elapsedMs);
    const first=rows[0].elapsedMs;
    content.append(make('p',settled?T('RESULTADO DE LA MANGA','HEAT RESULT'):
      T('PROVISIONAL · ','PROVISIONAL · ')+rows.length+' / '+state.rows.length,'tdr-recalvi-kicker'));
    const list=make('ol','','tdr-recalvi-results');
    for(const r of rows){
      const human=r.id==='human',name=human?getPilotProfile().name||T('Tú','You'):names.get(r.id);
      const li=make('li');if(human)li.dataset.human='';
      li.append(make('span',String(1+rows.findIndex(x=>x.elapsedMs===r.elapsedMs))),resultPortrait({human,name,aiId:r.id}),make('strong',name),
        make('time',clock(r.elapsedMs)),make('small',r.elapsedMs===first?T('LÍDER','LEADER'):gap(r.elapsedMs-first)));
      list.append(li);
    }
    content.append(list);
    if(!settled&&rows.length<state.rows.length)
      button(content,T('Adelantar y ver manga completa','Fast-forward to final results'),()=>paint(true));
  }
  paint(false);
  button(actions,T('Repetir','Retry'),()=>scene.scene.restart({...scene._raceEntryData}),true);
  button(actions,T('Volver a Adeje','Back to Adeje'),()=>leaveRecalviProcedure(scene));
}
export function startRecalviProcedure(scene){
  const setup=scene._recalviProcedureSetup;
  if(!setup)return false;
  const start=gateCenter(scene.startLine),finish=gateCenter(scene.finishLine);
  const campaign=setup.campaign===true,generic=setup.generic===true,ctx=campaign?scene._storyRaceContext:null;
  const isRecalvi=scene.trackKey===RECALVI_PROCEDURE_TRACK;
  const controls=isRecalvi?recalviControls:scene._campaignRallyControls;
  const control=controls?.control,stop=controls?.stop;
  const metrics=scene._ttCl;
  const scope=campaign?ctx.scope:currentAiCareerScope();
  const solo=isSoloRallyProcedure(setup,scene._raceEntryData?.rallyCompetitionEntry);
  let racers=campaign?ctx.state.grid:solo?[]:buildAiPilotCareers(readAiCareer(scope));
  const rated=generic?ratedRallyRoadSpec(scene):null;
  if(rated)racers=rated.roster;
  const names=campaign?new Map([...racers,ctx.state.human].map(p=>[p.id,p.name])):new Map(defaultNames);
  if(generic)names.set('human',scene._localDuelTurn?.driver||getPilotProfile().name||T('Tú','You'));
  const span=metrics?.stageTo-metrics?.stageFrom;
  const points=scene.centerlinePoints;
  const fractions=[scene.checkpoints?.cp1,scene.checkpoints?.cp2].map(g=>(isoraGateDistance(points,metrics?.cum,g)-metrics?.stageFrom)/span);
  const mountFailure=()=>{
    const state={};scene.events.once('shutdown',()=>state.dialog?.remove());
    const {actions}=sheet(scene,state,T('Controles no disponibles','Controls unavailable'),T('No se pudo preparar esta salida. Tu resultado no se ha modificado.','This start could not be prepared. Your result has not changed.'));
    button(actions,campaign?T('Volver a Campaña','Back to Campaign'):generic?T('Volver','Back'):T('Volver a Adeje','Back to Adeje'),()=>leaveRecalviProcedure(scene),true);return true;
  };
  if((generic&&scene._raceEntryData?.rallyCompetitionEntry?.rated&&!rated)||!start||!finish||!control||!stop||!(0<fractions[0]&&fractions[0]<fractions[1]&&fractions[1]<1))return mountFailure();
  const times={},onPilotSplits=(id,splits)=>{times[id]=splits;};
  const motions=new Map(),onPilotMotion=(id,motion)=>motions.set(id,motion);
  let rivals;
  try{
    rivals=solo?{}:campaign?simulateStoryRallyProcedure(scene,{splitFractions:fractions,onPilotSplits,onPilotMotion}):
      simulateLocalRallyGrid(rated?{...rated.options,runInM:0,splitFractions:fractions,onPilotSplits,onPilotMotion}:
        {points:timedRallyAiLine(scene),distanceM:generic?setup.distanceM:1790,stockParams:scene.carParams,
        seed:setup.seed??('broadcast:'+scene.trackKey+':'+(scene._localDuelTurn?.id??'solo')),
        trackId:scene.trackKey,trackMeta:scene.track?.meta,chicane:scene._virtualStageChicane,
        eloSnapshot:Object.fromEntries(racers.map(p=>[p.id,p.elo])),
        repetitions:readAiRouteRepetitions(scope,[scene.trackKey])[scene.trackKey],
        runInM:0,splitFractions:fractions,onPilotSplits,onPilotMotion});
  }catch(error){console.warn('[Rally procedure]',error);return mountFailure();}
  const humanElo=campaign?ctx.state.human.elo:generic?readCurrentPlayerAiElo(scope):setup.humanElo;
  const rows=procedureOrder(racers,humanElo,setup.reverse).map(r=>({...r,times:times[r.id]}));
  const human=rows.find(r=>r.id==='human');
  const startLabel=isRecalvi?T('SALIDA TC6','TC6 START'):T('SALIDA','START');
  drawMark(scene,control,0xd94743,isRecalvi?'CH 6':'CH',{symbol:'◷',podium:true});
  drawMark(scene,start,0xd94743,startLabel,{symbol:'⚑',stripe:true,podium:true});
  drawMark(scene,controls.warning??stepBefore(finish,420),0xf1ba49,T('PREAVISO','WARNING'),{symbol:'⚑'});
  drawMark(scene,finish,0xd94743,isRecalvi?T('META TC6','TC6 FINISH'):T('META','FINISH'),{symbol:'▦',stripe:true});
  drawMark(scene,stop,0xd94743,'CONTROL STOP',{symbol:'STOP',podium:true});

  const hud=make('aside','','tdr-recalvi-head');hud.hidden=true;hud.dataset.tdrRaceUi='1';
  const head=make('strong'),detail=make('span');hud.append(head,detail);document.body.append(hud);
  const ahead=button(hud,T('Ir a la cuenta atrás','Go to countdown'),()=>{
    const view=scene._rallyBroadcast,deadline=human.startsAt-RALLY_COUNTDOWN_MS;
    if(scene._recalviProcedure?.phase==='hold'&&view?.clock.phase==='control'&&view.clock.ms<deadline)
      view.clock.ms=deadline;
  });
  ahead.hidden=true;
  const approachGap=Math.hypot(start.x-control.x,start.y-control.y);
  const stopGap=Math.hypot(finish.x-stop.x,finish.y-stop.y);
  const state={rows,rivals,human,names,start,stop,controls,approachGap,stopGap,hud,head,detail,ahead,startLabel,campaign,generic,solo,phase:'control',lastSplit:-1,elapsed:0};
  scene._recalviProcedure=state;
  const live=solo?null:mountRallyRoadTraffic(scene,rows.map(row=>({...row,name:names.get(row.id)})),motions);
  if(live&&rated){live.entryId=rated.entry.entryId;live.rivals=rivals;}
  scene.events.once('shutdown',()=>{hud.remove();state.dialog?.remove();});
  scene._startModal?.setVisible(false);
  scene._startState='SPECTATING';scene._raceStarted=false;
  startRallyBroadcast(scene,{soloHuman:solo?human:null,onAbandon:()=>leaveRecalviProcedure(scene),onTurn:()=>{
    state.phase='approach';scene._startState='RACING';scene._raceStarted=true;
    header(scene,state,T('TU TURNO · CONTROL HORARIO','YOUR TURN · TIME CONTROL'),
      T('55 s para colocarte en la salida','55 s to get to the line'));
  }});
  return true;
}

function missedWindow(scene,p,title,detail){
  cancelRallyBroadcastClock(scene);
  p.phase='missed';p.ahead.hidden=true;p.hud.hidden=true;scene._raceStarted=false;
  scene.carBody?.setVelocity?.(0,0);
  const {actions}=sheet(scene,p,title,detail);
  button(actions,T('Repetir manga','Restart heat'),()=>scene.scene.restart({...scene._raceEntryData}),true);
  button(actions,T('Volver','Back'),()=>leaveRecalviProcedure(scene));
}
export function tickRecalviProcedure(scene,body){
  const p=scene._recalviProcedure;
  if(!p)return;
  const now=rallyBroadcastTime(scene);
  if(p.phase==='approach'){
    const g=p.start,x=scene.car.x,y=scene.car.y,d=pos(g,x,y),side=lateral(g,x,y);
    const c=p.controls,arrival=rallyBroadcastLineArrival(now,p.human.startsAt,RALLY_COUNTDOWN_MS);
    if(!arrival){
      missedWindow(scene,p,T('Has perdido tu salida','You missed your start'),
        T('Había que estar en la línea antes de los cinco segundos de cuenta atrás. El tramo sigue pendiente.',
          'You had to be on the line before the five-second countdown. The stage is still pending.'));
      return;
    }
    const metres=c.approachPath?storyRallyRemaining(c.approachPath,x,y,c.from,c.metresPerPx):
      roadMetres(Math.hypot(x-g.x,y-g.y),p.approachGap,c.approachMeters);
    limit(body,metres>65?53:metres>28?35:metres>8?22:14);
    header(scene,p,p.startLabel+' · '+metres+' m',Math.max(0,Math.ceil((arrival.readyAt-now)/1000))+
      T(' s para colocarte en la línea',' s to get to the line'));
    if(d>=-18&&Math.abs(side)<=g.width*.55){
      const offset=Math.max(-g.width*.28,Math.min(g.width*.28,side));
      const xx=g.x-g.nx*18-g.ny*offset,yy=g.y-g.ny*18+g.nx*offset;
      body.reset(xx,yy);scene.car.setRotation(Math.atan2(g.ny,g.nx));
      scene.prevCarX=xx;scene.prevCarY=yy;scene._raceStarted=false;
      p.phase='hold';
      header(scene,p,T('EN POSICIÓN','IN POSITION'),T('Espera al semáforo','Wait for the lights'));
    }
  }else if(p.phase==='hold'||p.phase==='countdown'){
    const left=p.human.startsAt-now;
    if(left>RALLY_COUNTDOWN_MS){
      p.ahead.hidden=false;
      header(scene,p,T('EN POSICIÓN','IN POSITION'),T('Tu salida en ','Your start in ')+Math.ceil(left/1000)+' s');
      return;
    }
    p.ahead.hidden=true;
    if(left>0){
      p.phase='countdown';
      header(scene,p,String(Math.min(5,Math.max(1,Math.ceil(left/1000)))),T('SALIDA','START'));
      return;
    }
    p.actualStartAt=now;
    beginRallyBroadcastRun(scene);
    p.phase='run';p.hideAt=scene.time.now+1000;scene._raceStarted=true;scene._stageWaitingForStart=false;
    scene._rallyStageStartCrossed=true;scene._cpState=0;scene.lapStartTick=scene.simTick;
    Object.assign(scene.timing,{lapStart:performance.now(),started:true,s1:null,s2:null,s3:null,s1Tick:null,s2Tick:null});
    header(scene,p,T('¡SALIDA!','GO!'));
  }else if(p.phase==='run'){
    const index=scene._cpState-1;
    if(index>=0&&index>p.lastSplit){
      const elapsed=scene.timing[index===0?'s1':'s2'];
      p.lastSplit=index;
      const best=postedAt(p.rows,index,(p.actualStartAt??p.human.startsAt)+elapsed)[0];
      p.hideAt=scene.time.now+4300;
      header(scene,p,T('PARCIAL ','SPLIT ')+(index+1)+' · '+clock(Math.round(elapsed)),
        p.solo?'':best?gap(elapsed-best.elapsedMs)+' · '+(p.names.get(best.id)??best.id):T('Sin referencia publicada','No reference posted yet'));
    }else if(p.hideAt&&scene.time.now>=p.hideAt){p.hud.hidden=true;p.hideAt=0;}
  }else if(p.phase==='stop'){
    if(rallyBroadcastStopExpired(now,p.finishAt)){
      missedWindow(scene,p,T('Tiempo agotado en STOP','Time limit at STOP'),
        T('Tenías 60 segundos desde meta para detenerte. No se ha registrado el tramo.',
          'You had 60 seconds from the finish to stop. The stage was not recorded.'));
      return;
    }
    const g=p.stop,x=scene.car.x,y=scene.car.y,d=pos(g,x,y);
    const c=p.controls;
    const metres=c.stopPath?storyRallyRemaining(c.stopPath,x,y,c.stopAt,c.metresPerPx):
      roadMetres(Math.hypot(x-g.x,y-g.y),p.stopGap,c.stopMeters);
    // Keep shorter authored links entirely manual until the last metres.
    const speedLimit=c.stopPath&&metres>Math.min(60,c.stopMeters*.5)?null:recalviStopSpeedLimit(metres);
    if(speedLimit!==null)limit(body,speedLimit,.15);
    if(d>40)header(scene,p,T('META · ','FINISH · ')+clock(p.elapsed),T('Has pasado la zona · vuelve despacio','You passed the zone · reverse slowly'));
    else{
      const detail=metres<=4?T('Detente en el STOP','Stop at the board'):
        (speedLimit===null?'STOP · ':T('FRENA · STOP A ','BRAKE · STOP IN '))+metres+' m';
      const left=Math.max(0,Math.ceil((RALLY_STOP_LIMIT_MS-(now-p.finishAt))/1000));
      header(scene,p,T('META · ','FINISH · ')+clock(p.elapsed),detail+' · '+left+' s');
    }
    const stopTolerance=c.metresPerPx?Math.min(65,Math.max(14,c.stopMeters/c.metresPerPx*.3)):65;
    if(d>=-stopTolerance&&d<=40&&Math.abs(lateral(g,x,y))<=g.width*.56&&body.velocity.length()<=kmhToPxps(3)){
      p.phase='done';p.hud.hidden=true;scene._raceStarted=false;body.setVelocity(0,0);
      const runoutMs=now-p.finishAt;
      if(p.campaign){showStoryStageFinish(scene,p.stageRecord);return;}
      if(p.generic){
        if(p.stageRecord)scene._savedRallyStageBest=saveRallyStageBest(p.stageRecord);
        if(scene._localDuelIsolation){
          scene._completeLocalDuelLap(p.elapsed,show=>showRallyBroadcastAfter(scene,show));return;
        }
        if(scene._practiceSession){
          showRallyBroadcastAfter(scene,()=>finishFreePractice(scene,p.elapsed));return;
        }
        if(showRallyCompetitionFinish(scene,p.stageRecord))return;
        scene.timing.lastLap=p.elapsed;
        showRallyBroadcastAfter(scene,()=>scene._finishSessionWithRewards());return;
      }
      showRallyBroadcastAfter(scene,()=>finishSheet(scene,p,runoutMs));
    }
  }
}

export function finishRecalviTimedPortion(scene,lapMs,stageRecord=null,rawMs=lapMs){
  const p=scene._recalviProcedure;
  if(!p||p.phase!=='run')return false;
  p.elapsed=Math.round(lapMs);p.rawMs=Math.round(rawMs);p.phase='stop';p.stageRecord=stageRecord;
  scene.timing.started=false;scene.timing.lapStart=null;
  scene._openStageFinished=true;
  finishRallyBroadcastRun(scene,p.rawMs,p.elapsed);
  p.finishAt=rallyBroadcastTime(scene);
  header(scene,p,T('META · ','FINISH · ')+clock(p.elapsed),'CONTROL STOP · '+p.controls.stopMeters+' m');
  return true;
}
