import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readPersonalCircuitRecords} from '../src/game/stats/localRaceRecords.js';
const marks=new Map([
  ['baku',24619],['circuito-atlantico',9983],['karting-tenerife-horario',30403],
  ['santa-cruz',18468],['siete-picos',24553],['karting-americas',30200],
  ['karting-americas-inverso',28586]
].map(([id,lapMs],i)=>['tdr2:ttBest:'+id,JSON.stringify({lapMs,carId:'avenir_gripline',recordedAt:100-i})]));
const backup=[...marks];
globalThis.localStorage={
 get length(){return marks.size;},key:i=>[...marks.keys()][i],getItem:k=>marks.get(k)||null,
 setItem(){throw Error('Profile must not change saved times');},removeItem(){throw Error('Profile must not delete saved times');}
};
const records=readPersonalCircuitRecords().sort((a,b)=>b.recordedAt-a.recordedAt);
assert.equal(records.length,7);
assert.equal(records.at(-1).trackId,'karting-americas-inverso');
assert.equal(records.at(-1).bestLapMs,28586);
assert.equal(records.find(x=>x.trackId==='karting-americas').bestLapMs,30200);
assert.deepEqual([...marks],backup);
const ui=readFileSync('src/game/ui/pilotDossier.js','utf8');
assert.match(ui,/for\(const record of records\)/,'Render even the sixth or later personal times');
assert.doesNotMatch(ui,/records\.slice\(/,'Do not silently cut off the list');
console.log('PASS profile marks: all seven saved records, inverse and normal separate, no changes to timings.');
