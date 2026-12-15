import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {field002Enabled,FIELD002_SAMPLE_COLUMNS} from '../src/game/telemetry/field002Capture.mjs';
import {makeField002Projection,crossingFraction,pickGate} from '../src/game/telemetry/field002Geometry.mjs';
assert.equal(field002Enabled({pathname:'/TopdownCraftrace/dev/',search:'?field002=1'}),true);
assert.equal(field002Enabled({pathname:'/TopdownCraftrace/dev/',search:'?field001=stable'}),false);
assert.equal(field002Enabled({pathname:'/TopdownCraftrace/',search:'?field002=1'}),false);
assert.equal(field002Enabled(),false);
const gate=x=>({a:{x,y:-3},b:{x,y:3},normal:{x:1,y:0}});
const open=makeField002Projection([[0,0],[40,0],[100,0]],{start:pickGate(gate(10)),finish:pickGate(gate(90))});
assert.equal(open.elapsedLength,80);
assert.deepEqual(open.sample(31,2),{s:31,progress:21,lateral:2});
assert.equal(open.sample(98,0).progress,80);
assert.equal(open.sample(5,0).progress,0);
const closed=makeField002Projection([[0,0],[10,0],[10,10],[0,10]],{closed:true});
assert.equal(closed.total,40);
assert.equal(closed.sample(0,2).progress,38);
assert.equal(crossingFraction(gate(10),7,0,13,0),.5);
assert.equal(crossingFraction(gate(10),7,0,8,0),null);
for(const c of ['tick','simMs','x','y','vx','vy','speed','ax','ay','headingRad','yawRadSec','steerDemand',
 'throttle','brake','handbrake','progressPx','lap'])assert.ok(FIELD002_SAMPLE_COLUMNS.includes(c));
const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const race=read('src/game/scenes/RaceScene.js');
assert.match(race,/this\._field002Entry=this\._practiceSession&&data\?\.predisyncField002===true&&field002Enabled/);
for(const event of ['start','start_line','checkpoint','finish'])assert.ok(race.includes("event('"+event+"'"));
assert.match(race,/!this\._field002Entry&&this\._raceStarted&&this\._stageWaitingForStart/);
assert.match(race,/soloGridCars=this\._field002Entry\?0:MAX_GRID_CARS/);
for(const file of ['field002Capture.mjs','field002Store.mjs','field002Archive.js']){
 assert.doesNotMatch(read('src/game/telemetry/'+file),/\b(fetch|sendBeacon|XMLHttpRequest|WebSocket|supabase)\b/i);
}
console.log('PASS Field 002: DEV-only, solo, local export, continuous projection, timing events and sample schema.');
