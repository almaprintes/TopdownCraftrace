import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {worldCaptureDimensions,buildWorldAtlasPlan,paintWorldAtlas} from '../src/game/scenes/raceWorldAtlas.js';
import {PHOTO_RALLY_STAGE_IDS,photoRallyAssetTrackId} from '../src/game/tracks/rallyDrivingProfile.js';

const dimensions=worldCaptureDimensions(130531,48881,6144,12000000);
assert.ok(dimensions.outW<=6144&&dimensions.outW*dimensions.outH<=12000000);
assert.ok(dimensions.scale<.1,'The old scale floor exceeded the canvas limit for long rallies');
const tiny=worldCaptureDimensions(1000000000,1,8192,48000000);
assert.equal(tiny.outH,1);
assert.ok(tiny.outW<=8192);
const lib=new URL('../src/game/tracks/library/',import.meta.url);
const read=(id,name)=>JSON.parse(readFileSync(new URL(id+'/'+name,lib),'utf8'));
for(const id of PHOTO_RALLY_STAGE_IDS){
  const track=read(id,'track.json'),photos=read(id,'photos.json'),base='/dev/assets/tracks/'+photoRallyAssetTrackId(id)+'/';
  const d=worldCaptureDimensions(track.worldW,track.worldH,6144,12000000);
  const plan=buildWorldAtlasPlan(photos,base,track.meta.photoWorldOffset,d);
  assert.ok(plan.length>6,id+' captures outside the six live tiles');
  assert.ok(plan.every(tile=>tile.urls[0].startsWith(base+photos.paintedDir+'/')));
  const corners=plan.flatMap(t=>[[t.x,t.y],[t.x+t.size,t.y+t.size]]);
  for(const p of track.centerline){
    const x=p.x??p[0],y=p.y??p[1];
    if(x>=0&&y>=0&&x<d.worldW&&y<d.worldH)assert.ok(plan.some(t=>t.x<=x&&t.x+t.size>=x&&t.y<=y&&t.y+t.size>=y),id+' centerline outside capture atlas');
  }
  assert.ok(Math.max(...corners.map(p=>p[0]))>d.worldW*.65);
  if(id==='rally-isla-poris-arico-viejo')assert.equal(plan.length,150);
  if(id==='rally-laguna-candelaria'){
    assert.ok(plan.every(t=>t.urls[0].includes('/painted-v2/')&&t.urls[1].includes('/painted-v1/')));
  }
}

const smallD=worldCaptureDimensions(310,100,310,31000);
const plan=buildWorldAtlasPlan({size:100,paintedDir:'painted-v2',paintedFallbackDir:'painted-v1',
  tiles:[[0,0,'a.webp'],[1,0,'b.webp'],[2,0,'c.webp'],[3,0,'d.webp'],[4,0,'off.webp']]},'/dev/',-10,smallD);
assert.equal(plan.length,4);
const draws=[],attempts=[],progress=[];
let active=0,peak=0,disposed=0;
const context={drawImage:(...args)=>draws.push(args)};
const load=async url=>{
  attempts.push(url);active++;peak=Math.max(peak,active);
  await new Promise(resolve=>setTimeout(resolve,1));active--;
  if(url==='/dev/painted-v2/c.webp')throw Error('missing painted tile');
  return {image:url,dispose:()=>disposed++};
};
assert.equal(await paintWorldAtlas(context,plan,smallD,{load,onProgress:(i,n)=>progress.push([i,n])}),4);
assert.ok(peak<=4);
assert.deepEqual(draws.map(d=>d.slice(1)).sort((a,b)=>a[0]-b[0]),[[-10,-10,100,100],[90,-10,100,100],[190,-10,100,100],[290,-10,100,100]]);
assert.ok(attempts.includes('/dev/painted-v1/c.webp'));
assert.ok(!attempts.some(x=>x.includes('off.webp')));
assert.equal(disposed,4);
assert.deepEqual(progress.at(-1),[4,4]);
await assert.rejects(paintWorldAtlas(context,plan,smallD,{load:async()=>{throw Error('missing');}}),/could not be loaded/);
const abort=new AbortController();abort.abort();
await assert.rejects(paintWorldAtlas(context,plan,smallD,{load,signal:abort.signal}),{name:'AbortError'});
console.log('Complete world capture: all rally manifests, scale budget, alignment, fallback and fail-closed export are checked.');

const {rallyOriginalPhotoUrl}=await import('../src/game/tracks/rallyOriginalPhotoUrl.js');
const pin='d7ef41e9e35c4c60bedec033563a4de6c6ea8fa1';
const atlas='rally-isla-poris-arico-viejo',other='rally-laguna-candelaria';
const base='/TopdownCraftrace/dev/assets/tracks/'+atlas+'/';
const raw='https://raw.githubusercontent.com/almaprintes/TopdownCraftrace/'+pin+'/public/assets/tracks/'+atlas+'/';
assert.equal(rallyOriginalPhotoUrl(base,'hd_-1_4.webp',pin,atlas+','+other),raw+'hd_-1_4.webp');
assert.equal(rallyOriginalPhotoUrl(base,'hd_-1_4.webp',pin,other),base+'hd_-1_4.webp');
assert.equal(rallyOriginalPhotoUrl(base,'control_2_-1.webp',pin,atlas),base+'control_2_-1.webp');
assert.equal(rallyOriginalPhotoUrl(base,'hd_0_0.webp','main',atlas),base+'hd_0_0.webp');
assert.equal(rallyOriginalPhotoUrl(base,'../hd_0_0.webp',pin,atlas),base+'../hd_0_0.webp');
console.log('PASS Pages reference URLs: revision pinned, selected rally originals only; controls and local builds unchanged.');
