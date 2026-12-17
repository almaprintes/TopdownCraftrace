import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {EventEmitter} from 'node:events';
import {createServer} from 'vite';
import {makeRoomDictation,appendRoomDictation} from '../src/game/online/roomDictation.mjs';
import {makeFriendlyRoomClock,formatFriendlyRoomAge} from '../src/game/online/friendlyRoomClock.mjs';
import {liveV2Grid} from '../src/game/online/craftraceLiveV2Roster.js';
import {stageLive4RaceSession,consumeLive4RaceSession} from '../src/game/online/craftraceLiveV2RaceSession.js';

// Exercise the real lobby button handlers with a tiny DOM and a member-scoped
// in-memory stand-in for the existing RPCs. No sessions on the live backend.
class Node {
 constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.attributes={};this.handlers={};this.value='';this.hidden=false;}
 append(...nodes){for(const node of nodes){node.parent=this;this.children.push(node);}}
 replaceChildren(...nodes){this.children=[];this.append(...nodes);}
 remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);}
 get firstElementChild(){return this.children[0];}
 focus(){}
 blur(){}
 setAttribute(k,v){this.attributes[k]=String(v);}
 getAttribute(k){return this.attributes[k]??null;}
 setRangeText(text,start,end){this.value=this.value.slice(0,start)+text+this.value.slice(end);}
 addEventListener(event,fn){this.handlers[event]=fn;}
 find(predicate){return predicate(this)?this:this.children.map(x=>x.find(predicate)).find(Boolean);}
}
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const lobby=read('src/game/ui/jinamarOnlineLobby.js');
const bridge=read('src/game/online/craftraceLiveV2RaceBridge.js');
const begin=bridge.indexOf("   const back=document.createElement('button')");
const end=bridge.indexOf('   if(field){',begin);
assert.ok(begin>=0&&end>begin);
const resultBack=Function('document','friendlyRoom','roster','currentRoomSnapshot','session','scene','openOnlineProgram','panel',
 'let radioView=null,radioReturn=null;'+bridge.slice(begin,end)+';return back;');
const wait=async()=>{for(let i=0;i<8;i++)await new Promise(r=>setImmediate(r));};
const source=lobby.replace(/^import\s+[^;]+;\s*$/gm,'').replace('export function','function')
 .replace("import('../online/craftraceLiveV2RaceBridge.js')","Promise.resolve({attachCrafRaceLive4Pilot(){}})");
const ids=['f6b87bc4-2cb1-41e6-a506-59d1de96550d','9d997e23-d20b-4b6c-bcf2-6750215055ab','90c9e39c-7f2e-46c5-a0c9-b32246d4cf50'];
const pilots=Object.fromEntries(['host','ana','bob'].map((name,i)=>[name,'7bc85cb2-6605-4e27-b88f-63c35a60460'+i]));
const members=Object.entries(pilots).map(([name,player_id],seat)=>({player_id,seat,online:true,ready:false,nick:name.toUpperCase()}));
const roster=members.map(x=>({kind:'human',seat:x.seat,player_id:x.player_id}));
const previous={id:ids[0],host_id:pilots.host,code:'ABCDEFG',track_id:'speed-ring',car_id:'helix_spark',
 laps:3,direction:'forward',physics_version:2,capacity:4,fill_ai:false,ai_difficulty:2,room_opened_at_ms:1000000,server_now_ms:1040100,state:'racing',
 members,locked_roster:roster,results:roster.map(x=>({seat:x.seat,elapsedMs:90000}))};
const next={...previous,id:ids[1],code:'BCDEFGA',state:'waiting',members:[members[0]],
 locked_roster:[],results:[],server_now_ms:1046100};
let oldRoom={...previous},active={...next},created=0,rejected=0;
const transcript=[{text:'¿Probamos Canarias?',who:'ANA',mine:false}];
const sceneNav=[],chatLinks=new Set(),recognizers=[];
class DictationFixture{
 constructor(){recognizers.push(this);}
 start(){this.onstart?.();}
 stop(){this.onend?.();}
 abort(){}
 speak(text){const row=[{transcript:text}];row.isFinal=true;this.onresult?.({results:[row]});}
}
const doc={createElement:tag=>new Node(tag)};
const press=(document,snapshot,chat=transcript)=>resultBack(document,true,roster,snapshot,{roomChat:chat},{},
 (_,value)=>sceneNav.push(value),new Node('div'));
const early=press(doc,{...previous,results:previous.results.slice(0,2)});
assert.equal(early.disabled,true,'Do not stop the running host or save loop early');
const back=press(doc,previous);
assert.equal(back.textContent,'VOLVER A LA SALA');
back.onclick();
assert.deepEqual(sceneNav[0].localRoomContinuation.chat,transcript);
const vite=await createServer({appType:'custom',server:{middlewareMode:true,ws:false},optimizeDeps:{noDiscovery:true,include:[]}});
try{
 const contract=await vite.ssrLoadModule('/src/game/online/friendlyRoomCourse.js');
 const format=await vite.ssrLoadModule('/src/game/online/jinamarOnlineRace.mjs');
 const preview=await vite.ssrLoadModule('/src/game/ui/friendlyTrackPreview.js');
 const shapes=new Set();
 for(const id of contract.FRIENDLY_COURSES){
  const normal=contract.friendlyCourse(id,1,'forward');
  const normalPreview=preview.friendlyTrackPreview(normal.trackId);
  assert.ok(normalPreview?.paths.length&&normalPreview.markers.length,id);
  shapes.add(normalPreview.paths.join(' '));
  if(!contract.canReverseFriendlyCourse(id))continue;
  const reverse=preview.friendlyTrackPreview(contract.friendlyCourse(id,1,'reverse').trackId);
  assert.ok(reverse?.paths.length&&reverse.markers.length,id);
  const delta=(reverse.markers[0].heading-normalPreview.markers[0].heading+720)%360;
  assert.ok(Math.abs(delta-180)<.01,id+' points the right way');
 }
 assert.equal(shapes.size,contract.FRIENDLY_COURSES.length,'each circuit has a distinct preview');
 assert.equal(preview.friendlyTrackPreview(format.JINAMAR_ONLINE_FORMAT.trackId).markers.length,2);
 
 const open=(pilot,initialRoom)=>{
  const id=pilots[pilot];
  const body=new Node('body');
  const document={body,getElementById:id=>body.find(n=>n.id===id),addEventListener(){},removeEventListener(){}};
  document.createElement=tag=>Object.assign(new Node(tag),{ownerDocument:document});
  document.createElementNS=(_ns,tag)=>document.createElement(tag);
  const scene={events:new EventEmitter(),scene:{start(key,data){launches.push({key,data});scene.events.emit('shutdown');}},sys:{isActive:()=>true}};
  const launches=[],monitors=[];
  const bindings={...contract,...format,...preview,makeFriendlyRoomClock,formatFriendlyRoomAge,makeRoomDictation:(cfg)=>makeRoomDictation({...cfg,Recognition:DictationFixture}),appendRoomDictation,pitRadioConfig:()=>null,mountPitRadio:()=>null,liveV2Grid,stageLive4RaceSession,peekLive4RaceSession(){},discardLive4RaceSession(){},
   document,IS_PROD_BUILD:false,canOpenJinamarOnline:()=>true,getLanguage:()=> 'es',getTrackPublicName:id=>id,parseLiveCode:c=>c,
   jinamarWhatsAppInvite:()=>'',ROOM_CHAT_MAX:160,ROOM_CHAT_DELAY:1,liveIdentity:async()=>({id,token:'mock'}),
   JinamarRoomChat:class{
    constructor(args){this.args=args;}
    connect(){this.connected=true;chatLinks.add(this);this.args.onStatus();}
    close(){this.connected=false;chatLinks.delete(this);}
    async send(message){
      for(const subscriber of chatLinks){
        if(subscriber===this||subscriber.args.roomId!==this.args.roomId)continue;
        const sender=subscriber.args.resolveSender(this.args.sender);
        if(sender)subscriber.args.onMessage(message,sender);
      }
      return'ok';
    }
   },
   CrafRaceLiveV2LobbyMonitor:class{
    constructor(id,{onSnapshot}){this.id=id;this.onSnapshot=onSnapshot;monitors.push(this);}
    start(){this.running=true;}
    stop(){this.running=false;}
    async refresh(){if(this.running)this.onSnapshot(this.id===ids[0]?oldRoom:active);}
   },
   requestLiveV2Rematch:async roomId=>{
    assert.equal(id,pilots.host);assert.equal(roomId,ids[0]);
    if(!rejected++){throw Error('offline');}
    created++;oldRoom={...oldRoom,rematch_room_id:active.id};return structuredClone(active);
   },
   acceptLiveV2Rematch:async roomId=>{
    assert.equal(roomId,ids[0]);assert.equal(oldRoom.rematch_room_id,active.id);
    active={...active,members:[...active.members.filter(m=>m.player_id!==id),members.find(m=>m.player_id===id)],server_now_ms:active.server_now_ms+1};
    return structuredClone(active);
   },
   changeFriendlyLiveV2Grid:async(roomId,cfg,fill,ready)=>{
    assert.equal(roomId,ids[1]);assert.equal(fill,false);
    active={...active,track_id:cfg.trackId,laps:cfg.laps,direction:cfg.direction,server_now_ms:active.server_now_ms+1,
     members:active.members.map(m=>({...m,ready:ready===undefined?false:m.player_id===id?ready:m.ready}))};
    return structuredClone(active);
   },
   startFriendlyLiveV2Grid:async(roomId,cfg)=>{
    assert.equal(roomId,ids[1]);assert.equal(cfg.trackId,'karting-canarias-4096-inverso');
    assert.ok(active.members.every(m=>m.ready));
    active={...active,state:'countdown',locked_roster:roster,start_at_ms:10000,server_now_ms:active.server_now_ms+1};
    return structuredClone(active);
   }};
  globalThis.__tdrWarmRaceScene=async()=>true;
  const fn=Function(...Object.keys(bindings),source+';return openJinamarOnlineLobby;')(...Object.values(bindings));
  const close=fn(scene,{initialRoom});
  const byText=text=>body.find(n=>n.textContent===text);
  const byClass=name=>body.find(n=>n.className?.split(' ').includes(name));
  return {close,launches,byText,byClass,async tick(){await Promise.all(monitors.map(m=>m.refresh()));await wait();}};
 };
 const ana=open('ana',sceneNav[0]);await wait();

 assert.ok(ana.byText('Esperando a que vuelva el anfitrión…'));
 assert.equal(ana.byClass('jinamar-room-clock-value').textContent,'00:40');
 assert.equal(ana.launches.length,0);
 const host=open('host',sceneNav[0]);await wait();
 assert.ok(host.byText('Reintentar volver'));
 host.byText('Reintentar volver').onclick();await wait();
 assert.equal(created,1);
 const bob=open('bob',sceneNav[0]);await wait();
 await ana.tick();await host.tick();await bob.tick();
 assert.ok(host.byText('¿Probamos Canarias?'));assert.ok(ana.byText('¿Probamos Canarias?'));
 assert.ok(host.byText('Chat de sala'));assert.ok(ana.byText('Chat de sala'));
 assert.equal(host.byText('Estoy listo').hidden,false);
 assert.equal(ana.byText('Estoy listo').hidden,false);
 assert.equal(ana.byText('Unirse').parent.parent.hidden,true);
 assert.equal(host.launches.length+ana.launches.length+bob.launches.length,0);
 for(const driver of [host,ana,bob]){
  assert.ok(driver.byText('BCDEFGA'));
  assert.equal(driver.byClass('jinamar-room-clock-value').textContent,'00:46','same room timer even after the second race ID');
 }
 assert.deepEqual(active.members.map(m=>m.player_id).sort(),Object.values(pilots).sort());
 const chatForm=ana.byClass('jinamar-chat').children.find(n=>n.tagName==='form');
 const compose=ana.byClass('jinamar-compose');
 const [input,emoji,picker]=compose.children,send=chatForm.children[1];
 input.value='¡Vamos! ';input.handlers.input();
 emoji.onclick();assert.equal(picker.hidden,false);
 picker.children[0].onclick();
 assert.equal(picker.hidden,true);
 assert.equal(input.value,'¡Vamos! 🏁');
 assert.equal(send.disabled,false);
 await chatForm.handlers.submit({preventDefault(){}});
 assert.ok(host.byText('¡Vamos! 🏁'));assert.ok(bob.byText('¡Vamos! 🏁'));
 await wait();
 const mic=ana.byClass('jinamar-dictate');
 assert.equal(mic.hidden,false);mic.onclick();
 assert.equal(recognizers.length,1);
 recognizers[0].speak('Cambiamos de pista');mic.onclick();
 assert.equal(input.value,'Cambiamos de pista');
 assert.ok(!host.byText('Cambiamos de pista'),'speech stays in the draft until Send');
 await new Promise(resolve=>setTimeout(resolve,5));
 assert.equal(send.disabled,false);
 await chatForm.handlers.submit({preventDefault(){}});
 assert.ok(host.byText('Cambiamos de pista'));assert.ok(bob.byText('Cambiamos de pista'));
 host.byText('Cambiar carrera').onclick();
 const form=host.byClass('jinamar-course-form');
 const [track,laps,direction]=form.children.slice(0,3).map(n=>n.children[0]);
 const thumb=host.byClass('jinamar-track-preview'),chat=host.byClass('jinamar-chat');
 const p1=thumb.children[0].children[1].getAttribute('d');
 track.value='karting-canarias-4096';track.onchange();
 assert.notEqual(thumb.children[0].children[1].getAttribute('d'),p1);
 assert.equal(thumb.dataset.track,'karting-canarias-4096');
 laps.value='5';direction.value='reverse';direction.onchange();
 assert.equal(thumb.dataset.track,'karting-canarias-4096-inverso');
 assert.match(thumb.getAttribute('aria-label'),/5 vueltas · Inverso/);
 assert.equal(host.byClass('jinamar-chat'),chat,'do not replace chat when choosing a circuit');
 form.onsubmit({preventDefault(){}});await wait();
 assert.equal(active.laps,5);assert.equal(active.direction,'reverse');
 for(const driver of [host,ana,bob]){await driver.tick();driver.byText('Estoy listo').onclick();await wait();}
 await host.tick();
 host.byText('Iniciar carrera').onclick();await wait();
 for(const driver of [ana,bob])await driver.tick();
 for(const driver of [host,ana,bob]){
  assert.equal(driver.launches.length,1);
  assert.equal(driver.launches[0].data.liveV2RoomId,ids[1]);
  assert.equal(driver.launches[0].data.trackKey,'karting-canarias-4096-inverso');
 }
 assert.deepEqual(consumeLive4RaceSession(ids[1]).roomChat,[...transcript,{text:'¡Vamos! 🏁',who:'ANA',mine:false},{text:'Cambiamos de pista',who:'ANA',mine:false}]);
 assert.equal(previous.results.length,3);assert.equal(active.results.length,0);
 console.log('PASS room return: saved finish, guest first, retry, three pilots, kept chat, track previews, emoji, changed circuit/laps/direction, new race, old results preserved');
}finally{delete globalThis.__tdrWarmRaceScene;await vite.close();}
