import assert from 'node:assert/strict';
import {makeRallyBroadcastClock,advanceRallyBroadcast,rallyBroadcastLineArrival,rallyBroadcastStopExpired} from '../src/game/rally/rallyBroadcastClock.js';
import {RALLY_EDITIONS} from '../src/game/rally/rallyEditions.mjs';
import {storyRallyControls} from '../src/game/rally/storyRallyControls.js';
import {readFileSync} from 'node:fs';
const heat=makeRallyBroadcastClock(8*60000,1120000);
assert.equal(heat.ms,0);assert.equal(heat.turnAt,7*60000);
advanceRallyBroadcast(heat,60000);assert.equal(heat.ms,60000);
heat.speed=16;advanceRallyBroadcast(heat,1000000);assert.equal(heat.ms,heat.turnAt,'16× cannot overshoot control handover');
assert.equal(rallyBroadcastLineArrival(heat.turnAt,480000).readyAt-heat.turnAt,55000);
assert.deepEqual(rallyBroadcastLineArrival(475000,480000),{readyAt:475000,greenAt:480000});
assert.equal(rallyBroadcastLineArrival(475001,480000),null);
heat.phase='control';advanceRallyBroadcast(heat,55000);assert.equal(heat.ms,475000,'approach has normal speed');
advanceRallyBroadcast(heat,5000);assert.equal(heat.ms,480000);
assert.equal(rallyBroadcastStopExpired(heat.ms+59999,heat.ms),false);
assert.equal(rallyBroadcastStopExpired(heat.ms+60000,heat.ms),true);
assert.equal(makeRallyBroadcastClock(0,800000).ms,-60000,'first entrant gets the full approach before 00:00');
heat.phase='post';heat.speed=16;
advanceRallyBroadcast(heat,1000000);assert.equal(heat.ms,heat.lastEnd);
for(const {trackId,distanceM} of [...RALLY_EDITIONS.flatMap(e=>e.stages),{trackId:'rally-arafo-los-loros',distanceM:500}]){
 const track=JSON.parse(readFileSync('src/game/tracks/library/'+trackId+'/track.json'));
 assert.ok(storyRallyControls(track,distanceM),trackId+' must have a pen-up and a STOP on untimed road');
}
console.log('PASS rally broadcast: previous entrant hands over, 55+5 s, first entrant prep, exact STOP timeout, acceleration caps and control geometry.');
