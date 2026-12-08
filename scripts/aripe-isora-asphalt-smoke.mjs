import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildTrackRibbon} from '../src/game/tracks/TrackBuilder.js';
import {makeIsoraAsphaltSections,paintIsoraAsphaltChunks} from '../src/game/tracks/isoraAsphalt.js';

const track=JSON.parse(readFileSync('src/game/tracks/library/rally-isora-aripe-chio/track.json','utf8'));
const geom=buildTrackRibbon(track);
const stock=makeIsoraAsphaltSections(geom);
const edited=makeIsoraAsphaltSections(geom,{edited:true});
assert.ok(stock.length>4000);
assert.deepEqual(stock[0].a,[0,0,0,0]);
assert.deepEqual(stock.at(-1).a,[0,0,0,0]);
assert.ok(stock[3].a[1]>0&&stock[3].a[1]<stock[7].a[1]);
assert.equal(stock[20].a[1],.56);
assert.equal(edited[20].a[1],.86);
for(let i=0;i<stock.length;i++){
  const s=stock[i];
  assert.deepEqual(s.pts[0],geom.left[i]);
  assert.deepEqual(s.pts[3],geom.right[i]);
  assert.equal(s.a[0],0);
  assert.equal(s.a[3],0);
  assert.ok(s.a.every(a=>a>=0&&a<=.56));
}
assert.deepEqual(stock,makeIsoraAsphaltSections(geom),'Aggregate is repeatable');
const shifted=structuredClone(track);
shifted.trackWidth=210;
shifted.centerline=shifted.centerline.map(p=>({...p,x:p.x+24}));
const shiftedGeom=buildTrackRibbon(shifted);
const shiftedSections=makeIsoraAsphaltSections(shiftedGeom,{edited:true});
assert.deepEqual(shiftedSections[50].pts[0],shiftedGeom.left[50]);
assert.notDeepEqual(shiftedSections[50].pts[0],stock[50].pts[0]);

function fakeScene(webgl){
  const ops={create:0,triangles:0,gradients:0,rects:0,lines:0,ignored:0};
  const scene={sys:{game:{renderer:{gl:webgl?{}:null}}},add:{graphics:()=>{
    ops.create++;
    return {
      setDepth(){return this;},
      setVisible(){return this;},
      fillStyle(){},fillGradientStyle(){ops.gradients++;},
      fillTriangle(){ops.triangles++;},
      fillRect(){ops.rects++;},
      lineStyle(){ops.lines++;},beginPath(){},moveTo(){},lineTo(){},strokePath(){}
    };
  }},uiCam:{ignore(){ops.ignored++;}}};
  return {scene,ops};
}
for(const webgl of [true,false]){
  const {scene,ops}=fakeScene(webgl);
  const chunks=paintIsoraAsphaltChunks(scene,geom,false);
  assert.equal(chunks.length,Math.ceil((geom.center.length-1)/52));
  assert.equal(ops.triangles,(geom.center.length-1)*6);
  assert.equal(ops.gradients,webgl?ops.triangles:0);
  assert.ok(ops.rects>0&&ops.rects<geom.center.length*2);
  assert.equal(ops.lines,0,'Photo markings are not painted twice');
  assert.equal(ops.ignored,chunks.length);
  for(const c of chunks)assert.ok(c.x2>c.x1&&c.y2>c.y1);
}
const preview=fakeScene(true);
paintIsoraAsphaltChunks(preview.scene,shiftedGeom,true);
assert.ok(preview.ops.lines>0,'Local editor run paints the edited borders');
const view=readFileSync('src/game/tracks/isoraBackdrop.js','utf8');
assert.match(view,/paintIsoraAsphaltChunks\(scene,scene.track.geom,!!scene._isoraStudioTrack\)/);
assert.match(view,/mountIsoraPhotoTiles\(scene/);
console.info('PASS Aripe asphalt: feathered ends and shoulders, PNOA markings retained, authored edit borders, bounded graphics and Canvas fallback.');

const racePass=readFileSync('src/game/scenes/RaceSurfaceLongitudinalScene.js','utf8');
assert.ok(racePass.indexOf('if(this._isoraBackdropActive)return;')<racePass.indexOf('const edgeLine = this.add.graphics()'));
