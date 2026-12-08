import { ARAFO_RALLY_TRACK_ID, ISORA_RALLY_TRACK_ID } from './rallyDrivingProfile.js';

export function useArafoBrakePilot(trackKey, prod, search='') {
  if(!prod&&trackKey===ISORA_RALLY_TRACK_ID)return true;
  return !prod && trackKey===ARAFO_RALLY_TRACK_ID &&
    new URLSearchParams(search).get('arafoBrake')!=='legacy';
}

// A short tap stays at feather pressure for the first 120ms. A deliberate
// hold then builds to the same full force as the first pilot at 620ms.
const unit=value=>Math.max(0,Math.min(1,value));
const smoothstep=t=>t*t*(3-2*t);
export function arafoBrakeBuild(heldSeconds) {
  return smoothstep(unit(((Number(heldSeconds)||0)-.12)/.50));
}
export function arafoBrakeDeceleration(brakeForce, heldSeconds, massFactor=1) {
  const build=arafoBrakeBuild(heldSeconds);
  return Math.max(0,brakeForce) * massFactor * .30 * (.035+.965*build);
}
export function arafoBrakeLongitudinalDragScale(heldSeconds) {
  return 12*arafoBrakeBuild(heldSeconds);
}
export function brakeArafoForwardSpeed(speed, force, held, dt, massFactor, worldScale=1) {
  // Avoid snapping to a stop from walking speed on the light part of
  // the pedal; full pressure still stops cleanly without crossing zero.
  const build=arafoBrakeBuild(held);
  const lowSpeedFactor=.22+.78*Math.max(build,smoothstep(unit(speed/(18*worldScale))));
  return Math.max(0,speed-arafoBrakeDeceleration(force,held,massFactor)*lowSpeedFactor*dt);
}

export function arafoVisualStage(scene) {
  return (scene?.trackKey===ARAFO_RALLY_TRACK_ID||scene?.trackKey===ISORA_RALLY_TRACK_ID) && scene?.track?.closed===false;
}

export function arafoWheelMarkLayout(sprite, rig, worldScale=1) {
  const width=Number(sprite?.displayWidth), length=Number(sprite?.displayHeight);
  if(!rig || !(width>0 && length>=width))return null;
  const along=Number(rig.rotation||0), c=Math.cos(along), s=Math.sin(along);
  const localX=Number(sprite.x||0),localY=Number(sprite.y||0);
  const turn=along+Number(sprite.rotation||0), tc=Math.cos(turn),ts=Math.sin(turn);
  const x=rig.x+localX*c-localY*s,y=rig.y+localX*s+localY*c;
  // The same sprite coordinate system used for light calibration: y+ is
  // rearward and x+ runs across the axle. Transform through skin and rig.
  const rear=length*.27, half=width*.32;
  return {leftX:x-tc*half-ts*rear,leftY:y-ts*half+tc*rear,
    rightX:x+tc*half-ts*rear,rightY:y+ts*half+tc*rear,
    scale:worldScale*Math.max(.15,Math.min(1,width/(32*worldScale)))};
}

// Rally skins are portrait, while the shared race box was authored for
// landscape artwork. Fit short and long axes without stretching either.
export const ISORA_CAR_VISUAL_MULT=.94; // Aripe only; Arafo retains its existing shared box.
export function isoraCarDisplayScale(width,height,shortSide,longSide) {
  // A little breathing room on Aripe without changing the collision body.
  return .846*Math.min(shortSide/Math.min(width,height),longSide/Math.max(width,height));
}
