import assert from 'node:assert/strict';
import {advanceLive4PhysicalLap} from '../src/game/online/craftraceLive4LapGates.js';
import {rankOfflineFour} from '../src/game/ai/offlineFourRace.js';

const gate=x=>({a:{x,y:-4},b:{x,y:4},normal:{x:1,y:0}});
const frame=20,raceStart=10000,laps=5;
const track={gates:[gate(5),gate(10),gate(15)]};
const prepare=()=>({plannerBody:{x:0,y:0,body:{velocity:{x:1,y:0}}},lastPhysicalPosition:{x:0,y:0},
  completedLaps:0,gatePhase:0,lapTimes:[],lastLapAt:raceStart});
function cross(p,gate,now,fraction,startY=0,endY=0,tracker=track){
 const x=gate.a.x;
 p.lastPhysicalPosition={x:x-fraction*10,y:startY};
 p.plannerBody.x=x+(1-fraction)*10;
 p.plannerBody.y=endY;
 return advanceLive4PhysicalLap(p,tracker,now,laps,frame);
}
const arrivals=Array.from({length:17},prepare);
for(let lap=1;lap<=laps;lap++){
 for(const [seat,p] of arrivals.entries()){
  const at=raceStart+lap*12000+(lap===laps?0:seat*21);
  assert.equal(cross(p,track.gates[0],at-8000,.5),false);
  assert.equal(cross(p,track.gates[1],at-4000,.5),false);
  const fraction=lap===laps?(seat+1)/18:.72;
  // Same frame, spatially ahead human (P5), even though its current sample is
  // outside the endpoint of the finite stripe. The actual swept pass is inside.
  assert.equal(cross(p,track.gates[2],at,fraction,0,seat===4&&lap===laps?8:0),true);
  assert.equal(p.completedLaps,lap);
  assert.equal(p.lapTimes.reduce((a,b)=>a+b,0),Math.round(p.lastLapAt-raceStart));
 }
}
const times=arrivals.map((p,seat)=>({seat,elapsedMs:p.localLapTotal}));
assert.deepEqual(rankOfflineFour(times).map(p=>p.seat),Array.from({length:17},(_,i)=>i));
assert.ok(arrivals[3].finishAt<arrivals[4].finishAt&&arrivals[4].finishAt<arrivals[5].finishAt);
assert.ok(arrivals.every(x=>x.finished));
const invalid=prepare();
assert.equal(cross(invalid,track.gates[2],raceStart+6000,.5),false);
assert.equal(invalid.completedLaps,0);
invalid.gatePhase=2;
invalid.lastPhysicalPosition={x:16,y:0};invalid.plannerBody.x=14;
assert.equal(advanceLive4PhysicalLap(invalid,track,raceStart+8000,laps,frame),false);
const extended={...track,localFinishExtension:{...gate(15),a:{x:15,y:4},b:{x:15,y:12}}};
assert.equal(cross(invalid,track.gates[2],raceStart+9000,.5,8,8,extended),true);
console.log('PASS shared lap detector: 17 physical arrivals in one frame, true P5 despite off-end sample, exact totals, wrong way and required checkpoints.');
