import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {installKartingAmericas} from './install-karting-americas-source.mjs';
import {installSietePicos} from './install-siete-picos-source.mjs';
import {createRebuiltCanariasTrack,decodeOwnerRebuildBundle} from './install-karting-canarias-4096-source.mjs';
import {isoraGateDistance, ARAFO_RALLY_TRACK_ID, PHOTO_RALLY_STAGE_IDS, sharedRallyWorldScale} from '../src/game/tracks/rallyDrivingProfile.js';
import {rallyPacenoteArrow,upcomingRallyPacenote,buildRallyPacenotes,pacenotePresence} from '../src/game/tracks/rallyPacenotes.js';
import {prepareRallyCurveTrack} from '../src/game/tracks/rallyCurveContinuity.js';
import {metersToPx,kmhToPxps} from '../src/game/cars/speedUnits.js';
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
  if(n.severity==='hairpin'){
   assert.ok(n.turnDeg>=135&&n.turnDeg<=240&&n.span125M<=90,'red requires a compact reversal');
  }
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
for(const [radius,turn,expected] of [[62,48,'bend'],[34,90,'tight'],[17,177,'hairpin'],[64,158,'bend'],[16,300,'tight']]){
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
const circuits=['karting-tenerife','karting-canarias','karting-canarias-4096','karting-americas','santa-cruz','track01','siete-picos'];
for(const id of circuits)for(const reverse of [false,true]){
 const scene=mock(id,read(id),{reverse});
 assert.equal(pacenoteGuideKind(scene),'circuit');
 const g=scene._rallyPacenoteGuide=mountRallyPacenoteGuide(scene);
 assert(g?.notes?.length>=3,[id,reverse]);
 assert(g.route.loop);
 auditShapes(g);
 const offline=mock(id,read(id),{reverse,_testMode:true,_tdrGameMode:'offline-ai',_offlineFourRace:{rated:true}});
 const local=offline._rallyPacenoteGuide=mountRallyPacenoteGuide(offline);
 // The real offline bridge may leave the stopwatch wrapper in timeattack.
 const trackWrapper=mock(id,read(id),{reverse,_testMode:true,_tdrGameMode:'timeattack',_offlineFourRace:{rated:true}});
 assert.equal(pacenoteGuideKind(trackWrapper),'circuit');
 assert.deepEqual(mountRallyPacenoteGuide(trackWrapper)?.notes,g.notes,'valid AI entry ignores legacy stopwatch mode');
 assert.deepEqual(local?.notes,g.notes,'offline and solo share direction-safe advice');
 const cue=g.notes.find((n,i)=>n.enter>16&&n.end+10<g.route.length&&(i===0||n.enter-g.notes[i-1].enter>=21));
 assert(cue,[id,reverse]);
 proveCue(scene,cue);
 console.log('circuit',id,reverse?'reverse':'authored',g.notes.length);
}
// Verify closed-ribbon sampling at its seam and warning for the next lap,
// versus no next-lap warning at the finish of a real rally time trial.
const circuit=mock('track01',read('track01'));
const cg=circuit._rallyPacenoteGuide=mountRallyPacenoteGuide(circuit);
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
console.log(checked+' notes: '+stages.length+' rally routes and '+circuits.length+' authored/reversed circuit pairs. No text, clock or controls.');

// Render the same cue with no world Graphics object, as on installed PWAs.
const mobile=mock('rally-adeje-karting-club-tenerife-recalvi-short',
  prepareRallyCurveTrack(read('rally-adeje-karting-club-tenerife-recalvi-short')));
const element=()=>({attributes:{},children:[],style:{display:'none'},setAttribute(k,v){this.attributes[k]=v;},
  append(...nodes){this.children.push(...nodes);},remove(){this.removed=true;}});
mobile._raceHudDom={ownerDocument:{createElementNS:element},prepend(node){this.arrow=node;}};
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
const anchored=svg.children[0],parts=anchored.children;
assert.equal(svg.style.display,'block');
assert.equal(svg.attributes['aria-hidden'],'true');
assert.match(parts[2].attributes.d,/^M.*L.* M.*L/);
const anchor=htmlGuide.route.at(htmlGuide.ahead);
const [x,y]=anchored.attributes.transform.match(/-?\d+(?:\.\d+)?/g).map(Number);
const bounded=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
assert.ok(Math.abs(x-bounded((anchor.x-cam.scrollX)*cam.zoom,54,932-54))<.01);
assert.ok(Math.abs(y-bounded((anchor.y-cam.scrollY)*cam.zoom,110,430-104-46))<.01);
const paint=parts[2].attributes.stroke,strokeWidth=Number(parts[2].attributes['stroke-width']);
const oldGlow=Number(parts[0].attributes['stroke-opacity']);
mobile.car.body.velocity.x=kmhToPxps(140)*(mobile._sharedRallyScale??1);
updateRallyPacenoteGuide(mobile);
assert.equal(parts[2].attributes.stroke,paint,'speed never changes the assigned colour');
assert.ok(Number(parts[2].attributes['stroke-width'])>strokeWidth);
assert.ok(Number(parts[0].attributes['stroke-opacity'])>oldGlow);
const viewBox=svg.attributes.viewBox;
mobile.scale.gameSize.width=844;
updateRallyPacenoteGuide(mobile);
assert.notEqual(svg.attributes.viewBox,viewBox,'viewport resize reprojects the SVG');
mobile._pauseMenuOpen=true;updateRallyPacenoteGuide(mobile);
assert.equal(svg.style.display,'none');
mobile._pauseMenuOpen=false;updateRallyPacenoteGuide(mobile);
assert.equal(svg.style.display,'block');
mobile._recalviProcedureSetup={};
mobile._recalviProcedure={phase:'countdown'};
updateRallyPacenoteGuide(mobile);assert.equal(svg.style.display,'none');
mobile._recalviProcedure.phase='run';
updateRallyPacenoteGuide(mobile);assert.equal(svg.style.display,'block');
mobile._rallyBroadcast={hud:{}};updateRallyPacenoteGuide(mobile);assert.equal(svg.style.display,'none');
delete mobile._rallyBroadcast;
mobile._mandatoryStageTurnShowing=true;updateRallyPacenoteGuide(mobile);assert.equal(svg.style.display,'none');
mobile._mandatoryStageTurnShowing=false;updateRallyPacenoteGuide(mobile);assert.equal(svg.style.display,'block');
const savedProject=cam.matrix.transformPoint;
for(const [sx,sy] of [[-100,-100],[10000,10000],[400,0],[400,500]]){
 cam.matrix.transformPoint=(x,y,out)=>{out.x=sx;out.y=sy;};
 updateRallyPacenoteGuide(mobile);
 const [cx,cy,k]=anchored.attributes.transform.match(/-?\d+(?:\.\d+)?/g).map(Number);
 assert.equal(svg.style.display,'block','projected arrow remains visible');
 assert(cx>=46*k&&cx<=mobile.scale.gameSize.width-46*k,'inside horizontal margins');
 assert(cy>=64+46*k-.1&&cy<=mobile.scale.gameSize.height-104-46*k+.1,'clear of timing and driving instruments');
}
cam.matrix.transformPoint=savedProject;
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
console.log('PASS CSS/SVG pace cue: timed Recalvi anchor and shape, viewport resize, pause, finish and cleanup with no world graphics.');
