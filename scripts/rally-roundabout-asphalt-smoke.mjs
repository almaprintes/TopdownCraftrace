import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildTrackRibbon} from '../src/game/tracks/TrackBuilder.js';
import {prepareRallyCurveTrack} from '../src/game/tracks/rallyCurveContinuity.js';
import {makeIsoraAsphaltSections,isoraRoundaboutVisualRange,paintIsoraRoundaboutUnion} from '../src/game/tracks/isoraAsphalt.js';

const directory='src/game/tracks/library/rally-laguna-boqueron-valle-guerra';
const track=JSON.parse(readFileSync(directory+'/track.json'));
const arcadeWidth=JSON.parse(readFileSync(directory+'/arcade-width.json'));
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
for(const [key,t,a] of [['normal',track,null],['arcade',prepareRallyCurveTrack(track),arcadeWidth]]) {
  const geom=buildTrackRibbon({...t,arcadeWidth:a});
  const range=isoraRoundaboutVisualRange(makeIsoraAsphaltSections(geom),t);
  assert.ok(range);
  assert.ok(range.x2-range.x1<1200&&range.y2-range.y1<700,'Bounded local mobile texture');
  let path=[],tri=[],unions=[];
  const ctx={
    save(){},restore(){},beginPath(){path=[];},
    moveTo(x,y){tri=[[x,y]];},
    lineTo(x,y){tri.push([x,y]);},
    closePath(){assert.ok(cross(...tri)>=-1e-8,'Consistent nonzero winding');path.push(tri);},
    fill(rule){assert.equal(rule,'nonzero');unions.push(path);},
    createLinearGradient(){return{addColorStop(){}};}
  };
  paintIsoraRoundaboutUnion(ctx,range.local,range.formerEdge);
  assert.equal(unions.length,range.formerEdge?7:5);
  const contains=(path,p)=>path.some(t=>cross(t[0],t[1],p)>=-1e-7&&cross(t[1],t[2],p)>=-1e-7&&cross(t[2],t[0],p)>=-1e-7);
  const asphalt=unions.at(-1),border=unions.at(-3),interior=unions.at(-2);
  const centres=range.local.slice(1,-1).map(s=>[(s.left[0]+s.right[0])/2,(s.left[1]+s.right[1])/2]);
  assert.ok(centres.every(p=>contains(asphalt,p)&&contains(border,p)&&contains(interior,p)),
    'All centres are inside the inner asphalt, not exposed to a shoulder or edge line from another traversal');
  const island=track.meta.mandatoryTurns[0].forbiddenInterior;
  const islandPoints=[];
  for(let i=0;i<36;i++){const angle=i/36*Math.PI*2;islandPoints.push([island.x+72*Math.cos(angle),island.y+72*Math.sin(angle)]);}
  assert.ok(islandPoints.every(p=>!unions.slice(-5).some(polygon=>contains(polygon,p))),
    'Original forbidden island remains unpaved; only the existing gravel feather can approach it');
  console.info('PASS',key,range.local.length,'sections,',range.x2-range.x1,range.y2-range.y1,'texture,',centres.length,'road centres and 36 island tests.');
}
const aripe=JSON.parse(readFileSync('src/game/tracks/library/rally-isora-aripe-chio/track.json'));
assert.equal(isoraRoundaboutVisualRange(makeIsoraAsphaltSections(buildTrackRibbon(aripe)),aripe),null,
  'No roundabout-specific paint for other stages');
console.info('PASS roundabout asphalt union, exact geometry and other stages unaffected');
