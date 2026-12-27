import assert from 'node:assert/strict';
import {bindStageGuideDock,mountStageGuideDistance,updateStageGuideDistance,stageDockStyle} from '../src/game/ui/rallyGuideDock.js';
let reads=0,observer,disconnected=false;
const events=new Map(),vvEvents=new Map();
const win={ResizeObserver:class {
 constructor(fn){observer=fn;}
 observe(){}
 disconnect(){disconnected=true;}
},addEventListener:(k,fn)=>events.set(k,fn),removeEventListener:k=>events.delete(k),
visualViewport:{addEventListener:(k,fn)=>vvEvents.set(k,fn),removeEventListener:k=>vvEvents.delete(k)}};
let rect={left:300,top:8,width:360,height:67,bottom:75};
const hud={querySelector:s=>s==='.tdr-race-hud-top'?{getBoundingClientRect(){reads++;return rect;}}:null,
getBoundingClientRect:()=>({left:12,top:8})};
const doc={defaultView:win,createElement:()=>({style:{},setAttribute(){}})};
for(const fixed of [true,false]){
 const root={ownerDocument:doc,style:{cssText:stageDockStyle(fixed)}};
 const dispose=bindStageGuideDock(root,hud,fixed);
 assert.equal(root.style.top,fixed?'75px':'67px');
 assert.equal(root.style.left,fixed?'447px':'435px');
 assert.equal(root.style.transform,'none');
 assert.equal(root.style.right,'auto');
 const view={distance:mountStageGuideDistance(doc)};const before=reads;
 for(const [m,want] of [[115,'115 m'],[35,'35 m'],[0,'0 m'],[null,'—']]){
    updateStageGuideDistance(view,m);assert.equal(view.distance.textContent,want);
 }
 assert.equal(reads,before,'distance updates must not measure layout');
 updateStageGuideDistance(view,null,true);assert.equal(view.distance.style.display,'none');
 updateStageGuideDistance(view,20);assert.equal(view.distance.style.display,'block');
 rect={left:260,top:10,width:300,height:72,bottom:82};observer();
 assert.equal(root.style.left,fixed?'377px':'365px');assert.equal(root.style.top,fixed?'82px':'74px');
 const saved=root.style.top;rect={left:0,top:0,width:0,height:0,bottom:0};observer();assert.equal(root.style.top,saved);
 rect={left:300,top:8,width:360,height:67,bottom:75};
 dispose();assert.ok(disconnected);assert.equal(events.size,0);assert.equal(vvEvents.size,0);
}
console.log('PASS rally dock: actual header anchor, resize, distance, diagnostic and cleanup; no frame layout reads.');
