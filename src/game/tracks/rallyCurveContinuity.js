import {METERS_PER_PX} from '../cars/speedUnits.js';

export const RALLY_CURVE_REVISION = 'arcade-curve-continuity-v1';
export const RALLY_CURVE_LIMIT_M = 0.82;
const STEP_M = 1.65;
const STAGE_LIMITS_M = Object.freeze({'rally-isora-cueva-polvo':1.15});
const AUTHORED_ATOGO = new Set(['rally-granadilla-atogo','rally-adeje-atogo']);
// Symmetric, finite Gaussian-like weights over ±8.25 m. A real straight
// remains a straight; short changes of tangent are spread over nearby points.
const WEIGHTS = [1, 4, 11, 24, 40, 48, 40, 24, 11, 4, 1];
const WEIGHT_SUM = 208;
const quantize = value => Math.round(value * 1000) / 1000;
const clamp = (x, min, max) => Math.max(min, Math.min(max, x));

function point(p, w) {
  return Array.isArray(p) ? {x:p[0], y:p[1], width:w}
    : {x:p.x, y:p.y, width:p.width ?? w};
}

export function surveyedRallyCurveAnchors(track) {
  return [track.startLine,...(track.checkpoints??[]),track.finishLine].filter(g=>g?.a&&g?.b)
    .map(g=>({x:(g.a.x+g.b.x)/2,y:(g.a.y+g.b.y)/2}));
}

export function prepareRallyCurveTrack(track, limitMeters = STAGE_LIMITS_M[track?.meta?.trackId] ?? RALLY_CURVE_LIMIT_M) {
  // Retain the three routes that already have surveyed curve corrections, plus
  // any true Bézier-authored stage. Only this race's working copy is changed.
  if(track?.closed !== false || track.trackShape || track.meta?.curveBlend ||
      AUTHORED_ATOGO.has(track.meta?.trackId) ||
      !Array.isArray(track.centerline) || track.centerline.length < 24 ||
      !Number.isFinite(limitMeters) || limitMeters <= 0) return track;
  const source = track.centerline.map(p => point(p, track.trackWidth));
  const stations = [0];
  for(let i=1;i<source.length;i++) {
    const a=source[i-1], b=source[i];
    stations.push(stations[i-1] + Math.hypot(b.x-a.x,b.y-a.y));
  }
  const total = stations.at(-1), step = STEP_M/METERS_PER_PX;
  if(!Number.isFinite(total) || total < 20*step) return track;
  // Interpolate the surveyed line by arc length. Sampling
  // spacing is smaller than the road width, including at the tightest bends.
  let cursor=1;
  const at=d=>{
    while(cursor+1<source.length && stations[cursor]<d) cursor++;
    while(cursor>1 && stations[cursor-1]>d) cursor--;
    const a=source[cursor-1], b=source[cursor];
    const t=clamp((d-stations[cursor-1])/Math.max(1e-8,stations[cursor]-stations[cursor-1]),0,1);
    return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,width:a.width+(b.width-a.width)*t};
  };
  const n=Math.ceil(total/step), spacing=total/n;
  const gates = track.rallyCurveAnchors ?? surveyedRallyCurveAnchors(track);
  const samples = Array.from({length:n+1},(_,i)=>at(i*spacing));
  const cap=limitMeters/METERS_PER_PX;
  const centerline=samples.map((p,i)=>{
    let dx=0,dy=0;
    for(let k=0;k<WEIGHTS.length;k++){
      const q=samples[clamp(i+k-5,0,n)];
      dx+=(q.x-p.x)*WEIGHTS[k]; dy+=(q.y-p.y)*WEIGHTS[k];
    }
    dx/=WEIGHT_SUM; dy/=WEIGHT_SUM;
    const distToEnd=Math.min(i,n-i)*spacing;
    let distToGate=Infinity;
    for(const g of gates) distToGate=Math.min(distToGate,Math.hypot(p.x-g.x,p.y-g.y));
    const u=clamp((Math.min(distToEnd,distToGate)-1.2/METERS_PER_PX)/(5/METERS_PER_PX),0,1);
    // Soft bound, to avoid a secondary corner where the cap begins.
    const blend=u*u*(3-2*u)/Math.sqrt(1+(dx*dx+dy*dy)/(cap*cap));
    return {x:quantize(p.x+dx*blend),y:quantize(p.y+dy*blend),width:quantize(p.width)};
  });
  return {...track,centerline,meta:{...track.meta,curveBlend:{revision:RALLY_CURVE_REVISION,edgeBlendM:Math.min(.9,limitMeters)}}};
}
