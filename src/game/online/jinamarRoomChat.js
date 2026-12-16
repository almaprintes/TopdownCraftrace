import {normalizeCourseProposal} from './friendlyRoomCourse.js';
import {playerBackendConfig} from './backendConfig.js';

export const ROOM_CHAT_EVENT='jinamar_lobby_chat_v1';
export const ROOM_CHAT_MAX=160;
export const ROOM_CHAT_DELAY=1800;
const MESSAGE_ID=/^[0-9a-f-]{36}$/i;
export const roomChatText=value=>typeof value==='string'?value.trim().replace(/[\r\n\t]+/g,' '):'';

async function realtimeClient(token){
 const {url,key}=playerBackendConfig();
 const {createClient}=await import('@supabase/supabase-js');
 const client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 await client.realtime.setAuth(token);
 return client;
}

// Only the established private LIVE4 room topic is used; its existing RLS checks
// authenticated membership. The lobby never publishes or receives race state here.
export class JinamarRoomChat{
 constructor({roomId,token,sender=null,resolveSender=()=>null,onMessage,onProposal=()=>{},onStatus,makeClient=realtimeClient,now=()=>performance.now()}){
  this.roomId=roomId;this.token=token;this.onMessage=onMessage;this.onProposal=onProposal;this.onStatus=onStatus;
  this.makeClient=makeClient;this.now=now;this.sender=sender;this.resolveSender=resolveSender;
  this.client=null;this.channel=null;this.connected=false;this.closed=false;this.busy=false;
  this.lastSent=-Infinity;this.lastReceived=new Map();this.seen=new Set();
 }
 async connect(){
  if(this.closed||this.channel)return;
  try{
   const client=await this.makeClient(this.token);
   if(this.closed)return;
   this.client=client;
   const channel=client.channel('craftrace-live4:'+this.roomId,{config:{private:true,broadcast:{self:false,ack:true}}});
   this.channel=channel;
   channel.on('broadcast',{event:ROOM_CHAT_EVENT},({payload}={})=>{
    if(this.closed||!payload||!MESSAGE_ID.test(payload.id??'')||this.seen.has(payload.id))return;
    const from=this.resolveSender(payload.from);
    if(this.sender&&!from)return;
    const message=roomChatText(payload.message),proposal=normalizeCourseProposal(payload.proposal),now=this.now();
    if((!proposal&&(!message||message.length>ROOM_CHAT_MAX))||now-(this.lastReceived.get(from)??-Infinity)<500)return;
    this.lastReceived.set(from,now);this.seen.add(payload.id);
    if(this.seen.size>80)this.seen.delete(this.seen.values().next().value);
    if(proposal)this.onProposal(proposal,from);else this.onMessage(message,from);
   });
   channel.subscribe(status=>{
    if(this.closed)return;
    this.connected=status==='SUBSCRIBED';this.onStatus(this.connected,status);
   });
  }catch{if(!this.closed)this.onStatus(false,'CHANNEL_ERROR');}
 }
 async send(value){
  const message=roomChatText(value);
  return message&&message.length<=ROOM_CHAT_MAX?this.sendPayload({message}):'invalid';
 }
 async propose(value){
  const proposal=normalizeCourseProposal(value);
  return proposal?this.sendPayload({proposal}):'invalid';
 }
 async sendPayload(body){
  const now=this.now();
  if(!this.connected||this.closed)return 'offline';
  if(this.busy||now-this.lastSent<ROOM_CHAT_DELAY)return 'wait';
  this.busy=true;
  this.lastSent=now;
  try{
   const result=await this.channel.send({type:'broadcast',event:ROOM_CHAT_EVENT,payload:{id:crypto.randomUUID(),...(this.sender?{from:this.sender}:{}),...body}});
   return result==='ok'&&!this.closed?'ok':'offline';
  }catch{return 'offline';}
  finally{this.busy=false;}
 }
 close(){
  if(this.closed)return;
  this.closed=true;this.connected=false;
  if(this.channel&&this.client)void this.client.removeChannel(this.channel).catch(()=>{});
  this.channel=null;this.client=null;this.seen.clear();this.lastReceived.clear();this.token=null;
 }
}
