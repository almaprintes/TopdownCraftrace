import {playerBackendConfig} from './backendConfig.js';

export const PIT_RADIO_EVENT='craftrace_pit_radio_v1';

// Reuse member-only LIVE4 authorization. Audio never passes through this
// channel: only two addressed peers exchange WebRTC negotiation and TX state.
export function makePitRadioSignal({roomId,token,onStatus,onPacket}){
 let channel=null,client=null,closed=false,ready=false;
 return {
  async connect(){
   try{
    const {createClient}=await import('@supabase/supabase-js');
    if(closed)return;
    const {url,key}=playerBackendConfig();
    client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
    await client.realtime.setAuth(token);
    if(closed)return;
    channel=client.channel('craftrace-live4:'+roomId,{config:{private:true,broadcast:{self:false,ack:true}}});
    channel.on('broadcast',{event:PIT_RADIO_EVENT},message=>{if(ready&&!closed)onPacket(message.payload);});
    channel.subscribe(status=>{
     if(closed)return;
     ready=status==='SUBSCRIBED';onStatus(ready);
    });
   }catch{if(!closed)onStatus(false);}
  },
  async send(payload){
   if(!ready||closed||!channel)return false;
   try{return await channel.send({type:'broadcast',event:PIT_RADIO_EVENT,payload})==='ok';}
   catch{return false;}
  },
  close(){
   if(closed)return;
   closed=true;ready=false;
   if(channel&&client)void client.removeChannel(channel).catch(()=>{});
   channel=null;client=null;
  }
 };
}
