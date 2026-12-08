import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildTrackRibbon} from '../src/game/tracks/TrackBuilder.js';
import {makeIsoraAsphaltSections,paintIsoraAsphaltChunks} from '../src/game/tracks/isoraAsphalt.js';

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
assert.match(view,/paintIsoraAsphaltChunks\(scene,scene.track.geom\)/);
assert.match(view,/mountIsoraPhotoTiles\(scene/);
const racePass=readFileSync('src/game/scenes/RaceSurfaceLongitudinalScene.js','utf8');
assert.ok(racePass.indexOf('if(this._isoraBackdropActive)return;')<racePass.indexOf('const edgeLine = this.add.graphics()'));
console.info('PASS Aripe: opaque rally asphalt, paint, inside kerbs, scenery-only runout and Track Studio geometry.');
