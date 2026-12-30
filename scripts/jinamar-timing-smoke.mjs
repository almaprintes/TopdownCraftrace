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

for(const seat of Object.values(venue.seats)){
  const end=seat.raceCenterline.at(-1),fin=seat.gates.at(-1);
  const pts=[seat.spawn,...seat.raceCenterline,{x:end.x+20*fin.normal.x,y:end.y+20*fin.normal.y}];
  const clean=run(seat,pts,makeJinamarClock(seat,{recoverEdge:true}));
  assert.equal(clean.invalid,null);
  assert.equal(clean.passes,2);
  assert.ok(clean.elapsedMs>clean.splitMs);
  for(const id of ['out-10','out-14','out-36','back-14','back-36','back-12']){
    const gate=seat.gates.find(g=>g.id===id),gCenter=middle(gate);
    const i=pts.reduce((a,p,i)=>Math.hypot(p.x-gCenter.x,p.y-gCenter.y)<Math.hypot(pts[a].x-gCenter.x,pts[a].y-gCenter.y)?i:a,0);
    for(const direction of [-1,1]){
      const bypass=m=>{const off=direction*(Math.hypot(gate.b.x-gate.a.x,gate.b.y-gate.a.y)/2+m/METERS_PER_PX);return [...pts.slice(0,i-1),atGate(gate,-15,off),atGate(gate,15,off),...pts.slice(i+2)];};
      const recovered=run(seat,bypass(.5),makeJinamarClock(seat,{recoverEdge:true}),c=>{
        if(c.recoveredGates.length)assert.ok(c.next>seat.gates.indexOf(gate)+1);
      });
      assert.equal(recovered.recoveredGates[0]?.id,id);
      assert.ok(recovered.elapsedMs>recovered.splitMs);
      for(const [distance,recoverEdge] of [[.5,false],[1.3,true]]){
        let sawSplit=false;
        const missed=run(seat,bypass(distance),makeJinamarClock(seat,{recoverEdge}),c=>{
          if(c.passes===1&&!sawSplit){
            sawSplit=true;
            assert.equal(jinamarDuelTiming(c,clean,c.at).status,'racing');
            if(id.startsWith('out-'))assert.equal(c.firstPassIssue?.gateId,id);
          }
        });
        assert.ok(sawSplit);
        assert.equal(missed.elapsedMs,null);
        assert.equal(missed.invalid?.gateId,id);
        assert.equal(missed.recoveredGates.length,0);
      }
    }
  }
}
console.log('PASS: prior edge incidents and control 15 on both passes/seats, strict route evidence, no early result.');


// Exhaustive bounded edge audit. The control-15 incident was another normal
// numbered gate, not a special case. Build the short edge excursion by
// that gate's chainage, not the nearest XY (the bridge has two decks).
let grazes=0,unsafe=0,strict=0;
for(const seat of Object.values(venue.seats)){
  const end=seat.raceCenterline.at(-1),fin=seat.gates.at(-1);
  const pts=[seat.spawn,...seat.raceCenterline,{x:end.x+20*fin.normal.x,y:end.y+20*fin.normal.y}];
  const numbered=seat.gates.filter(g=>/^(out|back)-\d+$/.test(g.id));
  assert.equal(numbered.length,seat.gates.length-3);
  assert.ok(['start','split','finish'].every(id=>!seat.gates.find(g=>g.id===id).edgeCorridor),
    'terminal gates are never relaxed');
  for(const g of numbered){
    assert.ok(g.edgeCorridor?.length>=2,seat.id+':'+g.id);
    const station=g.s+(g.id.startsWith('back-')?venue.paths[seat.firstLaneId].at(-1).s:0);
    const i=pts.reduce((a,p,i)=>Math.abs((p.s??-999)-station)<Math.abs((pts[a].s??-999)-station)?i:a,0);
    assert.ok(i>1&&i+2<pts.length);
    for(const direction of [-1,1]){
      const bypass=m=>{
        const offset=direction*(Math.hypot(g.b.x-g.a.x,g.b.y-g.a.y)/2+m/METERS_PER_PX);
        return [...pts.slice(0,i-1),atGate(g,-15,offset),atGate(g,15,offset),...pts.slice(i+2)];
      };
      const recovered=run(seat,bypass(.5),makeJinamarClock(seat,{recoverEdge:true}));
      assert.equal(recovered.invalid,null,seat.id+':'+g.id+':'+direction);
      assert.equal(recovered.passes,2);
      assert.ok(recovered.elapsedMs>recovered.splitMs);
      assert.equal(recovered.next,seat.gates.length);
      assert.deepEqual(recovered.recoveredGates.map(x=>x.id),[g.id], 'only the grazed gate, confirmed by its successor');
      assert.ok(recovered.recoveredGates[0].confirmedAt>recovered.recoveredGates[0].at);
      grazes++;
      const wide=run(seat,bypass(1.3),makeJinamarClock(seat,{recoverEdge:true}));
      assert.equal(wide.elapsedMs,null,seat.id+':'+g.id+':'+direction+' excessive bypass');
      assert.equal(wide.invalid?.gateId,g.id);
      assert.equal(wide.recoveredGates.length,0);
      unsafe++;
      const onlineStrict=run(seat,bypass(.5),makeJinamarClock(seat));
      assert.equal(onlineStrict.elapsedMs,null,seat.id+':'+g.id+':'+direction+' strict clock unchanged');
      assert.equal(onlineStrict.invalid?.gateId,g.id);
      assert.equal(onlineStrict.recoveredGates.length,0);
      strict++;
    }
  }
  // Recoverable crossing without a continuous corridor and strict successor
  // is NOT a valid checkpoint. Leave the passage, then reach the successor.
  const gate=seat.gates.find(g=>g.id==='out-14');
  const gCenter=middle(gate);
  const i=pts.reduce((a,p,i)=>Math.hypot(p.x-gCenter.x,p.y-gCenter.y)<Math.hypot(pts[a].x-gCenter.x,pts[a].y-gCenter.y)?i:a,0);
  const offset=Math.hypot(gate.b.x-gate.a.x,gate.b.y-gate.a.y)/2+.5/METERS_PER_PX;
  const wideOffset=offset+3/METERS_PER_PX;
  const offRoute=run(seat,[...pts.slice(0,i-1),atGate(gate,-15,offset),atGate(gate,15,offset),
    atGate(gate,25,wideOffset),atGate(gate,40,wideOffset),...pts.slice(i+2)],makeJinamarClock(seat,{recoverEdge:true}));
  assert.equal(offRoute.elapsedMs,null);
  assert.equal(offRoute.invalid?.gateId,gate.id);
  assert.equal(offRoute.recoveredGates.length,0);
}
assert.equal(grazes,308);assert.equal(unsafe,308);assert.equal(strict,308);
console.log('PASS all Jinámar internal controls: '+grazes+' bounded edge crossings recovered, '+unsafe+' excessive bypasses rejected, '+strict+' strict/online passages unchanged.');
