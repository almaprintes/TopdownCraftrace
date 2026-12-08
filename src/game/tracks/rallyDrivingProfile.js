// Shared, frame-local rally handling. Opt in with drivingProfile: 'RALLY' on
// future open stages. Do not rewrite car specs, upgrades or closed circuits.
export const ARAFO_RALLY_TRACK_ID='rally-arafo-los-loros';
export const ISORA_RALLY_TRACK_ID="rally-isora-aripe-chio";
export const isSoloRallyTrack=id=>id===ARAFO_RALLY_TRACK_ID||id===ISORA_RALLY_TRACK_ID;

export function aripeTimedDistanceMeters(track) {
  if((track?.id||track?.key)!==ISORA_RALLY_TRACK_ID)return null;
  const km=Number(track?.meta?.referenceDistanceKm??track?.meta?.meta?.referenceDistanceKm);
  return Number.isFinite(km)&&km>0?Math.round(km*1000):null;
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
  if(trackKey===ISORA_RALLY_TRACK_ID)return 1;
  return undefined;
}

export function rallyReferenceSpeedPxps(scene,speed) {
  return speed/(scene?._sharedRallyScale??1);
}
const ARAFO_ISORA_PROFILE=Object.freeze({...ISORA_PROFILE,worldScale:ARAFO_ISORA_WORLD_SCALE});
export function getRallyDrivingProfile(trackKey,meta,useMatchingArafo=false) {
  if(trackKey===ISORA_RALLY_TRACK_ID&&meta?.closed===false&&meta?.raceType==='stage')return ISORA_PROFILE;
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
