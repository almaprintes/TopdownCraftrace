import {IS_PROD_BUILD} from '../buildTarget.js';
import {classicRaceZoomFactor} from './classicRaceFraming.js';
import {SPEED_RING_ID} from './speedRingScenery.js';
import { isPhotoRallyStage, sharedRallyWorldScale } from './rallyDrivingProfile.js';
// The previous camera-only workaround did not correct Karting Canarias'
// physical road-to-car ratio or lap length. The 2.5x world geometry is
// now authoritative, so normal gameplay camera zoom applies everywhere.
export const KARTING_CANARIAS_ZOOM_FACTOR = 1;

export function raceCameraZoomFactor(trackKey) {
  // The wide, fast oval needs both edges and more look-ahead. Keep car scale.
  if(trackKey===SPEED_RING_ID)return .64;
  if(trackKey==='speed-ring-gp')return .70;
  if(trackKey==='volcano-tri-oval')return .62;
  return KARTING_CANARIAS_ZOOM_FACTOR*classicRaceZoomFactor(trackKey,!IS_PROD_BUILD);
}
// DEV camera trial for published/photo-native tracks only.
// At low speed, previous effective 1.06× magnified already downsampled
// iPhone photo tiles. Keep fast-speed zoom (0.62×) intact, without touching
// vehicle or road geometry. Build mode gating is provided by RaceScene.
export const DEV_PHOTO_CAMERA_MAX_ZOOM = 0.86;
export function raceCameraZoomTarget(trackKey, baseTargetZoom, devPhotoWide=false) {
  const original=baseTargetZoom*raceCameraZoomFactor(trackKey);
  return devPhotoWide?Math.min(DEV_PHOTO_CAMERA_MAX_ZOOM,original):original;
}

// Arafo's existing world-space car is 0.35× a circuit car. Match its visible
// size to the normal DEV race camera without touching the sprite, road or body.
export const ARAFO_CAMERA_SCALE = 0.35;
const ARAFO_CAMERA_SPEED_KMH = 32;
const ARAFO_FAST_ZOOM = 0.62;
const ISORA_CLOSE_ZOOM = 0.82;
const ISORA_FAST_ZOOM = 0.58;
export function arafoRaceCameraZoom(trackKey,raceTrack,speedKmh,dev,sharedRally=false) {
  if(!dev||raceTrack?.closed!==false||raceTrack.raceType!=='stage')return null;
  const roadScale=sharedRallyWorldScale(trackKey,sharedRally||isPhotoRallyStage(trackKey));
  if(roadScale){
    // Identical road width on screen at identical indicated speed, regardless
    // of the pixels per road width in the track's authored coordinates.
    const t=Math.max(0,Math.min(1,(Number(speedKmh)||0)/(105*roadScale)));
    return (ISORA_CLOSE_ZOOM-(ISORA_CLOSE_ZOOM-ISORA_FAST_ZOOM)*t)/roadScale;
  }
  if(trackKey!=='rally-arafo-los-loros')return null;
  const speed01=Math.max(0,Math.min(1,(Number(speedKmh)||0)/ARAFO_CAMERA_SPEED_KMH));
  return (DEV_PHOTO_CAMERA_MAX_ZOOM-
    (DEV_PHOTO_CAMERA_MAX_ZOOM-ARAFO_FAST_ZOOM)*speed01)/ARAFO_CAMERA_SCALE;
}

