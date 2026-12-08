import { pxToMeters, metersToPx } from '../cars/speedUnits.js';

const STEP_M = 2;
const HALF_CHORD_M = 6;
const DEG = 180 / Math.PI;
const angleDifference = (a,b) => Math.atan2(Math.sin(b-a),Math.cos(b-a)) * DEG;

// Work in metres on the playable centreline, never on the backdrop. A
// moving chord rejects digitizing noise before grouping changes of heading.
export function buildRallyPacenotes(center,metrics) {
  const { cum,stageFrom,stageTo } = metrics ?? {};
  if (!(center?.length >= 2) || cum?.length !== center.length ||
      !Number.isFinite(stageFrom) || !(stageTo > stageFrom)) return [];
  const length = pxToMeters(stageTo-stageFrom);
  let idx = 0;
  const pointAt = (meters) => {
    const d = stageFrom + metersToPx(meters);
    while (idx < cum.length-2 && d > cum[idx+1]) idx++;
    const [a,b] = [center[idx],center[idx+1]];
    const t = Math.max(0, Math.min(1, (d-cum[idx]) / Math.max(1e-6,cum[idx+1]-cum[idx])));
    return [(a.x ?? a[0]) + t*((b.x ?? b[0])-(a.x ?? a[0])),
            (a.y ?? a[1]) + t*((b.y ?? b[1])-(a.y ?? a[1]))];
  };
  const points = [];
  for (let m=0;m<=length;m+=STEP_M) points.push(pointAt(m));
  const half = HALF_CHORD_M / STEP_M;
  const headings = [];
  for (let i=0;i<points.length;i++){
    const [a,b] = [points[Math.max(0,i-half)],points[Math.min(points.length-1,i+half)]];
    headings.push(Math.atan2(b[1]-a[1],b[0]-a[0]));
  }

  const notes = [];
  let bend = null;
  const finish = () => {
    if (!bend) return;
    if (bend.total >= 31 && bend.peak >= 0.85 && bend.end-bend.enter >= 6) {
      // Phaser world y points down: increasing heading means a right turn.
      const severity = bend.total >= 136 && bend.peak >= 2.2 ? 'hairpin'
        : bend.total >= 78 || bend.peak >= 2.8 ? 'tight' : 'bend';
      notes.push({enter:bend.enter,end:bend.end,direction:bend.sign>0?'right':'left',severity});
    }
    bend = null;
  };
  for (let i=1;i<headings.length;i++) {
    const turn = angleDifference(headings[i-1],headings[i]);
    const m=i*STEP_M, magnitude=Math.abs(turn), sign=Math.sign(turn);
    if (bend && (m-bend.end > 8 || (magnitude>=1 && bend.sign!==sign))) finish();
    if (magnitude<1) continue;
    if (!bend) bend={sign,enter:m-STEP_M,total:0,peak:0,end:m};
    bend.end=m;
    bend.total+=magnitude;
    bend.peak=Math.max(bend.peak,magnitude/STEP_M);
  }
  finish();
  return notes;
}

// Called with the existing HUD progress. No extra position search or timer.
export function upcomingRallyPacenote(notes,meters,kmh,held=null) {
  if (!notes?.length || !Number.isFinite(meters) || !Number.isFinite(kmh)) return null;
  let lo=0, hi=notes.length;
  while (lo<hi) {
    const mid=(lo+hi)>>1;
    if (notes[mid].enter < meters-2) lo=mid+1; else hi=mid;
  }
  const note=notes[lo];
  if (!note) return null;
  const distance=Math.max(0,note.enter-meters);
  const speed=Math.max(0,kmh)/3.6;
  const extra=note.severity==='hairpin'?1.3:note.severity==='tight'?0.75:0;
  const lead=Math.min(175,Math.max(28,speed*(2.9+extra)));
  if (distance>lead && !(held===note && distance<=175)) return null;
  return {note,meters:Math.ceil(distance/5)*5};
}
