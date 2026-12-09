import assert from 'node:assert/strict';
import {buildTrackRibbon} from '../src/game/tracks/TrackBuilder.js';
import {arcadePortableKeys, arcadeRibbonKey, arcadeSideFractions, ARCADE_RIBBON_VERSION} from '../src/game/tracks/arcadeRibbonWidth.js';
import {makeIsoraAsphaltSections,isoraAuthorLaneMarkings} from '../src/game/tracks/isoraAsphalt.js';
import {widenAllRaceGates} from '../src/game/tracks/raceGateWidth.js';

const t={centerline:Array.from({length:50},(_,i)=>({x:i*49,y:0,width:140})),closed:false,trackWidth:140,grassMargin:28};
const a=buildTrackRibbon(t),left=[[0,a.center.length-1,0]];
const opts={version:ARCADE_RIBBON_VERSION,ribbonKey:arcadeRibbonKey(a.center),left,right:[]};
const b=buildTrackRibbon({...t,arcadeWidth:opts});
assert.deepEqual(b.center,a.center);
assert.deepEqual(b.left,a.left);
assert(b.right.every((p,i)=>p[0]===a.right[i][0]&&p[1]===-87.5)); // One-sided protection.
assert(b.grass.right.every(p=>p[1]===-115.5));
const point={x:875,y:-80};
const cell=(g,p)=>g.cells.get(`${Math.floor(p.x/g.cellSize)},${Math.floor(p.y/g.cellSize)}`);
const contains=(g,p)=>cell(g,p)?.polys.some(q=>p.x>=q[0].x&&p.x<=q[2].x&&p.y>=q[1].y&&p.y<=q[0].y)??false;
assert(!contains(a,point)&&contains(b,point)); // Width affects physics surface, not only art.
const sections=makeIsoraAsphaltSections(b);
assert(sections.every(s=>s.paintLeft[1]===70&&s.paintRight[1]===-70)); // No moved centre paint.
assert.deepEqual(isoraAuthorLaneMarkings(sections,b,t),isoraAuthorLaneMarkings(makeIsoraAsphaltSections(a),a,t));
const gate={a:{x:880,y:-70},b:{x:880,y:70},normal:{x:1,y:0}};
const gg=widenAllRaceGates({...t,startLine:gate,finishLine:gate},b,{preserveCenter:true}).finishLine;
assert(gg.a.y===-gg.b.y&&gg.a.y<-87.5&&gg.normal===gate.normal);
for(const arcadeWidth of [{...opts,ribbonKey:'stale'},{...opts,left:[[0,999999,0]]},{...opts,left:[[0,8,50],[8,9,50]]}]){
  const built=buildTrackRibbon({...t,arcadeWidth});
  assert.equal(built.originalEdges,undefined);
  assert.deepEqual(built.left,a.left);
  assert.deepEqual(built.right,a.right);
}
const portableProfile={...opts,portableKeys:arcadePortableKeys(a.center)};
const fewUlps=a.center.map(p=>({...p,x:p.x+1e-10}));
assert.notEqual(arcadeRibbonKey(fewUlps),portableProfile.ribbonKey);
assert.ok(arcadeSideFractions(portableProfile,fewUlps),'width survives cross-engine float jitter');
const moved=a.center.map((p,i)=>i===8?{...p,x:p.x+1}:p);
assert.equal(arcadeSideFractions(portableProfile,moved),null,'reject a changed ribbon');
assert.equal(buildTrackRibbon({...t,closed:true,arcadeWidth:opts}).originalEdges,undefined);
console.log('Arcade width: one-sided protection, physics, lane paint, gate center and stale-data fallback OK');
