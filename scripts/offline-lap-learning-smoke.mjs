import assert from 'node:assert/strict';
import {createOfflineLapLearner,offlineLapLearningRecipe} from '../src/game/ai/offlineLapLearning.js';
const race={carId:'avenir_gripline',capacity:17,contact:'soft'};
const gripline={steering:{profile:'AVENIR_GRIPLINE'}};
assert.equal(offlineLapLearningRecipe('karting-americas',race,{steering:{profile:'ARCADE'}}),null);
assert.equal(offlineLapLearningRecipe('karting-americas',race,gripline),'compact');
assert.equal(offlineLapLearningRecipe('circuito-atlantico',race,gripline),'broad');
assert.equal(offlineLapLearningRecipe('karting-americas',{...race,contact:'ghost'},gripline),null);
assert.equal(offlineLapLearningRecipe('karting-americas-inverso',race,gripline),null);
assert.equal(offlineLapLearningRecipe('karting-americas',{...race,capacity:4},gripline),null);
assert.equal(offlineLapLearningRecipe('karting-americas',{...race,carId:'helix_spark'},gripline),null);
const samples=Array.from({length:50},(_,i)=>({x:i*10,y:0}));
const indexMap=Int16Array.from(samples,(_,i)=>i>=10&&i<=30?0:-1);
const calibration={fingerprint:'fixture',samples,indexMap,zones:[{start:10,end:30,apex:20}],
 side:Float32Array.from({length:100},(_,i)=>i%2?7:0),
 cue:Float32Array.from(samples,(_,i)=>Math.sin(Math.PI*(i-10)/20)**2),
 clear:(_i,_x,y)=>Math.abs(y)<20};
const memory=new Map(),storage={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)};
const config={scope:'guest:test',trackKey:'example',carId:'stock',vehicle:{maxFwd:400},
 calibration,storage,trace:samples.map(()=>({x:0,y:8}))};
const bot=(id='falcon')=>({aiPilot:{id},completedLaps:1,guidedRoll:3,lapTimes:[12000]});
function lap(learner,b,{ms,dirty,touched,interrupted,entry=300}={}){
 const results=[];
 for(let index=0;index<50;index++){
   const cmd=learner.drive(b,{index,targetIndex:Math.min(49,index+2),
    body:{x:index*10,y:dirty&&index===16?90:0},speed:entry,
    dtMs:interrupted&&index===16?1000:16.667,distance:0});
   if(cmd)results.push(cmd);
 }
 const {arm=0}=b._offlineCornerLap||{};
 if(touched&&b._offlineCornerLap)b._offlineCornerLap.touched=true;
 b.lapTimes.push(ms??(arm?9000:10000));
 b.completedLaps++;
 learner.finishLap(b);
 return {arm,results};
}
const learning=createOfflineLapLearner(config),driver=bot();
assert.equal(lap(learning,driver).arm,0);
lap(learning,driver);lap(learning,driver);
const first=lap(learning,driver);
assert.ok(first.arm);
assert.ok(first.results.some(r=>r.speedBlend>0));
assert.ok(first.results.some(r=>r.speedFactor>1));
assert.ok(first.results.some(r=>r.y>0)&&first.results.some(r=>r.y<0),'outside, inside, outside');
assert.ok(first.results.every(r=>Math.abs(r.y+8)<20),'bounded with the die trace applied');
for(let i=0;i<32;i++)lap(learning,driver);
assert.equal(memory.size,0,'no early write from an unfinished race');
assert.ok(learning.save());
const store=()=>Object.values(JSON.parse([...memory.values()][0]))[0].falcon;
assert.ok(store().scores.some(vals=>vals.length>=4&&vals.every(x=>x<=-900)));
const opened=createOfflineLapLearner(config);
assert.ok(Array.from({length:8},()=>lap(opened,bot()).arm).some(Boolean));
assert.equal(lap(opened,bot('comet')).arm,0);
for(const cfg of [{scope:'guest:other'},{trackKey:'reverse'},{carId:'other'},
 {contact:'ghost'},{capacity:17},{vehicle:{maxFwd:401}}]){
 assert.equal(lap(createOfflineLapLearner({...config,...cfg}),bot()).arm,0);
}
const otherDie=bot();otherDie.guidedRoll=1;
assert.equal(lap(createOfflineLapLearner(config),otherDie).arm,lap(createOfflineLapLearner(config),bot()).arm,
 "The current die must never select the braking plan");
const rejected=createOfflineLapLearner({...config,scope:'guest:reject'});
lap(rejected,bot(),{touched:true});
lap(rejected,bot(),{interrupted:true});
const standing=bot();standing.completedLaps=0;
assert.deepEqual(lap(rejected,standing).results,[]);
assert.ok(!rejected.save(),'no collision, clock stall or first-lap reference');
const different=bot();
for(let i=0;i<3;i++)lap(rejected,different);
assert.ok(lap(rejected,different,{entry:380}).arm);
assert.ok(rejected.save());
const mismatch=JSON.parse([...memory].find(([k])=>k.endsWith("guest:reject"))[1]);
assert.ok(Object.values(mismatch)[0].falcon.scores.every(a=>a.length===0),
  "Do not learn from a faster entry");
console.log('PASS full-lap learning, safe trace and braking plans, persistence and isolation');
