import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {personalLapDetail} from '../src/game/stats/personalLapDetail.js';

const key='karting-americas-inverso',t=1796832000000;
const record={trackId:key,bestLapMs:28586,bestCarId:'avenir_gripline'};
const lap={lapMs:28586.2,s1:8100.2,s2:18000.3,carId:'avenir_gripline',t};
const data=new Map();
const storage={
 getItem:k=>data.get(k)||null,
 setItem(){throw Error('No writes');},
 removeItem(){throw Error('No deletes');}
};
const put=(key,best,history)=>{data.clear();data.set('tdr2:ttBest:'+key,JSON.stringify(best));data.set('tdr2:ttHist:'+key,JSON.stringify({history}));};
const detail=()=>personalLapDetail(record,storage);
put(key,{lapMs:28586.2,s1:8100.2,s2:18000.3},[lap,{...lap,lapMs:28589}]);
assert.deepEqual(detail(),{sectorsMs:[8100,9900,10586],penaltyMs:0,carId:'avenir_gripline',recordedAt:t});
put(key,{lapMs:28586,carId:'avenir_gripline'},[{...lap,penaltyMs:500,rawLapMs:28086}]);
assert.deepEqual(detail().sectorsMs,[8100,9900,10086]);
assert.equal(detail().penaltyMs,500);
put(key,{lapMs:28586,carId:'avenir_gripline'},[{...lap,carId:'helix_spark'},{...lap,lapMs:28585},{...lap,invalid:true}]);
assert.deepEqual(detail().sectorsMs,[]);
put(key,{lapMs:28586,carId:'avenir_gripline'},[{...lap},{...lap,carId:'avenir_gripline',s1:8000,t:t+6}]);
assert.deepEqual(detail().sectorsMs,[],'Do not pick sectors from an ambiguous equal time');
put(key,{lapMs:28586,s1:8100,s2:null},[]);
assert.deepEqual(detail().sectorsMs,[8100,null,null]);
put(key,{lapMs:28586,sectors:[9000,9000,10586]},[]);
assert.deepEqual(detail().sectorsMs,[9000,9000,10586]);
put('karting-americas',{lapMs:28586},[lap]);
assert.deepEqual(detail().sectorsMs,[],'No borrowing from the standard direction');
const ui=readFileSync('src/game/ui/pilotDossier.js','utf8');
assert.match(ui,/row\.append\(button,card\)/);
assert.match(ui,/expanded\.card\.hidden=true/);
assert.match(ui,/aria-expanded/);
console.log('PASS: exact lap only, cumulative splits, penalties, missing/ambiguous data, direction isolation, in-row detail.');
