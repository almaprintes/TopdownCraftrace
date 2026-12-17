import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {LEGACY_CIRCUIT_IDS} from '../src/game/tracks/classicCircuitIds.js';
const server=await createServer({server:{middlewareMode:true},optimizeDeps:{noDiscovery:true,include:[]}});
try{
  const {duelTrackGroups,isDuelCourse}=await server.ssrLoadModule('/src/game/localDuel/duelCatalog.js');
  const {PUBLISHED_TRACK_IDS}=await server.ssrLoadModule('/src/game/tracks/trackUnlocks.js');
  const {PHOTO_RALLY_STAGE_IDS}=await server.ssrLoadModule('/src/game/tracks/rallyDrivingProfile.js');
  const {circuits,rallies}=duelTrackGroups(),stages=rallies.flatMap(r=>r.tracks);
  assert.deepEqual(new Set(circuits),new Set([...PUBLISHED_TRACK_IDS.filter(id=>!id.startsWith('rally-')),...LEGACY_CIRCUIT_IDS]));
  assert.deepEqual(new Set(stages),new Set([...PHOTO_RALLY_STAGE_IDS,'jinamar-historico-v1']));
  assert.equal(new Set([...circuits,...stages]).size,circuits.length+stages.length);
  assert.equal(rallies.length,7);
  assert.deepEqual(rallies.find(r=>r.id==='jinamar')?.tracks,['jinamar-historico-v1']);
  assert.ok([...circuits,...stages].every(isDuelCourse));
  for(const id of ['rally-arafo-los-loros','roc-circuito-islas-canarias-jinamar','karting-canarias-narrow70','track01','import:my-track'])
    assert.equal(isDuelCourse(id),false,id);
  const {duelRoutePath}=await server.ssrLoadModule('/src/game/localDuel/duelGrid.js');
  const {TRACK_REGISTRY}=await server.ssrLoadModule('/src/game/tracks/trackRegistry.js');
  const {getJinamarVenue}=await server.ssrLoadModule('/src/game/jinamar/nativeVenueData.js');
  for(const id of [...circuits,...stages]){
    const source=TRACK_REGISTRY[id]?.raceCenterline??getJinamarVenue().seats.A.raceCenterline;
    assert.match(duelRoutePath(source),/^M[\d.]+ [\d.]+L[\d.]+ [\d.]+/,id);
  }
  assert.equal(duelRoutePath([{x:0,y:0},{x:NaN,y:2}]),'');
  console.log(`Duelo: ${circuits.length} trazados de circuito, incluidas variantes; ${stages.length} trazados bajo Rally, incluido Jinámar.`);
}finally{await server.close();}
