import { strict as assert } from 'node:assert';
import { readFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { buildRallyPacenotes, rallyPacenoteTrack } from '../src/game/tracks/rallyPacenotes.js';
import { ARAFO_RALLY_TRACK_ID, PHOTO_RALLY_STAGE_IDS, photoRallyAssetTrackId, isoraGateDistance, sharedRallyWorldScale } from '../src/game/tracks/rallyDrivingProfile.js';
import { buildTrackRibbon } from '../src/game/tracks/TrackBuilder.js';
import { selectorPhotoPath } from '../src/game/tracks/trackSelectorPhotos.js';

const read=p=>JSON.parse(readFileSync(p,'utf8'));
const digest=b=>createHash('sha256').update(b).digest('hex');
function dims(bytes){
  assert.equal(bytes.subarray(0,4).toString(),'RIFF');
  assert.equal(bytes.subarray(8,12).toString(),'WEBP');
  const tag=bytes.subarray(12,16).toString();
  if(tag==='VP8X')return [1+bytes.readUIntLE(24,3),1+bytes.readUIntLE(27,3)];
  if(tag==='VP8L'){
    const bits=bytes.readUInt32LE(21);
    return [1+(bits&16383),1+((bits>>>14)&16383)];
  }
  assert.equal(tag,'VP8 ');
  return [bytes.readUInt16LE(26)&16383,bytes.readUInt16LE(28)&16383];
}
for(const id of [ARAFO_RALLY_TRACK_ID,...PHOTO_RALLY_STAGE_IDS]){
  const dir='src/game/tracks/library/'+id+'/';
  const track=read(dir+'track.json'),root='public/assets/tracks/'+photoRallyAssetTrackId(id)+'/';
  if(id===ARAFO_RALLY_TRACK_ID){
    const tiles=track.meta.imageNative.tiles;
    assert.equal(tiles.length,4);
    for(const {assetPath,width,height} of tiles){
      const file=assetPath.split('/').at(-1);
      const full=readFileSync(root+'painted-v1/'+file),src=readFileSync(root+file);
      assert.notEqual(digest(full),digest(src));
      assert.deepEqual(dims(full),[width,height]);
      assert.deepEqual(dims(readFileSync(root+'painted-v1/'+file.replace('.webp','-ios.webp'))),
        [Math.round(width*.65),Math.round(height*.65)]);
    }
  }else{
    const {paintedDir,tiles,paintAttribution,assetStageId,paintedTileSize,paintedFallbackDir}=read(dir+'photos.json');
    assert.equal(assetStageId??id,photoRallyAssetTrackId(id));
    assert.equal(paintedDir,id==='rally-laguna-candelaria'?'painted-v2':'painted-v1');
    assert.equal(paintedFallbackDir,paintedTileSize?'painted-v1':undefined);
    assert.equal(paintedTileSize,id==='rally-laguna-candelaria'?1280:undefined);
    assert.match(paintAttribution,/PNOA/);
    for(const [x,y,tile] of tiles){
      const src=readFileSync(root+tile),art=readFileSync(root+paintedDir+'/'+tile);
      assert.deepEqual(dims(art),paintedTileSize?[paintedTileSize,paintedTileSize]:dims(src),id+' tile '+x+':'+y);
      assert.notEqual(digest(src),digest(art),id+' has new illustration');
    }
  }
  assert.ok(statSync('public/'+selectorPhotoPath(id)).size<100000);
  assert.ok(selectorPhotoPath(id).endsWith((id==='rally-laguna-candelaria'?'painted-v2':'painted-v1')+'/preview.webp'));
  if(id==='rally-laguna-candelaria'){
    // PNOA shows an uninterrupted sweep here. A duplicated surveyed kink
    // caused Catmull–Rom to fold both edges into the playable asphalt.
    const ribbon=buildTrackRibbon(track);
    const bend=ribbon.center.flatMap((p,i)=>
      p.x>24900&&p.x<25200&&p.y>39180&&p.y<39410?[i]:[]);
    assert.ok(bend.length>=8,'Candelaria reference curve must remain in the survey window');
    for(const edge of [ribbon.left,ribbon.right]){
      assert.ok(bend.slice(1).every(i=>edge[i][1]>edge[i-1][1]),
        'Candelaria road edge must not fold back around timed km 1.07');
    }
  }
  if(id==='rally-norte-el-amparo-la-montaneta-el-tanque'){
    // Reconstructed stage: no edge should visibly fold against the local
    // direction, especially at the merge around km 9.5 under the trees.
    const {center,left,right}=buildTrackRibbon(track);
    for(let i=1;i<center.length;i++){
      const dx=center[i].x-center[i-1].x,dy=center[i].y-center[i-1].y,len=Math.hypot(dx,dy);
      for(const edge of [left,right]){
        const advance=(edge[i][0]-edge[i-1][0])*dx+(edge[i][1]-edge[i-1][1])*dy;
        assert.ok(advance>=-len,'El Amparo: visible backwards road edge at '+i);
      }
    }
  }
  if(id==='rally-norte-la-corona-montefrio-llanito-perera'){
    // Keep major corners readable without flattening the two real turnarounds.
    const {center,left,right}=buildTrackRibbon(track);
    for(let i=1;i<center.length;i++){
      const dx=center[i].x-center[i-1].x,dy=center[i].y-center[i-1].y,len=Math.hypot(dx,dy);
      for(const edge of [left,right]){
        const advance=(edge[i][0]-edge[i-1][0])*dx+(edge[i][1]-edge[i-1][1])*dy;
        assert.ok(advance>=-5*len,'La Corona: sharp backwards road edge at '+i);
      }
    }
  }
  if(id==='rally-norte-los-realejos-aguamansa'){
    // Keep major corners readable without flattening the two real turnarounds.
    const {center,left,right}=buildTrackRibbon(track);
    for(let i=1;i<center.length;i++){
      const dx=center[i].x-center[i-1].x,dy=center[i].y-center[i-1].y,len=Math.hypot(dx,dy);
      for(const edge of [left,right]){
        const advance=(edge[i][0]-edge[i-1][0])*dx+(edge[i][1]-edge[i-1][1])*dy;
        assert.ok(advance>=-6*len,'Aguamansa: sharp backwards road edge at '+i);
      }
    }
  }
  const c=track.centerline,cum=[0];
  for(let i=1;i<c.length;i++)cum.push(cum.at(-1)+Math.hypot(c[i].x-c[i-1].x,c[i].y-c[i-1].y));
  const stageFrom=isoraGateDistance(c,cum,track.startLine),stageTo=isoraGateDistance(c,cum,track.finishLine);
  assert.ok(stageTo>stageFrom&&stageFrom>=0);
  const metrics={cum,stageFrom,stageTo},scale=sharedRallyWorldScale(id,true);
  const route=rallyPacenoteTrack(c,metrics,scale),notes=buildRallyPacenotes(c,metrics,scale);
  assert.ok(notes.length>=(id.startsWith('rally-laguna-')?10:20)&&notes.every(n=>n.enter>=0&&n.end<=route.length));
  assert.ok(notes.some(n=>n.direction==='left')&&notes.some(n=>n.direction==='right'));
  console.log('PASS rally art and route-oriented guide: '+id+' · '+notes.length+' cues');
}
const guide=readFileSync('src/game/ui/rallyPacenoteGuide.js','utf8');
globalThis.__TDR_PROD_BUILD__=false;
const {pacenoteGuideKind}=await import('../src/game/ui/rallyPacenoteGuide.js');
for(const trackKey of [ARAFO_RALLY_TRACK_ID,...PHOTO_RALLY_STAGE_IDS])
  assert.equal(pacenoteGuideKind({trackKey,_tdrGameMode:'timeattack'},false),'stage');
for(const trackKey of ['santa-cruz','karting-tenerife','future-closed-circuit'])
  assert.equal(pacenoteGuideKind({trackKey,_tdrGameMode:'timeattack',_offlineFourRace:{rated:true}},false),null);
assert.match(guide,/eligible&&!showingChicane/);
const loader=readFileSync('src/game/tracks/imageNativeRaceLoader.js','utf8');
assert.match(loader,/paintedArafo=!IS_PROD_BUILD&&desc.trackKey===ARAFO_RALLY_TRACK_ID/);
const production=readFileSync('vite.config.js','utf8');
assert.match(production,/ARAFO_RALLY_TRACK_ID,'painted-v1'\), \{recursive:true,force:true\}/);
