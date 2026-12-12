import assert from 'node:assert/strict';
import {chooseCornerArm,createOfflineCornerLearner,newCornerLearningZone,recordCornerObservation} from '../src/game/ai/offlineCornerLearning.js';

const zone=newCornerLearningZone(),example={die:3,ms:1500,entry:305,exit:315};
assert.equal(chooseCornerArm(zone,3),0);
assert.ok(!recordCornerObservation(zone,{...example,arm:1} )||
  !zone.scores[1].length);
recordCornerObservation(zone,{...example,arm:0});
assert.equal(chooseCornerArm(zone,1),0,'never compare against another roll');
for(let i=0;i<2;i++)recordCornerObservation(zone,{...example,arm:2,ms:1410});
assert.notEqual(chooseCornerArm(zone,3),2,'two lucky sectors do not certify an arm');
recordCornerObservation(zone,{...example,arm:2,ms:1410});
assert.equal(chooseCornerArm(zone,3),2,'repeatable improvement is exploited');
recordCornerObservation(zone,{...example,arm:2,ms:1300,exit:265});
assert.equal(zone.scores[2].at(-1),20,'reject a shortcut that exits much slower');
recordCornerObservation(zone,{...example,arm:2,ms:1300,entry:350});
assert.equal(chooseCornerArm(zone,3),0,'refresh unmatched entry telemetry');

const calibration={zones:[{id:0,start:10,end:15,apex:12}],
 indexMap:Int16Array.from({length:24},(_,i)=>i>=10&&i<=15?0:-1),
 side:Float32Array.from({length:48},(_,i)=>i%2?0:8),cue:new Float32Array(24).fill(1),
 spacing:10,clear:(_i,x)=>x>=0,fingerprint:'fixture'};
const mem=new Map();
const storage={getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)};
const config={scope:'guest:test',trackKey:'karting-example',carId:'stock',
 vehicle:{accel:401,brakeForce:740,maxFwd:720,linearDrag:.03,turnRate:4.2},
 calibration,storage};
const newBot=(id)=>({aiPilot:{id},completedLaps:1,guidedRoll:3});
function tour(learner,bot,{pace=40,dirty=false,off=false}={}){
 let command;
 for(let index=9;index<=16;index++){
   command=learner.drive(bot,{index,targetIndex:index,body:{x:off&&index===12?-1:1,y:5},
     speed:300,now:200+index*pace,dtMs:pace,distance:0})||command;
 }
 if(dirty)bot._offlineCornerLap.dirty=true;
 bot.completedLaps++;learner.finishLap(bot);
 return command;
}
const learner=createOfflineCornerLearner(config),bot=newBot('falcon');
assert.equal(tour(learner,bot),undefined);
assert.equal(mem.size,0,'only save when the legitimate race result is complete');
assert.ok(learner.save());
const reloaded=createOfflineCornerLearner(config);
assert.ok(tour(reloaded,newBot('falcon')),'saved sector trial survives reopening');
assert.equal(tour(reloaded,newBot('comet')),undefined,'pilot-owned telemetry');
assert.equal(tour(createOfflineCornerLearner({...config,carId:'other'}),newBot('falcon')),undefined);
assert.equal(tour(createOfflineCornerLearner({...config,trackKey:'inverse'}),newBot('falcon')),undefined);
assert.equal(tour(createOfflineCornerLearner({...config,scope:'guest:other'}),newBot('falcon')),undefined);
const rejected=createOfflineCornerLearner({...config,scope:'guest:reject'});
tour(rejected,newBot('falcon'),{off:true});
tour(rejected,newBot('comet'),{dirty:true});
assert.ok(!rejected.save());
const standing=newBot('falcon');standing.completedLaps=0;
tour(rejected,standing);
assert.ok(!rejected.save(),'standing starts do not train rolling sector pace');
console.log('PASS isolated per-pilot sector experiments, repeated comparisons, dirty-lap rejection and persisted reload');
