import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PitRadio} from '../src/game/online/pitRadio.mjs';
const delay=async(n=8)=>{for(let i=0;i<n;i++)await new Promise(r=>setImmediate(r));};
let nonce=0,clock=0,pcCount=0,captures=0;
const uuid=()=>`8ad7d910-cc64-4ba7-bdac-${String(++nonce).padStart(12,'0')}`;
const timers=new Map();
const timersEnv={setTimeout(fn,ms){timers.set(++clock,{fn,ms});return clock;},clearTimeout(i){timers.delete(i);}};
const links=new Map(),packets=[],pcs=[];
function makeSignal({roomId,self,token,onStatus,onPacket}){
 assert.equal(token,'auth');
 const link={
  onPacket,connect(){links.set(roomId+self,link);queueMicrotask(()=>onStatus(true));},
  async send(p){packets.push(p);queueMicrotask(()=>links.get(roomId+p.to)?.onPacket(p));return true;},
  close(){if(links.get(roomId+self)===link)links.delete(roomId+self);}
 };
 return link;
}
const ends=[];
const voices=[];
const makeMic=()=>{
 const track={kind:'audio',enabled:true,stopped:false,stop(){assert.ok(!this.enabled);this.stopped=true;ends.push(this);}};
 return {getTracks:()=>[track],getAudioTracks:()=>[track],track};
};
class FakePC{
 constructor(config){
  assert.ok(config.iceServers.every(server=>String(server.urls).startsWith('stun:')));
  this.id=++pcCount;this.signalingState='stable';this.connectionState='new';this.sender={track:null,async replaceTrack(t){this.track=t;}};pcs.push(this);
  this.transceiver={receiver:{track:{kind:'audio'}},sender:this.sender,direction:'recvonly',currentDirection:null};
 }
 addTransceiver(kind,{direction}){assert.equal(kind,'audio');this.transceiver.direction=direction;return this.transceiver;}
 getTransceivers(){return [this.transceiver];}
 async createOffer(){return {type:'offer',sdp:'v=0 offer'+this.id};}
 async createAnswer(){return {type:'answer',sdp:'v=0\r\na='+this.transceiver.direction+'\r\n'};}
 async setLocalDescription(d){
  this.localDescription=d;
  if(d.type==='offer')this.signalingState='have-local-offer';
  else this.transceiver.currentDirection=this.transceiver.direction;
  this.onicecandidate?.({candidate:{candidate:'candidate:'+this.id,sdpMid:'0',sdpMLineIndex:0}});
 }
 async setRemoteDescription(d){
  this.remoteDescription=d;
  this.signalingState='stable';
  if(d.type==='answer'){
   this.transceiver.currentDirection=d.sdp.includes('a=sendrecv')?'sendrecv':'sendonly';
   for(const p of pcs.filter(p=>p.connectionState==='new')){
    p.connectionState='connected';
    p.ontrack?.({track:{kind:'audio'},streams:[{tag:'remote'}]});
    p.onconnectionstatechange?.();
   }
  }
 }
 async addIceCandidate(c){assert.ok(c.candidate.startsWith('candidate:'));}
 close(){this.connectionState='closed';}
}
const config=(self,peer,roomId='room')=>({roomId,self,peer,host:'host',token:'auth'});
function pilot(config){
 let pending=null;
 const log={remote:null,open:0,rx:false,blocked:false,closed:false};
 const output={unlock(){log.open++;},setStream(s){log.remote=s;},setReceiving(v){log.rx=v;},setBlocked(v){log.blocked=v;},close(){log.closed=true;}};
 const env={...timersEnv,isSecureContext:true,RTCPeerConnection:FakePC,crypto:{randomUUID:uuid},navigator:{mediaDevices:{
  getUserMedia(constraints){
   assert.equal(constraints.video,false);captures++;
   assert.equal(pending,null);
   return new Promise(r=>{pending=r;});
  }
 }}};
 const radio=new PitRadio({makeSignal,output,env});
 radio.bind(config);
 return {radio,log,allow(){
  assert.ok(pending,'mic requested only after hold');
  const mic=makeMic();voices.push(mic);pending(mic);pending=null;return mic;
 }};
}
const host=pilot(config('host','guest')),guest=pilot(config('guest','host'));
host.radio.enable();await delay();
assert.equal(host.radio.ready,false);assert.equal(captures,0);
guest.radio.enable();await delay(12);
assert.ok(host.radio.ready&&guest.radio.ready);
assert.equal(host.log.remote.tag,'remote');assert.equal(guest.log.remote.tag,'remote');
assert.deepEqual([host,guest].map(p=>p.radio.pc.transceiver.currentDirection),['sendrecv','sendrecv'],'negotiate a return audio path before the guest opens their microphone');
assert.equal(captures,0,'enabling/listening never requests the mic');
assert.ok(packets.every(p=>!JSON.stringify(p).includes('auth')));
await host.radio.hold({allowPermissionPrompt:false});
assert.equal(captures,0,'no first microphone prompt while on track');
const locked=host.radio.hold();
assert.equal(captures,1);
host.radio.release();
const late=host.allow();await locked;
assert.ok(late.track.stopped,'release before iOS resolves permission stops returned tracks');
assert.equal(host.radio.tx,false);
const p1=host.radio.hold({allowPermissionPrompt:false}),live=host.allow();await p1;await delay();
assert.ok(host.radio.tx&&live.track.enabled&&guest.radio.rx&&guest.log.rx);
assert.ok(host.log.blocked,'remote audio is muted while transmitting');
await guest.radio.hold();assert.equal(captures,2,'receive and transmit are mutually exclusive');
host.radio.release();await delay();
assert.ok(live.track.stopped);assert.equal(guest.radio.rx,false);
const p2=guest.radio.hold(),g=guest.allow();await p2;await delay();
assert.ok(guest.radio.tx&&host.radio.rx);
const last=packets.findLast(p=>p.kind==='talk'&&p.from==='guest');
links.get('roomhost').onPacket({...last,data:false,from:'intruder'});
await delay();assert.equal(host.radio.rx,true,'only the authorized two pilots can switch RX');
guest.radio.setVisible(false);await delay();assert.ok(g.track.stopped);assert.equal(host.radio.rx,false);
guest.radio.setVisible(true);
const p3=guest.radio.hold(),timed=guest.allow();await p3;await delay();
const timeLimit=[...timers.values()].find(x=>x.ms===18000);assert.ok(timeLimit);timeLimit.fn();await delay();
assert.equal(timed.track.stopped,true,'safety timeout releases the transmitter');
host.radio.disable();await delay();
assert.equal(guest.radio.ready,false);
host.radio.bind(config('host','guest','next'));guest.radio.bind(config('guest','host','next'));
host.radio.enable();await delay(12);assert.ok(host.radio.ready&&guest.radio.ready,'same two pilots can reuse radio on a new race ID');
const p4=guest.radio.hold(),closing=guest.allow();await p4;
guest.radio.close();host.radio.close();await delay();
assert.ok(closing.track.stopped&&host.log.closed&&guest.log.closed);
assert.ok(voices.every(v=>v.track.stopped));assert.equal(links.size,0);

const lobby=readFileSync('src/game/ui/jinamarOnlineLobby.js','utf8');
const race=readFileSync('src/game/online/craftraceLiveV2RaceBridge.js','utf8');
const ui=readFileSync('src/game/ui/pitRadioUi.js','utf8');
assert.match(lobby,/mountPitRadio\(title/);
assert.match(race,/if\(friendlyRoom\)\{\s*const cfg=pitRadioConfig\(room,identity,\{locked:true\}\);/);
assert.match(ui,/talk\.onpointerup=talk\.onpointercancel=talk\.onlostpointercapture=endPointer/);
assert.match(ui,/doc\.addEventListener\('visibilitychange'/);
assert.match(ui,/env\.addEventListener\('pagehide'/);
assert.doesNotMatch(readFileSync('src/game/online/pitRadio.mjs','utf8'),/MediaRecorder|localStorage|indexedDB/);
console.log('PASS push-to-talk: two peers, no listener mic, release before permission, half duplex, privacy/cancellation, capped hold and race-room handoff');
