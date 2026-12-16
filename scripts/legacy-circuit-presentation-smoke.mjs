import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {buildTrackRibbon} from '../src/game/tracks/TrackBuilder.js';
import {LEGACY_CIRCUIT_IDS,isLegacyCircuit,legacyStripeSegments,ensureLegacyMaterial} from '../src/game/tracks/legacyCircuitPresentation.js';

function inPoly(x,y,poly){
  let inside=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const a=poly[i],b=poly[j];
    if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)inside=!inside;
  }
  return inside;
}
function asphalt(geom){
  const n=geom.cellSize;
  return (x,y)=>geom.cells.get(`${Math.floor(x/n)},${Math.floor(y/n)}`)?.polys.some(poly=>inPoly(x,y,poly))===true;
}
const v=await createServer({appType:'custom',server:{middlewareMode:true,ws:false},optimizeDeps:{noDiscovery:true,include:[]}});
try{
  const {createTrack}=await v.ssrLoadModule('/src/game/tracks/trackRegistry.js');
  const {PUBLISHED_TRACK_IDS}=await v.ssrLoadModule('/src/game/tracks/trackUnlocks.js');
  assert.ok(PUBLISHED_TRACK_IDS.every(id=>!isLegacyCircuit(id)),'no published circuit or rally uses restored procedural art');
  for(const id of LEGACY_CIRCUIT_IDS){
    const t=createTrack(id),g=buildTrackRibbon(t),test=asphalt(g);
    const center=JSON.stringify(g.center),left=JSON.stringify(g.left),right=JSON.stringify(g.right);
    const segments=legacyStripeSegments(g,test);
    assert.ok(segments.length>=g.center.length*1.65,id+' retains both lines on almost all of the ribbon');
    assert.ok(segments.some(s=>s.curb),id+' has marked bends');
    for(const s of segments){
      const on=p=>test(p.x,p.y);
      assert.ok(on(s.a)&&on(s.b)&&test((s.a.x+s.b.x)*.5,(s.a.y+s.b.y)*.5),id+' stripe on real asphalt');
      if(s.curb)assert.ok(on(s.innerA)&&on(s.innerB),id+' curb on real asphalt');
    }
    assert.equal(JSON.stringify(g.center),center); assert.equal(JSON.stringify(g.left),left);assert.equal(JSON.stringify(g.right),right);
  }
  const created=new Map();
  const scene={trackKey:'f1-imola',textures:{exists:key=>created.has(key),createCanvas(key,w,h){
    const tex={w,h,getContext:()=>({fillRect(){}}),refresh(){this.ready=true}};
    created.set(key,tex);return tex;
  }}};
  for(const key of ['grass','off','asphalt']){
    assert.ok(ensureLegacyMaterial(scene,key));
    assert.deepEqual([created.get(key).w,created.get(key).h,created.get(key).ready],[256,256,true]);
  }
  console.log('PASS',LEGACY_CIRCUIT_IDS.length,'legacy ribbons, painted lines contained in original asphalt; 256px local tiles; published circuits untouched');
}finally{await v.close();}
