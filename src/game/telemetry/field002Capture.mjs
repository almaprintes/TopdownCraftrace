import {METERS_PER_PX} from '../cars/speedUnits.js';
import {getRallyDrivingProfile} from '../tracks/rallyDrivingProfile.js';
import {pickGate,makeField002Projection,quant,crossingFraction} from './field002Geometry.mjs';
import {saveFieldSession,appendFieldChunk,exportFieldSession} from './field002Store.mjs';

export const field002Enabled=(location=globalThis.location)=>!!location?.pathname?.includes('/dev/')&&
 new URLSearchParams(location.search).get('field002')==='1'&&!globalThis.Capacitor?.isNativePlatform?.();
export const FIELD002_SAMPLE_COLUMNS=[
 'tick','simMs','stepMs','raceTick60','monoMs','x','y','vx','vy','speed','ax','ay','headingRad','yawRadSec',
 'steerDemand','throttle','brake','handbrake','left','right','stickX','stickY','targetAngleRad',
 'centerlinePx','progressPx','lateralPx','lap','checkpointState','surface','phase','turnRateLimit','throttleApplied','brakeApplied','steerRaw'
];
const copyFields=(obj,names)=>Object.fromEntries(names.flatMap(k=>['number','string','boolean'].includes(typeof obj?.[k])?[[k,obj[k]]]:[]));
const vec=v=>v?[quant(v.x),quant(v.y)]:null;
const pts=a=>Array.from(a??[],p=>[p.x??p[0],p.y??p[1],p.width??p[2]??null]);
function buildInfo(scene,projection){
 const {meta,geom}=scene.track, world=scene.physics.world, b=scene.carBody.body;
 const special=scene._jinamarClocks?.player?.seat;
 return {schema:'predisync-field002/1',mode:'solo-practice',gameVersion:globalThis.__tdrDevVersion??
   document.querySelector('meta[name="tdr-dev-version"]')?.content??null,
   trackId:scene.trackKey,carId:scene.carId,closed:scene.track.closed,
   units:{xy:'world pixel',velocity:'px/s',acceleration:'px/s²',angles:'radians',time:'ms',nominalMetersPerPx:METERS_PER_PX},
   columns:FIELD002_SAMPLE_COLUMNS,
   sampling:{tick:'capture-local Arcade worldstep, one row per emitted integration step',
    raceTick60:'existing approximate game tick, not an integration counter',
    simMs:'sum of worldstep deltas; excludes gaps without a physics step',
    monoMs:'performance.now() relative to recording start; event game times may be render-timed',
    pose:'player sprite pivot after Arcade step; before cosmetic rendering',
    acceleration:'velocity difference over step duration, includes abrupt changes and collision response; first sample null',
    yaw:'wrapped heading difference over step duration, first sample null',
    controls:'last inputs observed at player drivetrain update; values reused by any burst of integration substeps',
    crossingFraction:'optional fraction of the existing gate-check movement segment; gate timestamps follow the game',
    progress:'segment projection with continuity; closed routes wrap at finish, open routes clamp at timed gates'},
   physics:{engine:'Phaser Arcade + CraftRace drivetrain',world:copyFields(world,['fps','fixedStep','timeScale']),
    body:{...copyFields(b,['radius','mass','maxSpeed','collideWorldBounds','useDamping']),
     drag:vec(b.drag),bounce:vec(b.bounce),maxVelocity:vec(b.maxVelocity)},
    car:{...copyFields(scene.carParams,['accel','maxFwd','maxRev','brakeForce','engineBrake','linearDrag','turnRate','turnMin','gripCoast','gripDrive','gripBrake','longitudinalResponse']),
     steering:copyFields(scene.carParams?.steering,['profile','yawSpeedMin','steerSat','lowSpeedSteer','highSpeedLimit','lateralGrip'])},
    tuning:copyFields(scene.tuning,['engine','brakes','tires','mass','grip','downforce','gearRatio']),
    rallyProfile:getRallyDrivingProfile(scene.trackKey,meta,scene._arafoBrakePilot)??null,
    trackWorldScale:scene._sharedRallyScale??null,
    controlsMode:scene._tdrRcMode?'rc_twin':scene._controlScheme??null,stock:true},
   geometry:{widthDefaultPx:meta.trackWidth??null,baseDirection:meta.raceDirection??null,world:{width:scene.worldW,height:scene.worldH},
    centerline:pts(special?.raceCenterline??meta.centerline),ribbonCenter:pts(geom?.center),
    leftEdge:pts(geom?.left),rightEdge:pts(geom?.right),
    ribbonWidthPx:pts(geom?.left).map(([x,y],i)=>{
     const p=geom?.right?.[i];return p?quant(Math.hypot((p.x??p[0])-x,(p.y??p[1])-y)):null;
    }),
    authoredEdges:meta.trackShape?.leftEdge?.length?{left:pts(meta.trackShape.leftEdge),right:pts(meta.trackShape.rightEdge)}:null,
    projectionStartPx:projection.startS,projectionEndPx:projection.endS,
    sourceLineLengthPx:projection.total,timedLengthPx:projection.elapsedLength,
    start:pickGate(special?.gates[0]??scene.startLine),finish:pickGate(special?.gates.at(-1)??scene.finishLine),
    alternateFinish:pickGate(meta?.meta?.paddockFinishLine),
    checkpoints:special?special.gates.slice(1,-1).map(g=>({id:g.id,...pickGate(g)})):
      Object.entries(scene.checkpoints??{}).map(([id,g])=>({id,...pickGate(g)}))}};
}
const T=(es,en)=>document.documentElement.lang==='en'?en:es;
const clock=()=>performance.now();
export function downloadField002({header,blob}){
 const url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;
 a.download='PrediSync-FT002-'+header.trackId+'-'+header.startedAt.replace(/[:.]/g,'-')+'.jsonl';
 document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),60_000);
}
export function mountField002(scene){
 const world=scene.physics.world,meta=scene.track.meta,special=scene._jinamarClocks?.player?.seat;
 const geometry=()=>makeField002Projection(special?.raceCenterline??meta.centerline??[],{
  closed:scene.track.closed&&!special,start:pickGate(special?.gates[0]??scene.startLine),
  finish:pickGate(special?.gates.at(-1)??scene.finishLine)});
 let session=null,projection=null,origin=0,simMs=0,last=null,input=[],queue=[],writing=null,failed=false,active=false,
   dead=false,saving=false,sequence=0,firstLine=false,showEvery=0,rev=0;
 const root=document.createElement('section');root.className='tdr-ft002';
 root.setAttribute('aria-label','PrediSync Field Test 002');
 const status=document.createElement('span');status.setAttribute('role','status');
 const button=(label,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;return b;};
 const toggle=button('',()=>{if(active)void stop('manual');else void start();});
 let readyExport=null;
 const exportBtn=button(T('Exportar','Export'),()=>{if(readyExport)downloadField002(readyExport);});
 root.append(status,toggle,exportBtn);
 const sync=()=>{
  root.dataset.active=String(active);
  toggle.textContent=active?T('Detener','Stop'):T('Grabar','Record');
  toggle.disabled=(!active&&(!!writing||saving))||dead||!!failed;
  exportBtn.hidden=active||!session;
  exportBtn.disabled=!readyExport;
  status.textContent=failed?T('Grabación parcial · almacenamiento local','Partial capture · local storage'):
   active?'● REC 002':saving?T('002 · Guardando…','002 · Saving…'):session?T('002 · Sesión guardada','002 · Session saved'):'FIELD TEST 002';
 };
 function enqueue(row){if(active)queue.push(row);}
 function flush(){
  if(writing||failed||!session||!queue.length)return writing;
  const rows=queue;queue=[];const index=sequence++;
  const head={...session};
  writing=appendFieldChunk(head,index,rows).catch(()=>{
   failed=true;active=false;session.error='local-storage-write';
   queue=rows.concat(queue);
  }).finally(()=>{
   writing=null;
   if(failed&&session.endedReason==null){session.endedReason='local-storage-write';void stop('local-storage-write');}
   else if(!active&&queue.length&&!failed)flush();
   if(!dead)sync();
  });
  return writing;
 }
 async function start(){
  if(dead||active||writing||saving||failed)return;
  rev++;readyExport=null;projection=geometry();origin=clock();simMs=0;last=null;
  queue=[];sequence=0;firstLine=false;showEvery=0;input=[];
  session={...buildInfo(scene,projection),id:crypto.randomUUID(),startedAt:new Date().toISOString(),
   startsMidRun:!!scene.timing?.started,endedReason:null,samples:0,events:0};
  active=true;sync();
  // First transaction also tests storage availability. Writes thereafter are bounded chunks.
  writing=saveFieldSession({...session}).catch(()=>{
   failed=true;active=false;session.error='local-storage-open';session.endedReason='local-storage-open';void stop('local-storage-open');
  }).finally(()=>{writing=null;if(!dead)sync();});
 }
 async function stop(reason){
  if(!session)return;
  const token=++rev;active=false;saving=true;
  session.endedReason??=reason;session.endedAt??=new Date().toISOString();
  sync();
  while(writing)await writing;
  if(!failed&&queue.length)await flush();
  if(token!==rev)return;
  try{
   if(!failed)await saveFieldSession({...session});
   if(!dead&&token===rev)readyExport=await exportFieldSession(session.id,failed?queue:[],{...session});
  }catch{
   failed=true;
   // If even IndexedDB opening failed, preserve the current in-memory tail.
   if(!dead&&token===rev&&queue.length)readyExport={header:session,blob:new Blob([
    JSON.stringify({type:'header',...session,retained:'in-memory-tail-only'})+'\n',
    queue.map(row=>JSON.stringify(row)).join('\n')+'\n'
   ],{type:'application/x-ndjson'})};
  }
  if(token===rev){saving=false;if(!dead)sync();}
 }
 const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
 function controls(t,up,down,left,right,turnRate,freeze){
  if(!active)return;
  const x=t.stickX??0,y=t.stickY??0;
  const demand=freeze?0:scene._tdrRcMode?(scene._tdrRcSteer??0):left||right?Number(!!right)-Number(!!left):
    Math.abs(t.buttonSteer??0)>.015?t.buttonSteer:Math.hypot(x,y)>.15
    ?Math.max(-1,Math.min(1,wrap(Math.atan2(y,x)-scene.car.rotation)/.45)):(t.steer??0);
  input=[quant(demand),quant(t.throttle??0),quant(t.brake??0),Number(!!(scene._tdrHandbrake||t.handbrake||t.handBrake)),
   Number(!!left),Number(!!right),quant(x),quant(y),quant(t.targetAngle,100000),quant(turnRate),Number(!!up),Number(!!down),quant(t.steer??0)];
 }
 function step(dt){
  if(!active||!Number.isFinite(dt)||dt<=0)return;
  const car=scene.carBody,b=car?.body;
  if(!b?.position||!b.prevFrame)return;
  const x=car.x+b.position.x-b.prevFrame.x,y=car.y+b.position.y-b.prevFrame.y;
  const vx=b.velocity.x,vy=b.velocity.y,heading=Number.isFinite(b.rotation)?b.rotation*Math.PI/180:car.rotation;
  if(![x,y,vx,vy,heading].every(Number.isFinite))return;
  simMs+=dt*1000;
  const tick=++session.samples,p=projection.sample(x,y);
  const a=last?[quant((vx-last.vx)/dt),quant((vy-last.vy)/dt),quant(wrap(heading-last.heading)/dt,100000)]:[null,null,null];
  last={x,y,vx,vy,heading};
  enqueue(['s',tick,quant(simMs),quant(dt*1000),scene.simTick??null,quant(clock()-origin),
   quant(x),quant(y),quant(vx),quant(vy),quant(Math.hypot(vx,vy)),a[0],a[1],quant(heading,100000),a[2],
   ...Array.from({length:9},(_,i)=>input[i]??null),quant(p?.s),quant(p?.progress),quant(p?.lateral),
   1+(special?(scene._jinamarClocks?.player?.passes??0):(scene.lapCount??0)),
   special?scene._jinamarClocks.player.next:scene._cpState??0,scene._surface??null,
   scene._openStageFinished?'runout':scene.timing?.started?'timed':scene._raceStarted?'approach':'grid',...Array.from({length:4},(_,i)=>input[i+9]??null)]);
  if(queue.length>=360&&!writing)void flush();
  else if(queue.length>=2400){session.error='slow-local-storage';void stop('slow-local-storage');}
 }
 function event(name,{gate=null,gateId=null,elapsedMs=null,officialMonoMs=null,valid=true,cross=true,lap=null,fraction=null}={}){
  if(!active)return;
  if(name==='start_line'){if(firstLine)return;firstLine=true;}
  const x=scene.car?.x,y=scene.car?.y;
  fraction??=cross&&gate?crossingFraction(gate,scene.prevCarX??x,scene.prevCarY??y,x,y):null;
  const p=Number.isFinite(x)&&Number.isFinite(y)?projection.sample(x,y):null;
  session.events++;
  enqueue({type:'event',name,gateId,valid,tick:session.samples,raceTick60:scene.simTick??null,simMs:quant(simMs),
   monoMs:quant((officialMonoMs??clock())-origin),observedMonoMs:quant(clock()-origin),elapsedMs:quant(elapsedMs),
   lap:lap??1+(scene.lapCount??0),x:quant(x),y:quant(y),centerlinePx:quant(p?.s),progressPx:quant(p?.progress),
   crossingFraction:quant(fraction,100000),
   crossingX:!cross||fraction==null?null:quant((scene.prevCarX??x)+fraction*(x-(scene.prevCarX??x))),
   crossingY:!cross||fraction==null?null:quant((scene.prevCarY??y)+fraction*(y-(scene.prevCarY??y)))});
 }
 function visibility(){
  if(document.hidden&&active){event('hidden',{cross:false});void flush();}
  else if(active)event('visible',{cross:false});
 }
 function pulse(){if(active&&clock()-showEvery>3500){showEvery=clock();void flush();}}
 world.on('worldstep',step);scene.events.on('postupdate',pulse);
 document.addEventListener('visibilitychange',visibility);
 scene.events.once('shutdown',()=>{
  dead=true;root.remove();world.off('worldstep',step);scene.events.off('postupdate',pulse);
  document.removeEventListener('visibilitychange',visibility);
  if(active)void stop('left-practice');
  if(scene._field002)scene._field002=null;
 });
 document.body.append(root);void start();
 return {controls,event,finishInto(container){
  container.append(root);root.dataset.result='true';toggle.hidden=true;
  if(active)void stop('practice-result');
 }};
}
