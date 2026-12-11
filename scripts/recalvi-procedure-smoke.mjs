import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {procedureOrder,postedAt,procedureLine,RECALVI_PROCEDURE_TRACK,RALLY_COUNTDOWN_MS} from '../src/game/rally/recalviProcedure.mjs';
import {simulateLocalRallyGrid,timedRallyAiLine} from '../src/game/rally/localRallyAi.js';
import {CAR_SPECS} from '../src/game/cars/carSpecs.js';

const testRivals=[{id:'one',elo:1800,times:[16000,35000,60000]},{id:'two',elo:1340,times:[19000,50000,84000]}];
const normal=procedureOrder(testRivals,1400),reverse=procedureOrder(testRivals,1400,true);
assert.deepEqual(normal.map(r=>[r.id,r.startsAt]),[['one',0],['human',60000],['two',120000]]);
assert.deepEqual(reverse.map(r=>r.id),['two','human','one']);
assert.deepEqual(postedAt(reverse,2,60000),[]);
assert.deepEqual(postedAt(reverse,0,60000),[{id:'two',elapsedMs:19000}]);
assert.deepEqual(postedAt(reverse,0,135999),[{id:'two',elapsedMs:19000}]);
assert.deepEqual(postedAt(reverse,0,136000).map(r=>r.id),['one','two']);
assert.equal(RALLY_COUNTDOWN_MS,5000);
const track=JSON.parse(readFileSync(new URL('../src/game/tracks/library/'+RECALVI_PROCEDURE_TRACK+'/track.json',import.meta.url)));
const stop=procedureLine(track.centerline,track.finishLine);
assert.ok(stop);
assert.ok(stop.x>track.finishLine.a.x&&stop.x<track.centerline.at(-1).x);
assert.deepEqual(procedureLine([...track.centerline].reverse(),track.finishLine),stop);
const opts={points:timedRallyAiLine({track:{meta:track}}),distanceM:1790,stockParams:CAR_SPECS.helix_spark,
  seed:'recalvi-test',trackId:RECALVI_PROCEDURE_TRACK,trackMeta:track};
const seen={};
assert.deepEqual(simulateLocalRallyGrid({...opts,splitFractions:[.25,.62],onPilotSplits:(id,times)=>{seen[id]=times;}}),simulateLocalRallyGrid(opts));
assert.equal(Object.keys(seen).length,16);
for(const value of Object.values(seen))assert.ok(value[0]>0&&value[0]<value[1]&&value[1]<value[2]);
console.log('PASS Recalvi procedure: distinct priority slots, time-gated rival splits, real runout, and unchanged recorded AI results.');
