import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {readFileSync} from 'node:fs';
import {LEGACY_CIRCUIT_IDS} from '../src/game/tracks/classicCircuitIds.js';
import {makeOfflineFourRace} from '../src/game/ai/offlineFourRace.js';
import {CrafRaceLive4RemoteModel} from '../src/game/online/craftraceLiveV2RaceModel.js';
import {createSpeedRingDraft} from '../src/game/ai/speedRingDraft.js';
import {kmhToPxps,metersToPx} from '../src/game/cars/speedUnits.js';
import {createStory,storyRound} from '../src/game/story/storyState.js';
import {weeklyGpWeek} from '../src/game/weeklyGp/weeklyGpState.js';
import {rallyTrafficPose} from '../src/game/rally/rallyTrafficTimeline.js';
const v=await createServer({appType:'custom',server:{middlewareMode:true,ws:false},optimizeDeps:{noDiscovery:true,include:[]}});
try{
 const {duelTrackGroups}=await v.ssrLoadModule('/src/game/localDuel/duelCatalog.js');
 const {friendlyCourse,FRIENDLY_COURSES}=await v.ssrLoadModule('/src/game/online/friendlyRoomCourse.js');
 const {createTrack}=await v.ssrLoadModule('/src/game/tracks/trackRegistry.js');
 const {isDevSelectableCircuit,isPublishedTrackId}=await v.ssrLoadModule('/src/game/tracks/trackUnlocks.js');
 const {friendlyTrackPreview}=await v.ssrLoadModule('/src/game/ui/friendlyTrackPreview.js');
 const {circuits,rallies}=duelTrackGroups(),sql=readFileSync('supabase/migrations/20261217183957_craftrace_friendly_classic_courses.sql','utf8');
 const weekly=Array.from({length:13},(_,i)=>weeklyGpWeek(Date.UTC(2027,0,18+i*7)).trackKey);
 assert.deepEqual(weekly,LEGACY_CIRCUIT_IDS);
 const s=createStory('QA',{},'classic-rotation'),calendar=[];
 for(let n=0;n<50;n++)calendar.push(storyRound({...s,classicCalendarFrom:2,eventNumber:10+n}));
 for(const trackKey of LEGACY_CIRCUIT_IDS){
  assert.ok(circuits.includes(trackKey)&&!rallies.some(r=>r.tracks.includes(trackKey)),trackKey);
  assert.ok(isDevSelectableCircuit(trackKey)&&!isPublishedTrackId(trackKey),trackKey+' does not publish a leaderboard');
  assert.ok(calendar.some(round=>round.key===trackKey&&round.kind==='circuit'));
  assert.ok(FRIENDLY_COURSES.includes(trackKey)&&sql.includes("'"+trackKey+"'"));
  assert.equal(friendlyCourse(trackKey,3,'forward')?.trackId,trackKey);
  assert.ok(createTrack(trackKey).closed&&friendlyTrackPreview(trackKey)?.paths.length);
  for(const capacity of [2,4,17])for(const rated of [true,false]){
   const cfg=makeOfflineFourRace({trackKey,carId:'helix_spark',capacity,rated,humanSeat:0,seed:'all-modes'});
   assert.equal(cfg.rated,rated);assert.notEqual(cfg.draftTest,true);
   assert.equal(cfg.contact,capacity===17?'ghost':'soft');
  }
 }
 assert.equal(storyRound({...s,eventNumber:12}).key,storyRound({...s,eventNumber:12,classicCalendarFrom:3}).key,
   'existing season does not change until the calendar activates');
 const id=i=>'d0333fd1-9c4a-4df1-af3a-ba845328aae'+i,roomId=id(9);
 const roster=[0,1,2,3].map(seat=>({seat,kind:'human',player_id:id(seat)})),models=[0,1,2].map(seat=>
  new CrafRaceLive4RemoteModel({roomId,hostId:id(0),localId:id(seat),roster}));
 const packet=(seat,seq,modern=true,ack=true)=>({v:1,type:'position',roomId,from:id(seat),seat,seq,generation:1,
  payload:{x:10,y:15,angle:0,speed:500,lap:0,tick:seq,...(modern?{draftV:1,draftAck:ack?1:0}:{})}});
 for(const model of models){
  for(const r of roster)if(r.seat!==model.localSeat)assert.ok(model.accept(packet(r.seat,1,r.seat!==3),100));
  assert.equal(model.draftReady(100,true),false,'mixed versions cannot draft');
  assert.equal(model.accept({...packet(3,2),from:id(0)},250),false);
  assert.equal(model.draftReady(250),false);
  assert.ok(model.accept(packet(3,2,true,false),300));assert.ok(model.draftReady(300));assert.ok(!model.draftReady(300,true));
  assert.ok(model.accept(packet(3,3),400));assert.ok(model.draftReady(400,true));
  assert.equal(model.draftReady(2600,true),false,'disconnected peers cannot supply a wake');
  for(const seat of [0,1,2])if(seat!==model.localSeat)assert.ok(model.accept(packet(seat,2),2500));
  assert.ok(model.draftReady(2600,true,new Set([3])),'a confirmed finisher does not disable drafting between active cars');
 }
 const speed=kmhToPxps(90),sink={_isOnTrack:()=>true,carBody:{x:-metersToPx(9),y:0,rotation:0,body:{velocity:{x:speed,y:0}}}};
 const wake=createSpeedRingDraft(sink,[]),rival={seat:1,pose:{x:0,y:0,angle:0,speed}};
 wake.step(true,false,1/60,[rival]);assert.ok(wake.playerStrength>.95);
 wake.step(true,false,1/60,[{...rival,pose:{...rival.pose,stale:true}}]);assert.equal(wake.playerStrength,0);
 wake.step(true,false,1/60,[{...rival,pose:{...rival.pose,angle:Math.PI}}]);assert.equal(wake.playerStrength,0);
 wake.step(false,false,1/60,[rival]);assert.equal(wake.playerStrength,0);wake.destroy();
 const motion={path:{x:[0,80,160,240],y:[0,0,0,0],width:[200,200,200,200]},clock:[0,100,200,300],finish:300,face:2};
 const out={};assert.ok(rallyTrafficPose(motion,50,0,40,120,out));assert.equal(out.x,40);
 assert.equal(out.speed,800);assert.equal(rallyTrafficPose(motion,300,0,40,120,out),false);
 console.log('PASS 13 classics: 2/4/17, practice/duel/classic garage catalog, online, scheduled GP/campaign, guarded shared drafting');
}finally{await v.close();}
