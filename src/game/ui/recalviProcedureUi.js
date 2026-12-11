import {AI_ELO_PILOTS} from '../ai/craftraceAiEloLeague.js';
import {currentAiCareerScope} from '../ai/aiPilotCareerScope.js';
import {buildAiPilotCareers,readAiCareer,readAiRouteRepetitions} from '../ai/aiPilotCareer.js';
import {simulateLocalRallyGrid,timedRallyAiLine} from '../rally/localRallyAi.js';
import {RECALVI_PROCEDURE_TRACK,RALLY_COUNTDOWN_MS,postedAt,procedureLine,procedureOrder} from '../rally/recalviProcedure.mjs';
import {isoraGateDistance} from '../tracks/rallyDrivingProfile.js';
import {kmhToPxps} from '../cars/speedUnits.js';
import {getLanguage} from '../i18n/index.js';
import {getPilotProfile} from '../social/pilotProfile.js';
import {resultPortrait} from './raceResultsPresentation.js';
import './recalviProcedure.css';

const T=(es,en)=>getLanguage()==='en'?en:es;
const make=(tag,text='',cls='')=>{const el=document.createElement(tag);el.className=cls;el.textContent=text;return el;};
const names=new Map(AI_ELO_PILOTS.map(p=>[p.id,p.name]));
const clock=ms=>Math.floor(ms/60000)+':'+((ms%60000)/1000).toFixed(3).padStart(6,'0');
const slot=ms=>String(14+Math.floor(ms/3600000)).padStart(2,'0')+':'+String(Math.floor(ms/60000)%60).padStart(2,'0')+':00';
const gap=ms=>(ms>0?'+':ms<0?'−':'±')+(Math.abs(ms)/1000).toLocaleString(getLanguage(),{minimumFractionDigits:2,maximumFractionDigits:2})+' s';
const limit=(body,kmh)=>{const speed=body.velocity.length(),max=kmhToPxps(kmh);if(speed>max)body.velocity.scale(max/speed);};
const pos=(p,x,y)=>(x-p.x)*p.nx+(y-p.y)*p.ny;
const lateral=(p,x,y)=>(y-p.y)*p.nx-(x-p.x)*p.ny;
function gateCenter(g){
  return g?.a&&g?.b&&g.normal?{x:(g.a.x+g.b.x)/2,y:(g.a.y+g.b.y)/2,
    nx:g.normal.x,ny:g.normal.y,width:Math.hypot(g.b.x-g.a.x,g.b.y-g.a.y)}:null;
}
function drawMark(scene,p,colour,label){
  const g=scene.add.graphics().setDepth(88),w=p.width*.5;
  g.lineStyle(5,colour,1);g.beginPath();g.moveTo(p.x+p.ny*w,p.y-p.nx*w);
  g.lineTo(p.x-p.ny*w,p.y+p.nx*w);g.strokePath();
  const text=scene.add.text(p.x+p.ny*(w+8),p.y-p.nx*(w+8),label,
    {fontFamily:'system-ui',fontSize:'24px',fontStyle:'bold',backgroundColor:'#09131f',padding:{x:6,y:3},color:'#fff'}).setOrigin(.5).setDepth(88);
  scene.uiCam?.ignore?.([g,text]);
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
  dialog.append(make('p',T('RECALVI · PRUEBA SIN ELO','RECALVI · UNRATED TEST'),'tdr-recalvi-kicker'),h,make('p',subtitle),body,actions);
  document.body.append(dialog);dialog.showModal();state.dialog=dialog;
  return {body,actions};
}
function button(parent,text,fn,primary=false){
  const b=make('button',text,primary?'primary':'');b.type='button';b.onclick=fn;parent.append(b);return b;
}
export function leaveRecalviProcedure(scene){
  scene.scene.start('TrackGarageScene',{mode:'player',rallyCompetitionReturn:'adeje',localAiRallyMode:true});
}
function finishSheet(scene,state){
  const {body,actions}=sheet(scene,state,T('Parada registrada','Stop registered'),T('Tu crono se cerró en meta.','Your time stopped at the finish line.')+' '+clock(state.elapsed));
  const content=make('div');body.append(content);
  function paint(settled){
    content.replaceChildren();
    const seen=postedAt(state.rows,2,settled?Infinity:state.human.startsAt+state.elapsed);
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
  const start=gateCenter(scene.startLine),stop=procedureLine(scene.centerlinePoints,scene.finishLine);
  const metrics=scene._ttCl;
  const scope=currentAiCareerScope(),career=readAiCareer(scope);
  const racers=buildAiPilotCareers(career),eloSnapshot=Object.fromEntries(racers.map(p=>[p.id,p.elo]));
  const span=metrics?.stageTo-metrics?.stageFrom;
  const points=scene.centerlinePoints;
  const fractions=[scene.checkpoints?.cp1,scene.checkpoints?.cp2].map(g=>(isoraGateDistance(points,metrics?.cum,g)-metrics?.stageFrom)/span);
  const mountFailure=()=>{
    const state={};scene.events.once('shutdown',()=>state.dialog?.remove());
    const {actions}=sheet(scene,state,T('Controles no disponibles','Controls unavailable'),T('No se pudo preparar esta salida. Tu rally habitual sigue intacto.','This start could not be prepared. Your regular rally is unchanged.'));
    button(actions,T('Volver a Adeje','Back to Adeje'),()=>leaveRecalviProcedure(scene),true);return true;
  };
  if(!start||!stop||!(0<fractions[0]&&fractions[0]<fractions[1]&&fractions[1]<1))return mountFailure();
  const times={};
  try{
    simulateLocalRallyGrid({points:timedRallyAiLine(scene),distanceM:1790,stockParams:scene.carParams,
      seed:setup.seed,trackId:RECALVI_PROCEDURE_TRACK,trackMeta:scene.track?.meta,eloSnapshot,
      repetitions:readAiRouteRepetitions(scope,[RECALVI_PROCEDURE_TRACK])[RECALVI_PROCEDURE_TRACK],
      runInM:0,splitFractions:fractions,onPilotSplits:(id,splits)=>{times[id]=splits;}});
  }catch(error){console.warn('[Recalvi procedure]',error);return mountFailure();}
  const humanElo=setup.humanElo;
  const rows=procedureOrder(racers,humanElo,setup.reverse).map(r=>({...r,times:times[r.id]}));
  const human=rows.find(r=>r.id==='human');
  drawMark(scene,start,0xffd173,T('SALIDA','START'));
  drawMark(scene,stop,0xf84e57,'STOP');

  const hud=make('aside','','tdr-recalvi-head');hud.hidden=true;hud.dataset.tdrRaceUi='1';
  const head=make('strong'),detail=make('span');hud.append(head,detail);document.body.append(hud);
  const state={rows,human,start,stop,hud,head,detail,phase:'control',lastSplit:-1,elapsed:0};
  scene._recalviProcedure=state;
  scene.events.once('shutdown',()=>{hud.remove();state.dialog?.remove();});
  scene._startModal?.setVisible(false);
  const lead=postedAt(rows,2,human.startsAt)[0];
  const info=T('Tu turno','Your slot')+' '+(human.index+1)+' / '+rows.length+' · '+slot(human.startsAt);
  const {body,actions}=sheet(scene,state,T('Control horario','Time control'),info);
  body.append(make('p',T('Salidas cada minuto de rally. El reloj avanza hasta tu turno sin esperas.','Starts are one rally minute apart. Skip the wait and move straight to your slot.')));
  body.append(make('p',lead?T('Mejor tiempo publicado: ','Best published time: ')+names.get(lead.id)+' · '+clock(lead.elapsedMs):T('Todavía no hay tiempos en meta.','No finish times have been posted yet.')));
  const order=make('details');order.append(make('summary',T('Ver orden de salida','View start order')));
  const list=make('ol','','tdr-recalvi-results');
  for(const r of rows){const li=make('li',slot(r.startsAt)+' · '+(r.id==='human'?getPilotProfile().name||T('Tú','You'):names.get(r.id)));if(r.id==='human')li.dataset.human='';list.append(li);}
  order.append(list);body.append(order);
  button(actions,T('Acercarme a la salida','Approach the start'),()=>{
    state.dialog.remove();state.dialog=null;
    state.phase='approach';scene._startState='RACING';scene._raceStarted=true;
    header(scene,state,T('CONTROL HORARIO ✓','TIME CONTROL ✓'),T('Avanza despacio hasta la línea','Roll up to the start line'));
  },true);
  button(actions,T('Volver','Back'),()=>leaveRecalviProcedure(scene));
  return true;
}

export function tickRecalviProcedure(scene,body){
  const p=scene._recalviProcedure;if(!p)return;
  if(p.phase==='approach'){
    limit(body,17);
    const g=p.start,x=scene.car.x,y=scene.car.y,d=pos(g,x,y),side=lateral(g,x,y);
    if(d>=-18&&Math.abs(side)<=g.width*.55){
      const offset=Math.max(-g.width*.28,Math.min(g.width*.28,side));
      const xx=g.x-g.nx*18-g.ny*offset,yy=g.y-g.ny*18+g.nx*offset;
      body.reset(xx,yy);scene.car.setRotation(Math.atan2(g.ny,g.nx));
      scene.prevCarX=xx;scene.prevCarY=yy;scene._raceStarted=false;
      p.phase='countdown';p.countdown=scene.time.delayedCall(RALLY_COUNTDOWN_MS,()=>{p.green=true;});
      header(scene,p,'5',T('SALIDA · MANTÉN EL COCHE PARADO','START · HOLD POSITION'));
    }
  }else if(p.phase==='countdown'){
    const seconds=Math.max(1,Math.ceil(p.countdown.getRemaining()/1000));
    if(!p.green){header(scene,p,String(seconds),T('SALIDA','START'));return;}
    p.phase='run';p.hideAt=scene.time.now+1000;scene._raceStarted=true;scene._stageWaitingForStart=false;
    scene._rallyStageStartCrossed=true;scene._cpState=0;scene.lapStartTick=scene.simTick;
    Object.assign(scene.timing,{lapStart:performance.now(),started:true,s1:null,s2:null,s3:null,s1Tick:null,s2Tick:null});
    header(scene,p,T('¡SALIDA!','GO!'));
  }else if(p.phase==='run'){
    const index=scene._cpState-1;
    if(index>=0&&index>p.lastSplit){
      const elapsed=scene.timing[index===0?'s1':'s2'];
      p.lastSplit=index;
      const best=postedAt(p.rows,index,p.human.startsAt+elapsed)[0];
      p.hideAt=scene.time.now+4300;
      header(scene,p,T('PARCIAL ','SPLIT ')+(index+1)+' · '+clock(Math.round(elapsed)),
        best?gap(elapsed-best.elapsedMs)+' · '+names.get(best.id):T('Sin referencia publicada','No reference posted yet'));
    }else if(p.hideAt&&scene.time.now>=p.hideAt){p.hud.hidden=true;p.hideAt=0;}
  }else if(p.phase==='stop'){
    limit(body,28);
    const g=p.stop,x=scene.car.x,y=scene.car.y,d=pos(g,x,y);
    if(d>40)header(scene,p,'STOP',T('Has pasado la zona · vuelve despacio','You passed the zone · reverse slowly'));
    else header(scene,p,T('META · ','FINISH · ')+clock(p.elapsed),T('Frena y detente en el STOP','Brake and stop at the board'));
    if(d>=-65&&d<=40&&Math.abs(lateral(g,x,y))<=g.width*.56&&body.velocity.length()<=kmhToPxps(3)){
      p.phase='done';p.hud.hidden=true;scene._raceStarted=false;body.setVelocity(0,0);
      finishSheet(scene,p);
    }
  }
}

export function finishRecalviTimedPortion(scene,body,lapMs){
  const p=scene._recalviProcedure;
  if(!p||p.phase!=='run')return false;
  p.elapsed=Math.round(lapMs);p.phase='stop';
  scene.timing.started=false;scene.timing.lapStart=null;
  scene._openStageFinished=true;
  limit(body,28);
  header(scene,p,T('META · ','FINISH · ')+clock(p.elapsed),T('Frena y detente en el STOP','Brake and stop at the board'));
  return true;
}
