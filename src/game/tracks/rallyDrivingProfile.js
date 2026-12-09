// Shared, frame-local rally handling. Opt in with drivingProfile: 'RALLY' on
// future open stages. Do not rewrite car specs, upgrades or closed circuits.
export const ARAFO_RALLY_TRACK_ID='rally-arafo-los-loros';
export const ISORA_RALLY_TRACK_ID="rally-isora-aripe-chio";
export const ISORA_CUEVA_TRACK_ID='rally-isora-cueva-polvo';
export const ISORA_ALCALA_TRACK_ID='rally-isora-alcala-playa-san-juan';
export const ISORA_STAGE_IDS=Object.freeze([ISORA_CUEVA_TRACK_ID,ISORA_RALLY_TRACK_ID,ISORA_ALCALA_TRACK_ID]);
export const GRANADILLA_ATOGO_TRACK_ID='rally-granadilla-atogo';
export const GRANADILLA_FRONTON_TRACK_ID='rally-granadilla-fronton-martela';
export const GRANADILLA_CISNERA_TRACK_ID='rally-granadilla-la-cisnera';
export const GRANADILLA_STAGE_IDS=Object.freeze([GRANADILLA_ATOGO_TRACK_ID,GRANADILLA_FRONTON_TRACK_ID,GRANADILLA_CISNERA_TRACK_ID]);
export const LAGUNA_STAGE_IDS=Object.freeze([
  'rally-laguna-boqueron-valle-guerra','rally-laguna-tejina-socorro','rally-laguna-villa-tegueste',
  'rally-laguna-valle-guerra','rally-laguna-tacoronte-rosario','rally-laguna-candelaria',
]);
export const ADEJE_STAGE_IDS=Object.freeze(["rally-adeje-costa-adeje","rally-adeje-arona-san-miguel-vilaflor","rally-adeje-karting-club-tenerife-recalvi-short","rally-adeje-atogo","rally-adeje-granadilla-vilaflor","rally-adeje-guia-de-isora-repsol"]);
const RALLY_SHARED_ATLAS=Object.freeze({"rally-isla-la-esperanza-casas-altas":"rally-laguna-tacoronte-rosario","rally-adeje-atogo":"rally-granadilla-atogo","rally-adeje-granadilla-vilaflor":"rally-granadilla-fronton-martela"});
export const photoRallyAssetTrackId=id=>RALLY_SHARED_ATLAS[id]??id;
export const NORTE_STAGE_IDS=Object.freeze(["rally-norte-los-realejos-aguamansa","rally-norte-la-corona-montefrio-llanito-perera","rally-norte-el-amparo-la-montaneta-el-tanque","rally-norte-san-juan-de-la-rambla"]);
export const ISLA_STAGE_IDS=Object.freeze(["rally-isla-tabaiba-igueste","rally-isla-poris-arico-viejo","rally-isla-icor-fasnia","rally-isla-arafo-los-loros","rally-isla-la-esperanza-casas-altas"]);
export const PHOTO_RALLY_STAGE_IDS=Object.freeze([...ISORA_STAGE_IDS,...GRANADILLA_STAGE_IDS,...LAGUNA_STAGE_IDS,...ADEJE_STAGE_IDS,...NORTE_STAGE_IDS,...ISLA_STAGE_IDS]);
export const isPhotoRallyStage=id=>PHOTO_RALLY_STAGE_IDS.includes(id);
export const isSoloRallyTrack=id=>id===ARAFO_RALLY_TRACK_ID||isPhotoRallyStage(id);

export function photoRallyTimedDistanceMeters(track) {
  if(!isPhotoRallyStage(track?.id||track?.key))return null;
  const km=Number(track?.meta?.referenceDistanceKm??track?.meta?.meta?.referenceDistanceKm);
  return Number.isFinite(km)&&km>0?Math.round(km*1000):null;
}
// Project the real gates on the authored route; no hardwired stage length or run-in.
export function isoraGateDistance(center,cumulative,gate){
  if(!gate?.a||!gate?.b||center?.length<2||cumulative?.length!==center.length)return null;
  const x=(gate.a.x+gate.b.x)*.5,y=(gate.a.y+gate.b.y)*.5;
  if(!Number.isFinite(x)||!Number.isFinite(y))return null;
  let best=Infinity,at=null;
  for(let i=1;i<center.length;i++){
    const a=center[i-1],b=center[i],dx=b.x-a.x,dy=b.y-a.y,ll=dx*dx+dy*dy;
    if(!Number.isFinite(ll)||ll<=0)continue;
    const t=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/ll));
    const d=(x-a.x-dx*t)**2+(y-a.y-dy*t)**2;
    if(d<best){best=d;at=cumulative[i-1]+t*Math.sqrt(ll);}
  }
  return at;
}
export const RALLY_DRIVING_PROFILE_ID='RALLY';
export const RALLY_DRIVING_PROFILE=Object.freeze({
  acceleration:1.00,forwardSpeed:0.22,reverseSpeed:0.60,brakeForce:1.15,
  throttleRampSeconds:0.22,initialThrottleFraction:0.75,
  steering:1.35,artificialBrakeYaw:false
});
const ISORA_PROFILE=Object.freeze({...RALLY_DRIVING_PROFILE, acceleration:1.55, forwardSpeed:1.38, brakeForce:1.45, steering:1.12});
// Arafo uses a compact legacy map. Scale linear quantities in proportion
// to the road width, not the sprite or map length. Keep the steering angle
// and pedal timing identical per second, otherwise hairpins feel different.
export const RALLY_REFERENCE_ROAD_WIDTH=144;
const ARAFO_ISORA_WORLD_SCALE=40/RALLY_REFERENCE_ROAD_WIDTH;

// Compressed Arafo and full-size Aripe share the same presentation units.
// Undefined means the original path (closed circuits, legacy and native builds).
export function sharedRallyWorldScale(trackKey,active) {
  if(!active)return undefined;
  if(trackKey===ARAFO_RALLY_TRACK_ID)return ARAFO_ISORA_WORLD_SCALE;
  if(isPhotoRallyStage(trackKey))return 1;
  return undefined;
}

export function rallyReferenceSpeedPxps(scene,speed) {
  return speed/(scene?._sharedRallyScale??1);
}
const ARAFO_ISORA_PROFILE=Object.freeze({...ISORA_PROFILE,worldScale:ARAFO_ISORA_WORLD_SCALE});
// Historical closed-channel duel, separate from the photo-rally asset catalogue.
export const JINAMAR_DUEL_TRACK_ID='roc-circuito-islas-canarias-jinamar';
export const JINAMAR_DUEL_PROFILE_ID='JINAMAR_DUEL';
export function getRallyDrivingProfile(trackKey,meta,useMatchingArafo=false) {
  if(trackKey===JINAMAR_DUEL_TRACK_ID&&meta?.closed===false&&meta?.raceType==='duel'&&
     meta?.drivingProfile===JINAMAR_DUEL_PROFILE_ID)return ISORA_PROFILE;
  if(isPhotoRallyStage(trackKey)&&meta?.closed===false&&meta?.raceType==='stage')return ISORA_PROFILE;
  if(trackKey===ARAFO_RALLY_TRACK_ID)return useMatchingArafo&&meta?.closed===false&&meta?.raceType==='stage'
    ? ARAFO_ISORA_PROFILE : RALLY_DRIVING_PROFILE;
  if(meta?.closed===false && meta?.raceType==='stage' &&
     String(meta?.drivingProfile||'').toUpperCase()===RALLY_DRIVING_PROFILE_ID)
    return RALLY_DRIVING_PROFILE;
  return null;
}
export function nextRallyThrottleHeld(profile,previousSeconds,pressingGas,dt) {
  if(!profile||!pressingGas)return 0;
  return Math.min(profile.throttleRampSeconds,
    Math.max(0,Number(previousSeconds)||0)+Math.max(0,Number(dt)||0));
}
export function applyRallyDriveProfile(profile,inputs,heldSeconds) {
  if(!profile)return inputs;
  const progress=Math.max(0,Math.min(1,
    (Number(heldSeconds)||0)/profile.throttleRampSeconds));
  const ramp=profile.initialThrottleFraction+
    (1-profile.initialThrottleFraction)*progress;
  const scale=profile.worldScale??1;
  return {...inputs,
    accel:inputs.accel*profile.acceleration*ramp*scale,
    maxFwd:inputs.maxFwd*profile.forwardSpeed*scale,
    maxRev:inputs.maxRev*profile.reverseSpeed*scale,
    brakeForce:inputs.brakeForce*profile.brakeForce*scale};
}
