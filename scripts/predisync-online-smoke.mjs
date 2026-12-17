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
const a=new CrafRaceLive4PositionLink({...config(1),prediSync:true,codecReady:now=>modelA.codecReady(now),onPosition:p=>accept(modelA,p)});
const b=new CrafRaceLive4PositionLink({...config(2),prediSync:true,codecReady:now=>modelB.codecReady(now),onPosition:p=>accept(modelB,p)});
a.ready=b.ready=true;
a.channel={send:async m=>{directions.push(m.payload);b.receive(m.payload);return 'ok';}};
b.channel={send:async m=>{directions.push(m.payload);a.receive(m.payload);return 'ok';}};
assert(await a.send(0,payload));
assert(!directions.at(-1).p,'legacy until all peers advertise');
assert(await b.send(1,payload));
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
let maxDelta=0,forecast=0,n=0;
for(let i=0;i<1480;i++){
 t=i*1000/60;
 if(i%9===0&&(t<=19950||t>=20550)){
  const theta=t/1000*speed/R;
  const p={...packet,seq:++n,payload:{...payload,x:c+R*Math.cos(theta),y:c+R*Math.sin(theta),
   angle:Math.atan2(Math.cos(theta),-Math.sin(theta)),speed,tick:i,lap:Math.floor(t/revMillis)}};
  assert(renderer.accept(p,t));ps.received(p,t);
 }
 for(const item of renderer.positions(t)){
  const baseline=Object.freeze(item.pose),draw=ps.render(item,t);
  assert.equal(draw.speed,baseline.speed);
  if(draw!==baseline){
   assert(item.ageMs>280&&item.ageMs<1000);
   forecast++;
   maxDelta=Math.max(maxDelta,Math.hypot(draw.x-baseline.x,draw.y-baseline.y)*METERS_PER_PX);
  }
 }
}
assert(forecast>0&&maxDelta<=2+1e-8);
assert.equal(ps.applied,forecast);
ps.stop();assert(!ps.active);assert(workers.every(w=>w.terminated));assert.equal(listener.size,0);
globalThis.performance=originalPerformance;
console.log('PASS PrediSync online DEV: '+forecast+' guarded visual frames, max '+maxDelta.toFixed(2)+' m; '+JSON.stringify(packet).length+' → '+JSON.stringify(compact).length+' bytes, mixed/reconnect fallback and original authorization');
