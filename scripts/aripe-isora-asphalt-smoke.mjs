import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildTrackRibbon} from '../src/game/tracks/TrackBuilder.js';
import {makeIsoraAsphaltSections,paintIsoraAsphaltChunks,isoraLaneMarkingRuns} from '../src/game/tracks/isoraAsphalt.js';

const track=JSON.parse(readFileSync('src/game/tracks/library/rally-isora-aripe-chio/track.json','utf8'));
const geom=buildTrackRibbon(track);
const stock=makeIsoraAsphaltSections(geom),count=geom.center.length;
const head=stock.findIndex(s=>s.d===0);
assert.ok(head>0&&stock.length>count);
for(let i=0;i<count;i++){
  const s=stock[i+head];
  assert.deepEqual(s.left,geom.left[i]);
  assert.deepEqual(s.right,geom.right[i]);
}
assert.ok(stock[0].d<=-720&&stock.at(-1).d>=stock[head+count-1].d+720);
assert.ok(stock.every(s=>s.tone>=37&&s.tone<=47));
assert.ok(stock.some(s=>s.inside===1)&&stock.some(s=>s.inside===-1));
assert.ok(stock.filter(s=>s.inside).length<stock.length/3,'Kerbs highlight bends, not full stage');
assert.deepEqual(stock,makeIsoraAsphaltSections(geom),'Aggregate is repeatable');
const shifted=structuredClone(track);
shifted.trackWidth=210;
shifted.centerline=shifted.centerline.map(p=>({...p,x:p.x+24}));
const shiftedGeom=buildTrackRibbon(shifted),edited=makeIsoraAsphaltSections(shiftedGeom);
const editStart=edited.findIndex(s=>s.d===0);
assert.deepEqual(edited[editStart+20].left,shiftedGeom.left[20]);
assert.notDeepEqual(edited[editStart+20].left,stock[head+20].left);

const paints=new Map();
let triangles=0,ignored=0;
const g={
  setDepth(){return this;},setVisible(){return this;},
  fillStyle(color,alpha){if(!paints.has(color))paints.set(color,new Set());paints.get(color).add(alpha);},
  fillTriangle(...p){assert.equal(p.length,6);assert.ok(p.every(Number.isFinite));triangles++;},
  fillRect(...p){assert.ok(p.every(Number.isFinite));}
};
const chunks=paintIsoraAsphaltChunks({add:{graphics:()=>g},uiCam:{ignore(){ignored++;}}},geom);
assert.equal(chunks.length,Math.ceil((stock.length-1)/52));
assert.equal(ignored,chunks.length);
assert.ok(triangles>=12*(stock.length-1)&&triangles<22*(stock.length-1));
assert.deepEqual([...paints.get(0x25262a)],[1],'Dark asphalt fully covers the orthophoto');
assert.ok(paints.has(0xb13830)&&paints.has(0xeee7d9),'Alternating inside kerbs');
assert.ok(paints.has(0x8c8170)&&paints.has(0xb7b7ad),'Shoulder and centre paint');
for(const c of chunks)assert.ok(c.x2>c.x1&&c.y2>c.y1);
const view=readFileSync('src/game/tracks/isoraBackdrop.js','utf8');
assert.match(view,/paintIsoraAsphaltChunks\(scene,scene.track.geom,track\)/);
assert.match(view,/mountIsoraPhotoTiles\(scene/);
const racePass=readFileSync('src/game/scenes/RaceSurfaceLongitudinalScene.js','utf8');
assert.ok(racePass.indexOf('if(this._isoraBackdropActive)return;')<racePass.indexOf('const edgeLine = this.add.graphics()'));
console.info('PASS Aripe: opaque rally asphalt, paint, inside kerbs, scenery-only runout and Track Studio geometry.');

// Georeferenced first apex: the old centre cut across the outside 2.4 m
// high of the lane centre. Keep the two PNOA-marked edges on the paved turn.
const nearest=(x,y)=>geom.center.reduce((a,b)=>Math.hypot(a.x-x,a.y-y)<Math.hypot(b.x-x,b.y-y)?a:b);
const apex=nearest(50700+390/.6,58800+306/.6);
assert.ok(Math.hypot(apex.x-(50700+390/.6),apex.y-(58800+306/.6))<6);
assert.ok(apex.width>191&&apex.width<207);
const nextBend=nearest(50700+565/.6,60050+390/.6);
assert.ok(Math.hypot(nextBend.x-(50700+565/.6),nextBend.y-(60050+390/.6))<7);
assert.ok(nextBend.width>147&&nextBend.width<159);

const {gradeIsoraSceneryPixels}=await import('../src/game/tracks/isoraSceneryGrade.js');
const raw=new Uint8ClampedArray([80,103,63,255,170,140,99,255,207,207,207,230,92,92,92,255]);
const graded=gradeIsoraSceneryPixels(raw.slice());
assert.ok(graded[1]-graded[0]>raw[1]-raw[0]&&graded[4]-graded[6]>raw[4]-raw[6]);
assert.equal(graded[8],graded[9]);
assert.equal(graded[9],graded[10],'Neutral rooftops stay neutral');
assert.deepEqual(Array.from(graded).filter((_,i)=>i%4===3),[255,255,230,255]);
assert.match(view,/style:'rally'/);
const editorRef=readFileSync('src/game/studio/isoraTrackStudioReference.js','utf8');
assert.doesNotMatch(editorRef,/style:'rally'/,'Track Studio still receives the raw aerial reference');
console.info('PASS Aripe: registered apex widths and separable scenery grading with original Track Studio reference.');

// Route-wide PNOA registration. The old chord near the house left an
// entire length of the real bend visible beside the playable road.
assert.equal(track.meta.roadAlignment,'PNOA route-wide v2');
const houseBend=nearest(57790,57666);
assert.ok(Math.hypot(houseBend.x-57790,houseBend.y-57666)<21);
assert.ok(houseBend.width>91&&houseBend.width<127);
const rural=geom.center.filter(p=>p.width<120).length;
const widened=geom.center.filter(p=>p.width>159).length;
assert.ok(rural>geom.center.length*.20&&widened>geom.center.length*.06,
  'The whole route uses local pavement widths rather than a fixed ribbon');
let invertedEdges=0;
for(let i=1;i<geom.center.length;i++){
  const p=geom.center[i],q=geom.center[i-1];
  if([geom.left,geom.right].some(e=>
    (e[i][0]-e[i-1][0])*(p.x-q.x)+(e[i][1]-e[i-1][1])*(p.y-q.y)<0))invertedEdges++;
}
assert.ok(invertedEdges<geom.center.length*.007,'Short joins do not leave a folded road on hard bends');
console.info('PASS Aripe: former house-curve shortcut corrected, route-wide width fitting and stable joins.');

const laneTags=isoraLaneMarkingRuns(stock);
const widthOf=s=>Math.hypot(s.right[0]-s.left[0],s.right[1]-s.left[1])*.185/3.6;
assert.ok(stock.some((s,i)=>widthOf(s)<5&&!laneTags[i]),'Narrow sections have no centre markings');
assert.ok(stock.some((s,i)=>widthOf(s)>7&&laneTags[i]),'Two-lane sections still show markings');
assert.ok(stock.every((s,i)=>widthOf(s)>=6.4||!laneTags[i]));
const pinch=(widths)=>widths.map((w,i)=>({d:i*90,left:[0,i*90],right:[w,i*90]}));
const tags=isoraLaneMarkingRuns(pinch([144,144,144,127,99,127,144,144,144,144,110]));
assert.ok(tags[0]&&tags[2]&&tags[3]&&tags[6]&&tags[9], 'Mark long stretches of two lanes');
assert.ok(!tags[4]&&!tags[5]&&!tags[10]&&tags[2]!==tags[6], 'Interrupt the centre line before a pinch point');
console.info('PASS Aripe: intermittently narrow sections use full-width asphalt without lane paint.');

const tileRuntime=readFileSync('src/game/tracks/isoraPhotoTiles.js','utf8');
assert.match(tileRuntime,/style==='rally'\?createIsoraSceneryClient\(\):null/);
assert.match(tileRuntime,/ISORA_PHOTO_TILE_LIMIT=6/);
assert.match(tileRuntime,/t\.cancelPaint\?\.\(\)/);
const sceneryClient=readFileSync('src/game/tracks/isoraSceneryClient.js','utf8');
assert.match(sceneryClient,/new Worker\(new URL\('\.\/isoraSceneryWorker\.js',import\.meta\.url\)/);
const sceneryWorker=readFileSync('src/game/tracks/isoraSceneryWorker.js','utf8');
assert.match(sceneryWorker,/new OffscreenCanvas\(bitmap\.width,bitmap\.height\)/);
assert.match(sceneryWorker,/bitmap\.close\(\)/);
console.info('PASS Aripe: bounded, cancellable illustrated tiles processed off the race thread.');
