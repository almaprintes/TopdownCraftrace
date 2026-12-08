import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { buildRallyPacenotes, upcomingRallyPacenote } from '../src/game/tracks/rallyPacenotes.js';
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
const notes=buildRallyPacenotes(center,{
  cum,stageFrom:isoraGateDistance(center,cum,track.startLine),stageTo:isoraGateDistance(center,cum,track.finishLine),
});
assert.equal(notes.length,28);
assert.ok(notes.every((n,i)=>n.enter>=0&&n.end>n.enter&&(!i||n.enter>notes[i-1].end)));
assert.deepEqual(notes.slice(0,2).map(n=>[n.enter,n.direction,n.severity]),[[430,'right','bend'],[592,'left','tight']]);
const pin=notes.find(n=>n.severity==='hairpin');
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
console.log('Atogo pacenotes: 28 playable bends, mirrored direction and speed-aware warning verified');
