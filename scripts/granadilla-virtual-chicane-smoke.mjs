import {strict as assert} from 'node:assert';
import {createVirtualStageChicane,advanceVirtualStageChicane,virtualChicanePenaltyMs} from '../src/game/tracks/virtualStageChicane.js';
const rule={fromM:3720,toM:3930,limitKmh:60,warningM:[300,200,100]};
assert.equal(createVirtualStageChicane(null,[],null),null);
const use=()=>createVirtualStageChicane(rule,[],{cum:[]});
const v=use();
assert.equal(advanceVirtualStageChicane(v,3400,77,true,0),null);
assert.deepEqual(advanceVirtualStageChicane(v,3421,77,true,1),{type:'warning',meters:300});
assert.deepEqual(advanceVirtualStageChicane(v,3521,77,true,7000),{type:'warning',meters:200});
assert.deepEqual(advanceVirtualStageChicane(v,3625,72,true,12000),{type:'warning',meters:100});
assert.deepEqual(advanceVirtualStageChicane(v,3730,72,true,13000),{type:'brake'});
assert.deepEqual(advanceVirtualStageChicane(v,3760,57,true,14000),{type:'go'});
assert.equal(advanceVirtualStageChicane(v,3931,79,true,24000),null);
assert.ok(v.closed&&v.passed);
assert.equal(v.penaltyMs,0);
for(const [lowest,penalty] of [[59.9,0],[60,10000],[64.999,10000],[65.1,20000],[70,20000],[70.01,60000],[Infinity,60000]])
 assert.equal(virtualChicanePenaltyMs(lowest,60),penalty);
const miss=use();
advanceVirtualStageChicane(miss,3719,48,true,0);
advanceVirtualStageChicane(miss,3750,66,true,1);
advanceVirtualStageChicane(miss,3800,45,false,2); // cannot slow on shoulder
assert.deepEqual(advanceVirtualStageChicane(miss,3935,65,true,3),{type:'penalty',seconds:20});
assert.equal(miss.passed,false);
advanceVirtualStageChicane(miss,3800,35,true,4); // no undo after exit
assert.equal(miss.penaltyMs,20000);
console.log('PASS La Cisnera virtual chicane: three warnings, brake once, GO, tiered penalties, no off-road clearing.');
