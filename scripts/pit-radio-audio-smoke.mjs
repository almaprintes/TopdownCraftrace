import assert from 'node:assert/strict';
import {createPitRadioAudio,PIT_RADIO_FILTER} from '../src/game/online/pitRadioAudio.mjs';

const flush=()=>new Promise(resolve=>setImmediate(resolve));
const param=()=>({
 value:null,events:[],
 setValueAtTime(v,t){this.value=v;this.events.push([v,t]);},
 linearRampToValueAtTime(v,t){this.events.push([v,t]);},
 exponentialRampToValueAtTime(v,t){this.events.push([v,t]);},
});
const node=(kind)=>({
 kind,connections:[],stops:[],starts:[],disconnects:0,frequency:param(),Q:param(),gain:param(),
 threshold:param(),knee:param(),ratio:param(),attack:param(),release:param(),
 connect(dest){this.connections.push(dest);},disconnect(){this.disconnects++;},
 start(t){this.starts.push(t);},stop(t){this.stops.push(t);},
});
let context;
class MockAudioContext{
 constructor(){context=this;this.state='suspended';this.currentTime=2;this.graph=[];this.destination=node('speaker');}
 #node(kind){const n=node(kind);this.graph.push(n);return n;}
 setState(state){this.state=state;this.onstatechange?.();}
 resume(){this.setState('running');return Promise.resolve();}
 close(){this.setState('closed');return Promise.resolve();}
 createMediaStreamSource(){return this.#node('remote');}
 createBiquadFilter(){return this.#node('biquad');}
 createDynamicsCompressor(){return this.#node('compressor');}
 createOscillator(){return this.#node('click');}
 createGain(){return this.#node('gain');}
}
const media=()=>({
 muted:null,srcObject:null,plays:0,pauses:0,denied:false,
 play(){this.plays++;return this.denied?Promise.reject(Error('gesture required')):Promise.resolve();},
 pause(){this.pauses++;},
});
const remote={kind:'remote'};
const audio=media(),rx=createPitRadioAudio({audio,windowRef:{AudioContext:MockAudioContext}});
rx.setStream(remote);
assert.equal(audio.muted,true);assert.equal(audio.plays,0);assert.equal(context,undefined);
assert.equal(await rx.unlock(),true);assert.equal(audio.srcObject,remote);
assert.equal(audio.muted,true,'do not replay a second raw stream while filtered output runs');
const [source,high,low,presence,compressor,level]=context.graph;
assert.equal(source.connections[0],high);
assert.equal(high.connections[0],low);
assert.equal(low.connections[0],presence);
assert.equal(presence.connections[0],compressor);
assert.equal(compressor.connections[0],level);
assert.equal(level.connections[0],context.destination);
assert.equal(high.type,'highpass');assert.equal(high.frequency.value,PIT_RADIO_FILTER.highPassHz);
assert.equal(low.type,'lowpass');assert.equal(low.frequency.value,PIT_RADIO_FILTER.lowPassHz);
assert.equal(presence.gain.value,PIT_RADIO_FILTER.presenceDb);
assert.equal(level.gain.value,.93);
rx.setReceiving(true);rx.setReceiving(true);rx.setReceiving(false);
const clicks=()=>context.graph.filter(x=>x.kind==='click');
assert.equal(clicks().length,2,'open and close clicks only on transitions');
assert.ok(clicks().every(osc=>osc.starts.length===1&&osc.stops.at(0)-osc.starts.at(0)<.060));
assert.ok(clicks().every(osc=>Math.max(...osc.connections[0].gain.events.map(x=>x[0]))<0.04));
rx.setBlocked(true);
assert.equal(level.gain.value,0,'mute receive while own microphone transmits');
assert.ok(clicks().every(osc=>osc.stops.length===2),'also stop scheduled effects');
rx.setReceiving(true);assert.equal(clicks().length,2,'no click while blocked');
rx.setBlocked(false);assert.equal(level.gain.value,.93);
context.setState('interrupted');await flush();
assert.equal(audio.muted,false,'iOS audio interruption falls back to native element');
assert.equal(level.gain.value,0);
await rx.unlock();assert.equal(audio.muted,true);assert.equal(level.gain.value,.93);
rx.setStream(null);assert.ok(source.disconnects);
rx.close();rx.close();
assert.equal(context.state,'closed');assert.equal(audio.srcObject,null);assert.equal(audio.muted,true);

const fallback=media();let didBlock=0;
const native=createPitRadioAudio({audio:fallback,windowRef:{},onPlaybackBlocked:()=>didBlock++});
await native.unlock();fallback.denied=true;
native.setStream(remote);await flush();
assert.equal(fallback.muted,false);assert.equal(didBlock,1,'non-WebAudio autoplay failure can be surfaced');
native.setBlocked(true);assert.equal(fallback.muted,true);
native.setBlocked(false);assert.equal(fallback.muted,false);await flush();
native.close();assert.equal(fallback.muted,true);assert.equal(fallback.srcObject,null);

class UnusableGraph extends MockAudioContext{
 createMediaStreamSource(){throw Error('WebAudio media stream unsupported');}
}
const unsupported=media(),retry=createPitRadioAudio({audio:unsupported,windowRef:{AudioContext:UnusableGraph}});
retry.setStream(remote);assert.equal(await retry.unlock(),true);
assert.equal(unsupported.muted,false,'error constructing filter does not silence native voice');
retry.close();assert.equal(unsupported.srcObject,null);
console.log('PASS pit radio: receiver-only graph, gentle open/close tick, local TX mute, interruption, native fallback and teardown');
