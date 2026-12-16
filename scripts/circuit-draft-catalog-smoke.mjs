import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {makeOfflineFourRace,prepareOfflineFourLaunch,OFFLINE_FOUR_TRACKS} from '../src/game/ai/offlineFourRace.js';
import {isCircuitDraftVenue} from '../src/game/ai/speedRingDraft.js';
import {makeLive4StartingGrid,live4CompactGridTrack} from '../src/game/online/craftraceLiveV2GridGeometry.js';
import {LEGACY_CIRCUIT_IDS,isLegacyCircuit} from '../src/game/tracks/legacyCircuitPresentation.js';
import {CAR_SPECS} from '../src/game/cars/carSpecs.js';

const vite=await createServer({appType:'custom',server:{middlewareMode:true,ws:false},optimizeDeps:{noDiscovery:true,include:[]}});
try{
  const {TRACK_REGISTRY,createTrack}=await vite.ssrLoadModule('/src/game/tracks/trackRegistry.js');
  const {PUBLISHED_TRACK_IDS}=await vite.ssrLoadModule('/src/game/tracks/trackUnlocks.js');
  const eligible=Object.values(TRACK_REGISTRY).filter(isCircuitDraftVenue);
  for(const key of PUBLISHED_TRACK_IDS){
    if(TRACK_REGISTRY[key]?.closed!==true)continue;
    assert.ok(eligible.some(track=>track.key===key),key+' is draft-compatible');
  }
  assert.ok(eligible.some(t=>t.key==='speed-ring'));
  assert.ok(eligible.some(t=>t.key==='karting-tenerife-horario'));
  assert.ok(eligible.some(t=>t.key==='f1-baku'));
  assert.ok(!eligible.some(t=>t.key==='practice-area'||t.key.includes('jinamar')||t.key.startsWith('rally-')));
  assert.deepEqual(eligible.filter(t=>!PUBLISHED_TRACK_IDS.includes(t.key)).map(t=>t.key).sort(),[...LEGACY_CIRCUIT_IDS].sort());
  let cases=0;
  for(const track of eligible)for(const capacity of [2,4,17]){
    const input={trackKey:track.key,carId:'helix_spark',capacity,draftTest:true,humanSeat:0,seed:'draft-catalog'};
    if(capacity===17&&isLegacyCircuit(track.key)){
      await assert.rejects(prepareOfflineFourLaunch(input,async()=>true,track),/hasta 4/);
      continue;
    }
    const {offlineFourRace:config}=await prepareOfflineFourLaunch(input,async()=>true,track);
    assert.deepEqual(makeOfflineFourRace(config,track),config,track.key+' rematch retains draft and rules');
    if(!OFFLINE_FOUR_TRACKS.includes(track.key))
      assert.throws(()=>makeOfflineFourRace({...config,rated:true},track));
    const {start,trackWidth,carScale,raceCenterline,finishLine,trackShape}=createTrack(config.trackKey);
    const full=capacity===17,atlantic=full&&config.trackKey==='circuito-atlantico';
    makeLive4StartingGrid({start,trackWidth,carScale,capacity,centerline:raceCenterline,finishLine,trackShape,
      compact:full||live4CompactGridTrack(config.trackKey),vehicleVisualScale:CAR_SPECS.helix_spark.visualScale,
      offlineFullGrid:full,offlineAtlanticGrid:atlantic,offlineSafeGrid:full&&!atlantic&&config.trackKey!=='santa-cruz'});
    cases++;
  }
  console.log('PASS '+eligible.length+' visible closed circuits, '+cases+' grid configurations, no new rated entries');
}finally{
  await vite.close();
}
