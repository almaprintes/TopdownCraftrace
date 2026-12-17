import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createJinamarVenue} from '../src/game/jinamar/nativeVenue.mjs';
import {JINAMAR_ONLINE_FORMAT,canOpenJinamarOnline,isJinamarOnlineRoom,makeJinamarOnlineHandoff,makeJinamarOnlineLocalClock} from '../src/game/online/jinamarOnlineRace.mjs';

const venue=createJinamarVenue(JSON.parse(readFileSync(new URL('../src/game/jinamar/roc-jinamar-guide.json',import.meta.url))));
const [host,guest,outsider]=[1,2,3].map(n=>'10000000-1000-4000-8000-00000000000'+n);
const members=[host,guest].map((player_id,seat)=>({player_id,seat,ready:true,online:true}));
const room={id:'20000000-2000-4000-8000-000000000001',host_id:host,track_id:JINAMAR_ONLINE_FORMAT.trackId,
  car_id:JINAMAR_ONLINE_FORMAT.carId,laps:1,physics_version:1,direction:'forward',capacity:2,fill_ai:false,state:'countdown',members,
  locked_roster:members.map(({player_id,seat})=>({player_id,seat,kind:'human'}))};
assert.equal(isJinamarOnlineRoom(room),true);
assert.throws(()=>makeJinamarOnlineHandoff(venue,room,outsider));
for(const [field,value] of Object.entries({track_id:'circuito-atlantico',car_id:'other',capacity:4,fill_ai:true,laps:2,direction:'reverse',physics_version:2,state:'waiting'})){
  assert.throws(()=>makeJinamarOnlineHandoff(venue,{...room,[field]:value},host));
}
assert.throws(()=>makeJinamarOnlineHandoff(venue,{...room,locked_roster:[room.locked_roster[0],{...room.locked_roster[1],kind:'ai',difficulty:2,owner_id:host}]},host));

for(const [who,expected,other] of [[host,'A','B'],[guest,'B','A']]){
  const h=makeJinamarOnlineHandoff(venue,room,who);
  assert.equal(h.seat.id,expected);assert.equal(h.remoteSeat.id,other);
  assert.notDeepEqual(h.seat.spawn,h.remoteSeat.spawn);
  assert.equal(h.seat.firstLaneId,h.remoteSeat.returnLaneId);
  const c=makeJinamarOnlineLocalClock(venue,h);
  const points=[h.seat.spawn,...h.seat.raceCenterline];
  const end=points.at(-1),normal=h.seat.gates.at(-1).normal;
  points.push({x:end.x+20*normal.x,y:end.y+20*normal.y});
  assert.equal(c.result(),null);
  const dt=1000/60;let at=0,upper=false,firstPassSeen=false;
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/9));
    for(let j=1;j<=n;j++){
      at+=dt;c.step({x:a.x+(b.x-a.x)*j/n,y:a.y+(b.y-a.y)*j/n},at,1500);
      if(c.position().pass===1){assert.equal(c.result(),null);firstPassSeen=true;}
      upper ||= c.position().grade>=2;
    }
  }
  assert.equal(firstPassSeen,true);
  assert.equal(upper,true);
  const result=c.result();
  assert.ok(result?.splitMs>0&&result.elapsedMs>result.splitMs);
  assert.equal(c.position().pass,2);
  assert.deepEqual(result.lapTimes,[result.elapsedMs]);
  assert.equal(c.step(end,at+dt,1500),false);
  assert.deepEqual(c.result(),result);
  const shortcut=makeJinamarOnlineLocalClock(venue,h);
  shortcut.step(end,17,1500);
  assert.equal(shortcut.result(),null);
  assert.equal(shortcut.position().pass,0);
}
console.log('PASS Jinámar online route boundary: two human seats, native gates and bridge, immutable provisional finish');

const dev={pathname:'/TopdownCraftrace/dev/'};
assert.equal(canOpenJinamarOnline(false,dev),true);
assert.equal(canOpenJinamarOnline(true,dev),false);
assert.equal(canOpenJinamarOnline(false,dev,{isNativePlatform:()=>true}),false);
assert.equal(canOpenJinamarOnline(false,{pathname:'/TopdownCraftrace/'}),false);
const read=name=>readFileSync(new URL('../src/game/'+name,import.meta.url),'utf8');
assert.doesNotMatch(read('scenes/TrackGarageProgressionScene.js'),/jinamarOnlineEntry|openJinamarOnlineLobby/);
assert.match(read('scenes/TrackGarageProgressionScene.js'),/dataset.jinamarDuel='1'/);
assert.match(read('localDuel/duelUi.js'),/if\(canOpenJinamarOnline\(IS_PROD_BUILD\)\)[\s\S]+tile\(grid,'Online','BETA'/);
assert.match(read('localDuel/duelUi.js'),/onBack:\(\)=>lobbyModes\(\{focusOnline:true\}\)/);
assert.doesNotMatch(read('ui/jinamarOnlineLobby.js'),/rallyFromCatalog/);
assert.match(read('online/craftraceLiveV2RaceBridge.js'),/if\(friendlyCourseFromRoom\(next\)\)return openOnlineProgram\(scene,next\);/);
assert.match(read('online/craftraceLiveV2RaceBridge.js'),/openOnlineProgram\(scene,\{\.\.\.currentRoomSnapshot,\s*localRoomContinuation:/);
assert.match(read('ui/jinamarOnlineLobby.js'),/friendlyGridCanStart\(room,latestGrid\)/);
assert.match(read('ui/jinamarOnlineLobby.js'),/makeJinamarOnlineHandoff[\s\S]+stageLive4RaceSession\(snapshot,identity,null,chatHistory,radioHandoff\)/);
assert.match(read('scenes/RaceScene.js'),/spawnSlot=this._jinamarOnline\?\.seat\.spawn/);
assert.match(read('online/craftraceLiveV2RaceBridge.js'),/makeJinamarOnlineLocalClock\(venue,jinamar\)/);
assert.match(read('online/craftraceLiveV2RaceBridge.js'),/localFinish&&!localFinish.invalid&&!localFinishPosted\)saveResult/);
assert.doesNotMatch(read('ui/jinamarOnlineLobby.js'),/Workshop|saveAiCareerRace|trackRecords/);
console.log('PASS Jinámar DEV beta UI/race wiring, invalid race not posted and no rewards.');
assert.match(read('ui/jinamarOnlineLobby.js'),/await prepareTrack\(\);\s*if\(!closed\)update\(await startFriendlyLiveV2Grid/);
assert.match(read('ui/jinamarOnlineLobby.js'),/await prepareTrack\(\);[\s\S]+stageLive4RaceSession\(snapshot,identity,null,chatHistory,radioHandoff\);[\s\S]+scene\.scene\.start\('race'/);
assert.match(read('ui/jinamarOnlineLobby.js'),/launching=false;retry\.hidden=false/);
assert.doesNotMatch(read('ui/jinamarOnlineLobby.js'),/dispose\(\);\s*scene\.scene\.start\('race'/);
console.log('PASS failed preloading keeps the room and does not lock the host into countdown.');
const {useCompactJinamarOnlineArt,mountJinamarScenery}=await import('../src/game/jinamar/nativeScenery.mjs');
assert.equal(useCompactJinamarOnlineArt({}, {userAgent:'Mozilla (iPhone)'}),true);
assert.equal(useCompactJinamarOnlineArt({}, {userAgent:'Mozilla (Android 15)'}),false);
assert.equal(useCompactJinamarOnlineArt(null,{userAgent:'Mozilla (iPhone)'}),false);
assert.equal(useCompactJinamarOnlineArt({}, {platform:'MacIntel',maxTouchPoints:5}),true);
const {EventEmitter}=await import('node:events');
const mockPlan={version:'v1',root:'/',decodeLimit:1408,overview:'overview.webp',
 deck:{file:'deck.webp',x:10,y:15,width:20,height:30},
 tiles:Array.from({length:12},(_,i)=>({id:String(i),file:'tile-'+i+'.webp',x:i%6*2048,y:Math.floor(i/6)*2048,width:2048,height:2048}))};
const keys=new Set(['jinamar-painted-v1-overview.webp','jinamar-painted-v1-deck.webp']);
const visible=[];
const events=new EventEmitter();
const camera={width:932,height:430,zoom:.8};
const mockScene={_jinamarDuel:{artFrame:{x:0,y:0,width:12288,height:4096}},game:{renderer:{
 gl:{MAX_TEXTURE_SIZE:3379,getParameter:()=>4096}
}}, cameras:{main:camera},carBody:{x:2070,y:2050},events,
 textures:{exists:k=>keys.has(k),remove:k=>keys.delete(k),addImage(k){keys.add(k);return true;}},
 add:{image(x,y,k){visible.push(k);return {setOrigin(){return this;},setDisplaySize(){return this;},setDepth(){return this;},destroy(){visible.splice(visible.indexOf(k),1);}};}}};
const requests=[];
globalThis.Image=class{
 set src(value){this.url=value;requests.push(this);}
 removeAttribute(){this.url=null;}
 deliver(w=1024,h=w){this.naturalWidth=w;this.naturalHeight=h;const fn=this.onload;this.onload=null;this.onerror=null;fn?.();}
};
const detail=mountJinamarScenery(mockScene,mockPlan,{iosOnline:true});
assert.equal(visible.length,2,'overview and bridge immediately available');
assert.equal(requests.length,1,'only one image may decode on the first frame');
events.emit('postupdate',100);
assert.equal(requests.length,1,'no parallel decode while the previous tile is pending');
requests[0].deliver(2048);
assert.equal(visible.length,2,'oversized detail never reaches GPU; leave overview');
for(let now=200;now<=1500;now+=100){
 requests.at(-1).deliver();
 events.emit('postupdate',now);
 assert.ok(detail.tiles.size<=6);
 assert.ok([...detail.tiles.values()].filter(t=>t.image).length<=1);
 assert.ok(keys.size<=8);
}
assert.ok(visible.length>=5,'recover real detail at racing zoom');
const old=visible.filter(k=>k.startsWith('jinamar-hd-'));
camera.worldView={width:900,height:500,centerX:11500,centerY:1000};
events.emit('postupdate',1600);
assert.ok(old.every(k=>!keys.has(k)),'pan evicts previous GPU textures');
const late=requests.at(-1);
events.emit('shutdown');
late.deliver();
assert.equal(keys.size,0,'shutdown releases even the fallback and deck');
assert.equal(visible.length,0);
assert.equal(events.listenerCount('postupdate'),0);
delete globalThis.Image;
assert.match(read('scenes/RaceScene.js'),/this\._compactJinamarOnlineArt\)\)queueJinamarScenery/);
assert.match(read('scenes/RaceScene.js'),/if \(!imageNativeVisual && this\._compactJinamarOnlineArt\) \{[\s\S]+this\.bgOff=null/);
assert.match(read('scenes/RaceDuelStandaloneScene.js'),/mountJinamarScenery\(this,jinamarSceneryPlan,\{iosOnline:this\._compactJinamarOnlineArt\}\)/);
console.log('PASS iOS online restores painted detail within its texture and decode budgets, preserving the no-world-mask fallback.');
