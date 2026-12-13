import {strict as assert} from 'node:assert';
import {readFileSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {selectorPhotoPath} from '../src/game/tracks/trackSelectorPhotos.js';

const id='rally-granadilla-atogo',root='public/assets/tracks/'+id+'/';
const {tiles,paintedDir,size,paintAttribution}=JSON.parse(readFileSync('src/game/tracks/library/'+id+'/photos.json'));
assert.equal(paintedDir,'painted-v1');
assert.equal(size,3600);
assert.match(paintAttribution,/PNOA/);
const digest=b=>createHash('sha256').update(b).digest('hex');
function dims(bytes){
  assert.equal(bytes.subarray(0,4).toString(),'RIFF');
  assert.equal(bytes.subarray(8,12).toString(),'WEBP');
  assert.equal(bytes.subarray(12,16).toString(),'VP8 ');
  return [bytes.readUInt16LE(26)&16383,bytes.readUInt16LE(28)&16383];
}
for(const [x,y,tile] of tiles){
  const photo=readFileSync(root+tile),painted=readFileSync(root+paintedDir+'/'+tile);
  assert.notEqual(digest(photo),digest(painted),`tile ${x}:${y} has its own new artwork`);
  assert.deepEqual(dims(photo),dims(painted),`tile ${x}:${y} retains registration and scale`);
}
assert.ok(statSync('public/'+selectorPhotoPath(id)).size<100000);
const source=readFileSync('src/game/tracks/isoraPhotoTiles.js','utf8');
assert.match(source,/const artDir=style==='rally'/);
assert.match(source,/t.image.src=artDir\?assetRoot\+artDir\+path:original/);
assert.match(source,/const original=rallyOriginalPhotoUrl\(assetRoot,path\)/);
assert.match(source,/if\(!useOriginal\)\{useOriginal=true;t.image.src=original;return;/);
const studio=readFileSync('src/game/studio/isoraTrackStudioReference.js','utf8');
assert.doesNotMatch(studio,/style:\s*['"]rally/);
console.log(`PASS Atogo: ${tiles.length} new cartographic illustrations, pixel-aligned coverage, original Studio photos, fallback and card.`);
