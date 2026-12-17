import { getJinamarVenue } from '../jinamar/nativeVenueData.js';
import { JINAMAR_NATIVE_TRACK, makeJinamarTrack } from '../jinamar/nativeVenue.mjs';
import { isPhotoRallyStage } from './rallyDrivingProfile.js';
import {surveyedRallyCurveAnchors} from './rallyCurveContinuity.js';
import { buildTrackRibbon } from './TrackBuilder.js';
import { METERS_PER_PX } from '../cars/speedUnits.js';
import { IS_PROD_BUILD } from '../buildTarget.js';
import {spawnUpstreamOfFinish} from './imageNativeDriving.js';
import {widenAllRaceGates} from './raceGateWidth.js';
import {makeTenerifeClockwiseTrack,TENERIFE_LEGACY_ID,TENERIFE_CLOCKWISE_ID,CLOSED_CIRCUIT_VARIANTS,makeInvertedClosedTrack} from './trackReverseVariant.js';

import {isStockCarCircuit} from './stockCarCircuitIds.js';
import {classicTrackWidthMultiplier} from './classicRaceFraming.js';

const trackModules = import.meta.glob('./library/*/track.json', { eager: true });
const HAS_REBUILT_CANARIAS=Object.hasOwn(trackModules,'./library/karting-canarias-4096/track.json');
const CANONICAL_SLUGS=Object.freeze({track01:'circuito-atlantico'});

function clone(obj) { return JSON.parse(JSON.stringify(obj)); }
function wrapPi(a){ while(a>Math.PI)a-=Math.PI*2; while(a<-Math.PI)a+=Math.PI*2; return a; }

function normalizeCenterline(centerline, fallbackWidth = 80) {
  if (!Array.isArray(centerline)) return [];
  return centerline.map((p) => {
    if (Array.isArray(p) && p.length >= 2) return { x:Number(p[0]), y:Number(p[1]), width:fallbackWidth };
    if (p && typeof p.x === 'number' && typeof p.y === 'number') return { x:Number(p.x), y:Number(p.y), width:Number.isFinite(Number(p.width)) ? Number(p.width) : fallbackWidth };
    return null;
  }).filter(Boolean);
}
function ensureClosedCenterline(centerline, closed, fallbackWidth) { const out=centerline.map(p=>({...p}));if(!closed||out.length<2)return out;const a=out[0],b=out[out.length-1];if(Math.hypot(a.x-b.x,a.y-b.y)>1)out.push({x:a.x,y:a.y,width:Number(a.width)||fallbackWidth});return out; }
function normalizeDirection(v){ return String(v||'forward').toLowerCase()==='reverse' ? 'reverse' : 'forward'; }
function normalizeExplicitFinishAnchor(anchor){const x=Number(anchor?.x),y=Number(anchor?.y),r=Number(anchor?.r);return [x,y,r].every(Number.isFinite)?{x,y,r}:null;}
function deriveSegmentHint(centerline,index,t=.5){if(!Array.isArray(centerline)||centerline.length<2)return null;const max=centerline.length-2,i=Math.max(0,Math.min(max,Number(index)|0)),a=centerline[i],b=centerline[i+1],vx=b.x-a.x,vy=b.y-a.y;if(Math.hypot(vx,vy)<1)return null;const k=Math.max(.05,Math.min(.95,Number.isFinite(Number(t))?Number(t):.5));return{x:a.x+vx*k,y:a.y+vy*k};}
function projectToSmoothCenter(hint, center){const hx=Number(hint?.x),hy=Number(hint?.y);if(!Number.isFinite(hx)||!Number.isFinite(hy)||!Array.isArray(center)||center.length<2)return null;let best=null;for(let i=0;i<center.length;i++){const a=center[i],b=center[(i+1)%center.length],vx=b.x-a.x,vy=b.y-a.y,len2=vx*vx+vy*vy;if(len2<1e-6)continue;const t=Math.max(0,Math.min(1,((hx-a.x)*vx+(hy-a.y)*vy)/len2)),x=a.x+vx*t,y=a.y+vy*t,d2=(hx-x)**2+(hy-y)**2;if(!best||d2<best.d2)best={x,y,r:Math.atan2(vy,vx),segIndex:i,segT:t,d2};}return best;}
function deriveLongestStraightAnchor(center){if(!Array.isArray(center)||center.length<8)return null;let best=null;for(let i=0;i<center.length;i++){const p=center[(i-3+center.length)%center.length],a=center[i],b=center[(i+1)%center.length],n=center[(i+4)%center.length],r0=Math.atan2(a.y-p.y,a.x-p.x),r1=Math.atan2(b.y-a.y,b.x-a.x),r2=Math.atan2(n.y-b.y,n.x-b.x),len=Math.hypot(b.x-a.x,b.y-a.y);if(len<1)continue;const bend=Math.abs(wrapPi(r1-r0))+Math.abs(wrapPi(r2-r1)),score=len*Math.pow(Math.max(.02,1-bend/Math.PI),5);if(!best||score>best.score)best={score,x:(a.x+b.x)*.5,y:(a.y+b.y)*.5,r:r1,segIndex:i,segT:.5};}return best?{x:best.x,y:best.y,r:best.r,segIndex:best.segIndex,segT:best.segT}:null;}
function makeFinishLineFromAnchor(anchor, trackWidth){const x=Number(anchor?.x),y=Number(anchor?.y),r=Number(anchor?.r);if(!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(r))return null;const half=Math.max(30,Number(trackWidth)*.50),px=-Math.sin(r),py=Math.cos(r);return{a:{x:x-px*half,y:y-py*half},b:{x:x+px*half,y:y+py*half},normal:{x:Math.cos(r),y:Math.sin(r)}};}
function makeSpawnBehindFinish(anchor,distance=120){const x=Number(anchor?.x),y=Number(anchor?.y),r=Number(anchor?.r);if(!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(r))return anchor||{x:400,y:400,r:0};return{x:x-Math.cos(r)*distance,y:y-Math.sin(r)*distance,r};}
function loopMetrics(center){const n=center?.length||0,cum=new Array(n+1).fill(0);for(let i=0;i<n;i++)cum[i+1]=cum[i]+Math.hypot(center[(i+1)%n].x-center[i].x,center[(i+1)%n].y-center[i].y);return{cum,total:cum[n]||1};}
function distanceAtProjection(proj,metrics,center){const i=Math.max(0,Math.min(center.length-1,proj?.segIndex|0)),a=center[i],b=center[(i+1)%center.length];return metrics.cum[i]+Math.hypot(b.x-a.x,b.y-a.y)*Math.max(0,Math.min(1,Number(proj?.segT)||0));}
function pointAtLoopDistance(center,metrics,distance){const total=metrics.total;let d=((distance%total)+total)%total;for(let i=0;i<center.length;i++){const a=center[i],b=center[(i+1)%center.length],seg=Math.hypot(b.x-a.x,b.y-a.y);if(d<=seg||i===center.length-1){const t=seg>1e-6?d/seg:0;return{x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,r:Math.atan2(b.y-a.y,b.x-a.x),width:(Number(a.width)||Number(b.width)||80)};}d-=seg;}return null;}
function makeGateAt(point,width,directionSign=1,safety=.10){if(!point)return null;const r=wrapPi(point.r+(directionSign<0?Math.PI:0)),half=Math.max(30,(Number(width)||80)*(.5+safety)),px=-Math.sin(r),py=Math.cos(r);return{a:{x:point.x-px*half,y:point.y-py*half},b:{x:point.x+px*half,y:point.y+py*half},normal:{x:Math.cos(r),y:Math.sin(r)}};}
function reverseGate(g){if(!g?.a||!g?.b)return g;return{...g,a:{...g.a},b:{...g.b},normal:g.normal?{x:-Number(g.normal.x||0),y:-Number(g.normal.y||0)}:g.normal};}
function normalizeAuthoredCheckpoints(list,direction){if(!Array.isArray(list)||!list.length)return null;const out=list.map(g=>clone(g));return direction==='reverse'?out.reverse().map(reverseGate):out;}
function normalizeCheckpointFractions(value){const src=Array.isArray(value)&&value.length?value:[1/3,2/3],out=src.map(Number).filter(v=>Number.isFinite(v)&&v>0&&v<1).sort((a,b)=>a-b);return out.length?out:[1/3,2/3];}
const TARGET_TRACK_GEOMETRY={};
function rawLoopLength(center){if(!Array.isArray(center)||center.length<2)return 0;let total=0;for(let i=0;i<center.length;i++){const a=center[i],b=center[(i+1)%center.length];total+=Math.hypot(Number(b.x)-Number(a.x),Number(b.y)-Number(a.y));}return total;}
function scaleTrackAuthoring(slug,json,centerline,fallbackWidth){const target=TARGET_TRACK_GEOMETRY[slug];if(!target)return{centerline,trackWidth:fallbackWidth,worldW:Number(json.worldW)||8000,worldH:Number(json.worldH)||5000,grassMargin:Number(json.grassMargin)||120,sampleStepPx:Number(json.sampleStepPx)||12,cellSize:Number(json.cellSize)||400,shoulderPx:Number(json.shoulderPx)||10,startOffset:Number(json.startOffset)||120,authorScale:1,targetLengthMeters:null,targetWidthMeters:null};const rawPx=rawLoopLength(centerline),targetPx=Number(target.lengthMeters)/Math.max(1e-9,METERS_PER_PX),targetWidthPx=Number(target.widthMeters)/Math.max(1e-9,METERS_PER_PX),s=rawPx>1?targetPx/rawPx:1,scalePoint=p=>({...p,x:Number(p.x)*s,y:Number(p.y)*s,width:targetWidthPx});return{centerline:centerline.map(scalePoint),trackWidth:targetWidthPx,worldW:Math.max(1800,(Number(json.worldW)||8000)*s),worldH:Math.max(1400,(Number(json.worldH)||5000)*s),grassMargin:Math.max(targetWidthPx*2.5,(Number(json.grassMargin)||120)*s),sampleStepPx:Math.max(7,(Number(json.sampleStepPx)||12)*s),cellSize:Math.max(targetWidthPx*2.5,(Number(json.cellSize)||400)*s),shoulderPx:Math.max(18,targetWidthPx*.20),startOffset:Math.max(targetWidthPx*.85,(Number(json.startOffset)||120)*s),authorScale:s,targetLengthMeters:Number(target.lengthMeters),targetWidthMeters:Number(target.widthMeters)};}

function buildRegistry(){
  const out={};
  for(const [path,mod] of Object.entries(trackModules)){
    const json=mod?.default??mod;if(!json||typeof json!=='object')continue;
    const m=path.match(/\/library\/([^/]+)\/track\.json$/);if(!m)continue;
    const sourceSlug=m[1],slug=CANONICAL_SLUGS[sourceSlug]||sourceSlug;
    if(IS_PROD_BUILD && (isStockCarCircuit(slug)||slug==='karting-canarias-narrow70'||isPhotoRallyStage(slug)))continue;
    const fallbackWidth=Number(json.trackWidth)||80,isClosed=json.closed!==false;
    const direction=normalizeDirection(json.raceDirection),directionSign=direction==='reverse'?-1:1;
    const widthMultiplier=classicTrackWidthMultiplier(slug,!IS_PROD_BUILD&&isClosed);
    const normalized=normalizeCenterline(json.centerline,fallbackWidth).map(p=>({...p,width:(Number(p.width)||fallbackWidth)*widthMultiplier}));
    const authored=scaleTrackAuthoring(slug,json,normalized,fallbackWidth*widthMultiplier),scaledFallbackWidth=authored.trackWidth;
    // The closed Monte Carlo ribbon already wraps. A duplicated apex at the
    // seam makes the offset sides fold and can paint pianos into the road.
    const centerline=slug==='f1-monte-carlo'&&isClosed?authored.centerline:
      ensureClosedCenterline(authored.centerline,isClosed,scaledFallbackWidth);
    const geom=buildTrackRibbon({centerline,trackWidth:scaledFallbackWidth,grassMargin:authored.grassMargin,sampleStepPx:authored.sampleStepPx,cellSize:authored.cellSize,closed:isClosed});
    const smooth=(geom?.center||[]).map(p=>({x:Number(p.x),y:Number(p.y),width:Number(p.width)||scaledFallbackWidth}));
    let explicit=normalizeExplicitFinishAnchor(json.finishAnchor);if(explicit&&authored.authorScale!==1)explicit={x:explicit.x*authored.authorScale,y:explicit.y*authored.authorScale,r:explicit.r};
    let finishAnchor=null,finishProjection=null;
    if(explicit){finishAnchor={...explicit,r:wrapPi(explicit.r+(directionSign<0?Math.PI:0))};finishProjection=projectToSmoothCenter(explicit,smooth);}else{const hint=Number.isFinite(Number(json.finishSegment))?deriveSegmentHint(centerline,Number(json.finishSegment),json.finishT):null;finishProjection=hint?projectToSmoothCenter(hint,smooth):deriveLongestStraightAnchor(smooth);if(!finishProjection){const startHint=json.start?{x:Number(json.start.x)*authored.authorScale,y:Number(json.start.y)*authored.authorScale}:centerline[0];finishProjection=projectToSmoothCenter(startHint,smooth);}if(finishProjection)finishAnchor={x:finishProjection.x,y:finishProjection.y,r:wrapPi(finishProjection.r+(directionSign<0?Math.PI:0))};}
    if(!isClosed&&smooth.length>1){
      const first=direction==='reverse'?smooth[smooth.length-1]:smooth[0], second=direction==='reverse'?smooth[smooth.length-2]:smooth[1];
      const last=direction==='reverse'?smooth[0]:smooth[smooth.length-1], beforeLast=direction==='reverse'?smooth[1]:smooth[smooth.length-2];
      const startR=Math.atan2(second.y-first.y,second.x-first.x), finishR=Math.atan2(last.y-beforeLast.y,last.x-beforeLast.x);
      finishAnchor={x:last.x,y:last.y,r:finishR};
      finishProjection=null;
    }
    if(!finishAnchor)finishAnchor={x:400,y:400,r:directionSign<0?Math.PI:0};
    const openStart=(!isClosed&&smooth.length>1)?(()=>{const first=direction==='reverse'?smooth[smooth.length-1]:smooth[0],second=direction==='reverse'?smooth[smooth.length-2]:smooth[1];return{x:first.x,y:first.y,r:Math.atan2(second.y-first.y,second.x-first.x)};})():null;
    let authoredStartLine=json.startLine?clone(json.startLine):null;
    let authoredFinishLine=json.finishLine?clone(json.finishLine):null;
    let authoredStart=json.start?clone(json.start):null;
    if(authored.authorScale!==1){
      const scaleGate=(g)=>g?.a&&g?.b?({...g,a:{x:Number(g.a.x)*authored.authorScale,y:Number(g.a.y)*authored.authorScale},b:{x:Number(g.b.x)*authored.authorScale,y:Number(g.b.y)*authored.authorScale}}):g;
      authoredStartLine=scaleGate(authoredStartLine);authoredFinishLine=scaleGate(authoredFinishLine);
      if(authoredStart)authoredStart={...authoredStart,x:Number(authoredStart.x)*authored.authorScale,y:Number(authoredStart.y)*authored.authorScale};
    }
    if(!isClosed&&authoredFinishLine?.a&&authoredFinishLine?.b){
      const mx=(Number(authoredFinishLine.a.x)+Number(authoredFinishLine.b.x))*.5,my=(Number(authoredFinishLine.a.y)+Number(authoredFinishLine.b.y))*.5;
      const n=authoredFinishLine.normal;finishAnchor={x:mx,y:my,r:n?Math.atan2(Number(n.y),Number(n.x)):finishAnchor.r};
    }
    const metrics=loopMetrics(smooth),anchorProjection=finishProjection||projectToSmoothCenter(finishAnchor,smooth),finishDist=isClosed&&anchorProjection?distanceAtProjection(anchorProjection,metrics,smooth):0,checkpointFractions=normalizeCheckpointFractions(json.checkpointFractions);
    let checkpoints=null;if(String(json.checkpointMode||'').toLowerCase()==='authored'){checkpoints=normalizeAuthoredCheckpoints(json.checkpoints,direction);if(checkpoints&&authored.authorScale!==1)checkpoints=checkpoints.map(g=>({...g,a:{x:Number(g.a.x)*authored.authorScale,y:Number(g.a.y)*authored.authorScale},b:{x:Number(g.b.x)*authored.authorScale,y:Number(g.b.y)*authored.authorScale}}));}
    if(!checkpoints&&smooth.length>3){
      if(isClosed)checkpoints=checkpointFractions.map(frac=>{const p=pointAtLoopDistance(smooth,metrics,finishDist+directionSign*metrics.total*frac);return makeGateAt(p,Number(p?.width)||scaledFallbackWidth,directionSign,.10);}).filter(Boolean);
      else {
        const racePath=direction==='reverse'?smooth.slice().reverse():smooth;
        const cumulative=[0];for(let i=1;i<racePath.length;i++)cumulative[i]=cumulative[i-1]+Math.hypot(racePath[i].x-racePath[i-1].x,racePath[i].y-racePath[i-1].y);
        const total=cumulative[cumulative.length-1]||1;
        checkpoints=checkpointFractions.map(frac=>{const target=total*frac;let i=1;while(i<cumulative.length&&cumulative[i]<target)i++;i=Math.min(i,racePath.length-1);const a=racePath[i-1],b=racePath[i],seg=Math.max(1e-6,cumulative[i]-cumulative[i-1]),t=(target-cumulative[i-1])/seg,p={x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,r:Math.atan2(b.y-a.y,b.x-a.x),width:Number(a.width)||scaledFallbackWidth};return makeGateAt(p,p.width,1,.10);}).filter(Boolean);
      }
    }
    const raceCenterline=direction==='reverse'?smooth.slice().reverse():smooth.slice();
    const finishGate=((!isClosed||json.meta?.renderMode==='image-native')&&authoredFinishLine?.a&&authoredFinishLine?.b)?authoredFinishLine:makeFinishLineFromAnchor(finishAnchor,scaledFallbackWidth);
    const nearFinishPx=Math.max(32,Math.min(100,scaledFallbackWidth/widthMultiplier*.60));
    const near=isClosed?spawnUpstreamOfFinish(raceCenterline,finishGate,nearFinishPx):null;
    const back=isClosed&&anchorProjection?pointAtLoopDistance(smooth,metrics,finishDist-directionSign*nearFinishPx):null;
    const raceStart=isClosed
      ?(near?{x:near.x,y:near.y,r:near.r}:back?{x:back.x,y:back.y,r:wrapPi(back.r+(directionSign<0?Math.PI:0))}:makeSpawnBehindFinish(finishAnchor,nearFinishPx))
      :(authoredStart&&[authoredStart.x,authoredStart.y,authoredStart.r].every(Number.isFinite)?authoredStart:(openStart||makeSpawnBehindFinish(finishAnchor,authored.startOffset)));
    out[slug]={id:slug,key:slug,name:json.name||slug.toUpperCase(),brand:json.brand||'CUSTOM',category:json.category||'Nuevo',difficulty:json.difficulty||'Media',lengthLabel:authored.targetLengthMeters?'Corta':(json.lengthLabel||'Media'),worldW:authored.worldW,worldH:authored.worldH,trackWidth:scaledFallbackWidth,grassMargin:authored.grassMargin,sampleStepPx:authored.sampleStepPx,cellSize:authored.cellSize,shoulderPx:authored.shoulderPx,carScale:Number.isFinite(Number(json.carScale))?Number(json.carScale):1,start:raceStart,centerline,trackShape:json.trackShape?clone(json.trackShape):null,closed:isClosed,raceType:json.raceType||(isClosed?'circuit':'stage'),raceDirection:direction,raceCenterline,finishAnchor,finishLine:finishGate,startLine:(!isClosed&&authoredStartLine?.a&&authoredStartLine?.b)?authoredStartLine:null,finish:null,checkpoints,checkpointFractions,checkpointMode:json.checkpointMode==='authored'?'authored':'proportional',grid:null,meta:{...(json.meta||{}),hiddenFromTrackSelect:json.meta?.hiddenFromTrackSelect===true||(HAS_REBUILT_CANARIAS&&(slug==='karting-canarias'||slug==='karting-canarias-narrow70')),closed:isClosed,raceType:json.raceType||(isClosed?'circuit':'stage'),carScale:Number.isFinite(Number(json.carScale))?Number(json.carScale):1,trackWidth:scaledFallbackWidth,shoulderPx:authored.shoulderPx,authorScale:authored.authorScale,targetLengthMeters:authored.targetLengthMeters,targetWidthMeters:authored.targetWidthMeters}};
    // Use the actual photographed Bézier sides, or the procedural ribbon,
    // for FINISH/START and every CP. Preserve authored midpoints/directions.
    out[slug]=widenAllRaceGates(out[slug],geom);
    if(isPhotoRallyStage(slug))out[slug].rallyCurveAnchors=surveyedRallyCurveAnchors(json);
  }
  // Pilot: a distinct official lap/ghost/leaderboard identity without cloning
  // Tenerife's photo assets, surface/collision masks or source .tdrtrack.
  if(out[TENERIFE_LEGACY_ID])out[TENERIFE_CLOCKWISE_ID]=makeTenerifeClockwiseTrack(out[TENERIFE_LEGACY_ID]);
  for(const spec of CLOSED_CIRCUIT_VARIANTS){
    if(spec.base===TENERIFE_LEGACY_ID||!out[spec.base])continue;
    out[spec.alternate]=makeInvertedClosedTrack(out[spec.base],spec.alternate);
  }
  return out;
}
export const TRACK_REGISTRY=buildRegistry();
export function createTrack(trackId){if(!IS_PROD_BUILD&&trackId===JINAMAR_NATIVE_TRACK)return makeJinamarTrack(getJinamarVenue());const track=TRACK_REGISTRY[trackId];if(!track)throw new Error(`Track no encontrado: ${trackId}`);return clone(track);}
export function getTrackKeys(){return Object.keys(TRACK_REGISTRY);}
export function hasTrack(trackId){return (!IS_PROD_BUILD&&trackId===JINAMAR_NATIVE_TRACK)||!!TRACK_REGISTRY[trackId];}


