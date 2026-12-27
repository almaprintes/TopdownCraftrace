import assert from 'node:assert/strict';
import {advanceStageArrowMorph,blendStageArrowShape} from '../src/game/ui/rallyArrowMorph.js';

const rotation=(p,theta)=>({x:p.x*Math.cos(theta)-p.y*Math.sin(theta),y:p.x*Math.sin(theta)+p.y*Math.cos(theta)});
const arrow=(theta,curve=0)=>{
  const line=Array.from({length:17},(_,i)=>rotation({x:curve*(i/16)**2,y:26-i*52/16},theta));
  const tip=line.at(-1),wings=[{x:curve-8,y:-14},{x:curve,y:-26},{x:curve+8,y:-14}].map(p=>rotation(p,theta));
  return {line,head:[wings[0],tip,wings[2]]};
};
const maxDelta=(a,b)=>Math.max(...a.line.map((p,i)=>Math.hypot(p.x-b.line[i].x,p.y-b.line[i].y)),...a.head.map((p,i)=>Math.hypot(p.x-b.head[i].x,p.y-b.head[i].y)));
const a=arrow(0),b=arrow(Math.PI);
const halfway=blendStageArrowShape(a,b,.5);
assert.ok(Math.hypot(halfway.line[0].x-halfway.line.at(-1).x,halfway.line[0].y-halfway.line.at(-1).y)>51.9,'opposite direction cannot collapse');
assert.deepEqual(halfway.line.at(-1),halfway.head[1],'head follows the line');
let frame=advanceStageArrowMorph(null,a,0,0);
assert.equal(frame.shape,a);
frame=advanceStageArrowMorph(frame,b,1,16.67);
assert.notEqual(frame.shape,a);assert.notEqual(frame.shape,b);
assert.ok(maxDelta(a,frame.shape)<maxDelta(a,b)*.4,'first transition must not snap');
assert.ok(frame.presence>0&&frame.presence<1);
for(let time=33.34;time<=700;time+=16.67)advanceStageArrowMorph(frame,b,1,time);
assert.equal(frame.shape,b);assert.equal(frame.presence,1);
let frames=0,worstRatio=0;
for(const fps of [30,60,120]){
  frame=null;
  let target=arrow(0),now=0;
  for(let i=0;i<fps*10;i++){
    now+=1000/fps;
    const prev=frame?.shape;
    if(i%Math.max(1,Math.round(fps*.095))===0)target=arrow(Math.sin(i/fps*2.7)*Math.PI,19*Math.sin(i/fps*4));
    frame=advanceStageArrowMorph(frame,target,(Math.sin(i/fps)+1)/2,now);
    const all=[...frame.shape.line,...frame.shape.head];
    assert.ok(all.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)));
    assert.deepEqual(frame.shape.line.at(-1),frame.shape.head[1]);
    if(prev&&prev!==target){
      const direct=maxDelta(prev,target);
      if(direct>1){
        const ratio=maxDelta(prev,frame.shape)/direct;
        worstRatio=Math.max(worstRatio,ratio);
        assert.ok(ratio<.65,'retarget transition must not snap');
      }
    }
    frames++;
  }
}
console.log('PASS rally arrow morph:',frames,'moving frames; max step ratio',worstRatio.toFixed(3));

