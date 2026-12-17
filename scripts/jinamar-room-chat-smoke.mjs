import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';
import {friendlyCourse,friendlyCourseFromRoom,FRIENDLY_COURSES,DEFAULT_FRIENDLY_CIRCUIT,friendlyGridCanStart,friendlyGridSeat} from '../src/game/online/friendlyRoomCourse.js';
import {ROOM_CHAT_DELAY,ROOM_CHAT_EVENT,JinamarRoomChat} from '../src/game/online/jinamarRoomChat.js';
import {liveV2Grid} from '../src/game/online/craftraceLiveV2Roster.js';
import {takeJinamarInvite,jinamarInviteUrl,jinamarWhatsAppInvite,rememberJinamarInvite} from '../src/game/online/jinamarRoomInvite.js';
if(!globalThis.crypto)globalThis.crypto=webcrypto;
const canonical='https://almaprintes.github.io/TopdownCraftrace/dev/#sala=ABC2345';
assert.equal(jinamarInviteUrl('abc2345'),canonical);
assert.equal(jinamarInviteUrl('<script>'),null);
assert.equal(new URL(jinamarWhatsAppInvite('ABC2345','¡Corre conmigo!')).searchParams.get('text'),'¡Corre conmigo! '+canonical);
const memory=new Map(),storage={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)};
let newAddress;
assert.equal(takeJinamarInvite({location:{href:canonical},history:{replaceState:(s,t,url)=>newAddress=url.href},storage}),'ABC2345');
assert.equal(newAddress,'https://almaprintes.github.io/TopdownCraftrace/dev/');
rememberJinamarInvite('ABC2345',{storage,now:1});
assert.equal(takeJinamarInvite({location:{href:newAddress},storage,now:10}),'ABC2345');
assert.equal(takeJinamarInvite({location:{href:newAddress},storage,now:10}),null);
rememberJinamarInvite('ABC2345',{storage,now:1});
assert.equal(takeJinamarInvite({location:{href:newAddress},storage,now:1800002}),null);

const sample=friendlyCourse('karting-tenerife',5,'reverse');
assert.equal(sample.trackId,'karting-tenerife');
assert.equal(friendlyCourse('karting-tenerife',5,'forward').trackId,'karting-tenerife-horario');
assert.equal(friendlyCourse('karting-americas',3,'reverse').trackId,'karting-americas-inverso');
assert.equal(friendlyCourse('speed-ring',3,'reverse'),null);
assert.equal(friendlyCourse('jinamar-historico-v1',3,'forward'),null);
assert.equal(friendlyCourse('arbitrary-track',3,'forward'),null);
for(const track of FRIENDLY_COURSES)assert.ok(friendlyCourse(track,1,'forward'));
const room={id:'d56a7880-20a0-4795-9168-e1fc135a8bef',track_id:sample.trackId,
 laps:sample.laps,direction:sample.direction,car_id:'helix_spark',capacity:2,fill_ai:false,physics_version:2};
assert.deepEqual(friendlyCourseFromRoom(room),sample);
assert.equal(friendlyCourseFromRoom({...room,physics_version:1}),null);
assert.equal(friendlyCourseFromRoom({...room,fill_ai:true}),null);
assert.equal(friendlyCourseFromRoom({...room,car_id:'another-car'}),null);
assert.equal(DEFAULT_FRIENDLY_CIRCUIT.capacity,4);
assert.equal(DEFAULT_FRIENDLY_CIRCUIT.fillWithAi,false);
const members=Array.from({length:4},(_,seat)=>({
 player_id:'d56a7880-20a0-4795-9168-e1fc135a8b0'+seat,seat,ready:true,online:true
}));
const four={...room,capacity:4,state:'waiting',host_id:members[0].player_id,ai_difficulty:2};
for(const fill_ai of [false,true])for(const people of [1,2,3,4]){
 const current={...four,fill_ai,members:members.slice(0,people)};
 const grid=liveV2Grid(current);
 assert.equal(grid.aiCount,fill_ai?4-people:0);
 assert.equal(friendlyGridCanStart(current,grid),people>=2);
 const set={...current,members:current.members.map((m,i)=>({...m,ready:i!==people-1}))};
 assert.equal(friendlyGridCanStart(set,liveV2Grid(set)),false);
 const locked_roster=current.members.map(m=>({...m,kind:'human'}));
 if(fill_ai)for(let seat=people;seat<4;seat++)locked_roster.push({kind:'ai',seat});
 const started={...current,state:'countdown',locked_roster};
 assert.equal(friendlyGridSeat(started,members[0].player_id)?.seat??null,people>=2?0:null);
}
const inbox=[],proposals=[],notices=[],packets=[];
let handler,status,removed=0,now=0;
const channel={on(type,filter,fn){assert.equal(type,'broadcast');assert.equal(filter.event,ROOM_CHAT_EVENT);handler=fn;},
 subscribe(fn){status=fn;},async send(packet){packets.push(packet);return 'ok';}};
const client={channel(topic,opts){assert.equal(topic,'craftrace-live4:room');assert.deepEqual(opts,{config:{private:true,broadcast:{self:false,ack:true}}});return channel;},async removeChannel(c){assert.equal(c,channel);removed++;}};
const chat=new JinamarRoomChat({roomId:'room',token:'auth',now:()=>now,onStatus:(...args)=>notices.push(args),
 onMessage:text=>inbox.push(text),onProposal:cfg=>proposals.push(cfg),makeClient:async token=>{assert.equal(token,'auth');return client;}});
await chat.connect();
assert.equal(await chat.send('Hola'),'offline');
status('SUBSCRIBED');
assert.equal(await chat.send('  Hola  '),'ok');
assert.equal(packets[0].payload.message,'Hola');
assert.equal(packets[0].event,ROOM_CHAT_EVENT);
assert.deepEqual(Object.keys(packets[0].payload).sort(),['id','message']);
assert.equal(await chat.send('No flood'),'wait');
assert.equal(await chat.send('a'.repeat(161)),'invalid');
now+=ROOM_CHAT_DELAY;
assert.equal(await chat.send('Vamos'),'ok');
handler({payload:packets[0].payload});
now+=600;
handler({payload:packets[0].payload});
handler({payload:{id:crypto.randomUUID(),message:'a'.repeat(161)}});
handler({payload:{id:crypto.randomUUID(),message:'<b>Texto literal</b>'}});
assert.deepEqual(inbox,['Hola','<b>Texto literal</b>']);
now+=ROOM_CHAT_DELAY;
assert.equal(await chat.propose(sample),'ok');
handler({payload:packets.at(-1).payload});
assert.deepEqual(proposals,[sample]);
handler({payload:{id:crypto.randomUUID(),proposal:{track:'unknown',laps:5,direction:'forward'}}});
assert.deepEqual(proposals,[sample]);
status('TIMED_OUT');
assert.equal(await chat.send('No conexión'),'offline');
status('SUBSCRIBED');
chat.close();chat.close();handler({payload:{id:crypto.randomUUID(),message:'Cerrada'}});
assert.equal(removed,1);
assert.deepEqual(inbox,['Hola','<b>Texto literal</b>']);
assert.deepEqual(notices.map(([v])=>v),[true,false,true]);

const lobby=readFileSync(new URL('../src/game/ui/jinamarOnlineLobby.js',import.meta.url),'utf8');
assert.doesNotMatch(lobby,/innerHTML|localStorage|craftraceLiveV2PositionLink/);
assert.match(lobby,/root\.remove\(\);document\.removeEventListener[\s\S]+monitor\?\.stop\(\);closeChat\(\)/);
assert.match(lobby,/document\.body\.append\(root\)[\s\S]+catch\(error\)\{dispose\(\);throw error;\}/);
assert.match(lobby,/startFriendlyLiveV2Grid\(room\.id,cfg,fill\)/);
const allMessages=[],allProposals=[];
const group=new JinamarRoomChat({roomId:'room',token:'auth',sender:'host',
 resolveSender:value=>['guest1','guest2','guest3'].includes(value)?value:null,
 now:()=>now,onStatus:()=>{},onMessage:(value,from)=>allMessages.push([value,from]),
 onProposal:(value,from)=>allProposals.push([value,from]),makeClient:async()=>client});
await group.connect();status('SUBSCRIBED');
handler({payload:{id:crypto.randomUUID(),from:'guest1',message:'Primero'}});
handler({payload:{id:crypto.randomUUID(),from:'guest2',message:'Segundo'}});
handler({payload:{id:crypto.randomUUID(),from:'other',message:'Fuera'}});
handler({payload:{id:crypto.randomUUID(),from:'guest3',proposal:sample}});
assert.deepEqual(allMessages,[['Primero','guest1'],['Segundo','guest2']]);
assert.deepEqual(allProposals,[[sample,'guest3']]);
assert.equal(await group.send('Listo'),'ok');
assert.equal(packets.at(-1).payload.from,'host');
group.close();
console.log('PASS friendly 2–4 human grids, optional AI, group chat, proposals, invite and Jinámar isolation');

