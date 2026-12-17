import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const src=readFileSync(new URL('../src/game/ui/pitRadioUi.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../src/game/ui/pitRadioUi.css',import.meta.url),'utf8');
assert.match(css,/tdr-pit-radio-talk[\s\S]*linear-gradient\(#ff5665/);
const make=new Function('getLanguage',src.replace(/^import .*\n/gm,'').replaceAll('export function ', 'function ')+'\nreturn {mountPitRadio,pitRadioConfig};');
const {mountPitRadio,pitRadioConfig}=make(()=>'es');
const cfg={roomId:'room',peer:'guest',self:'host',peerName:'Hugo'};
assert.equal(pitRadioConfig({members:[{player_id:'host'},{player_id:'guest'}],host_id:'host',id:'room'},{id:'host',token:'auth'}).peer,'guest');
const fake=()=>({dataset:{},attrs:{},children:[],textContent:'',disabled:false,hidden:false,
 append(...nodes){this.children.push(...nodes);},setAttribute(key,value){this.attrs[key]=value;},setPointerCapture(){},remove(){}});
const events=new Map(),doc={createElement:fake,defaultView:{
 addEventListener:(k,fn)=>events.set(k,fn),removeEventListener:k=>events.delete(k)
}};
const parent={...fake(),ownerDocument:doc};
const radio={
 enabled:false,ready:false,tx:false,rx:false,holding:false,state:'off',holds:0,
 subscribe(fn){this.fn=fn;fn(this.view());return()=>{this.fn=null;};},
 view(){return {on:this.enabled,ready:this.ready,tx:this.tx,rx:this.rx,holding:this.holding,state:this.state};},
 emit(state){this.state=state;this.fn?.(this.view());},
 bind(room){if(room===this.room)return;this.room=room;this.ready=false;this.emit(this.enabled?'waiting':'off');},
 enable(){this.enabled=true;this.emit('waiting');},
 disable(){this.enabled=false;this.ready=false;this.emit('off');},
 hold(){this.holds++;this.holding=true;this.emit('requesting');},
 release(){if(this.holding){this.holding=false;this.tx=false;this.emit('ready');}}
};
const shared={radio,audio:fake(),output:{},setBlockedReporter(){},close(){}};
const ui=mountPitRadio(parent,{config:cfg,shared});
const [root]=parent.children,[controls,status]=root.children,[toggle,talk]=controls.children;
const label=talk.children[1];
assert.equal(talk.hidden,false);assert.equal(talk.disabled,true);assert.equal(label.textContent,'HABLAR');
toggle.onclick();
assert.equal(toggle.attrs['aria-pressed'],'true');assert.match(status.textContent,/otro piloto active Radio/);
radio.emit('no-link');
assert.equal(toggle.attrs['aria-pressed'],'true');assert.match(status.textContent,/Sin enlace/);
ui.update(null,{tooMany:true});
assert.equal(radio.enabled,true);assert.equal(talk.disabled,true);assert.match(status.textContent,/dos pilotos/);
ui.update(null);
assert.match(status.textContent,/segundo piloto/);
ui.update(cfg);
radio.ready=true;radio.emit('ready');
assert.equal(talk.disabled,false);assert.match(status.textContent,/Conectada/);
const hold={pointerId:6,button:0,preventDefault(){},stopPropagation(){}};
talk.onpointerdown(hold);
assert.equal(radio.holds,1);assert.equal(root.dataset.state,'mic');
radio.tx=true;radio.emit('ready');
assert.equal(label.textContent,'AL AIRE');assert.equal(root.dataset.state,'tx');
events.get('pointerup')(hold);
assert.equal(radio.tx,false);assert.equal(label.textContent,'HABLAR');
talk.onpointerdown(hold);events.get('pointercancel')(hold);
assert.equal(radio.holding,false);
radio.rx=true;radio.emit('ready');
assert.equal(label.textContent,'ESCUCHA');assert.match(status.textContent,/Hugo/);assert.equal(talk.disabled,true);
toggle.onclick();
assert.equal(toggle.attrs['aria-pressed'],'false');
ui.unmount();
assert.equal(events.size,0);
const raceParent={...fake(),ownerDocument:doc};
const raceUI=mountPitRadio(raceParent,{config:cfg,shared,scope:'race'});
const raceRoot=raceParent.children[0], raceTalk=raceRoot.children[0].children[1];
radio.ready=true;radio.rx=false;radio.enabled=true;radio.emit('ready');
assert.equal(raceTalk.dataset.tdrNoPedals,'1');
assert.equal(raceTalk.disabled,true);
assert.match(raceRoot.children[1].textContent,/Prueba el micrófono en la sala/);
radio.micPrimed=true;radio.emit('ready');
assert.equal(raceTalk.disabled,false);
raceUI.unmount();
console.log('PASS arcade pit radio UI: visible red hold control, persistent switch, connection states, TX/release/cancel and RX');

// Exercise the real iOS pedal fallback: its window capture phase runs before
// any propagation guard on HABLAR and must ignore a dragged radio pointer.
const pedalSrc=readFileSync(new URL('../src/game/scenes/RaceHandbrakeScene.js',import.meta.url),'utf8');
const pedalListeners=new Map();
const vis=(left,right)=>({...fake(),style:{},classList:{toggle(){}},addEventListener(){},removeEventListener(){},getBoundingClientRect:()=>({left,right,top:270,bottom:400,width:right-left,height:130})});
const gas=vis(650,738),brake=vis(743,831);
const hitboxes=[];
const pedalRoot={querySelector(q){return q==='[data-pedal="gas"]'?gas:q==='[data-pedal="brake"]'?brake:null;},appendChild(hit){hitboxes.push(hit);}};
const fakeDocument={
 getElementById:id=>id==='tdr-race-controls'?pedalRoot:null,
 createElement:()=>({...vis(0,0),getBoundingClientRect:null}),
 head:{appendChild(){}}
};
fakeDocument.createElement=()=>{const el=vis(0,0);el.getBoundingClientRect=()=>({left:parseFloat(el.style.left),right:parseFloat(el.style.left)+parseFloat(el.style.width),top:parseFloat(el.style.top),bottom:parseFloat(el.style.top)+parseFloat(el.style.height)});return el;};
const fakeWindow={addEventListener:(name,fn)=>pedalListeners.set(name,fn)};
const Scene=new Function('CurrentRaceScene','document','window','requestAnimationFrame','innerWidth','innerHeight',
 pedalSrc.replace(/^import .*\n/gm,'').replace('export class','class')+'\nreturn RaceScene;'
 )(class{},fakeDocument,fakeWindow,fn=>fn(),932,430);
const scene=new Scene();
scene.events={once(){}};
scene.touch={throttle:0,brake:0};
scene._buildPedalRow();
assert.equal(hitboxes.length,2);
const driveEvent=(pointerId,x,y,radio=false)=>({pointerId,clientX:x,clientY:y,pointerType:'touch',target:{closest:()=>radio?{}:null},preventDefault(){}});
pedalListeners.get('pointerdown')(driveEvent(7,770,100,true));
pedalListeners.get('pointermove')(driveEvent(7,790,290));
assert.deepEqual(scene.touch,{throttle:0,brake:0},'radio drag without pointer capture must not brake');
pedalListeners.get('pointerdown')(driveEvent(8,690,240));
pedalListeners.get('pointermove')(driveEvent(8,693,290));
assert.deepEqual(scene.touch,{throttle:1,brake:0},'normal pedal adoption still accelerates');
pedalListeners.get('pointercancel')(driveEvent(7,790,290));
assert.deepEqual(scene.touch,{throttle:1,brake:0},'ending radio leaves the other finger on gas');
pedalListeners.get('pointerup')(driveEvent(8,693,290));
assert.deepEqual(scene.touch,{throttle:0,brake:0},'lifting the driving finger still releases throttle');
console.log('PASS race radio and pedals: distinct pointer ownership across drag, cancel and release');
