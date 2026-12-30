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
  let sawHint=false,sawSecondPass=false;
  const missed=run(seat,[...pts.slice(0,i-1),atGate(gate,-30,detour),atGate(gate,30,detour),...pts.slice(i+2)],
    makeJinamarClock(seat),c=>{
      sawHint ||= c.missedGate?.id===gate.id;
      if(c.passes===1){sawSecondPass=true;assert.equal(c.invalid,null);}
    });
  assert.equal(sawHint,true);
  assert.equal(sawSecondPass,true,'The first terminal starts the second pass despite an incomplete timing line');
  assert.equal(missed.passes,2,'Only the second terminal ends this attempt');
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

// Local sparse milestones and continuous coverage. Legacy network gates stay intact.
let grazes=0,strict=0;
for(const seat of Object.values(venue.seats)){
  const end=seat.raceCenterline.at(-1),fin=seat.gates.at(-1);
  const pts=[seat.spawn,...seat.raceCenterline,{x:end.x+20*fin.normal.x,y:end.y+20*fin.normal.y}];
  const local=makeJinamarClock(seat,{recoverEdge:true});
  assert.equal(local.seat.gates.length,15,'six strategic controls per pass plus three terminals');
  const clean=run(seat,pts,local);
  assert.equal(clean.invalid,null);assert.equal(clean.passes,2);assert.ok(clean.elapsedMs>clean.splitMs);
  const strictClean=run(seat,pts);
  assert.ok(Math.abs(clean.splitMs-strictClean.splitMs)<1e-6,'split remains exact');
  assert.ok(Math.abs(clean.elapsedMs-strictClean.elapsedMs)<1e-6,'finish remains exact');
  // Direct teleports do not supply coverage even when they land on a
  // strategic gate or terminal; crossing the wrong terminal alone is invalid.
  const jump=makeJinamarClock(seat,{recoverEdge:true});
  run(seat,pts.slice(0,40),jump);
  const before=jump.continuity.frontier;
  stepJinamarClock(jump,pts[300],jump.at+dt,dt,645,dt);
  assert.equal(jump.continuity.frontier,before);
  const unfinished=run(seat,[seat.spawn,...pts.slice(1,40)],makeJinamarClock(seat,{recoverEdge:true}));
  assert.equal(unfinished.elapsedMs,null);assert.equal(unfinished.passes,0);
  const numbered=seat.gates.filter(g=>/^(out|back)-\d+$/.test(g.id));
  for(const g of numbered){
    const station=g.s+(g.id.startsWith('back-')?venue.paths[seat.firstLaneId].at(-1).s:0);
    const i=pts.reduce((a,p,i)=>Math.abs((p.s??-999)-station)<Math.abs((pts[a].s??-999)-station)?i:a,0);
    for(const direction of [-1,1]){
      const bypass=m=>{
        const offset=direction*(Math.hypot(g.b.x-g.a.x,g.b.y-g.a.y)/2+m/METERS_PER_PX);
        return [...pts.slice(0,i-1),atGate(g,-15,offset),atGate(g,15,offset),...pts.slice(i+2)];
      };
      for(const margin of [.5,1.3,3.0]){
        const recovered=run(seat,bypass(margin),makeJinamarClock(seat,{recoverEdge:true}));
        assert.equal(recovered.invalid,null,JSON.stringify({seat:seat.id,id:g.id,direction,margin,issue:recovered.invalid}));
        assert.equal(recovered.passes,2);assert.ok(recovered.elapsedMs>recovered.splitMs);grazes++;
      }
      const online=run(seat,bypass(.5),makeJinamarClock(seat));
      assert.equal(online.elapsedMs,null);assert.equal(online.invalid?.gateId,g.id);strict++;
    }
  }
  // Actual hairpin cuts: choose chords whose centreline detour exceeds
  // 15m relative to the direct distance, then drive across that chord.
  const cuts=[];
  for(let i=10;i<pts.length-75;i+=10){
    const j=i+65,dist=Math.hypot(pts[i].x-pts[j].x,pts[i].y-pts[j].y)*METERS_PER_PX;
    if(pts[j].s-pts[i].s-dist>35)cuts.push([i,j]);
  }
  assert.ok(cuts.length>0);
  for(const [i,j] of cuts.filter((_,k)=>k%Math.max(1,Math.floor(cuts.length/6))===0)){
    const missed=run(seat,[...pts.slice(0,i+1),...pts.slice(j)],makeJinamarClock(seat,{recoverEdge:true}));
    assert.equal(missed.elapsedMs,null,seat.id+': actual hairpin shortcut '+i);
    assert.equal(missed.invalid?.evidence?.kind,'route-gap');
  }
  // Completely bypass a substantial segment outside the legal corridor.
  const i=pts.findIndex(p=>p.s>=600),j=pts.findIndex(p=>p.s>=700);
  const cut=run(seat,[...pts.slice(0,i),{x:pts[i].x+500,y:pts[i].y+500},{x:pts[j].x+500,y:pts[j].y+500},...pts.slice(j)],makeJinamarClock(seat,{recoverEdge:true}));
  assert.equal(cut.elapsedMs,null);assert.equal(cut.invalid?.evidence?.kind,'route-gap');
  // A transient departure and return to the same station does not invalidate.
  const p=pts[i];const spin=run(seat,[...pts.slice(0,i+1),{x:p.x+60,y:p.y+60},p,...pts.slice(i+1)],makeJinamarClock(seat,{recoverEdge:true}));
  assert.equal(spin.invalid,null);assert.ok(spin.elapsedMs>spin.splitMs);
  for(const prefix of ['out','back'])for(const direction of [-1,1]){
    const ids=[26,27,28,29].map(n=>prefix+'-'+n);
    const detours=ids.map(id=>{
      const g=seat.gates.find(g=>g.id===id);
      const station=g.s+(prefix==='back'?venue.paths[seat.firstLaneId].at(-1).s:0);
      const i=pts.reduce((a,p,i)=>Math.abs((p.s??-999)-station)<Math.abs((pts[a].s??-999)-station)?i:a,0);
      const offset=direction*(Math.hypot(g.b.x-g.a.x,g.b.y-g.a.y)/2+1.6/METERS_PER_PX);
      return {i,a:atGate(g,-15,offset),b:atGate(g,15,offset)};
    }).sort((a,b)=>b.i-a.i);
    const route=[...pts];for(const d of detours)route.splice(d.i-1,3,d.a,d.b);
    for(const frameMs of [1000/60,1000/30,1000/15]){
      const timed=makeJinamarClock(seat,{recoverEdge:true});let at=0;
      for(let i=1;i<route.length;i++){
        const a=route[i-1],b=route[i],n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/(frameMs*.54)));
        for(let j=1;j<=n;j++){
          at+=frameMs;
          stepJinamarClock(timed,{x:a.x+(b.x-a.x)*j/n,y:a.y+(b.y-a.y)*j/n},at,frameMs,645,frameMs);
        }
      }
      assert.equal(timed.invalid,null,JSON.stringify({seat:seat.id,prefix,direction,frameMs,invalid:timed.invalid}));
      assert.equal(timed.passes,2);assert.ok(timed.elapsedMs>timed.splitMs);
    }
  }
}
assert.equal(grazes,924);assert.equal(strict,308);
console.log('PASS local Jinámar: 12 strategic milestones per pilot, '+grazes+' bounded shoulder crossings, '+strict+' network controls unchanged, cut/rejoin and consecutive drift at 60/30/15 Hz.');
