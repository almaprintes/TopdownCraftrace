import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import sharp from 'sharp';
import {createJinamarVenue} from '../src/game/jinamar/nativeVenue.mjs';
import {makeJinamarSceneryPlan,nearbyJinamarTiles} from '../src/game/jinamar/nativeScenery.mjs';

const read=p=>readFile(new URL('../'+p,import.meta.url));
const parse=async p=>JSON.parse(await read(p));
const raw=await parse('src/game/jinamar/nativeSceneryManifest.json');
const v=createJinamarVenue(await parse('src/game/jinamar/roc-jinamar-guide.json'));
const root='public/assets/tracks/jinamar-historico-v1/painted-v1/';
const plan=makeJinamarSceneryPlan(raw,'/');
assert.ok(plan?.deck&&raw.source?.license==='https://creativecommons.org/licenses/by/4.0/');
assert.equal(makeJinamarSceneryPlan({...raw,overview:'../bad.webp'},'/'),null);
assert.ok(Math.abs(raw.worldWidth-v.artFrame.width)<2&&Math.abs(raw.worldHeight-v.artFrame.height)<2,'Authoring world remains unchanged');
const cols=Math.ceil(v.artFrame.width/raw.size),rows=Math.ceil(v.artFrame.height/raw.size);
assert.equal(plan.tiles.length,cols*rows);
for(const t of plan.tiles){
  assert.ok(t.x<cols*raw.size&&t.y<rows*raw.size);
  const x=await sharp(await read(root+t.file)).metadata();
  assert.equal(x.format,'webp');
  assert.equal(x.width,raw.tilePixels);assert.equal(x.height,raw.tilePixels);
  assert.ok(x.width>=768&&x.width<=plan.decodeLimit);
}
const d=await sharp(await read(root+plan.deck.file)).metadata();
assert.ok(d.hasAlpha&&d.width<=plan.decodeLimit);
const topLane=Object.keys(v.paths).find(id=>v.paths[id].some(p=>p.z>=3));
const b=v.paths[topLane].find(p=>p.s>=v.bridgeStations[topLane]);
assert.ok(b.x>plan.deck.x&&b.x<plan.deck.x+plan.deck.width&&b.y>plan.deck.y&&b.y<plan.deck.y+plan.deck.height);
const fallback=await sharp(await read(root+plan.overview)).metadata();
assert.ok(Math.abs(fallback.width/fallback.height-v.artFrame.width/v.artFrame.height)<.01&&fallback.width<=plan.decodeLimit);
const route=v.seats.A.raceCenterline;
for(const p of route.filter((_,i)=>i%20===0)){
  const nearby=nearbyJinamarTiles(plan.tiles,{...p,halfW:590,halfH:280});
  assert.ok(nearby.length&&nearby.length<=6);
  assert.ok(nearby.some(t=>t.x<=p.x&&t.x+t.width>=p.x&&t.y<=p.y&&t.y+t.height>=p.y));
}
const scene=await read('src/game/scenes/RaceScene.js');
assert.match(String(scene),/imageNativeVisual = .*_jinamarSceneryActive/,'Painted art replaces the old terrain branch only when loaded');
assert.doesNotMatch(String(scene),/isImageNativeTrackScene\(this\)\s*\|\|\s*this\._jinamarSceneryActive/, 'Do not opt into native-photo masks or camera limits');
for(const pass of ['SurfaceLongitudinal','SurfaceRefine','SurfaceGrassBlade','SurfaceEnvironment','SurfaceMaterialBlend','SemiSim','Material']){
  assert.match(String(await read(`src/game/scenes/Race${pass}Scene.js`)),/if\(this\._jinamarSceneryActive\)return/);
}
console.log('[jinamar-painted-scenery] validated WebP coverage, licenses, exact route pixels and separate alpha deck');
