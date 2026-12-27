import assert from 'node:assert/strict';
import {readFileSync,existsSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {installKartingAmericas} from './install-karting-americas-source.mjs';
import {installSietePicos} from './install-siete-picos-source.mjs';
import {createRebuiltCanariasTrack,decodeOwnerRebuildBundle} from './install-karting-canarias-4096-source.mjs';
import {isoraGateDistance, ARAFO_RALLY_TRACK_ID, PHOTO_RALLY_STAGE_IDS, sharedRallyWorldScale} from '../src/game/tracks/rallyDrivingProfile.js';
import {rallyPacenoteArrow,upcomingRallyPacenote,buildRallyPacenotes,pacenotePresence,pacenoteCircuitMetrics,rallyPacenoteTrack} from '../src/game/tracks/rallyPacenotes.js';
import {prepareRallyCurveTrack} from '../src/game/tracks/rallyCurveContinuity.js';
import {metersToPx,kmhToPxps,METERS_PER_PX} from '../src/game/cars/speedUnits.js';
globalThis.__TDR_PROD_BUILD__=false;
const {pacenoteGuideKind,mountRallyPacenoteGuide,updateRallyPacenoteGuide}=await import('../src/game/ui/rallyPacenoteGuide.js');
const root='../src/game/tracks/library/';
// The same canonical source compilers as prebuild; metadata only, no tiles.
for(const [id,install] of [['karting-americas',installKartingAmericas],['siete-picos',installSietePicos]])
 if(!existsSync(new URL(root+id+'/track.json',import.meta.url)))await install({withAssets:false});
const read=id=>{
 if(id==='karting-canarias-4096'){
  const source=readFileSync(new URL(root+id+'/source/'+id+'.tdrtrack',import.meta.url));
  return createRebuiltCanariasTrack(decodeOwnerRebuildBundle(source).project,createHash('sha256').update(source).digest('hex'));
 }
 return JSON.parse(readFileSync(new URL(root+id+'/track.json',import.meta.url)));
};
const point=p=>({x:p.x??p[0],y:p.y??p[1]});
function mock(trackKey,t,{reverse=false,...state}={}){
 const native=t.raceCenterline?.length?t.raceCenterline:t.centerline;
 const center=native.map(point);if(reverse)center.reverse();
 const cum=[0];for(let i=1;i<center.length;i++)cum.push(cum.at(-1)+Math.hypot(center[i].x-center[i-1].x,center[i].y-center[i-1].y));
 const stageFrom=isoraGateDistance(center,cum,t.startLine),stageTo=isoraGateDistance(center,cum,t.finishLine);
 const graphics={visible:false,commands:[],setDepth(){return this;},setVisible(v){this.visible=v;return this;},
  clear(){this.commands=[];return this;},lineStyle(){return this;},fillStyle(){return this;},fillCircle(){return this;},
  strokePoints(p){this.commands.push(p);return this;},setPosition(x,y){this.x=x;this.y=y;return this;},setScale(k){this.scale=k;return this;}};
 let onShutdown=null;
 return {trackKey,track:{closed:t.closed,meta:{...t,centerline:center}},
  _sharedRallyScale:sharedRallyWorldScale(trackKey,true)??1,_tdrGameMode:'timeattack',_raceStarted:true,timing:{started:true},
  _ttCl:{cum,stageFrom,stageTo},checkpoints:t.checkpoints,_ttProg:{idx:0},car:{x:center[0].x,y:center[0].y,rotation:0,body:{velocity:{x:330,y:0}}},
  cameras:{main:{zoom:1.75,height:430}},uiCam:{ignore(what){assert.equal(what,graphics);}},
  add:{graphics:()=>graphics,text(){assert.fail('The co-driver must not create text');}},
  events:{once(name,fn){assert.equal(name,'shutdown');onShutdown=fn;}},
  shutdown:()=>onShutdown?.(),...state};
}
function at(scene,meters){
 const {route}=scene._rallyPacenoteGuide,p=route.at(meters);
 scene.car.x=p.x;scene.car.y=p.y;
 let k=0,dist=Infinity;
 for(const [i,n] of scene.track.meta.centerline.entries()){
  const d=(n.x-p.x)**2+(n.y-p.y)**2;
  if(d<dist){dist=d;k=i;}
 }
 scene._ttProg.idx=k;
}
const signedAngle=(a,b)=>Math.atan2(a.x*b.y-a.y*b.x,a.x*b.x+a.y*b.y);
let checked=0;
function auditShapes(guide){
 const {notes,route}=guide;
 for(const n of notes){
  ++checked;
  const samples=Array.from({length:34},(_,i)=>route.at(n.enter+(n.end-n.enter)*i/33));
  const vectors=samples.slice(1).map((b,i)=>({x:b.x-samples[i].x,y:b.y-samples[i].y}));
  const heading=vectors.slice(1).reduce((sum,b,i)=>sum+signedAngle(vectors[i],b),0);
  assert.equal(heading>0,n.direction==='right','direction must match the authored arc');
  const shape=rallyPacenoteArrow(route,n);
  const end=route.loop?n.end+5:Math.min(route.length,n.end+5);
  const a=route.at(end-4),b=route.at(end),[wing,tip,other]=shape.head;
  assert.ok((2*tip.x-wing.x-other.x)*(b.x-a.x)+(2*tip.y-wing.y-other.y)*(b.y-a.y)>0,'tip along the actual exit');
  const tightRightAngle=n.turnDeg>=75&&n.radius75M!==null&&n.radius75M<=35;
  const compactReversal=n.turnDeg>=135&&n.span125M!==null&&n.span125M<=90;
  // The stored metrics are rounded to 0.1. A sample within that rounding
  // tolerance of a boundary is tested with the exact synthetic arcs below.
  const boundary=[75,135,240].some(x=>Math.abs(n.turnDeg-x)<=.1)||
    (n.radius75M!==null&&Math.abs(n.radius75M-35)<=.1)||
    (n.span125M!==null&&Math.abs(n.span125M-90)<=.1);
  const contextual=n.contextTurnDeg>=85&&n.contextTurnDeg<=220&&n.contextOpposingDeg<=5&&n.contextInsideDeg>=40;
  if(!boundary)assert.equal(n.severity==='hairpin',n.turnDeg<=240&&(tightRightAngle||compactReversal||contextual),
    'red must be a sustained tight major change of heading, not an open sweep or carousel');
 }
}
// Independent audit from playable sampled headings, not the note grouping.
// Find every compact near-right-angle in 44m, permitting only <=5° reverse
// curvature; check that a red cue overlaps it (or an intentional carousel).
function auditCompactTurnCoverage(guide,id){
 const {notes,route}=guide,head=[];
 for(let m=0;m<=route.length;m+=2){
  const a=route.at(Math.max(0,m-4)),b=route.at(Math.min(route.length,m+4));
  head.push(Math.atan2(b.y-a.y,b.x-a.x));
 }
 const turns=head.slice(1).map((a,i)=>Math.atan2(Math.sin(a-head[i]),Math.cos(a-head[i]))*180/Math.PI);
 for(let i=0;i<turns.length-22;i++){
  const ts=turns.slice(i,i+22),net=ts.reduce((a,b)=>a+b,0);
  const opp=ts.reduce((sum,b)=>sum+(Math.sign(net)*b<0?Math.abs(b):0),0);
  if(Math.abs(net)<85||Math.abs(net)>220||opp>5)continue;
  const lo=i*2,hi=lo+44,direction=net>0?'right':'left';
  assert.ok(notes.some(q=>q.direction===direction&&q.end>=lo+6&&q.enter<=hi-6&&
   (q.severity==='hairpin'||q.turnDeg>240)),id+' compact near-right-angle without red warning at '+lo+'m');
 }
}
function arc(radius,deg){
 const angle=deg*Math.PI/180;
 const points=Array.from({length:51},(_,i)=>({x:i-50,y:0}));
 for(let i=1;i<=180;i++){
  const t=angle*i/180;
  points.push({x:radius*Math.sin(t),y:radius*(1-Math.cos(t))});
 }
 for(let i=1;i<=55;i++)points.push({x:radius*Math.sin(angle)+i*Math.cos(angle),y:radius*(1-Math.cos(angle))+i*Math.sin(angle)});
 const center=points.map(p=>({x:metersToPx(p.x),y:metersToPx(p.y)})),cum=[0];
 for(let i=1;i<center.length;i++)cum.push(cum.at(-1)+Math.hypot(center[i].x-center[i-1].x,center[i].y-center[i-1].y));
 return buildRallyPacenotes(center,{cum,stageFrom:0,stageTo:cum.at(-1)});
}
for(const [radius,turn,expected] of [[62,48,'bend'],[14,60,'tight'],[20,90,'hairpin'],[34,90,'hairpin'],[42,90,'tight'],[64,90,'bend'],[17,177,'hairpin'],[38,180,'hairpin'],[64,158,'bend'],[16,300,'tight']]){
 const notes=arc(radius,turn);
 assert.equal(notes.length,1);
 assert.equal(notes[0].severity,expected,'fixture '+radius+' m / '+turn+'°');
}
const note={enter:220,end:290,direction:'left',severity:'tight'};
assert.equal(upcomingRallyPacenote([note],110,65),null);
assert.equal(upcomingRallyPacenote([note],110,115)?.note,note);
assert.equal(upcomingRallyPacenote([note],40,65,note)?.note,note,'braking does not flash a visible cue off');
assert.ok(pacenotePresence(115)>pacenotePresence(65));
function proveCue(s,cue){
 const g=s._rallyPacenoteGuide;
 at(s,cue.enter-15);
 updateRallyPacenoteGuide(s);
 assert.equal(g.active,cue,s.trackKey+' uses the true next bend near '+cue.enter+' m');
 assert(g.arrow.visible,s.trackKey+' rendered no world arrow close to '+cue.enter+' m');
 const path=g.route.at(g.ahead);
 assert(Math.hypot(path.x-g.arrow.x,path.y-g.arrow.y)<1e-6);
 assert(g.ahead>cue.enter-16,'world arrow must be ahead of the car along the road');
 const drawn=g.arrow.commands.at(-1), tip=drawn[1];
 const end=g.route.loop?cue.end+5:Math.min(g.route.length,cue.end+5);
 const before=g.route.at(end-4),after=g.route.at(end);
 assert((tip.x-drawn[0].x)*(after.x-before.x)+(tip.y-drawn[0].y)*(after.y-before.y)>0,'arrowhead points in reverse gear');
 const cached=g.arrow.commands.map(a=>a.map(p=>({...p})));
 s.car.rotation=2.7;
 updateRallyPacenoteGuide(s);
 assert.deepEqual(g.arrow.commands,cached,'local car yaw must not rotate the world note');
 s._sessionReportOpen=true;updateRallyPacenoteGuide(s);
 assert(!g.arrow.visible);
 s._sessionReportOpen=false;
 const vel=s.car.body.velocity;
 const frozen=JSON.stringify(vel);
 s._virtualStageChicane={phase:'active',phaseUntil:performance.now()+2000};
 updateRallyPacenoteGuide(s);assert(!g.arrow.visible);assert.equal(JSON.stringify(vel),frozen);
 delete s._virtualStageChicane;
}
const stages=[ARAFO_RALLY_TRACK_ID,...PHOTO_RALLY_STAGE_IDS];
for(const id of stages){
 const scene=mock(id,prepareRallyCurveTrack(read(id)));
 assert.equal(pacenoteGuideKind(scene),'stage');
 const g=scene._rallyPacenoteGuide=mountRallyPacenoteGuide(scene);
 assert(g?.notes?.length>=3,id);
 assert.equal(g.route.loop,false);
 assert.equal(g.label,undefined);
 auditShapes(g);
 auditCompactTurnCoverage(g,id);
 if(id==='rally-adeje-arona-san-miguel-vilaflor'){
  const hairpin=g.notes.find(n=>Math.abs(n.enter-19168)<10);
  assert.equal(hairpin?.severity,'hairpin','compact right reversal on the actual Vilaflor descent');
  assert.equal(hairpin.direction,'right');
 }
 const cue=g.notes.find((n,i)=>n.enter>16&&n.end+10<g.route.length&&(i===0||n.enter-g.notes[i-1].enter>=21));
 assert(cue,id);
 proveCue(scene,cue);
 // Real menu launches set the legacy test flag to isolate progression.
 // Verify each authored route remains accessible in all player wrappers.
 for(const state of [
  {_testMode:true,_practiceSession:true,_raceEntryData:{gameMode:'timeattack',practiceSession:true}},
  {_testMode:true,_storyRaceContext:{round:{kind:'rally'}},_recalviProcedureSetup:{campaign:true},_recalviProcedure:{phase:'run'}},
  {_recalviProcedureSetup:{generic:true},_recalviProcedure:{phase:'run'},_raceEntryData:{gameMode:'timeattack',rallyCompetitionEntry:{entryId:'solo'}}},
  {_recalviProcedureSetup:{generic:true},_recalviProcedure:{phase:'run'},_raceEntryData:{gameMode:'timeattack',rallyCompetitionEntry:{entryId:'ai',rated:true}}}
 ]){
  const wrapped=mock(id,prepareRallyCurveTrack(read(id)),state);
  const mounted=wrapped._rallyPacenoteGuide=mountRallyPacenoteGuide(wrapped);
  assert(mounted,id+' genuine player wrapper must mount despite internal mode flags');
  at(wrapped,cue.enter-15);updateRallyPacenoteGuide(wrapped);
  assert(mounted.arrow.visible,id+' genuine player wrapper must show the cue');
  wrapped.shutdown();
 }
 const editor=mock(id,prepareRallyCurveTrack(read(id)),{_testMode:true,_practiceSession:true,_raceEntryData:{testMode:true}});
 assert.equal(mountRallyPacenoteGuide(editor),null,'explicit editor test stays excluded');
 scene.shutdown();
 assert.equal(scene._rallyPacenoteGuide,null);
 console.log('stage',id,g.notes.length);
}
// Every catalogued non-stage track must reject guidance in every launch
// wrapper and either direction, without allocating graphics or HUD elements.
const circuits=readdirSync(new URL(root,import.meta.url),{withFileTypes:true})
 .filter(e=>e.isDirectory()&&!stages.includes(e.name)).map(e=>e.name);
const states=[
 {_tdrGameMode:'timeattack'},
 {_tdrGameMode:'timeattack',_practiceSession:true,_testMode:true},
 {_tdrGameMode:'offline-ai',_offlineFourRace:{rated:true},_testMode:true},
 {_tdrGameMode:'timeattack',_offlineFourRace:{rated:true},_testMode:true},
 {_tdrGameMode:'timeattack',_storyRaceContext:{round:{kind:'circuit'}},_testMode:true},
 {_tdrGameMode:'duel'}, {_tdrGameMode:'online',_crafRaceLiveRoomId:'room'}
];
for(const id of [...circuits,'future-closed-circuit','roc-circuito-islas-canarias-jinamar'])for(const reverse of [false,true])for(const state of states){
 // Use actual catalogue geometry where present; the policy must hold even
 // for a newly authored circuit or a track without geometry yet.
 const source=existsSync(new URL(root+id+'/track.json',import.meta.url))?read(id):read('track01');
 const scene=mock(id,source,{reverse,...state});
 scene.add.graphics=()=>assert.fail(id+' must never allocate a world arrow');
 scene._raceHudDom={ownerDocument:{createElement(){assert.fail(id+' must never allocate a HUD arrow');},createElementNS(){assert.fail(id+' must never allocate an SVG arrow');}}};
 assert.equal(pacenoteGuideKind(scene),null,id+': '+state._tdrGameMode);
 assert.equal(mountRallyPacenoteGuide(scene),null,id+': '+state._tdrGameMode);
 updateRallyPacenoteGuide(scene);
}
console.log('PASS rally-only guide:',(circuits.length+2)*2*states.length,'non-stage launch variants rejected');
// Retain independent unit coverage of closed-ribbon geometry, even though
// the game no longer displays ordinary co-driver cues on circuits.
const circuit=mock('track01',read('track01'));
const closed=pacenoteCircuitMetrics(circuit.track.meta.centerline,circuit._ttCl);
const cg={notes:buildRallyPacenotes(closed.center,closed.metrics),route:rallyPacenoteTrack(closed.center,closed.metrics)};
assert.equal(cg.notes.find(n=>n.turnDeg>275)?.severity,'tight','the Atlántico carousel is not a hairpin');
const first={enter:15,end:73,direction:'left',severity:'tight'};
assert.equal(upcomingRallyPacenote([first],cg.route.length-10,50,null,cg.route.length)?.note,first);
assert.equal(upcomingRallyPacenote([first],cg.route.length-10,50),null);
const a=cg.route.at(cg.route.length+12),b=cg.route.at(12);
assert(Math.hypot(a.x-b.x,a.y-b.y)<1e-8);
const leaf=rallyPacenoteArrow(cg.route,{...first,enter:cg.route.length-9,end:cg.route.length+11});
assert(leaf.line.every(q=>Number.isFinite(q.x)&&Number.isFinite(q.y)));
for(const _tdrGameMode of ['ghost','online','director','offline-ai','duel','survival','']){
 assert.equal(mountRallyPacenoteGuide(mock('track01',read('track01'),{_tdrGameMode})),null,_tdrGameMode);
}
for(const key of ['_testMode','_tdrEmbeddedReplay','statsEmbeddedReplay','_replayActive','_crafRaceLiveOnlineIntent','_crafRaceLiveRoomId','_crafRaceLiveV2RoomId','_crafRaceDirectorPreview','_jinamarDuel']){
 assert.equal(mountRallyPacenoteGuide(mock('track01',read('track01'),{[key]:true})),null,key);
}
assert.equal(pacenoteGuideKind(mock('track01',read('track01')),true),null);
assert.equal(pacenoteGuideKind(mock('jinamar-historico-v1',read('track01'))),null);
console.log(checked+' notes: '+stages.length+' rally routes. No circuit advice, clock or control changes.');

// Render the same cue with no world Graphics object, as on installed PWAs.
const mobile=mock('rally-adeje-karting-club-tenerife-recalvi-short',
  prepareRallyCurveTrack(read('rally-adeje-karting-club-tenerife-recalvi-short')));
const element=()=>({attributes:{},children:[],style:{display:'none'},setAttribute(k,v){this.attributes[k]=v;},
  append(...nodes){this.children.push(...nodes);},remove(){this.removed=true;}});
mobile._raceHudDom={ownerDocument:{createElementNS:element,createElement:element},prepend(node){this.arrow=node;},appendChild(node){this.arrow=node;}};
mobile.add.graphics=()=>assert.fail('The mobile guide must not need Phaser Graphics');
mobile.scale={gameSize:{width:932,height:430}};
const cam=mobile.cameras.main;
Object.assign(cam,{width:932,scrollX:0,scrollY:0,matrix:{transformPoint(x,y,out){out.x=x*cam.zoom;out.y=y*cam.zoom;}}});
const htmlGuide=mobile._rallyPacenoteGuide=mountRallyPacenoteGuide(mobile);
const cue=htmlGuide.notes.find((n,i)=>n.enter>16&&n.end+10<htmlGuide.route.length&&(i===0||n.enter-htmlGuide.notes[i-1].enter>=21));
at(mobile,cue.enter-15);
mobile._ttProg.idx=mobile.track.meta.centerline.length-6;
cam.scrollX=mobile.car.x-466/cam.zoom;
cam.scrollY=mobile.car.y-215/cam.zoom;
updateRallyPacenoteGuide(mobile);
const svg=mobile._raceHudDom.arrow;
const canvas=svg.children[0],anchored=canvas.children[0],parts=anchored.children;
assert.equal(svg.style.display,'flex');
assert.match(htmlGuide.svg.distance.textContent,/^\d+ m$/,'distance is shown below classified arrow');
assert.equal(svg.attributes['aria-hidden'],'true');
assert.match(parts[2].attributes.d,/^M.*L.* M.*L/);
assert.equal(canvas.attributes.viewBox,'0 0 102 102');
assert.match(svg.style.cssText,/position:absolute;top:clamp\(54px,18%,90px\);left:50%/);
assert.match(svg.style.cssText,/z-index:5/);
assert(!anchored.attributes.transform,'rally badge never needs camera projection');
const paint=parts[2].attributes.stroke,strokeWidth=Number(parts[2].attributes['stroke-width']);
const oldGlow=Number(parts[0].attributes['stroke-opacity']);
mobile.car.body.velocity.x=kmhToPxps(140)*(mobile._sharedRallyScale??1);
// The visual interpolation runs on real frame time; advance one normal frame.
await new Promise(resolve=>setTimeout(resolve,34));
updateRallyPacenoteGuide(mobile);
assert.equal(parts[2].attributes.stroke,paint,'speed never changes the assigned colour');
assert.ok(Number(parts[2].attributes['stroke-width'])>strokeWidth);
assert.ok(Number(parts[0].attributes['stroke-opacity'])>oldGlow);
const viewBox=canvas.attributes.viewBox;
mobile.scale.gameSize.width=844;
updateRallyPacenoteGuide(mobile);
assert.equal(canvas.attributes.viewBox,viewBox,'viewport resize must not change the fixed badge');
mobile._pauseMenuOpen=true;updateRallyPacenoteGuide(mobile);
assert.equal(svg.style.display,'none');
mobile._pauseMenuOpen=false;updateRallyPacenoteGuide(mobile);
assert.equal(svg.style.display,'flex');
mobile._recalviProcedureSetup={};
mobile._recalviProcedure={phase:'countdown'};
updateRallyPacenoteGuide(mobile);assert.equal(svg.style.display,'none');
mobile._recalviProcedure.phase='run';
updateRallyPacenoteGuide(mobile);assert.equal(svg.style.display,'flex');
mobile._rallyBroadcast={hud:{}};updateRallyPacenoteGuide(mobile);assert.equal(svg.style.display,'none');
delete mobile._rallyBroadcast;
mobile._mandatoryStageTurnShowing=true;updateRallyPacenoteGuide(mobile);assert.equal(svg.style.display,'none');
mobile._mandatoryStageTurnShowing=false;updateRallyPacenoteGuide(mobile);assert.equal(svg.style.display,'flex');
const savedCamera=mobile.cameras.main;
for(const camera of [{width:932,height:430,zoom:NaN,matrix:{transformPoint(){assert.fail('fixed badge used camera matrix');}}},null]){
 mobile.cameras.main=camera;
 for(const [width,height] of [[932,430],[844,390],[780,360]]){
  Object.assign(mobile.scale.gameSize,{width,height});
  updateRallyPacenoteGuide(mobile);
  assert.equal(svg.style.display,'flex','visible with invalid/missing camera, any landscape viewport');
  assert.equal(canvas.attributes.viewBox,'0 0 102 102');
 }
}
mobile.cameras.main=savedCamera;
for(const phase of ['control','approach','stop','done']){
 mobile._recalviProcedure.phase=phase;
 updateRallyPacenoteGuide(mobile);assert.equal(svg.style.display,'none');
}
const firstRecalvi=htmlGuide.notes[0];
assert.equal(firstRecalvi.enter,0);
const early={minimumLead:48,keepAtEntry:14};
assert.equal(upcomingRallyPacenote(htmlGuide.notes,5,20,firstRecalvi,0,early)?.note,firstRecalvi);
assert.equal(upcomingRallyPacenote(htmlGuide.notes,15,20,firstRecalvi,0,early),null);
assert.equal(upcomingRallyPacenote(htmlGuide.notes,55,20,null,0,early)?.note,htmlGuide.notes[1]);
mobile._openStageFinished=true;updateRallyPacenoteGuide(mobile);
assert.equal(svg.style.display,'none');
mobile.shutdown();
assert.equal(svg.removed,true);
console.log('PASS fixed DOM pace cue: timed Recalvi shape, no camera matrix, viewport resize, pause, finish and cleanup.');

// Audited from the actual stage entrance to META, not isolated cue snapshots.
// Strictly include quiet straights, curved approaches, and lateral variation.
let samples=0,allNotes=0;
for(const id of stages){
 const t=prepareRallyCurveTrack(read(id));
 const s=mock(id,t,{_recalviProcedureSetup:{generic:true},_recalviProcedure:{phase:'run'}});
 s.checkpoints={cp1:t.checkpoints[0],cp2:t.checkpoints[1]};
 s._raceHudDom={ownerDocument:{createElementNS:element,createElement:element},appendChild(n){this.arrow=n;}};
 s.add.graphics=()=>assert.fail('stage should mount in the race HUD');
 const g=s._rallyPacenoteGuide=mountRallyPacenoteGuide(s);
 assert(g?.svg?.stage,id);
 const scale=g.route.worldScale,gates=[s.checkpoints.cp1,s.checkpoints.cp2].map(gate=>
  (isoraGateDistance(s.track.meta.centerline,s._ttCl.cum,gate)-s._ttCl.stageFrom)*METERS_PER_PX/scale);
 const seen=new Set();let preview=0;
 for(let m=0;m<g.route.length;m+=2){
  const p=g.route.at(m),q=g.route.at(Math.min(g.route.length,m+1));
  const length=Math.hypot(q.x-p.x,q.y-p.y)||1;
  const off=Math.sin(m*.05)*(.30*t.trackWidth);
  s.car.x=p.x-off*(q.y-p.y)/length;s.car.y=p.y+off*(q.x-p.x)/length;
  s.car.body.velocity.x=kmhToPxps(65+20*Math.sin(m/80))*scale;
  s._cpState=gates.filter(x=>m>=x).length;
  updateRallyPacenoteGuide(s);++samples;
  assert.equal(g.svg.root.style.display,'flex',id+' missing at '+m+' m');
  assert.match(g.svg.ink.attributes.d,/^M.*L/);
  if(g.active){seen.add(g.active);assert.equal(g.svg.root.attributes['data-rally-arrow-state'],'cue');assert.match(g.svg.distance.textContent,/^\d+ m$/);}
  else{preview++;assert.equal(g.svg.root.attributes['data-rally-arrow-state'],'preview');assert.equal(g.svg.ink.attributes.stroke,'#c2d6e0');assert.equal(g.svg.distance.textContent,'—');}
 }
 assert.equal(seen.size,g.notes.length,id+' lost classified notes');
 assert(preview>0,id+' missing neutral preview');
 allNotes+=seen.size;
 console.log('continuous stage',id,seen.size+' notes',preview+' neutral samples');
 s.shutdown();
}
// Simulate the long Boquerón 360º override across its real route. The path
// projector must continue while the mandatory badge is shown, so the first
// curve after it is not lost or drawn from a branch before the roundabout.
const round=mock('rally-laguna-boqueron-valle-guerra',prepareRallyCurveTrack(read('rally-laguna-boqueron-valle-guerra')),{_recalviProcedureSetup:{generic:true},_recalviProcedure:{phase:'run'}});
round._raceHudDom={ownerDocument:{createElementNS:element,createElement:element},appendChild(n){this.arrow=n;}};
round.checkpoints={cp1:round.track.meta.checkpoints[0],cp2:round.track.meta.checkpoints[1]};
const roundGuide=round._rallyPacenoteGuide=mountRallyPacenoteGuide(round);
const roundGates=[round.checkpoints.cp1,round.checkpoints.cp2].map(gate=>(isoraGateDistance(round.track.meta.centerline,round._ttCl.cum,gate)-round._ttCl.stageFrom)*METERS_PER_PX/roundGuide.route.worldScale);
let calls=0;const project=roundGuide.projectStage;roundGuide.projectStage=(...args)=>{calls++;return project(...args);};const after=new Set();
for(let m=0;m<roundGuide.route.length;m+=2){
 const p=roundGuide.route.at(m);Object.assign(round.car,p);round._cpState=roundGates.filter(x=>m>=x).length;
 round._mandatoryStageTurnShowing=m>=5660&&m<=5940;
 updateRallyPacenoteGuide(round);
 assert.equal(roundGuide.svg.root.style.display,round._mandatoryStageTurnShowing?'none':'flex');
 if(m>5940&&roundGuide.active)after.add(roundGuide.active);
}
assert.equal(calls,Math.ceil(roundGuide.route.length/2),'projection stops during 360º');
assert.deepEqual([...after],[...roundGuide.notes.filter(n=>n.enter>5940)],'notes after 360º remain reachable');
round.shutdown();
console.log('PASS continuous neutral route guidance',samples,'samples',allNotes,'classified notes; 360º priority preserved.');

// Physical iPhone recovery path: independent HTML Canvas2D, no HUD parent,
// no world camera or legacy mode/test flag, and a visible diagnostic rather
// than a blank display when a runtime dependency is missing.
const navDesc=Object.getOwnPropertyDescriptor(globalThis,'navigator');
Object.defineProperty(globalThis,'navigator',{configurable:true,value:{userAgent:'iPhone',platform:'iPhone',maxTouchPoints:5}});
function mockDeviceDocument(with2d=true){
 const makeStyle=()=>({priorities:{},setProperty(k,v,p=''){this[k]=v;this.priorities[k]=p;},getPropertyValue(k){return this[k]??'';},getPropertyPriority(k){return this.priorities[k]??'';}});
 const context={strokes:0,setTransform(){},clearRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){this.strokes++;}};
 const make=tag=>({tag,style:makeStyle(),attributes:{},children:[],isConnected:false,setAttribute(k,v){this.attributes[k]=String(v);},
  append(...nodes){for(const node of nodes)this.appendChild(node);},appendChild(n){this.children.push(n);n.isConnected=true;return n;},remove(){this.isConnected=false;},
  ...(tag==='canvas'?{getContext:()=>with2d?context:null}:{})});
 const body=make('body');body.isConnected=true;
 return {body,context,createElement:make};
}
let handsetSamples=0,handsetNotes=0;
try{
 for(const id of stages){
  const t=prepareRallyCurveTrack(read(id)),doc=mockDeviceDocument();
  const s=mock(id,t,{_testMode:true,_tdrGameMode:'duel',_raceEntryData:{gameMode:'timeattack'},_raceStarted:false,
   _recalviProcedureSetup:{generic:true},_recalviProcedure:{phase:'run'},_raceHudDom:{ownerDocument:doc}});
  // The actual official runtime gate structure, not the editor array.
  s.checkpoints={cp1:t.checkpoints[0],cp2:t.checkpoints[1]};
  const g=s._rallyPacenoteGuide=mountRallyPacenoteGuide(s);assert(g?.device&&!g.svg&&!g.arrow,id);
  assert.equal(doc.body.children[0],g.device.root,'body overlay is independent of the instrument HUD');
  const scale=g.route.worldScale,gates=[s.checkpoints.cp1,s.checkpoints.cp2].map(gate=>(isoraGateDistance(s.track.meta.centerline,s._ttCl.cum,gate)-s._ttCl.stageFrom)*METERS_PER_PX/scale);
  const seen=new Set();
  for(let m=0;m<g.route.length;m+=3){
   Object.assign(s.car,g.route.at(m));s._cpState=gates.filter(x=>m>=x).length;s.car.body.velocity.x=kmhToPxps(85)*scale;
   updateRallyPacenoteGuide(s);++handsetSamples;
   assert.equal(g.device.root.style.display,'flex',id+' missing at '+m+' m');
   assert.equal(g.device.root.style.getPropertyPriority('display'),'important');
   assert.equal(g.device.root.attributes['data-rally-arrow-renderer'],'2d');
   if(g.active){
    seen.add(g.active);const expected=Math.ceil(Math.max(0,g.active.enter-m)/5)*5;
    assert.match(g.device.distance.textContent,/^\d+ m$/);
    assert.ok(Math.abs(parseInt(g.device.distance.textContent)-expected)<=5,id+' distance differs from stage chainage at '+m+'m');
   }else assert.equal(g.device.distance.textContent,'—');
  }
  assert.equal(seen.size,g.notes.length,id+' missing classified cue');handsetNotes+=seen.size;
  assert(doc.context.strokes>0);s._mandatoryStageTurnShowing=true;updateRallyPacenoteGuide(s);assert.equal(g.device.root.style.display,'none');
  s._mandatoryStageTurnShowing=false;s._pauseMenuOpen=true;updateRallyPacenoteGuide(s);assert.equal(g.device.root.style.display,'none');
  s._pauseMenuOpen=false;g.device.root.remove();updateRallyPacenoteGuide(s);assert.equal(g.device.root.isConnected,true);
  s.shutdown();assert.equal(g.device.root.isConnected,false);
 }
 const trial=mock(stages[0],prepareRallyCurveTrack(read(stages[0]))),doc=mockDeviceDocument(false),metrics=trial._ttCl;
 trial._raceHudDom={ownerDocument:doc};trial._ttCl=null;
 const g=trial._rallyPacenoteGuide=mountRallyPacenoteGuide(trial);assert(g.device&&!g.route);
 updateRallyPacenoteGuide(trial);assert.equal(g.device.label.textContent,'COPILOTO · C01');assert.equal(g.device.distance.style.display,'none');
 trial._ttCl=metrics;g.retryAt=0;updateRallyPacenoteGuide(trial);assert(g.route);
 assert.equal(g.device.root.attributes['data-rally-arrow-renderer'],'svg-image');assert.equal(g.device.distance.style.display,'block');assert.match(g.device.fallback.src,/^data:image\/svg\+xml/);
 trial._recalviProcedure={phase:'run'};trial.timing.started=false;updateRallyPacenoteGuide(trial);assert.equal(g.device.label.textContent,'COPILOTO · C05');
 trial.shutdown();
 const editor=mock(stages[0],read(stages[0]),{_testMode:true,_raceEntryData:{testMode:true},_raceHudDom:{ownerDocument:doc}});
 assert.equal(mountRallyPacenoteGuide(editor),null);
 const circuit=mock('track01',read('track01'));assert.equal(mountRallyPacenoteGuide(circuit),null);
}finally{
 if(navDesc)Object.defineProperty(globalThis,'navigator',navDesc);else delete globalThis.navigator;
}
console.log('PASS iPhone independent 2D stage guidance',handsetSamples,'samples',handsetNotes,'notes; fallback, diagnostics, cleanup.');

// The new switch is opt-out, not opt-in, for every existing device. It never
// touches mandatory roadbook notices, track geometry or competition state.
const {copilotAdviceEnabled}=await import('../src/game/ui/copilotPreferences.js');
for(const [raw,wanted] of [['{}',true],['not json',true],['{"controls":{"copilotAdvice":null}}',true],['{"controls":{"copilotAdvice":true}}',true],['{"controls":{"copilotAdvice":false}}',false]])
 assert.equal(copilotAdviceEnabled({getItem:()=>raw}),wanted);
const storageDesc=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
try{
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>'{"controls":{"copilotAdvice":false}}'}});
 assert.equal(mountRallyPacenoteGuide(mock(stages[0],read(stages[0]))),null);
 assert.equal(mountRallyPacenoteGuide(mock('track01',read('track01'))),null);
}finally{
 if(storageDesc)Object.defineProperty(globalThis,'localStorage',storageDesc);else delete globalThis.localStorage;
}
const settingsSource=readFileSync(new URL('../src/game/scenes/SettingsDomScene.js',import.meta.url),'utf8');
assert.match(settingsSource,/copilotAdvice:true/);assert.match(settingsSource,/data-copilot-advice/);assert.match(settingsSource,/\['controls','copilotAdvice'\],enabled/);
console.log('PASS optional copilot switch defaults on, can disable advisory arrows only.');

await import('./rally-arrow-morph-smoke.mjs');

await import('./rally-guide-dock-smoke.mjs');
