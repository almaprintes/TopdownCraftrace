import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import sharp from 'sharp';
import {CLASSIC_BACKDROP_REVISIONS,queueClassicIllustratedBackdrop,mountClassicIllustratedBackdrop} from '../src/game/tracks/classicIllustratedBackdrop.js';
import {LEGACY_CIRCUIT_IDS} from '../src/game/tracks/legacyCircuitPresentation.js';
const ids=Object.keys(CLASSIC_BACKDROP_REVISIONS).sort();
assert.deepEqual(ids,[...LEGACY_CIRCUIT_IDS].sort());
const dir='public/assets/tracks/illustrated-classics/';
const expectedAssets=ids.map(id=>id+'-'+CLASSIC_BACKDROP_REVISIONS[id]+'.webp').sort();
assert.deepEqual(readdirSync(dir).filter(x=>x.endsWith('.webp')).sort(),expectedAssets);
for(const id of ids){
 const bytes=readFileSync(dir+id+'-'+CLASSIC_BACKDROP_REVISIONS[id]+'.webp');
 const info=await sharp(bytes).metadata();
 assert.ok(info.format==='webp'&&Math.min(info.width,info.height)>=850&&Math.max(info.width,info.height)<=2048);
 assert.ok(bytes.length<800000,id+' remains in the mobile asset budget');
}
const filters=[],loaded=[],keys=new Set(['classic-world-art:f1-jeddah','camera-shared']),objects=[];
const image={setOrigin(){return this;},setDisplaySize(w,h){this.bounds=[w,h];return this;},setScrollFactor(){return this;},setDepth(d){this.depth=d;return this;}};
const mock={trackKey:'f1-imola',worldW:5000,worldH:3900,
 textures:{exists:k=>keys.has(k),remove:k=>keys.delete(k),
  get:k=>({setFilter:mode=>filters.push([k,mode])})},
 load:{image:(k,path)=>{keys.add(k);loaded.push([k,path]);}},
 add:{image:(x,y,k)=>{objects.push([x,y,k]);return image;}}
};
for(const id of ['santa-cruz','santa-cruz-inverso','karting-canarias-4096','karting-canarias-4096-inverso',
 'karting-tenerife','karting-tenerife-horario','karting-americas','karting-americas-inverso',
 'circuito-atlantico','circuito-atlantico-inverso','siete-picos','siete-picos-inverso',
 'speed-ring','speed-ring-gp','volcano-tri-oval','rally-isla-arafo-los-loros']){
 assert.equal(queueClassicIllustratedBackdrop(mock,id),false,id);
 assert.equal(mountClassicIllustratedBackdrop({...mock,trackKey:id}),null,id);
}
assert.equal(loaded.length,0);
assert.equal(mountClassicIllustratedBackdrop(mock),null,'missing art leaves the procedural fallback active');
assert.equal(queueClassicIllustratedBackdrop(mock,'f1-imola'),true);
assert.equal(keys.has('classic-world-art:f1-jeddah'),false);
assert.ok(keys.has('camera-shared'));
assert.deepEqual(loaded,[['classic-world-art:f1-imola','assets/tracks/illustrated-classics/f1-imola-apennine-park-verge.webp']]);
assert.equal(mountClassicIllustratedBackdrop(mock),image);
assert.deepEqual(objects,[[0,0,'classic-world-art:f1-imola']]);
assert.deepEqual(filters,[['classic-world-art:f1-imola',0]]);
assert.deepEqual(image.bounds,[5000,3900]);assert.equal(image.depth,-90);
console.log('PASS 13 unique classical artworks, [0,0] to authored world rectangle, protected tracks untouched, one asset in memory');

