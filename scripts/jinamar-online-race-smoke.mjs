import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createJinamarVenue} from '../src/game/jinamar/nativeVenue.mjs';
import {JINAMAR_ONLINE_FORMAT,isJinamarOnlineRoom,makeJinamarOnlineHandoff,makeJinamarOnlineLocalClock} from '../src/game/online/jinamarOnlineRace.mjs';

const venue=createJinamarVenue(JSON.parse(readFileSync(new URL('../src/game/jinamar/roc-jinamar-guide.json',import.meta.url))));
const [host,guest,outsider]=[1,2,3].map(n=>'10000000-1000-4000-8000-00000000000'+n);
const members=[host,guest].map((player_id,seat)=>({player_id,seat,ready:true,online:true}));
const room={id:'20000000-2000-4000-8000-000000000001',host_id:host,track_id:JINAMAR_ONLINE_FORMAT.trackId,
  laps:1,physics_version:1,direction:'forward',capacity:2,fill_ai:false,state:'countdown',members,
  locked_roster:members.map(({player_id,seat})=>({player_id,seat,kind:'human'}))};
assert.equal(isJinamarOnlineRoom(room),true);
assert.throws(()=>makeJinamarOnlineHandoff(venue,room,outsider));
for(const [field,value] of Object.entries({track_id:'circuito-atlantico',capacity:4,fill_ai:true,laps:2,direction:'reverse',physics_version:2,state:'waiting'})){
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
