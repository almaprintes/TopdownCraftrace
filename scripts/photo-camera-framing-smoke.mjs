// Camera A/B regression: open up ONLY DEV photo-native racing.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {stickControlBaseWidth} from '../src/game/controls/controlLayout.js';
import {raceCameraZoomFactor,raceCameraZoomTarget,DEV_PHOTO_CAMERA_MAX_ZOOM,arafoRaceCameraZoom,ARAFO_CAMERA_SCALE}
  from '../src/game/tracks/raceCameraZoom.js';
import {isImageNativeTrackScene} from '../src/game/tracks/imageNativeTrackIdentity.js';
assert.equal(DEV_PHOTO_CAMERA_MAX_ZOOM,0.86);
assert.deepEqual([stickControlBaseWidth(720),stickControlBaseWidth(1000),stickControlBaseWidth(1280)],[190,210,236]);
assert.match(fs.readFileSync('src/game/controls/controlLayout.js','utf8'),/layout\.steer,true,stickControlBaseWidth\(\)/);
const photoRuntime={trackKey:'siete-picos',
  track:{meta:{id:'siete-picos',meta:{renderMode:'image-native',imageNative:{schema:1}}}}};
assert.equal(photoRuntime.track.meta.renderMode,undefined);
assert.equal(isImageNativeTrackScene(photoRuntime),true,'Photographic track nested metadata');
assert.equal(isImageNativeTrackScene({...photoRuntime,trackKey:'different-track'}),false);
assert.equal(raceCameraZoomFactor('siete-picos'),1);
for(const track of ['siete-picos','siete-picos-inverso','karting-tenerife',
 'karting-americas','karting-canarias','santa-cruz','circuito-atlantico']){
  for(const raw of [.62,.70,.86,.96,1.06]){
    assert.equal(raceCameraZoomTarget(track,raw),raw,'Legacy and production camera must be unchanged');
    assert.equal(raceCameraZoomTarget(track,raw,true),Math.min(raw,.86),'DEV photo-only camera');
  }
}
assert.equal(raceCameraZoomTarget('siete-picos',1.06,true),.86);
assert.equal(raceCameraZoomTarget('siete-picos',.62,true),.62);
assert.equal(raceCameraZoomTarget('siete-picos',1.06,false),1.06);
// The Arafo pilot restores the apparent size while retaining circuit framing and
// the original iPhone/native/Play path. Neither the geometry nor the sprite scales.
const arafo='rally-arafo-los-loros', stage={closed:false,raceType:'stage'};
assert.equal(JSON.parse(fs.readFileSync('src/game/tracks/library/'+arafo+'/track.json','utf8')).carScale,ARAFO_CAMERA_SCALE);
const rallyZoom=speed=>arafoRaceCameraZoom(arafo,stage,speed,true);
for(const [speed,expected] of [[-5,.86],[0,.86],[16,.74],[32,.62],[90,.62]]) {
  assert.ok(Math.abs(rallyZoom(speed)*ARAFO_CAMERA_SCALE-expected)<1e-12);
}
const commonAripe='rally-isora-aripe-chio', roadScale=40/144;
for(const speed of [0,20,50,80,105,143]){
  const aripe=arafoRaceCameraZoom(commonAripe,stage,speed,true,true);
  const a=arafoRaceCameraZoom(arafo,stage,speed*roadScale,true,true);
  assert.ok(Math.abs(a*40-aripe*144)<1e-10,'Both roads occupy the same space on screen');
}
assert.equal(arafoRaceCameraZoom(arafo,stage,0,false,true),null);
assert.equal(arafoRaceCameraZoom(arafo,stage,0,false),null);
assert.equal(arafoRaceCameraZoom(arafo,{...stage,closed:true},0,true),null);
assert.equal(arafoRaceCameraZoom('santa-cruz',stage,0,true),null);
const race=fs.readFileSync('src/game/scenes/RaceScene.js','utf8');
const camera=race.slice(race.indexOf('    // === ZOOM DINÁMICO ==='),race.indexOf('// DEV HUD info (derecha)'));
assert.ok(camera.includes("!IS_PROD_BUILD&&isImageNativeTrackScene(this)"));
assert.equal(race.split('!IS_PROD_BUILD&&isImageNativeTrackScene(this)').length-1,2);
assert.ok(!race.includes("this.track?.meta?.renderMode==='image-native'"));
assert.match(camera,/raceCameraZoomTarget\([\s\S]*?this\.trackKey,[\s\S]*?this\._zoomGameplayMax/);
assert.ok(camera.includes('this.cameras.main.setZoom(this.zoom)'));
assert.match(race,/if\(this\._sharedRallyScale\)this\.cameras\.main\.removeBounds\(\)/);
assert.match(camera,/arafoRaceCameraZoom\(this\.trackKey,this\.track,kmh,!IS_PROD_BUILD,!!this\._sharedRallyScale\)/);
assert.match(race,/arafoRaceCameraZoom\(this\.trackKey,this\.track,0,true,!!this\._sharedRallyScale\)/);
assert.ok(race.includes('this._zoomCurrent=this.zoom;'),'Initial camera should not start overly enlarged');
assert.ok(race.includes('this.cameras?.main?.zoom ?? this.zoom'),'DEV diagnostics must read the real camera');
const wide=fs.readFileSync('src/game/scenes/RaceWideCameraPreviewScene.js','utf8');
assert.ok(wide.includes('this._zoomGameplayMin = 0.62'));
assert.ok(wide.includes('this._zoomGameplayMax = 1.06'));
const memory=fs.readFileSync('src/game/performance/iosPhotoTileBudget.js','utf8');
assert.ok(memory.includes('IOS_PHOTO_TILE_SCALE=0.65'),'Image memory budget must be unchanged for first camera test');
const loader=fs.readFileSync('src/game/tracks/imageNativeRaceLoader.js','utf8');
assert.ok(loader.includes('photoTileWorldScale(w,img.naturalWidth)'),'Do not modify photo registration');
assert.match(loader,/keepStageMarks:!!scene\._sharedRallyScale/);
assert.match(loader,/const keep=Math\.exp\(-14\*Math\.hypot\(dx,dy\)\)/);
console.log('PASS: correct nested photo metadata enables zoom cap in DEV; real camera diagnostic; PRODUCTION unaffected.');
