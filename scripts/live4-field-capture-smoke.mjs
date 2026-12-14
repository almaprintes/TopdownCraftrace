import assert from 'node:assert/strict';
import {FIELD_TRACK,fieldMode,fieldRoom,createFieldTrace} from '../src/game/online/live4FieldCapture.mjs';
import {CrafRaceLive4PositionLink} from '../src/game/online/craftraceLiveV2PositionLink.js';
const loc=new URL('https://almaprintes.github.io/TopdownCraftrace/dev/?field001=cuts');
assert.equal(fieldMode(loc,false),'cuts');
assert.equal(fieldMode(loc,true),null);
assert.equal(fieldMode(new URL('https://almaprintes.github.io/TopdownCraftrace/?field001=cuts')),null);
assert.equal(fieldMode(new URL('https://almaprintes.github.io/TopdownCraftrace/dev/')),null);
assert(fieldRoom({track_id:FIELD_TRACK,laps:5,capacity:2,fill_ai:false,direction:'forward'}));
assert(!fieldRoom({track_id:FIELD_TRACK,laps:3,capacity:2,fill_ai:false}));
const id=n=>'019a0000-1234-4300-9000-'+String(n).padStart(12,'0');
const roster=[{seat:0,kind:'human',player_id:id(1)},{seat:1,kind:'human',player_id:id(2)}];
let t=100;
const trace=createFieldTrace({raceKey:'abc',mode:'cuts',seat:0,track:FIELD_TRACK},()=>t);
const transport=new CrafRaceLive4PositionLink({roomId:id(0),hostId:id(1),localId:id(1),roster,
 observeSend:(packet)=>trace.sent(packet,t)});
transport.ready=true;
let delivered=[];
transport.channel={send:async packet=>{delivered.push(packet.payload);return 'ok';}};
for(let lap=0;lap<5;lap++){
 for(let i=0;i<120;i++){
  const p={x:i,y:20,angle:0,speed:30,tick:lap*120+i,lap};
  trace.truth(t,p.tick,lap,p);
  trace.frame(t,100,lap,true,p,[i,20,0],150,true);
  if(i%2===0)await transport.send(0,p);
  t+=100;
 }
}
const data=trace.export();
assert.equal(delivered.length,300);
assert.equal(transport.sent,300);
assert.equal(data.sender.length,300);
assert.deepEqual(data.cuts.map(r=>r[2]),[300,600,1200]);
assert.deepEqual(data.cuts.map(r=>r[3]),[2,3,4]);
assert.equal(data.frames[0][1],-280);
assert(!JSON.stringify(data).includes(id(1)));
assert(!JSON.stringify(data).includes(id(0)));
assert.equal(data.truth.length,600);
trace.clear();
assert.equal(trace.export(),null);
console.log('PASS Field 001: opt-in and 2P gate, shadow schedule, original wire delivery, private export, cleanup.');
