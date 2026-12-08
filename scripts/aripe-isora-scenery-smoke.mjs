import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gradeIsoraSceneryPixels as paint} from '../src/game/tracks/isoraSceneryGrade.js';

const w=120,h=85;
const src=new Uint8ClampedArray(w*h*4);
const idx=(x,y)=>(y*w+x)*4;
const objects=[
  [15,11,45,32,[162,91,62,255]],
  [72,53,102,72,[207,207,197,255]],
];
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const p=idx(x,y),block=objects.find(([x0,y0,x1,y1])=>x>=x0&&x<x1&&y>=y0&&y<y1);
  const noise=(x*13+y*3)%17-8;
  src.set(block?.[4]??[73+noise,79+noise,63+noise,255],p);
}
const alphaCell=idx(8,9)+3;
src[alphaCell]=65;
const result=paint(src.slice(),w,h);
assert.equal(result.length,src.length);
assert.equal(result[alphaCell],65);
const red=(x,y)=>{const p=idx(x,y);return result[p]>result[p+1]+43;};
const white=(x,y)=>{const p=idx(x,y);return result[p]+result[p+1]+result[p+2]>490;};
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const inside=(n)=>{const [a,b,c,d]=objects[n];return x>=a&&x<c&&y>=b&&y<d;};
  assert.equal(red(x,y),inside(0),`roof footprint at ${x},${y}`);
  assert.equal(white(x,y),inside(1),`masonry footprint at ${x},${y}`);
}
const range=(data)=>{let lo=255,hi=0;for(let x=55;x<66;x++){let v=data[idx(x,42)];lo=Math.min(lo,v);hi=Math.max(hi,v);}return hi-lo;};
assert.ok(range(result)<range(src)*.60,'aerial texture replaced with flat paint fills');
const edge=src.slice(0,4);
assert.deepEqual(result.slice(0,4),paint(edge));
const read=(path)=>readFileSync(path,'utf8');
const loader=read('src/game/tracks/isoraPhotoTiles.js');
assert.match(loader,/ix\*photos\.size\+offset-.30,iy\*photos\.size\+offset-.30/);
assert.match(loader,/setDisplaySize\(photos\.size\+\.60,photos\.size\+\.60\)/);
assert.doesNotMatch(read('src/game/studio/isoraTrackStudioReference.js'),/style:\s*['"]rally/);
console.log('PASS Aripe cel-painted scenery: original dimensions, alignment, footprints and Studio reference.');
