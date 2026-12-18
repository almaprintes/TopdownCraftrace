import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {packPrediSyncPosition,unpackPrediSyncPosition} from '../src/game/online/prediSyncWire.mjs';
import {CrafRaceLive4PositionLink} from '../src/game/online/craftraceLiveV2PositionLink.js';
import {CrafRaceLive4RemoteModel} from '../src/game/online/craftraceLiveV2RaceModel.js';
import {makePrediSyncOnline,prediSyncDevEnabled} from '../src/game/online/prediSyncOnline.mjs';
import {METERS_PER_PX} from '../src/game/cars/speedUnits.js';

const url=new URL('https://almaprintes.github.io/TopdownCraftrace/dev/');
assert(prediSyncDevEnabled(url,false));
assert(!prediSyncDevEnabled(url,true));
assert(!prediSyncDevEnabled(new URL('../',url),false));
assert(!prediSyncDevEnabled(new URL('?predisync=off',url),false));
const id=i=>'019a0000-1234-4300-9000-'+String(i).padStart(12,'0');
const roster=[{seat:0,kind:'human',player_id:id(1)},{seat:1,kind:'human',player_id:id(2)}];
const roomId=id(0),hostId=id(1);
const config=i=>({roomId,hostId,localId:id(i),roster});
const payload={x:1234.125, y:2356.0349, angle:-1.375, speed:231.418, tick:730,lap:2,psWire:1,draftV:1,draftAck:0};
const packet={v:1,type:'position',roomId,from:id(1),seat:0,seq:4,generation:150,payload};
const compact=packPrediSyncPosition(packet);
const epoch=1780000000000;
const clockPacket={...packet,payload:{...payload,psSentAt:epoch}};
assert.equal(packPrediSyncPosition(clockPacket).p.length,13,'mixed builds still get the old compact frame');
assert.deepEqual(unpackPrediSyncPosition(packPrediSyncPosition(clockPacket,true)),clockPacket);
assert(!unpackPrediSyncPosition({p:[...compact.p,epoch+.5]}));
assert.deepEqual(unpackPrediSyncPosition(JSON.parse(JSON.stringify(compact))),packet);
assert(!unpackPrediSyncPosition({p:[...compact.p,8]}));
assert(!unpackPrediSyncPosition({p:[...compact.p.slice(0,-1),-1]}));
assert(JSON.stringify(compact).length<JSON.stringify(packet).length*.78);
let t=1000;
const originalPerformance=globalThis.performance;
globalThis.performance={now:()=>t};
const modelA=new CrafRaceLive4RemoteModel(config(1)),modelB=new CrafRaceLive4RemoteModel(config(2));
const directions=[];
const accept=(model,p)=>model.accept(p,t);
const a=new CrafRaceLive4PositionLink({...config(1),prediSync:true,codecReady:(now,clock)=>modelA.codecReady(now,clock),onPosition:p=>accept(modelA,p)});
const b=new CrafRaceLive4PositionLink({...config(2),prediSync:true,codecReady:(now,clock)=>modelB.codecReady(now,clock),onPosition:p=>accept(modelB,p)});
a.ready=b.ready=true;
a.channel={send:async m=>{directions.push(m.payload);b.receive(m.payload);return 'ok';}};
b.channel={send:async m=>{directions.push(m.payload);a.receive(m.payload);return 'ok';}};
assert(await a.send(0,payload));
assert(!directions.at(-1).p,'legacy until all peers advertise');
assert(await b.send(1,{...payload,psSentAt:epoch}));
assert(!directions.at(-1).p,'periodic full packet');
for(let i=1;i<=5;i++){t+=150;await a.send(0,{...payload,tick:payload.tick+i*9});}
assert.equal(a.compressed,4);
assert.equal(modelB.accepted,6);
assert.equal(modelB.state.get(0).psWire,true);
assert.equal(modelB.positions(t).length,1);
assert(!modelA.codecReady(t+2101),'stale peers do not negotiate');
const mixed=new CrafRaceLive4RemoteModel(config(1));
assert(mixed.accept({...packet,from:id(2),seat:1,payload:{...payload,psWire:undefined}},t));
assert(!mixed.codecReady(t));
assert(!modelB.accept({...unpackPrediSyncPosition(compact),from:id(3)},t),'sender authorization is still enforced');

assert(await b.send(1,{...payload,tick:payload.tick+9,psSentAt:epoch}));
assert(await a.send(0,{...payload,tick:payload.tick+54,psSentAt:epoch}));
assert.equal(directions.at(-1).p.length,14,'both peers agree to timestamped compact frames');
assert.equal(modelB.state.get(0).psClock,true);
const source=readFileSync(new URL('../src/game/online/prediSyncV023.worker.js',import.meta.url),'utf8');
const workers=[];
function createWorker(){
 const w={terminated:false,postMessage(data){self.onmessage({data:structuredClone(data)});},terminate(){this.terminated=true;}};
 const self={postMessage(data){w.onmessage({data:structuredClone(data)});}};
 vm.runInNewContext(source,{self,performance:globalThis.performance});
 workers.push(w);return w;
}
const listener=new Map(),doc={hidden:false,addEventListener:(k,fn)=>listener.set(k,fn),removeEventListener:k=>listener.delete(k)};
const R=240,speed=170,c=600,revMillis=2*Math.PI*R/speed*1000;
const gate=theta=>({a:{x:c+(R-40)*Math.cos(theta),y:c+(R-40)*Math.sin(theta)},b:{x:c+(R+40)*Math.cos(theta),y:c+(R+40)*Math.sin(theta)},normal:{x:-Math.sin(theta),y:Math.cos(theta)}});
const ps=makePrediSyncOnline({checkpoints:{cp1:gate(2*Math.PI/3),cp2:gate(4*Math.PI/3)}},roster,1,{doc,createWorker,now:()=>t});
assert(ps.active);
const renderer=new CrafRaceLive4RemoteModel(config(2));
let maxDelta=0,forecast=0,n=0,lastSentAt=-1,previous=null;
for(let i=0;i<1480;i++){
 t=i*1000/60;
 if(i%9===0&&(t<=19950||t>=20550)){
  const theta=t/1000*speed/R;
  const p={...packet,seq:++n,payload:{...payload,x:c+R*Math.cos(theta),y:c+R*Math.sin(theta),
   angle:Math.atan2(Math.cos(theta),-Math.sin(theta)),speed,tick:i,lap:Math.floor(t/revMillis)}};
  assert(renderer.accept(p,t));ps.received(p,t);lastSentAt=t;
 }
 for(const item of renderer.positions(t)){
  const baseline=Object.freeze(item.pose),draw=ps.render(item,t);
  assert.equal(draw.speed,baseline.speed);
  if(draw!==baseline){
   if(previous&&t-lastSentAt>400)
    assert(Math.hypot(draw.x-previous.x,draw.y-previous.y)<4,'long outage tapers rather than running away');
   previous=draw;
   forecast++;
   maxDelta=Math.max(maxDelta,Math.hypot(draw.x-baseline.x,draw.y-baseline.y)*METERS_PER_PX);
  }
 }
}
assert(forecast>1200&&maxDelta<9);
assert.equal(ps.applied,forecast);
ps.stop();assert(!ps.active);assert(workers.every(w=>w.terminated));assert.equal(listener.size,0);
// Two clients travel parallel with a 0.9 m lead and different wire delays.
const clients=[config(1),config(2)].map(args=>new CrafRaceLive4RemoteModel(args));
const renderers=clients.map((m,i)=>makePrediSyncOnline({},roster,i,{doc,createWorker,now:()=>t}));
const mph=28/METERS_PER_PX, lead=.9/METERS_PER_PX;
const latencies=[32,90];
const pending=[];
let bothOld=0,bothNew=0,seen=0,errorOld=0,errorNew=0;
const renderedX=clients.map(()=>[null,null]);
for(let frame=0;frame<610;frame++){
 const time=frame*1000/60;
 if(frame%9===0)for(let receiver=0;receiver<2;receiver++){
  const seat=1-receiver;
  const data={...packet,from:id(seat+1),seat,seq:Math.floor(frame/9)+1,payload:{
   ...payload,x:time/1000*mph+(seat===0?lead:0),y:seat*20,angle:0,speed:mph,tick:frame,lap:0,
   psSentAt:Math.round(epoch+time)}};
  pending.push({receiver,data,arrival:time+latencies[receiver]+(frame%5)*3});
 }
 for(const v of pending)if(!v.done&&v.arrival<=time){
  v.done=true;t=v.arrival;
  assert(clients[v.receiver].accept(v.data,t));
  renderers[v.receiver].received(v.data,t,epoch+t);
 }
 if(time<1500)continue;
 t=time;
 const renders=clients.map((m,i)=>{
  const entry=m.positions(t)[0];
  return [entry.pose,renderers[i].render(entry,t)].map((p,j)=>{
   const previous=renderedX[i][j],tau=j===0?115:18;
   return renderedX[i][j]=previous===null?p.x:previous+(p.x-previous)*(1-Math.exp(-(1000/60)/tau));
  });
 });
 const truth=[time/1000*mph+lead,time/1000*mph];
 if(renders.every(([b],i)=>truth[i]>b))bothOld++;
 if(renders.every(([,p],i)=>truth[i]>p))bothNew++;
 for(let i=0;i<2;i++){
  errorOld+=Math.abs(renders[i][0]-truth[1-i])*METERS_PER_PX;
  errorNew+=Math.abs(renders[i][1]-truth[1-i])*METERS_PER_PX;
 }
 seen++;
}
renderers.forEach(p=>p.stop());
assert.equal(bothOld,seen);
assert.equal(bothNew,0);
assert(errorNew/seen/2<.48);
console.log('PASS two-phone close duel, asymmetric latency: both-ahead frames '+bothOld+' → '+bothNew+' of '+seen+
 '; mean visual error '+(errorOld/seen/2).toFixed(2)+' m → '+(errorNew/seen/2).toFixed(2)+' m (simulated)');
globalThis.performance=originalPerformance;
console.log('PASS PrediSync online DEV: '+forecast+' predicted visual frames, max difference vs buffered baseline '+maxDelta.toFixed(2)+' m; '+JSON.stringify(packet).length+' → '+JSON.stringify(compact).length+' bytes, mixed/reconnect fallback and original authorization');
