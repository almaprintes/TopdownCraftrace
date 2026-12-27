import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { buildRallyPacenotes, upcomingRallyPacenote, rallyPacenoteTrack, rallyPacenoteArrow } from '../src/game/tracks/rallyPacenotes.js';
import { GRANADILLA_ATOGO_TRACK_ID, isoraGateDistance } from '../src/game/tracks/rallyDrivingProfile.js';

function cumulative(line) {
  const d=[0];
  for(let i=1;i<line.length;i++)d.push(d.at(-1)+Math.hypot(line[i].x-line[i-1].x,line[i].y-line[i-1].y));
  return d;
}
assert.deepEqual(buildRallyPacenotes([],null),[]);
const straight=Array.from({length:400},(_,i)=>({x:i*15,y:Math.sin(i*1.3)*2}));
const straightCum=cumulative(straight);
assert.deepEqual(buildRallyPacenotes(straight,{cum:straightCum,stageFrom:0,stageTo:straightCum.at(-1)}),[]);

const track=JSON.parse(readFileSync('src/game/tracks/library/'+GRANADILLA_ATOGO_TRACK_ID+'/track.json'));
const center=track.centerline;  // Same authored samples as the race progress HUD.
const cum=cumulative(center);
const metrics={cum,stageFrom:isoraGateDistance(center,cum,track.startLine),stageTo:isoraGateDistance(center,cum,track.finishLine)};
const notes=buildRallyPacenotes(center,metrics);
assert.equal(notes.length,28);
assert.ok(notes.every((n,i)=>n.enter>=0&&n.end>n.enter&&(!i||n.enter>notes[i-1].end)));
assert.deepEqual(notes.slice(0,2).map(n=>[n.enter,n.direction,n.severity]),[[430,'right','bend'],[592,'left','hairpin']]);
const pin=notes.find(n=>n.severity==='hairpin'&&n.turnDeg>=135&&n.span125M!==null);
assert.equal(pin.direction,'left');
assert.equal(upcomingRallyPacenote([pin],pin.enter-115,65),null);
assert.deepEqual(upcomingRallyPacenote([pin],pin.enter-111,110),{note:pin,meters:115});
assert.equal(upcomingRallyPacenote([pin],pin.enter-111,30,pin)?.note,pin,'braking must not flash the cue off');
assert.equal(upcomingRallyPacenote([pin],pin.enter+3,110,pin),null);
assert.equal(upcomingRallyPacenote(notes,0,180),null);
assert.equal(upcomingRallyPacenote(notes,6510,180),null);

// Mirror the played route across its horizontal axis: severity/distance
// stay identical and every left becomes a right.
const opposite=buildRallyPacenotes(center.map(p=>({x:p.x,y:-p.y})),{
  cum,stageFrom:isoraGateDistance(center,cum,track.startLine),stageTo:isoraGateDistance(center,cum,track.finishLine),
});
assert.deepEqual(opposite,notes.map(n=>({...n,direction:n.direction==='left'?'right':'left'})));
const route=rallyPacenoteTrack(center,metrics);
const oppositeRoute=rallyPacenoteTrack(center.map(p=>({x:p.x,y:-p.y})),metrics);
for (const [i,note] of notes.entries()) {
  const shape=rallyPacenoteArrow(route,note), flipped=rallyPacenoteArrow(oppositeRoute,opposite[i]);
  for (const [j,p] of shape.line.entries()) {
    assert.ok(Math.abs(p.x-flipped.line[j].x)<.001&&Math.abs(p.y+flipped.line[j].y)<.001);
  }
  const [a,tip,b]=shape.head;
  const before=route.at(note.end+1),after=route.at(note.end+5);
  assert.ok((2*tip.x-a.x-b.x)*(after.x-before.x)+(2*tip.y-a.y-b.y)*(after.y-before.y)>0,
    'the arrowhead points down the real exit, not a local left/right icon');
  const m=note.enter-10,position=route.at(m);
  const nearest=center.reduce((best,p,j)=>{
    const d=(position.x-p.x)**2+(position.y-p.y)**2;
    return d<best.d?{d,j}:best;
  },{d:Infinity,j:0}).j;
  assert.ok(Math.abs(route.project(position.x,position.y,nearest)-m)<.01,
    'the on-road anchor projects continuously between authored nodes');
}
console.log('Atogo pacenotes: 28 playable bends, mirrored direction and speed-aware warning verified');
