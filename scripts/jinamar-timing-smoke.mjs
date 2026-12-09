import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createJinamarVenue,makeJinamarClock,stepJinamarClock,jinamarDuelTiming,JINAMAR_AI_FINISH_GRACE_MS} from '../src/game/jinamar/nativeVenue.mjs';
import {METERS_PER_PX} from '../src/game/cars/speedUnits.js';

const venue=createJinamarVenue(JSON.parse(readFileSync(new URL('../src/game/jinamar/roc-jinamar-guide.json',import.meta.url))));
const dt=1000/60;
const middle=g=>({x:(g.a.x+g.b.x)/2,y:(g.a.y+g.b.y)/2});
const atGate=(g,along,lateral=0)=>{
  const p=middle(g),dx=g.b.x-g.a.x,dy=g.b.y-g.a.y,w=Math.hypot(dx,dy);
  return {x:p.x+g.normal.x*along+dx/w*lateral,y:p.y+g.normal.y*along+dy/w*lateral};
};
const sign=(p,g)=>{const a=middle(g);return (p.x-a.x)*g.normal.x+(p.y-a.y)*g.normal.y;};
const run=(seat,points,c=makeJinamarClock(seat),onStep=()=>{})=>{
  let at=c.at??0;
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/9));
    for(let j=1;j<=n;j++){
      at+=dt;stepJinamarClock(c,{x:a.x+(b.x-a.x)*j/n,y:a.y+(b.y-a.y)*j/n},at,dt,1500);onStep(c);
    }
  }
  return c;
};
for(const seat of Object.values(venue.seats)){
  const end=seat.raceCenterline.at(-1),fin=seat.gates.at(-1);
  const pts=[seat.spawn,...seat.raceCenterline,{x:end.x+20*fin.normal.x,y:end.y+20*fin.normal.y}];
  const clean=run(seat,pts);
  assert.equal(clean.invalid,null);
  assert.equal(clean.passes,2);
  assert.ok(clean.elapsedMs>clean.splitMs);

  // Detour around the actual first timing gate, then rejoin the real lane.
  // Samples are continuous and physically bounded. All following visible
  // passage marks are approached on the normal centerline.
  const gate=seat.gates[1],gCenter=middle(gate);
  const i=pts.reduce((a,p,i)=>Math.hypot(p.x-gCenter.x,p.y-gCenter.y)<Math.hypot(pts[a].x-gCenter.x,pts[a].y-gCenter.y)?i:a,0);
  assert.ok(sign(pts[i-2],gate)<0&&sign(pts[i+2],gate)>0);
  const detour=Math.hypot(gate.b.x-gate.a.x,gate.b.y-gate.a.y)/2+1/METERS_PER_PX;
  let sawHint=false;
  const missed=run(seat,[...pts.slice(0,i-1),atGate(gate,-30,detour),atGate(gate,30,detour),...pts.slice(i+2)],
    makeJinamarClock(seat),c=>{sawHint ||= c.missedGate?.id===gate.id;});
  assert.equal(sawHint,true);
  assert.equal(missed.elapsedMs,null);
  assert.equal(missed.invalid?.gateId,gate.id);
  assert.equal(missed.invalid?.terminal,'split');
  assert.equal(jinamarDuelTiming(missed,clean,clean.elapsedMs).status,'invalid');

  // A fast frame can carry two legitimate fixed Arcade substeps even if the
  // render delta is ≈16.7ms due to the previous accumulator remainder.
  const fast=makeJinamarClock(seat);
  const one=645*dt/1000,start=seat.gates[0];
  const before=atGate(start,-one),after=atGate(start,one);
  Object.assign(fast,{px:before.x,py:before.y,at:0});
  stepJinamarClock(fast,after,dt,dt,645,2*dt);
  assert.equal(fast.next,1);
  assert.equal(fast.invalid,null);
  const impossible=makeJinamarClock(seat);
  stepJinamarClock(impossible,seat.raceCenterline[Math.floor(seat.raceCenterline.length/2)],dt,dt,645,2*dt);
  assert.equal(impossible.next,0);
  assert.equal(impossible.invalid,null);

  const still=makeJinamarClock(seat),done=clean.elapsedMs;
  assert.equal(jinamarDuelTiming(clean,still,done+JINAMAR_AI_FINISH_GRACE_MS-1).status,'waiting');
  assert.deepEqual(jinamarDuelTiming(clean,still,done+JINAMAR_AI_FINISH_GRACE_MS),{status:'finished',winner:'player',rivalDnf:true});
  assert.deepEqual(jinamarDuelTiming(clean,missed,done),{status:'finished',winner:'player',rivalDnf:true});
  assert.equal(jinamarDuelTiming(still,clean,done+JINAMAR_AI_FINISH_GRACE_MS).status,'racing');
  assert.deepEqual(jinamarDuelTiming(clean,{...clean,elapsedMs:done-1},done),{status:'finished',winner:'cpu1'});
}
console.log('PASS: Jinámar completes both native routes, reports missed control, accepts a double physics step and closes AI wait.');
