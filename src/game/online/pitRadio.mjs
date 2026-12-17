// No game state, audio storage or database writes. One trusted room peer.
const NONCE=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const MAX_TALK=18000,WAIT_DIRECT=14000;
const AVAIL=new Set(['hello','hello-ack','offer','answer','ice','talk','bye']);
const rtcConnected=pc=>pc.connectionState==='connected'||
 (!pc.connectionState&&['connected','completed'].includes(pc.iceConnectionState));
function parsedPacket(p){
 if(!p||p.v!==1||!AVAIL.has(p.kind)||!NONCE.test(p.session||''))return null;
 if(p.kind==='offer'||p.kind==='answer'){
  if(typeof p.data!=='string'||p.data.length>16000||!p.data.startsWith('v=0'))return null;
 }
 if(p.kind==='ice'){
  const c=p.data;
  if(!c||typeof c.candidate!=='string'||c.candidate.length>2000||(c.sdpMid!==null&&(typeof c.sdpMid!=='string'||c.sdpMid.length>12))||!Number.isInteger(c.sdpMLineIndex)||c.sdpMLineIndex!==0)return null;
 }
 if(p.kind==='talk'&&typeof p.data!=='boolean')return null;
 return p;
}
const stopStream=s=>{for(const t of s?.getTracks?.()??[]){t.enabled=false;t.stop();}};
export class PitRadio{
 constructor({makeSignal,output,env=globalThis,iceServers=[{urls:'stun:stun.l.google.com:19302'}]}){
  this.makeSignal=makeSignal;this.output=output;this.env=env;this.iceServers=iceServers;
  this.listeners=new Set();this.enabled=false;this.visible=true;this.holding=false;this.tx=false;this.rx=false;
  this.ready=false;this.signalReady=false;this.retired=new Set();
  this.state='off';this.gesture=0;this.closed=false;this.micPrimed=false;
 }
 subscribe(listener){this.listeners.add(listener);listener(this.view());return()=>this.listeners.delete(listener);}
 view(){return {on:this.enabled,ready:this.ready,tx:this.tx,rx:this.rx,holding:this.holding,state:this.state};}
 emit(state=this.state){this.state=state;for(const listener of this.listeners)listener(this.view());}
 bind(room){
  if(this.room?.roomId===room?.roomId&&this.room?.peer===room?.peer&&this.room?.self===room?.self)return;
  this.disconnect();
  this.room=room;
  if(this.enabled&&room)this.openSignal();
  else if(this.enabled)this.emit('waiting');
 }
 enable(){
  if(this.closed||!this.room||this.enabled)return;
  if(!this.env.isSecureContext||!this.env.RTCPeerConnection||!this.env.navigator?.mediaDevices?.getUserMedia){
   this.emit('unsupported');return;
  }
  this.enabled=true;this.output.unlock();this.openSignal();
 }
 openSignal(){
  if(!this.room)return;
  const room=this.room;
  let pending=0,queue=Promise.resolve();
  this.localNonce=this.env.crypto.randomUUID();this.retired.clear();this.emit('waiting');
  const signal=this.makeSignal({...room,onStatus:ok=>{
   if(signal!==this.signal||!this.enabled)return;
   if(!ok){
    this.dropPeer();this.remoteNonce=null;this.localNonce=this.env.crypto.randomUUID();this.signalReady=false;
    this.emit('reconnecting');return;
   }
   this.signalReady=true;this.emit('waiting');
   void this.send('hello');
  },onPacket:p=>{
   if(signal!==this.signal||!this.enabled||pending>=40||p?.from!==room.peer||p?.to!==room.self||!parsedPacket(p))return;
   // Bound duplicate traffic and serialize ICE/description delivery.
   pending++;
   queue=queue.then(()=>signal===this.signal?this.receive(p):null).catch(()=>{
    if(signal===this.signal&&!this.ready)this.emit('no-link');
   }).finally(()=>{pending--;});
  }});
  this.signal=signal;void signal.connect();
 }
 send(kind,data=null,signal=this.signal){
  if(!this.signalReady||!signal||!this.room)return Promise.resolve(false);
  return Promise.resolve(signal.send({v:1,kind,data,from:this.room.self,to:this.room.peer,session:this.localNonce,target:this.remoteNonce??null})).catch(()=>false);
 }
 async receive(raw){
  const p=parsedPacket(raw);
  if(!p||!this.room||p.from!==this.room.peer||p.to!==this.room.self||this.retired.has(p.session))return;
  if(p.kind==='hello'||p.kind==='hello-ack'){
   if(p.kind==='hello-ack'&&p.target!==this.localNonce)return;
   if(this.remoteNonce!==p.session){
    if(this.remoteNonce){this.retired.add(this.remoteNonce);if(this.retired.size>12)this.retired.delete(this.retired.values().next().value);}
    this.dropPeer();this.remoteNonce=p.session;
   }
   if(p.kind==='hello'){const generation=this.localNonce;await this.send('hello-ack');if(generation!==this.localNonce)return;}
   if(this.room?.host===this.room?.self&&!this.pc)await this.offer();
   return;
  }
  if(p.session!==this.remoteNonce||p.target!==this.localNonce)return;
  if(p.kind==='bye'){this.dropPeer();this.retired.add(p.session);this.remoteNonce=null;this.emit('waiting');return;}
  if(p.kind==='talk'){
   if(!this.ready)return;
   if(this.holding&&p.data&&this.room.self===this.room.host)return;
   if(this.holding&&p.data)this.release();
   this.rx=p.data;this.output.setReceiving(this.rx);
   this.env.clearTimeout(this.rxTimer);
   if(this.rx)this.rxTimer=this.env.setTimeout(()=>{this.rx=false;this.output.setReceiving(false);this.emit();},MAX_TALK+1500);
   this.emit();return;
  }
  if(p.kind==='offer'){
   if(this.room.self===this.room.host||this.pc)return;
   const pc=this.makePeer();
   await pc.setRemoteDescription({type:'offer',sdp:p.data});if(this.pc!==pc)return;
   const audio=pc.getTransceivers().find(t=>t.receiver?.track?.kind==='audio');
   if(!audio?.sender){this.dropPeer();this.emit('no-link');return;}
   // A remotely created transceiver defaults to recvonly. Negotiate the
   // return audio path now, without opening the guest's mic until they hold.
   audio.direction='sendrecv';
   this.sender=audio.sender;
   await this.flushIce(pc);
   const answer=await pc.createAnswer();if(this.pc!==pc)return;
   await pc.setLocalDescription(answer);if(this.pc===pc)void this.send('answer',pc.localDescription.sdp);
  }else if(p.kind==='answer'){
   const pc=this.pc;
   if(this.room.self!==this.room.host||!pc||pc.signalingState!=='have-local-offer')return;
   await pc.setRemoteDescription({type:'answer',sdp:p.data});if(this.pc===pc)await this.flushIce(pc);
  }else if(p.kind==='ice'){
   if(this.pc?.remoteDescription)await this.pc.addIceCandidate(p.data).catch(()=>{});
   else if((this.iceQueue??=[]).length<32)this.iceQueue.push(p.data);
  }
 }
 async flushIce(pc){
  for(const candidate of this.iceQueue??[])if(pc===this.pc)await pc.addIceCandidate(candidate).catch(()=>{});
  if(pc===this.pc)this.iceQueue=[];
 }
 makePeer(){
  const pc=new this.env.RTCPeerConnection({iceServers:this.iceServers,iceCandidatePoolSize:0});
  this.pc=pc;this.emit('connecting');
  pc.onicecandidate=({candidate:c})=>{
   if(this.pc===pc&&c?.candidate)void this.send('ice',{candidate:c.candidate,sdpMid:c.sdpMid,sdpMLineIndex:c.sdpMLineIndex});
  };
  pc.ontrack=({track,streams})=>{
   if(this.pc!==pc||track.kind!=='audio')return;
   this.output.setStream(streams?.[0]??new this.env.MediaStream([track]));
  };
  const changed=()=>{
   if(this.pc!==pc)return;
   this.ready=rtcConnected(pc);
   if(this.ready){this.env.clearTimeout(this.linkTimer);this.emit('ready');}
   else if(['failed','closed','disconnected'].includes(pc.connectionState)||['failed','disconnected'].includes(pc.iceConnectionState)){
    this.release();this.rx=false;this.output.setReceiving(false);this.emit('no-link');
   }
  };
  pc.onconnectionstatechange=pc.oniceconnectionstatechange=changed;
  this.linkTimer=this.env.setTimeout(()=>{if(this.pc===pc&&!this.ready)this.emit('no-link');},WAIT_DIRECT);
  return pc;
 }
 async offer(){
  const pc=this.makePeer();
  this.sender=pc.addTransceiver('audio',{direction:'sendrecv'}).sender;
  const offer=await pc.createOffer();if(this.pc!==pc)return;
  await pc.setLocalDescription(offer);if(this.pc===pc)void this.send('offer',pc.localDescription.sdp);
 }
 async hold({allowPermissionPrompt=true}={}){
  if(!allowPermissionPrompt&&!this.micPrimed)return;
  if(!this.enabled||!this.visible||!this.ready||this.rx||this.holding||!this.sender)return;
  const current=++this.gesture,sender=this.sender;
  this.holding=true;this.emit('requesting');
  this.holdTimer=this.env.setTimeout(()=>this.release(),MAX_TALK);
  this.output.setBlocked(true);
  try{
   const stream=await this.env.navigator.mediaDevices.getUserMedia({video:false,audio:{
    echoCancellation:true,noiseSuppression:true,autoGainControl:true,channelCount:1
   }});
   this.micPrimed=stream.getAudioTracks().some(track=>track.readyState!=='ended');
   if(current!==this.gesture||!this.sender||!this.ready||!this.visible){stopStream(stream);return;}
   this.stream=stream;
   const track=stream.getAudioTracks()[0];if(!track)throw Error('Missing audio track');
   track.enabled=false;
   track.addEventListener?.('ended',()=>{if(current===this.gesture)this.release();},{once:true});
   await sender.replaceTrack(track);
   if(current!==this.gesture||!this.ready)return;
   // Advertise first; don't emit mic audio to an unresponsive peer.
   this.toldPeer=true;
   const acknowledged=await this.send('talk',true);
   if(current!==this.gesture||!this.ready||!this.visible)return;
   if(!acknowledged){this.release();this.emit('no-link');return;}
   track.enabled=true;this.tx=true;this.emit('ready');
  }catch(e){
   if(current!==this.gesture)return;
   if(e?.name==='NotAllowedError')this.micPrimed=false;
   this.release();this.emit(e?.name==='NotAllowedError'?'mic-denied':'mic-unavailable');
  }
 }
 release(){
  if(!this.holding&&!this.tx&&!this.stream)return;
  ++this.gesture;this.holding=false;this.tx=false;
  this.env.clearTimeout(this.holdTimer);
  const stream=this.stream;this.stream=null;stopStream(stream);
  if(this.sender)void this.sender.replaceTrack(null).catch(()=>{});
  if(this.toldPeer){this.toldPeer=false;void this.send('talk',false);}
  this.output.setBlocked(!this.visible);this.emit(this.ready?'ready':this.state);
 }
 setVisible(visible){
  this.visible=visible;
  if(!visible)this.release();
  this.output.setBlocked(!visible||this.holding);
 }
 dropPeer(){
  this.release();this.ready=false;this.rx=false;
  this.output.setReceiving(false);this.output.setStream(null);
  this.env.clearTimeout(this.linkTimer);this.env.clearTimeout(this.rxTimer);
  const peer=this.pc;this.pc=null;this.sender=null;this.iceQueue=[];
  peer?.close();
 }
 disconnect(){
  this.release();
  const old=this.signal;
  if(old&&this.signalReady&&this.remoteNonce)void this.send('bye').finally(()=>old.close());
  else old?.close();
  this.signal=null;this.signalReady=false;this.localNonce=null;this.remoteNonce=null;this.dropPeer();
 }
 disable(){
  this.enabled=false;this.disconnect();this.output.idle?.();this.emit('off');
 }
 close(){
  if(this.closed)return;
  this.closed=true;this.disable();this.output.close();this.listeners.clear();
 }
}
