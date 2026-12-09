import fs from 'node:fs';
import assert from 'node:assert/strict';
import {METERS_PER_PX as m} from '../src/game/cars/speedUnits.js';
import {buildTrackRibbon} from '../src/game/tracks/TrackBuilder.js';
import {prepareRallyCurveTrack, RALLY_CURVE_REVISION} from '../src/game/tracks/rallyCurveContinuity.js';
import {ARAFO_RALLY_TRACK_ID,PHOTO_RALLY_STAGE_IDS,isoraGateDistance} from '../src/game/tracks/rallyDrivingProfile.js';

export function turnSummary(track, geom) {
  const d=[0];
  for(let i=1;i<geom.center.length;i++){
    const a=geom.center[i-1],b=geom.center[i];d.push(d[i-1]+Math.hypot(a.x-b.x,a.y-b.y));
  }
  const gates=[track.startLine,...(track.checkpoints??[]),track.finishLine].map(g=>isoraGateDistance(geom.center,d,g)*m);
  for(let i=0;i<d.length;i++)d[i]*=m;
  let j=0, ss=[];
  for(let k=gates[0];k<=gates.at(-1);k+=2){
    while(j+1<d.length-1&&d[j+1]<k)j++;
    const b=geom.center[j+1],a=geom.center[j],r=(k-d[j])/(d[j+1]-d[j]);
    ss.push({x:a.x+(b.x-a.x)*r,y:a.y+(b.y-a.y)*r});
  }
  const h=ss.slice(1).map((b,i)=>Math.atan2(b.y-ss[i].y,b.x-ss[i].x));
  const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));const a=h.slice(1).map((b,i)=>wrap(b-h[i])*180/Math.PI);
  const jumps=a.slice(1).map((b,i)=>Math.abs(b-a[i]));
  const substantial=h.slice(5).filter((b,i)=>Math.abs(wrap(b-h[i]))*180/Math.PI>25).length;
  return {length:gates.at(-1)-gates[0],gates,jumps:jumps.filter(x=>x>13).length,substantial};
}
if(process.argv[1]?.endsWith('/audit-rally-continuity.mjs')){
  const lib=new URL('../src/game/tracks/library/',import.meta.url);
  const read=(id,name)=>JSON.parse(fs.readFileSync(new URL(id+'/'+name,lib),'utf8'));
  const check=process.argv.includes('--check');
  const classic=read(ARAFO_RALLY_TRACK_ID,'track.json');
  assert.equal(prepareRallyCurveTrack(classic),classic,'Keep the classic Bézier Arafo');
  const straight={closed:false,trackWidth:100,centerline:Array.from({length:60},(_,i)=>({x:i*80,y:500,width:100}))};
  assert.ok(prepareRallyCurveTrack(straight).centerline.every(p=>p.y===500));
  assert.equal(prepareRallyCurveTrack({...straight,closed:true}).centerline,straight.centerline);
  let before=0,after=0,changed=0;
  for(const id of PHOTO_RALLY_STAGE_IDS) {
    const t=read(id,'track.json');
    const u=prepareRallyCurveTrack(t);
    const p=read(id,'arcade-width.json'), g=buildTrackRibbon(u),wide=buildTrackRibbon({...u,arcadeWidth:p});
    const a=turnSummary(t,buildTrackRibbon(t)),b=u===t?a:turnSummary(t,g);
    before+=a.jumps; after+=b.jumps;
    if(check) {
      assert.ok(wide.originalEdges,id+' independent audited width failed');
      assert.deepEqual(wide.center,g.center,id+' widening touches the centre');
      for(const field of ['startLine','finishLine','checkpoints','start']) assert.equal(u[field],t[field],id+' moved '+field);
      assert.equal(u.meta.referenceDistanceKm,t.meta.referenceDistanceKm,id+' changed official distance');
      assert.ok(b.gates.every((m,i)=>Number.isFinite(m)&&(!i||m>b.gates[i-1])),id+' invalid timing gates');
      assert.ok(Math.abs(b.length-a.length)/a.length<.011,id+' route length drift');
      if(a.jumps>=45&&u!==t)assert.ok(b.jumps<=a.jumps*(a.jumps>=65?.45:.76),id+' sharp seams not improved');
      if(a.substantial>=80)assert.ok(b.substantial>a.substantial*.52,id+' hairpins erased');
    }
    if(u!==t){
      changed++;
      assert.equal(u.meta.curveBlend.revision,RALLY_CURVE_REVISION);
    }
    console.log(id,a.jumps,'→',b.jumps, a.substantial,'→',b.substantial,(b.length-a.length).toFixed(1),a.length.toFixed(1));
  }
  if(check){
    assert.equal(changed,22);
    assert.ok(after<before*.28,'Catalog still has abrupt direction changes');
  }
  console.log(`Review: ${PHOTO_RALLY_STAGE_IDS.length} stages; ${changed} eased, ${before} → ${after} angular seams.`);
}
