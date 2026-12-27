import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {procedureOrder,postedAt,RECALVI_PROCEDURE_TRACK,RALLY_COUNTDOWN_MS,recalviStopSpeedLimit} from '../src/game/rally/recalviProcedure.mjs';
import {simulateLocalRallyGrid,timedRallyAiLine} from '../src/game/rally/localRallyAi.js';
import {CAR_SPECS} from '../src/game/cars/carSpecs.js';

const testRivals=[{id:'one',elo:1800,times:[16000,35000,60000]},{id:'two',elo:1340,times:[19000,50000,84000]}];
const normal=procedureOrder(testRivals,1400),reverse=procedureOrder(testRivals,1400,true);
assert.deepEqual(normal.map(r=>[r.id,r.startsAt]),[['one',0],['human',60000],['two',120000]]);
assert.deepEqual(reverse.map(r=>r.id),['two','human','one']);
assert.deepEqual(postedAt(reverse,2,60000),[]);
assert.deepEqual(postedAt(reverse,0,60000),[{id:'two',elapsedMs:19000}]);
assert.deepEqual(postedAt(reverse,0,135999),[{id:'two',elapsedMs:19000}]);
assert.deepEqual(postedAt(reverse,0,136000).map(r=>r.id),['one','two']);
assert.equal(RALLY_COUNTDOWN_MS,5000);
const track=JSON.parse(readFileSync(new URL('../src/game/tracks/library/'+RECALVI_PROCEDURE_TRACK+'/track.json',import.meta.url)));
const opts={points:timedRallyAiLine({track:{meta:track}}),distanceM:1790,stockParams:CAR_SPECS.helix_spark,
  seed:'recalvi-test',trackId:RECALVI_PROCEDURE_TRACK,trackMeta:track};
const seen={};
assert.deepEqual(simulateLocalRallyGrid({...opts,splitFractions:[.25,.62],onPilotSplits:(id,times)=>{seen[id]=times;}}),simulateLocalRallyGrid(opts));
assert.equal(Object.keys(seen).length,16);
for(const value of Object.values(seen))assert.ok(value[0]>0&&value[0]<value[1]&&value[1]<value[2]);
console.log('PASS Recalvi procedure: distinct priority slots, time-gated rival splits and unchanged recorded AI results.');

const {recalviControls,recalviControlTrack,attachRecalviSectorRibbons}=await import('../src/game/rally/recalviControlGeometry.js');
const {buildTrackRibbon}=await import('../src/game/tracks/TrackBuilder.js');
const gateMid=g=>({x:(g.a.x+g.b.x)*.5,y:(g.a.y+g.b.y)*.5});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)/19.42;
assert.equal(recalviControls.approachMeters,270);
assert.equal(recalviControls.stopMeters,340);
assert.ok(Math.abs(distance(recalviControls.control,gateMid(track.startLine))-270)<8);
assert.ok(Math.abs(distance(recalviControls.stop,gateMid(track.finishLine))-340)<10);
const variant=recalviControlTrack(track);
assert.equal(variant.centerline,track.centerline);
assert.equal(variant.startLine,track.startLine);
assert.equal(variant.finishLine,track.finishLine);
assert.equal(variant.checkpoints,track.checkpoints);
assert.ok(variant.worldW>recalviControls.stop.x+750);
const geom=buildTrackRibbon({...track,closed:false});
const timedEdges=geom.left,originalCenter=geom.center;
const beginAt=recalviControls.approach.at(-1),endAt=recalviControls.runout[0];
assert.ok(Math.hypot(track.centerline[0].x-beginAt[0],track.centerline[0].y-beginAt[1])<.01);
assert.ok(Math.hypot(track.centerline.at(-1).x-endAt[0],track.centerline.at(-1).y-endAt[1])<.01);
attachRecalviSectorRibbons(geom,track);
const prepend=geom.center.indexOf(originalCenter[0]);
assert.ok(prepend>0);
assert.deepEqual(geom.left.slice(prepend,prepend+timedEdges.length),timedEdges);
assert.deepEqual(geom.center.slice(prepend,prepend+originalCenter.length),originalCenter);
for(const control of [recalviControls.control,recalviControls.stop]){
  const cx=Math.floor(control.x/geom.cellSize),cy=Math.floor(control.y/geom.cellSize);
  assert.ok(geom.cells.get(cx+','+cy)?.polys.length>5,'Control must be on a built road sector');
}
console.log('PASS official neutral approach/runout: 270 m and 340 m, both controls on-road, no timed ribbon or gate changes.');

for(const distance of [340,230,110,61])assert.equal(recalviStopSpeedLimit(distance),null);
const controlled=[60,40,20,8,0].map(recalviStopSpeedLimit);
assert.ok(controlled[0]>90);
assert.equal(controlled.at(-1),24);
for(let i=1;i<controlled.length;i++)assert.ok(controlled[i]<controlled[i-1]);
console.log('PASS Recalvi STOP pace: unrestricted link above 60 m, progressive final braking window.');

// Regression: execute the real rally sheet button handlers and pass their
// payloads to the same solo/rated decision used in the official procedure.
const {runInNewContext}=await import('node:vm');
const {isSoloRallyProcedure}=await import('../src/game/rally/recalviProcedure.mjs');
const {createRallyCompetition,getRallyCompetitionEdition}=await import('../src/game/rally/rallyCompetition.mjs');
const {AI_ELO_PILOTS}=await import('../src/game/ai/craftraceAiEloLeague.js');
const {makeRallyBroadcastClock,advanceRallyBroadcast,finishRallyBroadcastClock,
 rallyBroadcastLineArrival,rallyBroadcastStopExpired}=await import('../src/game/rally/rallyBroadcastClock.js');
const js=path=>readFileSync(new URL('../src/game/'+path,import.meta.url),'utf8')
  .replace(/^import .*$/gm,'').replace(/^export /gm,'');
class Element {
  children=[];isConnected=true;dataset={};classList={add(){}};
  constructor(tag){this.tag=tag;}
  append(...nodes){for(const node of nodes){node.parentElement=this;this.children.push(node);}}
  prepend(node){node.parentElement=this;this.children=[node,...this.children.filter(n=>n!==node)];}
  setAttribute(){}
  addEventListener(){}
  showModal(){}
  remove(){this.isConnected=false;this.parentElement.children=this.parentElement.children.filter(n=>n!==this);}
}
const root=new Element('body'),tree=n=>[n,...n.children.flatMap(tree)];
const document={body:root,createElement:t=>new Element(t),querySelector:()=>root.children.find(n=>n.tag==='dialog')};
let uid=0;
const storage=new Map([['tdr2:carId','helix_spark']]);
const localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)};
const env={AI_ELO_PILOTS,document,localStorage,IS_PROD_BUILD:false,getLanguage:()=>'es',
  getRallyCompetitionEdition,RECALVI_PROCEDURE_TRACK,getTrackPublicName:id=>id,
  currentAiCareerScope:()=>'scope:account:qa',savedRaceControlIdentity:()=>null,getPilotProfile:()=>({id:'qa'}),
  settleCurrentWorkshop:()=>{},readAiCareer:()=>[],buildAiPilotCareers:()=>AI_ELO_PILOTS,
  readAiRouteRepetitions:()=>({}),__tdrWarmRaceScene:async()=>true,
  withRallyCompetition:async(options,_id,_write,change)=>change(createRallyCompetition({
    ...options,storage:localStorage,now:()=>10,randomId:()=>`qa-${++uid}`
  }))
};
const open=runInNewContext(js('ui/rallyCompetitionUi.js')+'\nopenRallyCompetition',env);
const launches=[],scene={_rallyCatalogOnly:true,scene:{start(key,data){assert.equal(key,'race');launches.push(data);}}};
const stage=RECALVI_PROCEDURE_TRACK;
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const click=async title=>{
  await flush();
  const button=tree(root).find(n=>n.tag==='button'&&n.textContent===title);
  assert.ok(button,title+' must be offered');
  await button.onclick();
};
for(const full of [false,true]){
 for(const ai of [false,true]){
  open(scene,'adeje',{rated:false,soloTrackId:full?null:stage});
  if(ai)await click('Contra la IA');
  await click(full?(ai?'Correr rally contra la IA':'Correr rally completo'):
    (ai?'Correr tramo contra la IA':'Correr tramo en solitario'));
  const entry=launches.at(-1).rallyCompetitionEntry;
  assert.equal(entry.rated===true,ai);
  assert.equal(entry.soloTrackId??null,full?null:stage);
  assert.equal(!!entry.active.eloSnapshot,ai);
  assert.equal(isSoloRallyProcedure({generic:true},entry),!ai);
  root.children[0].remove();
 }
}
assert.equal(isSoloRallyProcedure({generic:true},null),true,'non-competition stages remain solo');
assert.equal(isSoloRallyProcedure({campaign:true},null),false,'campaign keeps its AI roster');
assert.equal(isSoloRallyProcedure({solo:true},null),true,'optional unrated procedure test can stay solo');

const soloHuman=procedureOrder([],1350)[0],soloScene={events:{once(){}}};
let turned=0,shown=0;
const broadcast=runInNewContext(js('rally/rallyBroadcast.js')+
 '\n({startRallyBroadcast,tickRallyBroadcast,beginRallyBroadcastRun,finishRallyBroadcastRun,showRallyBroadcastAfter})',{
  makeRallyBroadcastClock,advanceRallyBroadcast,finishRallyBroadcastClock,
  mountRallyBroadcastHud:()=>assert.fail('Solo never opens an opponent spectator view')
});
const view=broadcast.startRallyBroadcast(soloScene,{soloHuman,onTurn:()=>turned++});
assert.equal(turned,1);
assert.equal(view.clock.phase,'control');
assert.equal(view.clock.ms,-60000);
assert.equal(soloScene._rallyRoadTraffic,undefined);
assert.equal(view.traffic.drivers.length,0);
broadcast.tickRallyBroadcast(soloScene,100);
broadcast.tickRallyBroadcast(soloScene,200);
assert.equal(view.clock.ms,-59900);
assert.deepEqual(rallyBroadcastLineArrival(view.clock.ms,soloHuman.startsAt),{readyAt:-5000,greenAt:0});
view.clock.ms=0;broadcast.beginRallyBroadcastRun(soloScene);
broadcast.finishRallyBroadcastRun(soloScene,61234);
assert.equal(view.clock.phase,'stop');
assert.equal(view.clock.humanFinish,61234);
assert.equal(rallyBroadcastStopExpired(121234,view.clock.humanFinish),true);
assert.equal(broadcast.showRallyBroadcastAfter(soloScene,()=>shown++),false);
assert.equal(shown,1);
console.log('PASS rally catalogue launches four distinct modes; solo official clock has CH, countdown and STOP without rival traffic.');
