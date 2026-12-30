import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {verifyAndroidAssets} from './android-assets-smoke.mjs';
const html=fs.readFileSync('index.html','utf8');
const code=html.match(/<script id="tdr-startup-diagnostics">([\s\S]*?)<\/script>/)[1];
function boot(){
  const events=new Map(), logs=[],timers=[];
  const window={addEventListener:(key,fn)=>{if(!events.has(key))events.set(key,[]);events.get(key).push(fn);},dispatchEvent:event=>(events.get(event.type)||[]).forEach(fn=>fn(event))};
  const context={window,document:{addEventListener:window.addEventListener},performance:{now:()=>100},console:{info:line=>logs.push(line)},Set,CustomEvent:class{constructor(type,init){this.type=type;this.detail=init?.detail;}},setTimeout:fn=>(timers.push(fn),timers.length),clearTimeout:()=>{}};
  vm.runInNewContext(code,context);
  return {window,logs,timers,emit:(type,detail)=>window.dispatchEvent({type,detail})};
}
let b=boot();b.timers[0]();assert.equal(b.window.__tdrStartupState.failure,'main-js-missing');
b=boot();b.window.dispatchEvent({type:'error',target:{tagName:'SCRIPT'},message:'secret-token'});assert.equal(b.window.__tdrStartupState.failure,'script-load');assert(!b.logs.join().includes('secret'));
b=boot();b.window.__tdrStartupMark('main-js');b.timers[0]();assert.equal(b.window.__tdrStartupState.failure,'startup-timeout');
b=boot();b.window.__tdrBootLast={phase:'menu-ready'};b.emit('tdr:bootphase',{phase:'menu-ready'});b.emit('tdr:bootready');b.timers[0]();assert.equal(b.window.__tdrStartupState.ready,true);assert.equal(b.window.__tdrStartupState.failure,'');
// Existing canvas-only fallback must not certify an unfinished lobby.
b=boot();b.window.__tdrBootLast={phase:'menu-ready'};b.emit('tdr:bootready');assert.equal(b.window.__tdrStartupState.ready,false);
const root=fs.mkdtempSync(path.join(os.tmpdir(),'tdr-assets-'));
try{
 fs.mkdirSync(path.join(root,'assets'));fs.writeFileSync(path.join(root,'assets/main.js'),'');
 fs.writeFileSync(path.join(root,'index.html'),'<script src="/top-down-race-2/assets/main.js"></script>');assert.throws(()=>verifyAndroidAssets(root),/relative/);
 fs.writeFileSync(path.join(root,'index.html'),'<script src="./assets/missing.js"></script>');assert.throws(()=>verifyAndroidAssets(root),/missing/);
 fs.writeFileSync(path.join(root,'index.html'),'<script src="./assets/main.js"></script>');verifyAndroidAssets(root);
}finally{fs.rmSync(root,{recursive:true,force:true});}
console.log('Bootstrap regression: missing entry, script error, timeout, lobby readiness, invalid/missing APK URLs verified');
// Execute the real startup scheduling with an advertising module that never resolves.
const main=fs.readFileSync('src/main.js','utf8');
const startup=main.slice(main.indexOf('// Advertising is optional:')).replace("import('./game/monetization/installNativeRewardedBridge.js')",'pendingAdvertisingModule()');
let gameStarts=0;
vm.runInNewContext(startup,{__tickOrientation:()=>gameStarts++,window:{addEventListener:()=>{}},pendingAdvertisingModule:()=>new Promise(()=>{})});
assert.equal(gameStarts,1,'Phaser must start even when advertising module loading never resolves');
console.log('Bootstrap independence: unresolved advertising module does not gate game startup');

// A fresh navigation is bounded to one automatic retry. Keep invites and
// other query parameters, never delete local/IDB/caches or OAuth state.
const recovery=html.match(/<script id="tdr-startup-recovery">([\s\S]*?)<\/script>/)[1];
assert.ok(html.indexOf('id="tdr-startup-recovery"')<html.indexOf('src="./src/main.js"'));
assert.match(html,/id="tdrStartupRetry"[^>]*hidden/);
function recover({url='https://example.test/TopdownCraftrace/dev/?room=ABCD',online=true,callback=false,main=false}={}){
 const events=new Map(),timers=[],nav=[],historyWrites=[];
 const w={__tdrStartupState:{ready:false,mainStarted:main,failure:'script-load'},
   ...(callback?{__tdrGoogleCallback:{code:'private'}}:{}),
   addEventListener:(type,fn)=>{if(!events.has(type))events.set(type,[]);events.get(type).push(fn);},
   dispatchEvent:event=>(events.get(event.type)||[]).forEach(fn=>fn(event))};
 const l={href:url,pathname:new URL(url).pathname,replace:v=>nav.push(v)};
 const c={window:w,location:l,navigator:{onLine:online},URL,Date,history:{state:{intact:true},replaceState:(s,unused,u)=>historyWrites.push([s,u])},
    CustomEvent:class{constructor(type,init){this.type=type;this.detail=init?.detail;}},setTimeout:fn=>timers.push(fn)};
 vm.runInNewContext(recovery,c);
 return {w,c,timers,nav,historyWrites,emit:(type,detail)=>w.dispatchEvent({type,detail})};
}
let rr=recover();rr.emit('tdr:bootfailure',{code:'script-load',mainStarted:false});
assert.equal(rr.w.__tdrBootRecoveryState.mode,'retrying');assert.equal(rr.timers.length,1);
rr.emit('tdr:bootfailure',{code:'script-load',mainStarted:false});assert.equal(rr.timers.length,1);
rr.timers[0]();assert.equal(rr.nav.length,1);const retryUrl=new URL(rr.nav[0]);assert.equal(retryUrl.searchParams.get('room'),'ABCD');assert.ok(retryUrl.searchParams.has('tdrBootRetry'));
rr=recover({url:retryUrl.href});rr.emit('tdr:bootfailure',{code:'script-load',mainStarted:false});assert.equal(rr.timers.length,0);assert.equal(rr.w.__tdrBootRecoveryState.mode,'manual');rr.w.__tdrRetryStartup();assert.equal(rr.nav.length,1);
rr=recover({url:retryUrl.href});rr.w.__tdrStartupState.ready=true;rr.emit('tdr:bootready');assert.equal(new URL(rr.historyWrites[0][1]).searchParams.get('room'),'ABCD');assert.equal(new URL(rr.historyWrites[0][1]).searchParams.has('tdrBootRetry'),false);
for(const options of [{online:false},{callback:true},{main:true},{url:'http://localhost:5173/'}]){
 rr=recover(options);rr.emit('tdr:bootfailure',{code:'script-load',mainStarted:!!options.main});assert.equal(rr.timers.length,0);assert.equal(rr.nav.length,0);
}
rr=recover({online:false});rr.w.__tdrRetryStartup();assert.equal(rr.w.__tdrBootRecoveryState.mode,'offline');assert.equal(rr.nav.length,0);
rr=recover();rr.emit('tdr:bootfailure',{code:'main-js-missing',mainStarted:false});rr.w.__tdrStartupState.mainStarted=true;rr.timers[0]();assert.equal(rr.nav.length,0,'late engine must not be reloaded');
rr=recover();rr.emit('tdr:bootfailure',{code:'javascript-error',mainStarted:false});assert.equal(rr.timers.length,0,'do not reload unrelated code errors');
console.log('PASS startup recovery: one fresh DEV navigation, manual retry, offline and OAuth safety, late engine preserved, original query retained.');
