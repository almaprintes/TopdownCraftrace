import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {buildTrackRibbon} from '../src/game/tracks/TrackBuilder.js';
import {LEGACY_CIRCUIT_IDS} from '../src/game/tracks/legacyCircuitPresentation.js';
import {CLASSIC_SCENERY,makeClassicSceneryClearance,paintClassicScenery,planClassicScenery} from '../src/game/tracks/classicCircuitScenery.js';

const vite=await createServer({appType:'custom',server:{middlewareMode:true,ws:false},optimizeDeps:{noDiscovery:true,include:[]}});
try{
  const {createTrack}=await vite.ssrLoadModule('/src/game/tracks/trackRegistry.js');
  const {PUBLISHED_TRACK_IDS}=await vite.ssrLoadModule('/src/game/tracks/trackUnlocks.js');
  assert.deepEqual(Object.keys(CLASSIC_SCENERY).sort(),[...LEGACY_CIRCUIT_IDS].sort());
  assert.equal(new Set(Object.values(CLASSIC_SCENERY).map(t=>t.title)).size,13);
  assert.ok(PUBLISHED_TRACK_IDS.every(id=>!CLASSIC_SCENERY[id]),'protected official and stock tracks must never use classic artwork');
  const names=[];
  for(const id of LEGACY_CIRCUIT_IDS){
    const t=createTrack(id),g=buildTrackRibbon(t),clear=makeClassicSceneryClearance(g);
    const before=JSON.stringify([g.center,g.left,g.right,[...g.cells]]);
    const props=planClassicScenery(id,g,t.worldW,t.worldH,t.start).props;
    assert.ok(props.length>=24&&props.length<=112,id+' scale of decoration');
    assert.ok(props.filter(p=>p.kind===CLASSIC_SCENERY[id].feature).length>=2,id+' has authored landmarks');
    assert.deepEqual(planClassicScenery(id,g,t.worldW,t.worldH,t.start).props,props,id+' identical each session');
    for(const p of props)assert.ok(clear(p.x,p.y,p.r),id+' no decoration on any branch of the road');
    let operations=0;
    const target=new Proxy({}, {get:()=>()=>{operations++;}});
    paintClassicScenery(target,id,g,t.worldW,t.worldH,t.start);
    assert.ok(operations<6500,id+' keeps a bounded single graphics buffer');
    assert.equal(JSON.stringify([g.center,g.left,g.right,[...g.cells]]),before,id+' geometry unchanged');
    names.push(id+':'+props.length);
  }
  console.log('PASS 13 original illustrations, deterministic off-road placement, protected circuits unchanged',names.join(' '));
}finally{await vite.close();}
